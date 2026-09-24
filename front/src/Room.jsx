import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  MessageCircle,
  Radio,
  Send,
  Settings2,
  Square,
  Users,
} from "lucide-react";
import { api, post } from "./api";
import { Badge, initials, date } from "./shared";
import { Suspense, lazy } from "react";
const PlayerComponent = lazy(() => import("./Player"));
function Player(props) {
  return (
    <Suspense
      fallback={
        <div className="player">
          <div className="player-idle">Preparando o player…</div>
        </div>
      }
    >
      <PlayerComponent {...props} />
    </Suspense>
  );
}
export default function Room({ id, user, onBack, notify }) {
  const [lesson, setLesson] = useState(null),
    [messages, setMessages] = useState([]),
    [text, setText] = useState(""),
    [source, setSource] = useState("test"),
    [busy, setBusy] = useState(false),
    [sending, setSending] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [l, m] = await Promise.all([
          api("/lessons/" + id),
          api(`/lessons/${id}/messages`),
        ]);
        if (mounted) {
          setLesson(l);
          setMessages(m);
          setError("");
        }
      } catch (e) {
        if (mounted) setError(e.message);
      }
    }
    load();
    const t = setInterval(load, 4000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, [id]);
  useEffect(() => {
    if (lesson?.status !== "live") return;
    const beat = () => post(`/lessons/${id}/heartbeat`).catch(() => {});
    beat();
    const t = setInterval(beat, 15000);
    return () => clearInterval(t);
  }, [id, lesson?.status]);
  async function action(action) {
    setBusy(true);
    try {
      setLesson(await post(`/lessons/${id}/${action}`, { source }));
      notify(
        action === "start"
          ? "Sua aula está ao vivo!"
          : "Transmissão encerrada.",
      );
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  }
  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await post(`/lessons/${id}/messages`, { body: text.trim() });
      setText("");
      setMessages(await api(`/lessons/${id}/messages`));
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setSending(false);
    }
  }
  if (!lesson)
    return (
      <div className="loading">
        <button className="text-button" onClick={onBack}>
          <ArrowLeft size={16} /> Voltar
        </button>
        {error || "Preparando sua sala…"}
      </div>
    );
  const owner = lesson.teacher_id === user.id;
  return (
    <>
      <div className="room-breadcrumb">
        <button onClick={onBack}>
          <ArrowLeft size={16} /> Todas as aulas
        </button>
        <ChevronRight size={14} />
        <span>{lesson.subject}</span>
      </div>
      <div className="room-heading">
        <div>
          <div className="inline">
            <Badge status={lesson.status} />
            <span className="muted">Sala #{lesson.id.padStart(3, "0")}</span>
          </div>
          <h1>{lesson.title}</h1>
          <p>com {lesson.teacher_name}</p>
        </div>
        <button
          className="button secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              notify("Copie o endereço desta página na barra do navegador.");
            }
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
          {copied ? "Link copiado" : "Compartilhar aula"}
        </button>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="room-grid">
        <section>
          <Player lesson={lesson} muted />
          {owner && lesson.status !== "ended" && (
            <div className="studio">
              <div className="studio-label">
                <Settings2 size={20} />
                <div>
                  <strong>Seu estúdio</strong>
                  <span>
                    {busy
                      ? "Preparando captura, aguarde até 20 segundos…"
                      : "Controle a transmissão desta aula"}
                  </span>
                </div>
              </div>
              <div className="studio-controls">
                <select
                  aria-label="Fonte da transmissão"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  disabled={busy || lesson.status === "live"}
                >
                  <option value="test">Vídeo e áudio de teste</option>
                  <option value="camera">Câmera + microfone do servidor</option>
                </select>
                <button
                  className={
                    "button " +
                    (lesson.status === "live" ? "danger" : "primary")
                  }
                  disabled={busy}
                  onClick={() =>
                    action(lesson.status === "live" ? "stop" : "start")
                  }
                >
                  {lesson.status === "live" ? (
                    <Square size={15} />
                  ) : (
                    <Radio size={17} />
                  )}{" "}
                  {busy
                    ? "Aguarde…"
                    : lesson.status === "live"
                      ? "Encerrar aula"
                      : "Iniciar transmissão"}
                </button>
              </div>
              <p className="studio-note">
                {source === "test"
                  ? "Modo de demonstração: imagem em movimento e tom de áudio gerados pelo GStreamer."
                  : "Usa a câmera e o microfone padrão do computador onde o backend está rodando."}
              </p>
            </div>
          )}
          <div className="lesson-about">
            <span className="overline">SOBRE ESTA AULA</span>
            <p>
              {lesson.description ||
                "Um encontro ao vivo para compartilhar conhecimento e tirar dúvidas."}
            </p>
            <div className="about-meta">
              <span>
                <BookOpen size={16} />
                {lesson.subject}
              </span>
              <span>
                <Users size={16} />
                {lesson.viewers} aluno(s) presente(s)
              </span>
              <span>
                <Clock3 size={16} />
                Criada em {date(lesson.created_at)}
              </span>
            </div>
            {lesson.error && <p className="error">{lesson.error}</p>}
          </div>
        </section>
        <aside className="chat">
          <header>
            <div>
              <MessageCircle size={18} />
              <strong>Conversa da aula</strong>
            </div>
            <span className="chat-count">{messages.length}</span>
          </header>
          <div className="chat-notice">
            <span>✦</span> Aprender também é trocar. Participe!
          </div>
          <div className="messages" aria-live="polite">
            {messages.length === 0 ? (
              <div className="chat-empty">
                <MessageCircle size={30} />
                <strong>Comece uma boa conversa.</strong>
                <p>
                  Envie sua dúvida ou dê um oi para a turma quando a aula
                  começar.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <article key={m.id}>
                  <div className="message-avatar">{initials(m.name)}</div>
                  <div>
                    <div className="message-name">
                      {m.name}
                      {m.role === "teacher" && <span>PROF.</span>}
                      <time>
                        {new Date(m.created_at).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                    <p>{m.body}</p>
                  </div>
                </article>
              ))
            )}
          </div>
          <form className="chat-input" onSubmit={send}>
            <input
              aria-label="Mensagem"
              placeholder={
                lesson.status === "live"
                  ? "Sua mensagem para a turma…"
                  : "Aguarde a transmissão…"
              }
              maxLength={1000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={lesson.status !== "live" || sending}
            />
            <button
              aria-label="Enviar mensagem"
              disabled={!text.trim() || lesson.status !== "live" || sending}
            >
              <Send size={18} />
            </button>
          </form>
          <footer>Seja gentil. Toda pergunta tem seu valor.</footer>
        </aside>
      </div>
    </>
  );
}
