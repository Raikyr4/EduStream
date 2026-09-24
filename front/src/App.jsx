import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Video,
  X,
} from "lucide-react";
import { api, post } from "./api";
import { Brand, initials } from "./shared";
import AuthScreen from "./AuthScreen";
import CreateLesson from "./CreateLesson";
import Room from "./Room";
import Dashboard from "./Dashboard";
export default function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [lessons, setLessons] = useState([]),
    [health, setHealth] = useState(null),
    [tab, setTab] = useState("all"),
    [modal, setModal] = useState(false),
    [room, setRoom] = useState(
      () => location.hash.match(/^#\/aula\/(\d+)$/)?.[1] || null,
    ),
    [toast, setToast] = useState(null),
    [connectionError, setConnectionError] = useState("");
  const notify = (message, type = "success") => setToast({ message, type });
  useEffect(() => {
    api("/auth/me")
      .then(setUser)
      .catch((e) => {
        if (e.status !== 401) setConnectionError(e.message);
      })
      .finally(() => setLoading(false));
    const fn = () =>
      setRoom(location.hash.match(/^#\/aula\/(\d+)$/)?.[1] || null);
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    if (!user) return;
    let mounted = true;
    const load = () =>
      Promise.all([api("/lessons"), api("/health")])
        .then(([l, h]) => {
          if (mounted) {
            setLessons(l);
            setHealth(h);
            setConnectionError("");
          }
        })
        .catch((e) => {
          if (mounted) {
            if (e.status === 401) setUser(null);
            else
              setConnectionError(
                "Sem conexão com o servidor. Tentando reconectar…",
              );
          }
        });
    load();
    const t = setInterval(load, 5000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, [user]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);
  const open = (id) => {
    location.hash = "/aula/" + id;
  };
  const back = () => {
    location.hash = "";
  };
  if (loading)
    return (
      <div className="boot">
        <Brand />
        <p>Preparando seu espaço…</p>
      </div>
    );
  if (!user)
    return (
      <>
        <AuthScreen onAuth={setUser} />
        {connectionError && (
          <div className="toast error" role="alert">
            {connectionError}
          </div>
        )}
      </>
    );
  return (
    <div className="app">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">SEU ESPAÇO</div>
        <nav>
          {[
            ["all", LayoutGrid, "Visão geral"],
            ...(user.role === "teacher"
              ? [["mine", Video, "Minhas aulas"]]
              : []),
            ["history", Clock3, "Histórico"],
          ].map(([key, Icon, label]) => (
            <button
              key={key}
              className={tab === key && !room ? "active" : ""}
              onClick={() => {
                back();
                setTab(key);
              }}
            >
              <Icon size={19} />
              {label}
              {key === "all" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-tip">
            <span>✦</span>
            <strong>
              Ensinar conecta.
              <br />
              Aprender transforma.
            </strong>
            <p>O próximo encontro pode fazer a diferença.</p>
          </div>
          <div className="profile">
            <div className="avatar">{initials(user.name)}</div>
            <div>
              <strong>{user.name}</strong>
              <span>{user.role === "teacher" ? "Professor" : "Aluno"}</span>
            </div>
            <button
              aria-label="Sair da conta"
              title="Sair da conta"
              onClick={async () => {
                try {
                  await post("/auth/logout");
                  setUser(null);
                  back();
                } catch (e) {
                  notify(e.message, "error");
                }
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <span className="topbar-icon">
              <GraduationCap size={19} />
            </span>
            <span>Seu campus, conectado.</span>
          </div>
          <div>
            <span className={"system-status " + (!health ? "offline" : "")}>
              <i />
              {health ? "Sistema conectado" : "Conectando…"}
            </span>
            <span className="header-divider" />
            <span className="profile-mode">
              {user.role === "teacher"
                ? "Espaço do professor"
                : "Espaço do aluno"}
            </span>
            <div className="avatar-small">{initials(user.name)}</div>
          </div>
        </header>
        <main>
          {connectionError && (
            <div className="error" role="alert">
              {connectionError}
            </div>
          )}
          {health && !health.streaming.available && (
            <div className="error">
              O GStreamer precisa ser configurado para iniciar transmissões.
              Consulte o README.
            </div>
          )}
          {room ? (
            <Room
              key={room}
              id={room}
              user={user}
              onBack={back}
              notify={notify}
            />
          ) : (
            <Dashboard
              user={user}
              lessons={lessons}
              tab={tab}
              onOpen={open}
              onCreate={() => setModal(true)}
            />
          )}
        </main>
      </div>
      {modal && (
        <CreateLesson
          onClose={() => setModal(false)}
          onCreated={(l) => {
            setModal(false);
            setLessons((v) => [l, ...v]);
            open(l.id);
            notify("Sala criada. A próxima aula é sua!");
          }}
        />
      )}
      {toast && (
        <div className={"toast " + toast.type} role="status">
          {toast.type === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <X size={19} />
          )}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} aria-label="Fechar aviso">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
