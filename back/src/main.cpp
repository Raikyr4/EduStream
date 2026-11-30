#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include "httplib.h"
#include "transmitters.hpp"
#include <iostream>
#include <map>
using namespace edu;
int main() {
    try {
        loadEnv(".env");
        Database db;
        db.migrate("migrations");
        Auth auth(db);
        Lessons lessons(db);
        Streaming streaming(db, lessons);
        Transmitters transmitters(db, lessons);
        httplib::Server app;
        app.set_payload_max_length(16384);
        app.new_task_queue = [] { return new httplib::ThreadPool(12); };
        auto send = [](httplib::Response &res, const json &data, int status = 200) {
            res.status = status;
            res.set_content(data.dump(), "application/json; charset=utf-8");
        };
        auto user = [&](const httplib::Request &req) { return auth.user(req.get_header_value("Cookie")); };
        auto body = [](const httplib::Request &req) {
            auto j = json::parse(req.body, nullptr, false);
            if (j.is_discarded() || !j.is_object())
                throw ApiError(400, "JSON invalido.");
            return j;
        };
        app.set_exception_handler([&](const auto &, auto &res, std::exception_ptr e) {
            try {
                std::rethrow_exception(e);
            } catch (const ApiError &ex) {
                send(res, {{"error", ex.what()}}, ex.status);
            } catch (const json::exception &) {
                send(res, {{"error", "Campos invalidos."}}, 400);
            } catch (const std::exception &ex) {
                std::cerr << ex.what() << std::endl;
                send(res, {{"error", "Erro interno. Consulte o log do servidor."}}, 500);
            }
        });
        std::mutex rateMutex;
        std::map<std::string, std::pair<std::chrono::steady_clock::time_point, int>> attempts;
        // Validate after httplib has consumed the body, avoiding a TCP reset on Windows
        // when rejecting a request whose body is still unread.
        auto addPost = [&](const std::string &path, httplib::Server::Handler handler) {
            app.Post(path, [&, handler](const auto &req, auto &res) {
                auto origin = req.get_header_value("Origin"), host = req.get_header_value("Host");
                if (!origin.empty() && origin != "http://" + host && origin != "https://" + host)
                    throw ApiError(403, "Origem nao permitida.");
                if (req.path == "/api/auth/login" || req.path == "/api/auth/register" ||
                    req.path == "/api/transmitters/enroll" || req.path == "/api/transmitters/claim") {
                    std::lock_guard<std::mutex> guard(rateMutex);
                    auto now = std::chrono::steady_clock::now();
                    for (auto it = attempts.begin(); it != attempts.end();) {
                        if (now - it->second.first > std::chrono::minutes(1))
                            it = attempts.erase(it);
                        else
                            ++it;
                    }
                    auto &entry = attempts[req.remote_addr];
                    if (entry.second == 0)
                        entry.first = now;
                    if (++entry.second > 20)
                        throw ApiError(429, "Muitas tentativas. Aguarde um minuto.");
                }
                handler(req, res);
            });
        };
        app.set_post_routing_handler([](const auto &req, auto &res) {
            res.set_header("X-Content-Type-Options", "nosniff");
            res.set_header("Referrer-Policy", "same-origin");
            res.set_header("X-Frame-Options", "DENY");
            if (req.path.find("/api/") == 0 || req.path.find("/media/") == 0)
                res.set_header("Cache-Control", "no-store");
        });
        auto login = [&](const httplib::Request &req, httplib::Response &res, bool signup) {
            auto result = auth.login(body(req), signup);
            res.set_header("Set-Cookie", "edustream_session=" + result.second +
                                             "; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200" +
                                             (env("COOKIE_SECURE") == "true" ? "; Secure" : ""));
            send(res, result.first, signup ? 201 : 200);
        };
        addPost("/api/auth/register", [&](const auto &req, auto &res) { login(req, res, true); });
        addPost("/api/auth/login", [&](const auto &req, auto &res) { login(req, res, false); });
        addPost("/api/auth/logout", [&](const auto &req, auto &res) {
            auth.logout(req.get_header_value("Cookie"));
            res.set_header("Set-Cookie", "edustream_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
            send(res, {{"ok", true}});
        });
        app.Get("/api/auth/me", [&](const auto &req, auto &res) { send(res, user(req)); });
        auto device = [&](const auto &req) { return transmitters.device(req.get_header_value("Authorization")); };
        addPost("/api/transmitters/enroll", [&](const auto &req, auto &res) {
            send(res, transmitters.enroll(body(req)), 201);
        });
        addPost("/api/transmitters/claim", [&](const auto &req, auto &res) {
            send(res, transmitters.claim(user(req), body(req)));
        });
        app.Get("/api/transmitters", [&](const auto &req, auto &res) { send(res, transmitters.list(user(req))); });
        addPost(R"(/api/transmitters/(\d{1,18})/command)", [&](const auto &req, auto &res) {
            send(res, transmitters.enqueue(user(req), req.matches[1], body(req)), 202);
        });
        addPost(R"(/api/transmitters/(\d{1,18})/revoke)", [&](const auto &req, auto &res) {
            transmitters.revoke(user(req), req.matches[1]);
            send(res, {{"ok", true}});
        });
        addPost("/api/transmitters/poll", [&](const auto &req, auto &res) {
            send(res, transmitters.poll(device(req), body(req)));
        });
        addPost("/api/transmitters/unlink", [&](const auto &req, auto &res) {
            transmitters.unlink(device(req));
            send(res, {{"ok", true}});
        });
        app.Get(R"(/api/transmitters/lessons/(\d{1,18}))", [&](const auto &req, auto &res) {
            auto lesson = lessons.get(req.matches[1]);
            lessons.own(lesson, device(req));
            send(res, lesson);
        });
        addPost(R"(/api/transmitters/lessons/(\d{1,18})/start)", [&](const auto &req, auto &res) {
            auto agent = device(req), command = body(req);
            auto id = req.matches[1].str();
            transmitters.authorizeSignal(agent, id, field(command, "command_id", 64, 64));
            send(res, streaming.start(id, agent, field(command, "source", 4, 6), false));
        });
        addPost(R"(/api/transmitters/lessons/(\d{1,18})/stop)", [&](const auto &req, auto &res) {
            send(res, streaming.stop(req.matches[1], device(req), field(body(req), "stream_key", 64, 64)));
        });
        app.Get("/api/health", [&](const auto &, auto &res) {
            db.query("SELECT 1");
            send(res, {{"status", "ok"}, {"database", "connected"}, {"streaming", streaming.health()}});
        });
        app.Get("/api/lessons", [&](const auto &req, auto &res) {
            user(req);
            send(res, lessons.list());
        });
        addPost("/api/lessons",
                [&](const auto &req, auto &res) { send(res, lessons.create(body(req), user(req)), 201); });
        app.Get(R"(/api/lessons/(\d{1,18}))", [&](const auto &req, auto &res) {
            user(req);
            send(res, lessons.get(req.matches[1]));
        });
        // Signaling used by the professor's transmitter (Inicia/encerra aula).
        addPost(R"(/api/lessons/(\d{1,18})/start)", [&](const auto &req, auto &res) {
            auto u = user(req);
            send(res, streaming.start(req.matches[1], u, field(body(req), "source", 1, 10)));
        });
        addPost(R"(/api/lessons/(\d{1,18})/stop)",
                [&](const auto &req, auto &res) { send(res, streaming.stop(req.matches[1], user(req))); });
        addPost(R"(/api/lessons/(\d{1,18})/heartbeat)", [&](const auto &req, auto &res) {
            lessons.heartbeat(req.matches[1], user(req));
            send(res, {{"ok", true}});
        });
        app.Get(R"(/api/lessons/(\d{1,18})/messages)", [&](const auto &req, auto &res) {
            user(req);
            send(res, lessons.messages(req.matches[1]));
        });
        addPost(R"(/api/lessons/(\d{1,18})/messages)", [&](const auto &req, auto &res) {
            lessons.send(req.matches[1], user(req), body(req));
            send(res, {{"ok", true}}, 201);
        });
        app.Get(R"(/media/(\d{1,18})/([a-f0-9]{64})/(index\.m3u8|segment\d+\.ts))", [&](const auto &req,
                                                                                        auto &res) {
            user(req);
            auto lesson = lessons.get(req.matches[1]);
            if (lesson["status"] != "live" || lesson["stream_key"] != req.matches[2].str())
                throw ApiError(404, "Transmissao indisponivel.");
            auto filename = req.matches[3].str();
            auto path = fs::path("runtime") / req.matches[2].str() / filename;
            if (!fs::exists(path))
                throw ApiError(404, "Segmento ainda indisponivel.");
            res.set_content(readFile(path.string()),
                            filename == "index.m3u8" ? "application/vnd.apple.mpegurl" : "video/mp2t");
        });
        // The transmitter page belongs to the professor's local application, not to the server.
        app.set_pre_routing_handler([&](const auto &req, auto &res) {
            if (req.path == "/transmissor.html") {
                send(res, {{"error", "Abra o EduStream Transmissor no computador do professor."}}, 404);
                return httplib::Server::HandlerResponse::Handled;
            }
            return httplib::Server::HandlerResponse::Unhandled;
        });
        if (fs::exists("../front/dist"))
            app.set_mount_point("/", "../front/dist");
        app.set_error_handler([&](const auto &, auto &res) {
            if (res.status == 404)
                send(res, {{"error", "Recurso nao encontrado."}}, 404);
        });
        auto port = std::stoi(env("PORT", "8080"));
        std::cout << "EduStream - Servidor de Sinalizacao/Streaming em http://localhost:" << port
                  << " (ingestao SRT nas portas UDP " << env("SRT_PORT", "9000") << "+)" << std::endl;
        if (!app.listen(env("HOST", "0.0.0.0"), port))
            throw std::runtime_error("Nao foi possivel abrir a porta HTTP");
    } catch (const std::exception &e) {
        std::cerr << e.what() << std::endl;
        return 1;
    }
    return 0;
}
