#pragma once
// Servidor de Sinalizacao/Streaming.
// The professor's transmitter (Aplicacao EduStream Transmissor) asks this server to
// start a lesson; the server answers with the SRT ingest endpoint and a one-time
// passphrase (signaling). The transmitter's GStreamer pipeline pushes the encoded
// multimedia flow (MPEG-TS: H.264 + AAC) over SRT. For each live lesson this server
// runs a supervised GStreamer ingest that repackages the flow into HLS, without
// re-encoding, and distributes it to the students over HTTP.
#include "auth.hpp"
#include "lessons.hpp"
#include "pipelines.hpp"
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <iostream>
#include <map>
#include <memory>
#include <thread>
namespace edu {
using Clock = std::chrono::steady_clock;

class Streaming {
    struct Ingest {
        std::string key, passphrase, source;
        int port = 0;
        fs::path dir;
        ChildProcess process;
        Clock::time_point created = Clock::now(), lastMedia = Clock::now();
        fs::file_time_type lastWrite{};
        bool live = false;
    };
    Database &db_;
    Lessons &lessons_;
    std::map<std::string, std::unique_ptr<Ingest>> ingests_;
    std::mutex mutex_;
    std::condition_variable wake_;
    std::thread monitor_;
    bool stopping_ = false;
    int firstPort_, portCount_, connectSeconds_, staleSeconds_, latencyMs_;

    void fail(const std::string &id, const std::string &message) {
        auto it = ingests_.find(id);
        if (it != ingests_.end()) {
            it->second->process.terminate();
            ingests_.erase(it);
        }
        db_.query("UPDATE edustream.lessons SET status='failed',ended_at=now(),error=$2 WHERE id=$1::bigint "
                  "AND status IN ('starting','live')",
                  {id, message});
        db_.query("DELETE FROM edustream.attendance WHERE lesson_id=$1::bigint", {id});
    }
    // Promotes 'starting' to 'live' when the first HLS playlist exists and detects
    // a transmitter that stopped sending media (crash, network loss, closed app).
    void reconcile() {
        std::vector<std::pair<std::string, std::string>> failures;
        auto now = Clock::now();
        for (auto &[id, ingest] : ingests_) {
            auto playlist = ingest->dir / "index.m3u8";
            std::error_code ec;
            auto size = fs::file_size(playlist, ec);
            auto written = ec ? fs::file_time_type{} : fs::last_write_time(playlist, ec);
            if (!ec && size > 20 && written != ingest->lastWrite) {
                ingest->lastWrite = written;
                ingest->lastMedia = now;
            }
            if (!ingest->process.alive()) {
                failures.push_back({id, ingest->live ? "A conexao com o transmissor do professor foi encerrada."
                                                     : "O servidor nao conseguiu receber o fluxo multimidia. Log: "
                                                       "back/runtime/" +
                                                           ingest->key + "/ingest.log"});
            } else if (!ingest->live && !ec && size > 20) {
                db_.query("UPDATE edustream.lessons SET status='live',started_at=now(),error=NULL WHERE "
                          "id=$1::bigint AND status='starting'",
                          {id});
                ingest->live = true;
            } else if (!ingest->live && now - ingest->created > std::chrono::seconds(connectSeconds_)) {
                failures.push_back({id, "O transmissor nao enviou audio/video em " +
                                            std::to_string(connectSeconds_) +
                                            " segundos. Verifique a rede e a porta UDP " +
                                            std::to_string(ingest->port) + "."});
            } else if (ingest->live && now - ingest->lastMedia > std::chrono::seconds(staleSeconds_)) {
                failures.push_back({id, "Transmissao interrompida: o transmissor deixou de enviar midia."});
            }
        }
        for (auto &[id, message] : failures)
            fail(id, message);
    }
    int freePort() {
        for (int port = firstPort_; port < firstPort_ + portCount_; port++) {
            bool used = false;
            for (auto &[id, ingest] : ingests_)
                used = used || ingest->port == port;
            if (!used)
                return port;
        }
        return 0;
    }

  public:
    Streaming(Database &db, Lessons &lessons)
        : db_(db), lessons_(lessons), firstPort_(std::stoi(env("SRT_PORT", "9000"))),
          portCount_(std::stoi(env("SRT_PORTS", "10"))),
          connectSeconds_(std::stoi(env("INGEST_CONNECT_TIMEOUT", "30"))),
          staleSeconds_(std::stoi(env("INGEST_STALE_TIMEOUT", "10"))),
          latencyMs_(std::stoi(env("SRT_LATENCY", "200"))) {
        db_.query("UPDATE edustream.lessons SET status='failed',ended_at=now(),error='Servidor reiniciado "
                  "durante a transmissao.' WHERE status IN ('starting','live')");
        monitor_ = std::thread([this] {
            std::unique_lock<std::mutex> lock(mutex_);
            while (!stopping_) {
                wake_.wait_for(lock, std::chrono::milliseconds(500));
                try {
                    reconcile();
                } catch (const std::exception &e) {
                    std::cerr << "Monitor de transmissao: " << e.what() << std::endl;
                }
            }
        });
    }
    ~Streaming() {
        {
            std::lock_guard<std::mutex> lock(mutex_);
            stopping_ = true;
            ingests_.clear();
        }
        wake_.notify_all();
        if (monitor_.joinable())
            monitor_.join();
    }
    json health() {
        std::lock_guard<std::mutex> guard(mutex_);
        json active = json::array();
        for (auto &[id, ingest] : ingests_)
            active.push_back(id);
        return {{"available", fs::exists(gstTool("gst-launch-1.0"))},
                {"ingest", "SRT"},
                {"distribution", "HLS"},
                {"active_lessons", active},
                {"capacity", portCount_}};
    }
    // Signaling: the owner's transmitter asks to start the lesson and receives
    // the ingest endpoint. The lesson becomes 'live' when media arrives.
    json start(const std::string &id, const json &user, const std::string &source, bool replacePending = true) {
        std::lock_guard<std::mutex> guard(mutex_);
        reconcile();
        auto lesson = lessons_.get(id);
        lessons_.own(lesson, user);
        if (source != "camera" && source != "test")
            throw ApiError(400, "Fonte invalida.");
        if (lesson["status"] == "ended")
            throw ApiError(409, "Esta aula ja foi encerrada. Crie uma nova aula.");
        if (lesson["status"] == "live")
            throw ApiError(409, "Esta aula ja esta ao vivo. Encerre-a antes de iniciar novamente.");
        if (!replacePending && lesson["status"] == "starting")
            throw ApiError(409, "Esta aula já está iniciando.");
        if (!fs::exists(gstTool("gst-launch-1.0")))
            throw ApiError(503, "GStreamer nao encontrado no servidor. Configure GSTREAMER_BIN no back/.env.");
        ingests_.erase(id); // a new attempt replaces a pending one ('starting')
        int port = freePort();
        if (!port)
            throw ApiError(503, "Limite de transmissoes simultaneas atingido. Tente novamente em instantes.");
        auto ingest = std::make_unique<Ingest>();
        ingest->key = randomToken();
        ingest->passphrase = randomToken().substr(0, 32);
        ingest->port = port;
        ingest->source = source;
        ingest->dir = fs::absolute(fs::path("runtime") / ingest->key);
        fs::create_directories(ingest->dir);
        auto uri = srtUri("", port, "listener", ingest->passphrase, latencyMs_);
        ingest->process.start(gstTool("gst-launch-1.0"), ingestPipeline(uri, ingest->dir), ingest->dir / "ingest.log");
        if (ingest->process.wait(400)) {
            auto log = tailFile(ingest->dir / "ingest.log", 600);
            std::cerr << "Falha na ingestao SRT:\n" << log << std::endl;
            throw ApiError(503, "O servidor nao conseguiu abrir a porta de ingestao " + std::to_string(port) +
                                    ". Consulte back/runtime/" + ingest->key + "/ingest.log");
        }
        db_.query("UPDATE edustream.lessons SET status='starting',source=$2,stream_key=$3,started_at=NULL,"
                  "ended_at=NULL,error=NULL WHERE id=$1::bigint",
                  {id, source, ingest->key});
        json ingestInfo = {{"protocol", "srt"},
                           {"port", port},
                           {"passphrase", ingest->passphrase},
                           {"pbkeylen", 16},
                           {"latency", latencyMs_},
                           {"timeout", connectSeconds_}};
        ingests_[id] = std::move(ingest);
        return {{"lesson", lessons_.get(id)}, {"ingest", ingestInfo}};
    }
    // Signaling: the owner's transmitter ends the lesson.
    json stop(const std::string &id, const json &user, const std::string &streamKey = "") {
        std::lock_guard<std::mutex> guard(mutex_);
        auto lesson = lessons_.get(id);
        lessons_.own(lesson, user);
        if (!streamKey.empty() && lesson["stream_key"] != streamKey)
            throw ApiError(409, "O transmissor não controla a tentativa atual.");
        auto status = lesson["status"].get<std::string>();
        if (status == "ready" || status == "ended")
            throw ApiError(409, "Esta aula nao esta em andamento.");
        ingests_.erase(id);
        db_.query("UPDATE edustream.lessons SET status='ended',ended_at=now() WHERE id=$1::bigint", {id});
        db_.query("DELETE FROM edustream.attendance WHERE lesson_id=$1::bigint", {id});
        return lessons_.get(id);
    }
};
} // namespace edu
