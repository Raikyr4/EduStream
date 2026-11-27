#pragma once
// GStreamer pipelines of the diagram, as gst-launch-1.0 argument lists.
//
//  Computador do Professor (transmissor):
//    webcam/microfone -> conversao -> H.264 + AAC -> MPEG-TS -> SRT (fluxo multimidia)
//  Servico de Streaming (servidor):
//    SRT -> demux -> HLS (playlist + segmentos), sem recodificar, para os alunos
#include "process.hpp"
namespace edu {

// A capture device chosen on the professor's computer. Empty element = system default.
struct Device {
    std::string id, name, element, property, value;
};

inline std::string srtUri(const std::string &host, int port, const std::string &mode,
                          const std::string &passphrase, int latencyMs) {
    return "srt://" + host + ":" + std::to_string(port) + "?mode=" + mode + "&passphrase=" + passphrase +
           "&pbkeylen=16&latency=" + std::to_string(latencyMs);
}

// Pipeline GStreamer of the transmitter: "test" uses synthetic sources, "camera"
// uses the webcam (Media Foundation) and the microphone (WASAPI2).
inline std::vector<std::string> capturePipeline(const std::string &source, const Device *video,
                                                const Device *audio, const std::string &uri) {
    std::vector<std::string> a = {"-e"};
    if (source == "test")
        a.insert(a.end(), {"videotestsrc", "is-live=true", "pattern=ball"});
    else {
        a.push_back(video ? video->element : "mfvideosrc");
        if (video)
            a.push_back(video->property + "=" + gstValue(video->value));
    }
    a.insert(a.end(), {"!", "queue", "!", "videoconvert", "!", "videoscale", "!", "videorate", "!",
                       "video/x-raw,format=I420,width=1280,height=720,framerate=30/1,pixel-aspect-ratio=1/1",
                       "!", "x264enc", "tune=zerolatency", "speed-preset=ultrafast", "bitrate=1800",
                       "key-int-max=60", "!", "h264parse", "config-interval=-1", "!", "queue", "!", "mux."});
    if (source == "test")
        a.insert(a.end(), {"audiotestsrc", "is-live=true", "wave=sine", "volume=0.05"});
    else {
        a.push_back(audio ? audio->element : "wasapi2src");
        if (audio)
            a.push_back(audio->property + "=" + gstValue(audio->value));
    }
    a.insert(a.end(), {"!", "queue", "!", "audioconvert", "!", "audioresample", "!",
                       "audio/x-raw,rate=48000,channels=2", "!", "avenc_aac", "bitrate=128000", "!", "aacparse",
                       "!", "queue", "!", "mux.", "mpegtsmux", "name=mux", "alignment=7", "!", "srtsink",
                       "uri=" + gstValue(uri)});
    return a;
}

// Ingest of the streaming server: receives the transmitter's flow and writes HLS.
inline std::vector<std::string> ingestPipeline(const std::string &uri, const fs::path &dir) {
    return {"-e",
            "srtsrc",
            "uri=" + gstValue(uri),
            "!",
            "tsdemux",
            "name=demux",
            "demux.",
            "!",
            "h264parse",
            "!",
            "queue",
            "!",
            "hls.video",
            "demux.",
            "!",
            "aacparse",
            "!",
            "queue",
            "!",
            "hls.audio",
            "hlssink2",
            "name=hls",
            "target-duration=2",
            "playlist-length=6",
            "max-files=12",
            "location=" + gstValue((dir / "segment%05d.ts").generic_u8string()),
            "playlist-location=" + gstValue((dir / "index.m3u8").generic_u8string())};
}
} // namespace edu
