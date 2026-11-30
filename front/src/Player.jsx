import { useEffect, useRef, useState } from "react";
import Hls from "hls.js/light";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const idle = {
  ready: [
    "A transmissão ainda não começou",
    "O vídeo aparecerá aqui quando o professor iniciar a aula.",
  ],
  starting: [
    "A transmissão está conectando",
    "O vídeo aparecerá assim que o servidor receber o sinal.",
  ],
  ended: ["Esta aula foi encerrada", ""],
  failed: [
    "A transmissão foi interrompida",
    "O professor pode tentar transmitir novamente.",
  ],
};

const liveBufferSegments = 3;
const firstFrameTimeout = 10000;

export default function Player({ lesson, muted = false }) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState({});
  const [imageStatus, setImageStatus] = useState("");
  const [silent, setSilent] = useState(muted);
  const [paused, setPaused] = useState(true);
  const [position, setPosition] = useState({ start: 0, end: 0, current: 0 });

  function updatePosition(event) {
    const { seekable, currentTime } = event.currentTarget;
    if (!seekable.length) return;
    const range = seekable.length - 1;
    setPosition({
      start: seekable.start(range),
      end: seekable.end(range),
      current: currentTime,
    });
  }

  function togglePlayback() {
    if (video.current.paused) video.current.play().catch(() => {});
    else video.current.pause();
  }

  function toggleSound() {
    const element = video.current;
    element.muted = !element.muted;
    setSilent(element.muted);
  }

  async function toggleFullscreen() {
    const element = video.current;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (element.parentElement.requestFullscreen)
        await element.parentElement.requestFullscreen();
      else element.webkitEnterFullscreen?.();
    } catch {
      element.webkitEnterFullscreen?.();
    }
  }

  useEffect(() => {
    setError("");
    if (lesson.status !== "live" || !lesson.stream_key) return;
    const element = video.current;
    const url = `/media/${lesson.id}/${lesson.stream_key}/index.m3u8`;
    const recovering = attempt.recoveryFor === url;
    const supportsHls = Hls.isSupported();
    setImageStatus(
      recovering
        ? "Tentando carregar a imagem novamente…"
        : "Carregando a imagem ao vivo…",
    );
    setPosition({ start: 0, end: 0, current: 0 });
    let hls;
    let destroyed = false;
    let firstFrame = false;
    let retryRequested = false;
    let timeout;
    const frameReady = () => {
      if (destroyed || retryRequested) return;
      firstFrame = true;
      clearTimeout(timeout);
      setImageStatus("");
    };
    const receiveError = (message) => {
      if (destroyed || retryRequested) return;
      clearTimeout(timeout);
      if (!firstFrame && !recovering) {
        retryRequested = true;
        setAttempt({ recoveryFor: url });
        return;
      }
      setImageStatus("");
      setError(message);
    };
    const play = () => {
      element.play().catch((failure) => {
        if (destroyed || failure.name !== "NotAllowedError") return;
        clearTimeout(timeout);
        if (!firstFrame)
          setImageStatus("Clique em Reproduzir para ver a imagem.");
      });
    };
    const mediaError = () => {
      if (element.error?.code > 1)
        receiveError("O navegador não conseguiu reproduzir a transmissão.");
    };
    element.addEventListener("canplay", play, { once: true });
    element.addEventListener("error", mediaError);
    const frameRequest = element.requestVideoFrameCallback?.(frameReady);
    if (frameRequest === undefined)
      element.addEventListener("loadeddata", frameReady, { once: true });
    timeout = window.setTimeout(
      () =>
        receiveError("O player ainda não recebeu a imagem. Tente reconectar."),
      firstFrameTimeout,
    );

    if (supportsHls) {
      hls = new Hls({
        initialLiveManifestSize: liveBufferSegments,
        liveSyncDurationCount: liveBufferSegments,
        maxBufferLength: 15,
      });
      hls.once(Hls.Events.MEDIA_ATTACHED, () => hls.loadSource(url));
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal)
          receiveError("A conexão com a transmissão foi interrompida.");
      });
      hls.attachMedia(element);
    } else if (element.canPlayType("application/vnd.apple.mpegurl")) {
      element.src = url;
    } else {
      clearTimeout(timeout);
      setImageStatus("");
      setError("Este navegador não oferece suporte à reprodução HLS.");
    }
    return () => {
      destroyed = true;
      clearTimeout(timeout);
      if (frameRequest !== undefined)
        element.cancelVideoFrameCallback(frameRequest);
      element.removeEventListener("loadeddata", frameReady);
      element.removeEventListener("canplay", play);
      element.removeEventListener("error", mediaError);
      hls?.destroy();
      element.removeAttribute("src");
      element.load();
    };
  }, [lesson.id, lesson.status, lesson.stream_key, attempt]);

  if (lesson.status !== "live") {
    const [title, description] = idle[lesson.status] || idle.ready;
    return (
      <Card className="player-grid grid aspect-video min-h-52 w-full min-w-0 place-items-center border-0 p-0 text-white">
        <Empty className="w-full">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-white/15 text-white">
              <span
                className="material-icons-outlined !text-2xl"
                aria-hidden="true"
              >
                sensors
              </span>
            </EmptyMedia>
            <EmptyTitle>
              <h2>{title}</h2>
            </EmptyTitle>
            {description && (
              <EmptyDescription className="text-blue-100">
                {description}
              </EmptyDescription>
            )}
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }

  const duration = position.end - position.start;
  const elapsed = Math.max(
    0,
    Math.min(duration, position.current - position.start),
  );
  return (
    <Card className="relative block aspect-video overflow-hidden border-0 bg-slate-950 p-0 text-white">
      <video
        ref={video}
        autoPlay
        playsInline
        muted={silent}
        className="absolute inset-0 block size-full object-contain"
        aria-label="Transmissão da aula"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onTimeUpdate={updatePosition}
        onProgress={updatePosition}
        onLoadedMetadata={updatePosition}
      />
      {imageStatus && !error && (
        <div
          className="pointer-events-none absolute inset-0 grid place-items-center p-4"
          role="status"
        >
          <Badge variant="secondary">{imageStatus}</Badge>
        </div>
      )}
      <Badge className="absolute top-3 right-3 bg-rose-700 text-white">
        Ao vivo
      </Badge>
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-slate-950/80 px-3 py-2 sm:flex-nowrap">
        <Button
          size="icon"
          variant="secondary"
          aria-label={paused ? "Reproduzir" : "Pausar"}
          onClick={togglePlayback}
        >
          <span className="material-icons-outlined" aria-hidden="true">
            {paused ? "play_arrow" : "pause"}
          </span>
        </Button>
        <Button size="sm" variant="secondary" onClick={toggleSound}>
          <span className="material-icons-outlined" aria-hidden="true">
            {silent ? "volume_up" : "volume_off"}
          </span>
          {silent ? "Ativar som" : "Silenciar"}
        </Button>
        <Slider
          aria-label="Posição da transmissão"
          className="order-last w-full basis-full sm:order-0 sm:min-w-12 sm:flex-1"
          value={[elapsed]}
          max={duration || 1}
          step={0.1}
          disabled={duration <= 0}
          onValueChange={([value]) => {
            video.current.currentTime = position.start + value;
          }}
        />
        <Button
          size="icon"
          variant="secondary"
          className="ml-auto"
          aria-label="Alternar tela cheia"
          onClick={toggleFullscreen}
        >
          <span className="material-icons-outlined" aria-hidden="true">
            fullscreen
          </span>
        </Button>
      </div>
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-slate-950/90 p-4">
          <Alert className="w-fit">
            <AlertDescription>
              {error}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAttempt({})}
              >
                Reconectar
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}
    </Card>
  );
}
