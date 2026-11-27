import { useEffect, useRef, useState } from "react";
import Hls from "hls.js/light";
import { Radio, Volume2, RefreshCw, VideoOff } from "lucide-react";
export default function Player({ lesson, muted = false }) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [silent, setSilent] = useState(muted);
  useEffect(() => {
    setError("");
    if (lesson.status !== "live" || !lesson.stream_key) return;
    const el = video.current;
    const url = `/media/${lesson.id}/${lesson.stream_key}/index.m3u8`;
    let hls;
    let destroyed = false;
    const play = () => {
      if (!destroyed) el.play().catch(() => {});
    };
    if (Hls.isSupported()) {
      hls = new Hls({ liveSyncDurationCount: 3, maxBufferLength: 15 });
      hls.loadSource(url);
      hls.attachMedia(el);
      hls.on(Hls.Events.MANIFEST_PARSED, play);
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal)
          setError("A conexão com a transmissão foi interrompida.");
      });
    } else if (el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = url;
      el.addEventListener("loadedmetadata", play);
    } else setError("Este navegador não oferece suporte à reprodução HLS.");
    return () => {
      destroyed = true;
      hls?.destroy();
      el.removeEventListener("loadedmetadata", play);
      el.removeAttribute("src");
      el.load();
    };
  }, [lesson.id, lesson.status, lesson.stream_key, retry]);
  return (
    <div className="player">
      {lesson.status === "live" ? (
        <>
          <video
            ref={video}
            controls
            autoPlay
            playsInline
            muted={silent}
            aria-label="Transmissão da aula"
          />
          <span className="player-live">
            <i /> AO VIVO
          </span>
          {silent && (
            <button className="sound" onClick={() => setSilent(false)}>
              <Volume2 size={16} /> Ativar som
            </button>
          )}
          {error && (
            <div className="player-overlay">
              <VideoOff />
              <p>{error}</p>
              <button
                className="button light"
                onClick={() => {
                  setError("");
                  setRetry((v) => v + 1);
                }}
              >
                <RefreshCw size={16} /> Reconectar
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="player-idle">
          <div className="broadcast-rings">
            <Radio size={40} />
          </div>
          <h2>
            {lesson.status === "ended"
              ? "Esta aula foi encerrada"
              : lesson.status === "starting"
                ? "A aula está começando…"
                : lesson.status === "failed"
                  ? "A transmissão foi interrompida"
                  : "Tudo pronto para aprender."}
          </h2>
          <p>
            {lesson.status === "ended"
              ? "Obrigado por participar. Nos vemos na próxima aula!"
              : lesson.status === "starting"
                ? "O transmissor do professor está enviando o fluxo ao servidor."
                : lesson.status === "failed"
                  ? "Aguarde: o professor pode retomar a aula pelo transmissor."
                  : "A transmissão aparecerá aqui quando o professor iniciar."}
          </p>
          <span>EDUSTREAM · SALA DE AULA</span>
        </div>
      )}
    </div>
  );
}
