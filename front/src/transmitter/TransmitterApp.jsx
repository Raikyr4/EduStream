import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Camera,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Mic,
  MonitorPlay,
  Plus,
  Radio,
  RefreshCw,
  Server,
  Square,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { local, localPost } from "./local";
import { Badge, Brand } from "../shared";

const phases = {
  idle: "Pronto para transmitir",
  connecting: "Conectando ao servidor de streaming…",
  live: "Ao vivo",
  error: "Transmissão interrompida",
};

function elapsed(startedAt) {
  if (!startedAt) return "00:00";
  const total = Math.max(
    0,
    Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000),
  );
  const h = Math.floor(total / 3600),
    m = Math.floor((total % 3600) / 60),
    s = total % 60;
  return (h ? [h, m, s] : [m, s])
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

function Login({ state, onLogin }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await localPost(
        "/login",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      onLogin();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tx-login">
      <div className="auth-card tx-card">
        <Brand />
        <span className="overline">APLICAÇÃO EDUSTREAM TRANSMISSOR</span>
        <h2>Sua aula sai daqui.</h2>
        <p>
          Este aplicativo roda no seu computador, captura sua webcam e seu
          microfone com o GStreamer e envia a aula ao servidor de streaming.
        </p>
        <form onSubmit={submit}>
          <label>
            Servidor de streaming
            <input
              name="server"
              defaultValue={state.server}
              placeholder="http://192.168.0.10:8080"
              required
            />
          </label>
          <label>
            E-mail do professor
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Senha
            <input
              name="password"
              type="password"
              minLength={8}
              maxLength={72}
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="button primary wide" disabled={busy}>
            {busy ? "Conectando…" : "Conectar ao servidor"}
            <ArrowRight size={18} />
          </button>
        </form>
        <p className="tx-hint">
          Use a mesma conta de professor do EduStream. A captura só começa
          quando você clicar em “Iniciar aula”.
        </p>
      </div>
    </div>
  );
}

function Flow({ phase, source }) {
  const on = phase === "connecting" || phase === "live";
  const steps = [
    [source === "test" ? MonitorPlay : Camera, "Webcam", on],
    [source === "test" ? AudioLines : Mic, "Microfone", on],
    [Workflow, "Pipeline GStreamer", on],
    [Server, "Servidor de streaming", phase === "live"],
    [Users, "Alunos", phase === "live"],
  ];
  return (
    <ol className="tx-flow" aria-label="Fluxo da transmissão">
      {steps.map(([Icon, label, active]) => (
        <li key={label} className={active ? "active" : ""}>
          <Icon size={18} />
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function TransmitterApp() {
  const [state, setState] = useState(null),
    [lessons, setLessons] = useState([]),
    [devices, setDevices] = useState({ video: [], audio: [] }),
    [devicesBusy, setDevicesBusy] = useState(false),
    [lessonId, setLessonId] = useState(""),
    [source, setSource] = useState("camera"),
    [video, setVideo] = useState("default"),
    [audio, setAudio] = useState("default"),
    [creating, setCreating] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(null),
    [offline, setOffline] = useState(false),
    [, tick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const s = await local("/state");
      setState(s);
      setOffline(false);
      return s;
    } catch {
      setOffline(true);
    }
  }, []);
  const loadLessons = useCallback(async () => {
    try {
      const list = await local("/lessons");
      setLessons(list);
      setLessonId((current) =>
        list.some((l) => l.id === current)
          ? current
          : list.find((l) => l.status !== "live")?.id || "",
      );
    } catch (e) {
      if (e.status === 401) refresh();
      else setMessage({ type: "error", text: e.message });
    }
  }, [refresh]);
  const loadDevices = useCallback(async (force = false) => {
    setDevicesBusy(true);
    try {
      setDevices(await local("/devices" + (force ? "?refresh=1" : "")));
    } catch (e) {
      setMessage({ type: "error", text: e.message });
    } finally {
      setDevicesBusy(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      refresh();
      tick((v) => v + 1);
    }, 2000);
    return () => clearInterval(t);
  }, [refresh]);
  const logged = !!state?.user;
  useEffect(() => {
    if (!logged) return;
    loadLessons();
    loadDevices();
  }, [logged, loadLessons, loadDevices]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(t);
  }, [message]);

  if (!state)
    return (
      <div className="boot">
        <Brand />
        <p>
          {offline
            ? "O EduStream Transmissor não está em execução neste computador."
            : "Abrindo o transmissor…"}
        </p>
      </div>
    );
  if (!state.user) return <Login state={state} onLogin={refresh} />;

  const active = state.phase === "connecting" || state.phase === "live";
  const current = state.lesson;
  const roomUrl = current ? `${state.server}/#/aula/${current.id}` : null;

  async function run(fn, success) {
    setBusy(true);
    try {
      await fn();
      if (success) setMessage({ type: "success", text: success });
    } catch (e) {
      setMessage({ type: "error", text: e.message });
    } finally {
      setBusy(false);
      await refresh();
      loadLessons();
    }
  }
  const start = () =>
    run(
      () => localPost("/start", { lesson_id: lessonId, source, video, audio }),
      "Captura iniciada. Enviando o fluxo multimídia ao servidor…",
    );
  const stop = () => run(() => localPost("/stop"), "Aula encerrada.");
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    await run(async () => {
      const lesson = await localPost(
        "/lessons",
        Object.fromEntries(new FormData(form)),
      );
      setLessonId(lesson.id);
      setCreating(false);
    }, "Aula criada. Ela já aparece para os alunos.");
  }

  return (
    <div className="tx-app">
      <header className="tx-header">
        <div className="tx-title">
          <Brand />
          <span className="tx-tag">Transmissor</span>
        </div>
        <div className="tx-session">
          <span className="system-status">
            <i />
            {state.server}
          </span>
          <strong>{state.user.name}</strong>
          <button
            className="icon-button"
            aria-label="Sair do transmissor"
            title="Sair"
            disabled={active || busy}
            onClick={() =>
              run(async () => {
                await localPost("/logout");
              })
            }
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>
      <main className="tx-main">
        {!state.gstreamer && (
          <div className="error" role="alert">
            GStreamer não encontrado neste computador. Instale-o ou configure
            GSTREAMER_BIN em transmissor/.env.
          </div>
        )}
        <Flow phase={state.phase} source={active ? state.source : source} />

        {active || state.phase === "error" ? (
          <section
            className={"tx-live " + state.phase}
            aria-live="polite"
            aria-label="Estado da transmissão"
          >
            <div className="tx-live-head">
              <span className="tx-phase">
                {state.phase === "live" ? (
                  <Radio size={18} />
                ) : state.phase === "error" ? (
                  <X size={18} />
                ) : (
                  <RefreshCw size={18} className="spin" />
                )}
                {phases[state.phase]}
              </span>
              {current && <Badge status={current.status} />}
            </div>
            {current && (
              <>
                <h1>{current.title}</h1>
                <p className="tx-sub">{current.subject}</p>
                <div className="tx-stats">
                  <div>
                    <span>Tempo no ar</span>
                    <strong>
                      {state.phase === "live"
                        ? elapsed(current.started_at)
                        : "--:--"}
                    </strong>
                  </div>
                  <div>
                    <span>Alunos assistindo</span>
                    <strong>{current.viewers ?? 0}</strong>
                  </div>
                  <div>
                    <span>Vídeo</span>
                    <strong className="small">{state.video}</strong>
                  </div>
                  <div>
                    <span>Áudio</span>
                    <strong className="small">{state.audio}</strong>
                  </div>
                </div>
              </>
            )}
            {state.error && (
              <div className="error" role="alert">
                {state.error}
              </div>
            )}
            <div className="tx-actions">
              {roomUrl && (
                <a
                  className="button secondary"
                  href={roomUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={16} /> Abrir sala no EduStream
                </a>
              )}
              {state.phase === "error" && (
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => {
                    if (current) setLessonId(current.id);
                    return run(
                      () =>
                        localPost("/start", {
                          lesson_id: current?.id || lessonId,
                          source: state.source || source,
                          video,
                          audio,
                        }),
                      "Nova tentativa iniciada.",
                    );
                  }}
                >
                  <RefreshCw size={16} /> Tentar novamente
                </button>
              )}
              <button className="button danger" disabled={busy} onClick={stop}>
                <Square size={15} /> {busy ? "Aguarde…" : "Encerrar aula"}
              </button>
            </div>
          </section>
        ) : (
          <div className="tx-grid">
            <section className="tx-panel">
              <div className="tx-panel-title">
                <span>1</span>
                <div>
                  <strong>Escolha a aula</strong>
                  <p>Salas criadas por você que ainda não foram encerradas.</p>
                </div>
              </div>
              {lessons.length ? (
                <label>
                  Aula
                  <select
                    aria-label="Aula"
                    value={lessonId}
                    onChange={(e) => setLessonId(e.target.value)}
                  >
                    {lessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title} — {l.subject}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="tx-empty">Você ainda não tem aulas abertas.</p>
              )}
              {creating ? (
                <form className="tx-create" onSubmit={create}>
                  <label>
                    Título da aula
                    <input
                      name="title"
                      required
                      minLength={3}
                      maxLength={120}
                    />
                  </label>
                  <label>
                    Disciplina
                    <input
                      name="subject"
                      required
                      minLength={2}
                      maxLength={60}
                    />
                  </label>
                  <div className="tx-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setCreating(false)}
                    >
                      Cancelar
                    </button>
                    <button className="button primary" disabled={busy}>
                      Criar aula
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  className="text-button"
                  onClick={() => setCreating(true)}
                >
                  <Plus size={15} /> Nova aula
                </button>
              )}
            </section>
            <section className="tx-panel">
              <div className="tx-panel-title">
                <span>2</span>
                <div>
                  <strong>Captura de áudio e vídeo</strong>
                  <p>Dispositivos deste computador usados pela pipeline.</p>
                </div>
              </div>
              <div
                className="tx-sources"
                role="radiogroup"
                aria-label="Fonte da transmissão"
              >
                <label className={source === "camera" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="source"
                    value="camera"
                    checked={source === "camera"}
                    onChange={() => setSource("camera")}
                  />
                  <Camera size={18} /> Webcam e microfone
                </label>
                <label className={source === "test" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="source"
                    value="test"
                    checked={source === "test"}
                    onChange={() => setSource("test")}
                  />
                  <MonitorPlay size={18} /> Sinal de teste
                </label>
              </div>
              {source === "camera" ? (
                <>
                  <label>
                    <span className="tx-label">
                      <Camera size={14} /> Webcam
                    </span>
                    <select
                      aria-label="Webcam"
                      value={video}
                      onChange={(e) => setVideo(e.target.value)}
                    >
                      <option value="default">Webcam padrão do sistema</option>
                      {devices.video.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="tx-label">
                      <Mic size={14} /> Microfone
                    </span>
                    <select
                      aria-label="Microfone"
                      value={audio}
                      onChange={(e) => setAudio(e.target.value)}
                    >
                      <option value="default">
                        Microfone padrão do sistema
                      </option>
                      {devices.audio.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="text-button"
                    disabled={devicesBusy}
                    onClick={() => loadDevices(true)}
                  >
                    <RefreshCw size={14} />
                    {devicesBusy
                      ? "Procurando dispositivos…"
                      : "Atualizar dispositivos"}
                  </button>
                </>
              ) : (
                <p className="tx-empty">
                  Imagem em movimento e tom de áudio gerados pelo GStreamer,
                  para demonstrar o fluxo sem câmera.
                </p>
              )}
            </section>
            <section className="tx-panel tx-go">
              <div className="tx-panel-title">
                <span>3</span>
                <div>
                  <strong>Inicie a aula</strong>
                  <p>
                    A pipeline codifica H.264 + AAC e envia o fluxo multimídia
                    por SRT ao servidor, que o distribui aos alunos.
                  </p>
                </div>
              </div>
              <button
                className="button primary wide"
                disabled={busy || !lessonId || !state.gstreamer}
                onClick={start}
              >
                {busy ? "Preparando a captura…" : "Iniciar aula"}
                <Radio size={18} />
              </button>
            </section>
          </div>
        )}
      </main>
      {message && (
        <div className={"toast " + message.type} role="status">
          {message.type === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <X size={19} />
          )}
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} aria-label="Fechar aviso">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
