#pragma once
#include "auth.hpp"
#include "lessons.hpp"
#include <chrono>
#include <filesystem>
#include <thread>
namespace edu {
namespace fs = std::filesystem;
// One physical capture device / one pipeline on the professor's computer.
// The job object guarantees that the child stops even if the server crashes.
class Streaming {
    Database &db_;
    Lessons &lessons_;
    HANDLE process_ = nullptr, job_ = nullptr;
    std::string active_;
    std::mutex mutex_;
    void release() {
        if (job_) {
            CloseHandle(job_);
            job_ = nullptr;
        }
        if (process_) {
            WaitForSingleObject(process_, 3000);
            CloseHandle(process_);
            process_ = nullptr;
        }
        active_.clear();
    }
    bool alive() { return process_ && WaitForSingleObject(process_, 0) == WAIT_TIMEOUT; }
    void reconcile() {
        if (!active_.empty() && !alive()) {
            db_.query("UPDATE edustream.lessons SET status='failed',ended_at=now(),error='A captura foi "
                      "interrompida. Consulte o log do GStreamer.' WHERE id=$1::bigint",
                      {active_});
            release();
        }
    }

  public:
    explicit Streaming(Database &db, Lessons &lessons) : db_(db), lessons_(lessons) {
        db_.query("UPDATE edustream.lessons SET status='failed',ended_at=now(),error='Servidor reiniciado "
                  "durante a transmissao.' WHERE status='live'");
    }
    ~Streaming() { release(); }
    std::string binary() { return env("GSTREAMER_BIN") + "/gst-launch-1.0.exe"; }
    json health() {
        std::lock_guard<std::mutex> guard(mutex_);
        reconcile();
        return {{"available", fs::exists(binary())},
                {"active_lesson", active_},
                {"transport", "HLS"},
                {"sources", json::array({"test", "camera"})}};
    }
    json start(const std::string &id, const json &user, const std::string &source) {
        std::lock_guard<std::mutex> guard(mutex_);
        reconcile();
        auto lesson = lessons_.get(id);
        lessons_.own(lesson, user);
        if (source != "test" && source != "camera")
            throw ApiError(400, "Fonte invalida.");
        if (!active_.empty())
            throw ApiError(409, "Ja existe uma transmissao ativa neste computador. Encerre-a primeiro.");
        if (lesson["status"] == "ended")
            throw ApiError(409, "Esta aula ja foi encerrada. Crie uma nova aula.");
        if (!fs::exists(binary()))
            throw ApiError(503, "GStreamer nao encontrado. Configure GSTREAMER_BIN no back/.env.");
        auto key = randomToken();
        auto dir = fs::absolute(fs::path("runtime") / key);
        fs::create_directories(dir);
        std::string pipeline = source == "test" ? "videotestsrc is-live=true pattern=ball" : "ksvideosrc";
        pipeline += " ! videoconvert ! videoscale ! videorate ! "
                    "video/x-raw,format=I420,width=1280,height=720,framerate=30/1 ! x264enc tune=zerolatency "
                    "speed-preset=ultrafast bitrate=1800 key-int-max=60 ! h264parse ! queue ! hls.video ";
        pipeline += source == "test" ? "audiotestsrc is-live=true wave=sine volume=0.05" : "wasapisrc";
        pipeline += " ! audioconvert ! audioresample ! avenc_aac bitrate=128000 ! aacparse ! queue ! "
                    "hls.audio hlssink2 name=hls target-duration=2 playlist-length=6 max-files=12 ";
        pipeline += "\"location=" + (dir / "segment%05d.ts").generic_string() +
                    "\" \"playlist-location=" + (dir / "index.m3u8").generic_string() + "\"";
        std::string command = "\"" + binary() + "\" -e " + pipeline;
        SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
        HANDLE log = CreateFileW((dir / "pipeline.log").wstring().c_str(), GENERIC_WRITE,
                                 FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, CREATE_ALWAYS,
                                 FILE_ATTRIBUTE_NORMAL, nullptr);
        if (log == INVALID_HANDLE_VALUE)
            throw std::runtime_error("Falha ao criar log");
        STARTUPINFOA si{};
        si.cb = sizeof(si);
        si.dwFlags = STARTF_USESTDHANDLES;
        si.hStdOutput = log;
        si.hStdError = log;
        si.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
        PROCESS_INFORMATION pi{};
        job_ = CreateJobObjectW(nullptr, nullptr);
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        if (!job_ ||
            !SetInformationJobObject(job_, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
            CloseHandle(log);
            release();
            throw std::runtime_error("Falha ao configurar processo de captura");
        }
        BOOL ok = CreateProcessA(nullptr, command.data(), nullptr, nullptr, TRUE,
                                 CREATE_NO_WINDOW | CREATE_SUSPENDED, nullptr, nullptr, &si, &pi);
        CloseHandle(log);
        if (!ok) {
            release();
            throw ApiError(503, "Nao foi possivel iniciar o GStreamer.");
        }
        process_ = pi.hProcess;
        if (!AssignProcessToJobObject(job_, process_)) {
            TerminateProcess(process_, 1);
            CloseHandle(pi.hThread);
            release();
            throw std::runtime_error("Falha ao gerenciar captura");
        }
        ResumeThread(pi.hThread);
        CloseHandle(pi.hThread);
        bool ready = false;
        for (int i = 0; i < 200; i++) {
            if (!alive())
                break;
            if (fs::exists(dir / "index.m3u8") && fs::file_size(dir / "index.m3u8") > 20) {
                ready = true;
                break;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(100));
        }
        if (!ready) {
            release();
            db_.query(
                "UPDATE edustream.lessons SET status='failed',error=$2,source=$3 WHERE id=$1::bigint",
                {id,
                 "Nao foi possivel capturar audio/video. Verifique dispositivos e plugins; log em runtime/" +
                     key + "/pipeline.log",
                 source});
            throw ApiError(503, "A captura falhou. Verifique camera/microfone e os plugins do GStreamer. O "
                                "log esta em back/runtime/" +
                                    key + "/pipeline.log");
        }
        try {
            db_.query("UPDATE edustream.lessons SET "
                      "status='live',source=$2,stream_key=$3,started_at=now(),ended_at=NULL,error=NULL WHERE "
                      "id=$1::bigint",
                      {id, source, key});
            active_ = id;
        } catch (...) {
            release();
            throw;
        }
        return lessons_.get(id);
    }
    json stop(const std::string &id, const json &user) {
        std::lock_guard<std::mutex> guard(mutex_);
        reconcile();
        auto lesson = lessons_.get(id);
        lessons_.own(lesson, user);
        if (active_ != id)
            throw ApiError(409, "Esta aula nao esta transmitindo.");
        release();
        db_.query("UPDATE edustream.lessons SET status='ended',ended_at=now() WHERE id=$1::bigint", {id});
        db_.query("DELETE FROM edustream.attendance WHERE lesson_id=$1::bigint", {id});
        return lessons_.get(id);
    }
};
} // namespace edu
