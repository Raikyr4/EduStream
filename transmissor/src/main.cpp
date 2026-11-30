// Aplicacao EduStream Transmissor - runs on the professor's computer.
//
// Diagram flow implemented here:
//   Professor --Inicia/encerra aula--> Transmissor --Controla pipeline--> Pipeline GStreamer
//   Captura de Video (Webcam) + Captura de Audio (Microfone) --> Pipeline GStreamer
//   Pipeline GStreamer --Fluxo multimidia (SRT, MPEG-TS H.264/AAC)--> Servidor de Sinalizacao/Streaming
//
// The professor controls the capture from the portal. The loopback page handles setup and local stop.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include "httplib.h"
#include "pipelines.hpp"
#include "control_http.hpp"
#include <atomic>
#include <chrono>
#include <iostream>
#include <map>
#include <regex>
#include <shellapi.h>
#include <thread>
using namespace edu;

namespace {
struct Devices {
    std::vector<Device> video, audio;
};

std::string trim(const std::string &s) {
    auto a = s.find_first_not_of(" \t\r\n");
    if (a == std::string::npos)
        return "";
    auto b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

// Lists webcams and microphones using gst-device-monitor (Media Foundation / WASAPI2).
Devices discoverDevices(const fs::path &runtime) {
    Devices found;
    auto out = runtime / "dispositivos.txt";
    ChildProcess monitor;
    monitor.start(gstTool("gst-device-monitor-1.0"), {"Video/Source", "Audio/Source"}, out);
    if (!monitor.wait(12000))
        monitor.terminate();
    std::istringstream text(readFile(out.string()));
    std::string line;
    std::vector<std::map<std::string, std::string>> blocks;
    while (std::getline(text, line)) {
        auto t = trim(line);
        if (t.rfind("Device found:", 0) == 0) {
            blocks.emplace_back();
            continue;
        }
        if (blocks.empty())
            continue;
        auto colon = t.find(" : "), equal = t.find(" = ");
        if (colon != std::string::npos && (t.rfind("name", 0) == 0 || t.rfind("class", 0) == 0))
            blocks.back()[trim(t.substr(0, colon))] = trim(t.substr(colon + 3));
        else if (equal != std::string::npos) {
            auto value = trim(t.substr(equal + 3));
            auto typed = value.rfind(" (g");
            if (typed != std::string::npos && value.back() == ')')
                value = value.substr(0, typed);
            blocks.back()[trim(t.substr(0, equal))] = value;
        }
    }
    for (auto &b : blocks) {
        auto cls = b["class"], api = b["device.api"], name = b["name"];
        if (cls.find("Video") != std::string::npos && api == "mediafoundation" && !b["device.path"].empty())
            found.video.push_back({"v" + std::to_string(found.video.size()), name, "mfvideosrc", "device-path",
                                   b["device.path"]});
        else if (cls.find("Audio") != std::string::npos && api == "wasapi2" &&
                 b["wasapi2.device.loopback"] != "true" && !b["device.id"].empty())
            found.audio.push_back(
                {"a" + std::to_string(found.audio.size()), name, "wasapi2src", "device", b["device.id"]});
    }
    return found;
}

std::string pipelineError(const fs::path &log) {
    std::istringstream text(tailFile(log, 4000));
    std::string line, result;
    while (std::getline(text, line))
        if (line.find("ERROR") != std::string::npos || line.find("Erro") != std::string::npos)
            result += trim(line) + " ";
    return result.empty() ? "O GStreamer encerrou a captura. Consulte " + log.generic_u8string() : trim(result);
}

long long nowMs() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(
               std::chrono::system_clock::now().time_since_epoch())
        .count();
}

class Transmitter {
    std::mutex state_, operation_, controlMutex_;
    std::string server_, host_, cookie_, token_, code_, controlError_, pairedOwner_;
    unsigned short port_ = 8080;
    bool secure_ = false, paired_ = false;
    json user_ = nullptr, lesson_ = nullptr;
    std::string phase_ = "idle", error_, source_, videoName_, audioName_;
    fs::path runtime_, log_;
    ChildProcess pipeline_;
    Devices devices_;
    bool devicesLoaded_ = false;
    std::atomic<bool> running_{true};
    std::thread monitor_;
    std::thread control_;

    void setServer(const std::string &url) {
        std::smatch m;
        static const std::regex pattern(R"(^(https?)://([A-Za-z0-9.\-]+|\[[0-9A-Fa-f:.]+\])(?::(\d{1,5}))?/?$)");
        if (!std::regex_match(url, m, pattern))
            throw ApiError(400, "Informe o endereço do servidor, por exemplo https://edustream.exemplo.");
        auto secure = m[1] == "https";
        int port = m[3].matched ? std::stoi(m[3].str()) : secure ? 443 : 80;
        if (port < 1 || port > 65535)
            throw ApiError(400, "Porta inválida.");
        secure_ = secure;
        port_ = static_cast<unsigned short>(port);
        host_ = m[2].str();
        server_ = m[1].str() + "://" + host_ + (m[3].matched ? ":" + m[3].str() : "");
    }
    json signal(const std::string &method, std::string path, const json &body = nullptr) {
        std::string base, host, cookie, token;
        unsigned short port;
        bool secure;
        {
            std::lock_guard<std::mutex> lock(state_);
            base = server_;
            host = host_;
            port = port_;
            secure = secure_;
            cookie = cookie_;
            if (path.find("/api/transmitters/") == 0 || paired_)
                token = token_;
        }
        if (!token.empty() && path.find("/api/lessons/") == 0)
            path.insert(4, "/transmitters");
        auto payload = method == "GET" ? "" : body.is_null() ? "{}" : body.dump();
        HttpReply reply;
        auto authorization = token.empty() ? "" : "Bearer " + token;
        if (secure) {
            auto headers = std::string("Content-Type: application/json\r\n");
            if (!authorization.empty()) headers += "Authorization: " + authorization + "\r\n";
            if (!cookie.empty()) headers += "Cookie: " + cookie + "\r\n";
            if (host.front() == '[') host = host.substr(1, host.size() - 2);
            reply = httpsRequest(host, port, method, path, headers, payload);
        } else {
            httplib::Client client(base);
            client.set_connection_timeout(5);
            client.set_read_timeout(10);
            httplib::Headers headers;
            if (!cookie.empty()) headers.emplace("Cookie", cookie);
            if (!authorization.empty()) headers.emplace("Authorization", authorization);
            auto result = method == "GET" ? client.Get(path, headers) : client.Post(path, headers, payload, "application/json");
            if (!result)
                throw ApiError(502, "Nao foi possivel conectar ao servidor de streaming em " + base + ".");
            reply = {result->status, result->body, result->get_header_value("Set-Cookie")};
        }
        auto data = json::parse(reply.body, nullptr, false);
        std::smatch m;
        static const std::regex session("edustream_session=([a-f0-9]{64})");
        if (std::regex_search(reply.cookie, m, session)) {
            std::lock_guard<std::mutex> lock(state_);
            cookie_ = "edustream_session=" + m[1].str();
        }
        if (reply.status == 401 && !cookie.empty() && path != "/api/auth/login") {
            std::lock_guard<std::mutex> lock(state_);
            cookie_.clear();
            user_ = nullptr;
        }
        if (reply.status >= 300) {
            std::string message = data.is_object() && data.contains("error") && data["error"].is_string()
                                      ? data["error"].get<std::string>()
                                      : "O servidor respondeu com erro " + std::to_string(reply.status) + ".";
            throw ApiError(reply.status, message);
        }
        if (data.is_discarded())
            throw ApiError(502, "Resposta invalida do servidor de streaming.");
        return data;
    }
    json requireUser() {
        std::lock_guard<std::mutex> lock(state_);
        if (user_.is_null())
            throw ApiError(401, "Entre com sua conta de professor.");
        return user_;
    }
    fs::path credentialPath() const {
        return runtime_ / ("device-" + std::to_string(std::hash<std::string>{}(server_)) + ".bin");
    }

    void clearPairing() { // caller holds state_
        std::error_code ignored;
        fs::remove(credentialPath(), ignored);
        token_.clear();
        code_.clear();
        pairedOwner_.clear();
        paired_ = false;
    }

    void control() {
        json found = nullptr;
        std::string completed, commandError, observedToken;
        while (running_) {
            std::this_thread::sleep_for(std::chrono::milliseconds(1000));
            std::lock_guard<std::mutex> controlLock(controlMutex_);
            {
                std::lock_guard<std::mutex> lock(state_);
                if (observedToken != token_) {
                    observedToken = token_;
                    found = nullptr;
                    completed.clear();
                    commandError.clear();
                }
                if (token_.empty())
                    continue;
            }
            try {
                auto current = state();
                auto result = signal("POST", "/api/transmitters/poll",
                                     {{"phase", current["phase"]}, {"gstreamer", current["gstreamer"]},
                                      {"lesson_id", current["lesson"].is_null() ? json(nullptr) : current["lesson"]["id"]},
                                      {"error", current["error"]}, {"devices", found},
                                      {"completed", completed}, {"command_error", commandError}});
                if (result["paired"] != true)
                    continue;
                {
                    std::lock_guard<std::mutex> lock(state_);
                    pairedOwner_ = result.value("owner", std::string());
                    if (!paired_) {
                        paired_ = true;
                        code_.clear();
                        std::ofstream output(credentialPath(), std::ios::binary);
                        output << protectCredential(token_, false);
                        if (!output) throw std::runtime_error("Não foi possível salvar o vínculo neste computador.");
                    }
                    controlError_.clear();
                }
                if (found.is_null()) {
                    try { found = devices(false); }
                    catch (const std::exception &) { found = {{"video", json::array()}, {"audio", json::array()}}; }
                }
                auto command = result["command"];
                if (command.is_null() || command["id"] == completed)
                    continue;
                commandError.clear();
                try {
                    if (command["action"] == "start")
                        start(command, true);
                    else if (command["action"] == "refresh")
                        found = devices(true);
                    else if (command["action"] == "stop") {
                        if (current["lesson"].is_null() || current["lesson"]["id"] != command["lesson_id"])
                            throw ApiError(409, "O transmissor não está nesta aula.");
                        stop();
                    }
                } catch (const std::exception &e) {
                    commandError = e.what();
                }
                completed = command["id"].get<std::string>();
            } catch (const ApiError &e) {
                std::lock_guard<std::mutex> lock(state_);
                controlError_ = e.what();
                if (e.status == 401) {
                    clearPairing();
                    if (phase_ == "connecting" || phase_ == "live") {
                        pipeline_.terminate();
                        phase_ = "idle";
                        lesson_ = nullptr;
                    }
                }
            } catch (const std::exception &e) {
                std::lock_guard<std::mutex> lock(state_);
                controlError_ = e.what();
            }
        }
    }
    const Device *pick(const std::vector<Device> &list, const std::string &id) {
        if (id.empty() || id == "default")
            return nullptr;
        for (auto &d : list)
            if (d.id == id)
                return &d;
        throw ApiError(400, "Dispositivo nao encontrado. Atualize a lista de dispositivos.");
    }
    json snapshot() { // caller holds state_
        return {{"server", server_},
                {"paired", paired_},
                {"paired_owner", pairedOwner_},
                {"code", code_},
                {"control_error", controlError_},
                {"user", user_},
                {"gstreamer", fs::exists(gstTool("gst-launch-1.0"))},
                {"phase", phase_},
                {"lesson", lesson_},
                {"error", error_},
                {"source", source_},
                {"video", videoName_},
                {"audio", audioName_},
                {"log", log_.empty() ? "" : log_.generic_u8string()}};
    }
    void watch() {
        int tick = 0;
        while (running_) {
            std::this_thread::sleep_for(std::chrono::milliseconds(1000));
            std::string id;
            {
                std::lock_guard<std::mutex> lock(state_);
                if (phase_ != "connecting" && phase_ != "live")
                    continue;
                if (!pipeline_.alive()) {
                    phase_ = "error";
                    error_ = "A captura foi interrompida: " + pipelineError(log_);
                    continue;
                }
                id = lesson_["id"].get<std::string>();
            }
            if (++tick % 2)
                continue;
            try {
                auto lesson = signal("GET", "/api/lessons/" + id);
                std::lock_guard<std::mutex> lock(state_);
                if (lesson_.is_null() || lesson_["id"] != lesson["id"] ||
                    (phase_ != "connecting" && phase_ != "live"))
                    continue;
                if (lesson_["stream_key"] != lesson["stream_key"]) {
                    pipeline_.terminate();
                    phase_ = "idle";
                    lesson_ = nullptr;
                    continue;
                }
                lesson_ = lesson;
                if (lesson["status"] == "live")
                    phase_ = "live";
                else if (lesson["status"] == "failed" || lesson["status"] == "ended") {
                    pipeline_.terminate();
                    phase_ = lesson["status"] == "failed" ? "error" : "idle";
                    error_ = lesson["error"].is_string() ? lesson["error"].get<std::string>() : "";
                }
            } catch (const std::exception &e) {
                std::cerr << "Consulta ao servidor: " << e.what() << std::endl;
            }
        }
    }

  public:
    explicit Transmitter(fs::path runtime) : runtime_(std::move(runtime)) {
        setServer(env("EDUSTREAM_SERVER", "http://127.0.0.1:8080"));
        fs::create_directories(runtime_);
        if (fs::exists(credentialPath()) &&
            (secure_ || host_ == "127.0.0.1" || host_ == "localhost" || host_ == "[::1]")) {
            try { token_ = protectCredential(readFile(credentialPath().string()), true); }
            catch (const std::exception &e) { controlError_ = e.what(); }
        }
        monitor_ = std::thread([this] { watch(); });
        control_ = std::thread([this] { control(); });
    }
    ~Transmitter() {
        running_ = false;
        if (control_.joinable())
            control_.join();
        if (monitor_.joinable())
            monitor_.join();
        pipeline_.terminate();
    }
    json state() {
        std::lock_guard<std::mutex> lock(state_);
        return snapshot();
    }
    json pair() {
        std::lock_guard<std::mutex> controlLock(controlMutex_);
        std::lock_guard<std::mutex> op(operation_);
        {
            std::lock_guard<std::mutex> lock(state_);
            if (paired_ || !code_.empty() || !token_.empty())
                return snapshot();
            if (!user_.is_null())
                throw ApiError(409, "Encerre a sessão local anterior antes de vincular.");
            if (!secure_ && host_ != "127.0.0.1" && host_ != "localhost" && host_ != "[::1]")
                throw ApiError(400, "Configure EDUSTREAM_SERVER com o endereço HTTPS do portal.");
        }
        char computer[MAX_COMPUTERNAME_LENGTH + 1]{};
        DWORD size = sizeof(computer);
        auto result = signal("POST", "/api/transmitters/enroll",
                             {{"name", GetComputerNameA(computer, &size) ? computer : "Computador do professor"}});
        std::lock_guard<std::mutex> lock(state_);
        token_ = result["token"].get<std::string>();
        code_ = result["code"].get<std::string>();
        controlError_.clear();
        return snapshot();
    }
    json unlink() {
        std::lock_guard<std::mutex> controlLock(controlMutex_);
        std::lock_guard<std::mutex> op(operation_);
        {
            std::lock_guard<std::mutex> lock(state_);
            if (phase_ == "connecting" || phase_ == "live")
                throw ApiError(409, "Encerre a transmissão antes de trocar a conta vinculada.");
            if (token_.empty())
                return snapshot();
        }
        try {
            signal("POST", "/api/transmitters/unlink");
        } catch (const ApiError &e) {
            if (e.status != 401)
                throw;
        }
        std::lock_guard<std::mutex> lock(state_);
        clearPairing();
        controlError_.clear();
        return snapshot();
    }
    json login(const json &body) {
        std::lock_guard<std::mutex> op(operation_);
        {
            std::lock_guard<std::mutex> lock(state_);
            if (!token_.empty())
                throw ApiError(409, "Este transmissor usa o vínculo do portal.");
            if (phase_ == "connecting" || phase_ == "live")
                throw ApiError(409, "Encerre a aula atual antes de trocar de conta.");
            setServer(field(body, "server", 8, 200));
            cookie_.clear();
            user_ = nullptr;
        }
        auto user = signal("POST", "/api/auth/login",
                           {{"email", field(body, "email", 3, 200)}, {"password", field(body, "password", 8, 72)}});
        if (user["role"] != "teacher") {
            try {
                signal("POST", "/api/auth/logout");
            } catch (...) {
            }
            std::lock_guard<std::mutex> lock(state_);
            cookie_.clear();
            throw ApiError(403, "O Transmissor e exclusivo para contas de professor.");
        }
        std::lock_guard<std::mutex> lock(state_);
        user_ = user;
        phase_ = "idle";
        error_.clear();
        lesson_ = nullptr;
        return user;
    }
    void logout() {
        std::lock_guard<std::mutex> op(operation_);
        {
            std::lock_guard<std::mutex> lock(state_);
            if (phase_ == "connecting" || phase_ == "live")
                throw ApiError(409, "Encerre a aula atual antes de sair.");
        }
        try {
            signal("POST", "/api/auth/logout");
        } catch (...) {
        }
        std::lock_guard<std::mutex> lock(state_);
        cookie_.clear();
        user_ = nullptr;
        lesson_ = nullptr;
        phase_ = "idle";
    }
    json lessons() {
        auto user = requireUser();
        json mine = json::array();
        for (auto &l : signal("GET", "/api/lessons"))
            if (l["teacher_id"] == user["id"] && l["status"] != "ended")
                mine.push_back(l);
        return mine;
    }
    json createLesson(const json &body) {
        requireUser();
        return signal("POST", "/api/lessons",
                      {{"title", field(body, "title", 3, 120)},
                       {"subject", field(body, "subject", 2, 60)},
                       {"description", body.value("description", std::string())}});
    }
    json devices(bool refresh) {
        std::lock_guard<std::mutex> op(operation_);
        if (!devicesLoaded_ || refresh) {
            if (!fs::exists(gstTool("gst-device-monitor-1.0")))
                throw ApiError(503, "GStreamer nao encontrado. Configure GSTREAMER_BIN.");
            auto found = discoverDevices(runtime_);
            std::lock_guard<std::mutex> lock(state_);
            devices_ = found;
            devicesLoaded_ = true;
        }
        std::lock_guard<std::mutex> lock(state_);
        auto list = [](const std::vector<Device> &v) {
            json out = json::array();
            for (auto &d : v)
                out.push_back({{"id", d.id}, {"name", d.name}});
            return out;
        };
        return {{"video", list(devices_.video)}, {"audio", list(devices_.audio)}};
    }
    // Professor -> "Inicia aula": signaling with the server, then the local pipeline.
    json start(const json &body, bool fromPortal = false) {
        std::lock_guard<std::mutex> op(operation_);
        if (!fromPortal)
            requireUser();
        auto id = field(body, "lesson_id", 1, 18);
        if (id.find_first_not_of("0123456789") != std::string::npos)
            throw ApiError(400, "Aula invalida.");
        auto source = body.value("source", std::string("camera"));
        if (source != "camera" && source != "test")
            throw ApiError(400, "Fonte invalida.");
        if (!fs::exists(gstTool("gst-launch-1.0")))
            throw ApiError(503, "GStreamer nao encontrado neste computador. Configure GSTREAMER_BIN.");
        Device video, audio;
        bool hasVideo = false, hasAudio = false;
        {
            std::lock_guard<std::mutex> lock(state_);
            if (phase_ == "connecting" || phase_ == "live")
                throw ApiError(409, "Ja existe uma transmissao em andamento neste computador.");
            if (source == "camera") {
                if (auto v = pick(devices_.video, body.value("video", std::string("default"))))
                    video = *v, hasVideo = true;
                if (auto a = pick(devices_.audio, body.value("audio", std::string("default"))))
                    audio = *a, hasAudio = true;
            }
        }
        json request = {{"source", source}};
        if (fromPortal)
            request["command_id"] = body["id"];
        auto response = signal("POST", "/api/lessons/" + id + "/start", request);
        auto ingest = response["ingest"];
        std::string host;
        {
            std::lock_guard<std::mutex> lock(state_);
            host = host_;
        }
        auto uri = srtUri(host, ingest["port"].get<int>(), "caller", ingest["passphrase"].get<std::string>(),
                          ingest["latency"].get<int>());
        auto log = runtime_ / ("captura-aula" + id + "-" + std::to_string(nowMs()) + ".log");
        std::lock_guard<std::mutex> lock(state_);
        pipeline_.start(gstTool("gst-launch-1.0"),
                        capturePipeline(source, hasVideo ? &video : nullptr, hasAudio ? &audio : nullptr, uri),
                        log);
        log_ = log;
        phase_ = "connecting";
        error_.clear();
        source_ = source;
        videoName_ = source == "test" ? "Sinal de teste" : hasVideo ? video.name : "Webcam padrao do sistema";
        audioName_ = source == "test" ? "Tom de teste" : hasAudio ? audio.name : "Microfone padrao do sistema";
        lesson_ = response["lesson"];
        return snapshot();
    }
    // Professor -> "Encerra aula": signaling with the server, then stops the pipeline.
    json stop() {
        std::lock_guard<std::mutex> op(operation_);
        std::string id;
        json request = nullptr;
        {
            std::lock_guard<std::mutex> lock(state_);
            if (lesson_.is_null())
                throw ApiError(409, "Nenhuma aula em andamento neste transmissor.");
            id = lesson_["id"].get<std::string>();
            if (paired_) request = {{"stream_key", lesson_["stream_key"]}};
            pipeline_.terminate();
            phase_ = "idle";
            error_.clear();
            lesson_ = nullptr;
        }
        json lesson = nullptr;
        try {
            lesson = signal("POST", "/api/lessons/" + id + "/stop", request);
        } catch (const ApiError &e) {
            if (e.status != 409)
                throw;
        }
        return {{"lesson", lesson}};
    }
};

bool loopbackHost(const std::string &hostHeader) {
    static const std::regex local(R"(^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$)", std::regex::icase);
    return std::regex_match(hostHeader, local);
}
} // namespace

int main() {
    try {
        loadEnv(".env");
        Transmitter transmitter(env("TRANSMITTER_RUNTIME", "runtime"));
        httplib::Server app;
        app.set_payload_max_length(16384);
        auto send = [](httplib::Response &res, const json &data, int status = 200) {
            res.status = status;
            res.set_content(data.dump(), "application/json; charset=utf-8");
        };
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
                send(res, {{"error", "Resposta ou campos invalidos."}}, 400);
            } catch (const std::exception &ex) {
                std::cerr << ex.what() << std::endl;
                send(res, {{"error", std::string("Erro no transmissor: ") + ex.what()}}, 500);
            }
        });
        // Only the professor's own browser on this computer may control the capture:
        // loopback Host (prevents DNS rebinding) and loopback Origin on mutations (CSRF).
        // POSTs are validated inside the handler, after httplib has consumed the body:
        // rejecting earlier makes Windows reset the connection instead of sending 403.
        auto local = [](const httplib::Request &req) {
            if (!loopbackHost(req.get_header_value("Host")))
                throw ApiError(403, "Acesso permitido apenas neste computador.");
            auto origin = req.get_header_value("Origin");
            if (req.method == "POST" && !origin.empty() &&
                !loopbackHost(std::regex_replace(origin, std::regex("^https?://"), "")))
                throw ApiError(403, "Origem nao permitida.");
        };
        auto post = [&](const std::string &path, httplib::Server::Handler handler) {
            app.Post(path, [&, handler](const auto &req, auto &res) {
                local(req);
                handler(req, res);
            });
        };
        app.set_pre_routing_handler([&](const auto &req, auto &res) {
            if (req.method != "POST" && !loopbackHost(req.get_header_value("Host"))) {
                send(res, {{"error", "Acesso permitido apenas neste computador."}}, 403);
                return httplib::Server::HandlerResponse::Handled;
            }
            if (req.path == "/" || req.path == "/index.html") {
                res.set_redirect("/transmissor.html");
                return httplib::Server::HandlerResponse::Handled;
            }
            return httplib::Server::HandlerResponse::Unhandled;
        });
        app.set_post_routing_handler([](const auto &req, auto &res) {
            res.set_header("X-Content-Type-Options", "nosniff");
            res.set_header("X-Frame-Options", "DENY");
            if (req.path.find("/local/") == 0)
                res.set_header("Cache-Control", "no-store");
        });
        app.Get("/local/state", [&](const auto &, auto &res) { send(res, transmitter.state()); });
        post("/local/pair", [&](const auto &, auto &res) { send(res, transmitter.pair()); });
        post("/local/unlink", [&](const auto &, auto &res) { send(res, transmitter.unlink()); });
        post("/local/login", [&](const auto &req, auto &res) { send(res, transmitter.login(body(req))); });
        post("/local/logout", [&](const auto &, auto &res) {
            transmitter.logout();
            send(res, {{"ok", true}});
        });
        app.Get("/local/lessons", [&](const auto &, auto &res) { send(res, transmitter.lessons()); });
        post("/local/lessons",
             [&](const auto &req, auto &res) { send(res, transmitter.createLesson(body(req)), 201); });
        app.Get("/local/devices", [&](const auto &req, auto &res) {
            send(res, transmitter.devices(req.has_param("refresh")));
        });
        post("/local/start", [&](const auto &req, auto &res) { send(res, transmitter.start(body(req))); });
        post("/local/stop", [&](const auto &, auto &res) { send(res, transmitter.stop()); });
        if (fs::exists("../front/dist"))
            app.set_mount_point("/", "../front/dist");
        else
            std::cerr << "Interface nao encontrada: execute scripts/build.ps1." << std::endl;
        app.set_error_handler([&](const auto &, auto &res) {
            if (res.status == 404)
                send(res, {{"error", "Recurso nao encontrado."}}, 404);
        });
        auto port = std::stoi(env("TRANSMITTER_PORT", "8090"));
        auto url = "http://localhost:" + std::to_string(port) + "/transmissor.html";
        std::cout << "EduStream Transmissor em " << url << " (servidor: "
                  << env("EDUSTREAM_SERVER", "http://127.0.0.1:8080") << ")" << std::endl;
        if (env("TRANSMITTER_OPEN_BROWSER", "true") == "true")
            ShellExecuteW(nullptr, L"open", widen(url).c_str(), nullptr, nullptr, SW_SHOWNORMAL);
        if (!app.listen(env("TRANSMITTER_HOST", "127.0.0.1"), port))
            throw std::runtime_error("Nao foi possivel abrir a porta local do transmissor");
    } catch (const std::exception &e) {
        std::cerr << e.what() << std::endl;
        return 1;
    }
    return 0;
}
