// Smoke test of the diagram's media path, without the database:
//   transmitter pipeline (capturePipeline) --SRT--> server ingest (ingestPipeline) --> HLS
// Uses the exact builders compiled into both executables, in a folder with spaces.
// Usage: pipeline-smoke.exe [--camera]   (--camera uses the real webcam + microphone)
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include "pipelines.hpp"
#include <chrono>
#include <iostream>
#include <thread>
using namespace edu;

int main(int argc, char **argv) {
    std::string source = argc > 1 && std::string(argv[1]) == "--camera" ? "camera" : "test";
    auto dir = fs::absolute("../tests/artifacts/pipeline smoke");
    fs::remove_all(dir);
    fs::create_directories(dir);
    auto passphrase = std::string("smoke-test-passphrase-0123456789");
    auto gst = gstTool("gst-launch-1.0");
    if (!fs::exists(gst)) {
        std::cerr << "GStreamer nao encontrado: " << gst.u8string() << std::endl;
        return 2;
    }
    ChildProcess server, transmitter;
    server.start(gst, ingestPipeline(srtUri("", 9100, "listener", passphrase, 200), dir), dir / "ingest.log");
    std::this_thread::sleep_for(std::chrono::milliseconds(500));
    transmitter.start(gst, capturePipeline(source, nullptr, nullptr, srtUri("127.0.0.1", 9100, "caller", passphrase, 200)),
                      dir / "capture.log");
    auto playlist = dir / "index.m3u8";
    for (int i = 0; i < 200; i++) {
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
        if (!server.alive() || !transmitter.alive())
            break;
        if (fs::exists(playlist) && readFile(playlist.string()).find("segment00001.ts") != std::string::npos)
            break;
    }
    bool ok = fs::exists(playlist) && readFile(playlist.string()).find("segment00001.ts") != std::string::npos;
    if (ok) {
        auto segment = readFile((dir / "segment00000.ts").string());
        ok = segment.size() > 10000 && (unsigned char)segment[0] == 0x47;
        std::cout << "HLS gerado (" << source << "): segmento 0 com " << segment.size() << " bytes" << std::endl;
    }
    transmitter.terminate();
    server.terminate();
    if (!ok) {
        std::cerr << "FALHA. Transmissor:\n"
                  << tailFile(dir / "capture.log") << "\nServidor:\n"
                  << tailFile(dir / "ingest.log") << std::endl;
        return 1;
    }
    std::cout << "OK: transmissor -> SRT -> servidor -> HLS em " << dir.u8string() << std::endl;
    return 0;
}
