import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Radio,
  Video,
} from "lucide-react";
import { api, post } from "./api";
import { Brand } from "./shared";
export default function AuthScreen({ onAuth }) {
  const [register, setRegister] = useState(false),
    [role, setRole] = useState("teacher"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      onAuth(
        await post("/auth/" + (register ? "register" : "login"), {
          ...data,
          role,
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div className="story-content">
          <span className="eyebrow">
            <i /> CONHECIMENTO EM TEMPO REAL
          </span>
          <h1>
            Boas ideias
            <br />
            merecem uma
            <br />
            <em>plateia.</em>
          </h1>
          <p>
            Um espaço para ensinar, trocar e aprender.
            <br />
            Conecte sua próxima aula a novas possibilidades.
          </p>
          <div className="story-visual">
            <div className="signal">
              <Radio size={46} />
            </div>
            <div>
              <span>A distância muda.</span>
              <strong>A conexão fica.</strong>
            </div>
            <span className="mini-bars">▂ ▄ ▆ ▃ ▇ ▅ ▂</span>
          </div>
        </div>
        <footer>Feito para aproximar quem ensina de quem aprende.</footer>
      </section>
      <section className="auth-form">
        <div className="auth-top">
          ENSINO SEM DISTÂNCIA <GraduationCap size={20} />
        </div>
        <div className="auth-card">
          <span className="overline">SEU PRÓXIMO PASSO COMEÇA AQUI</span>
          <h2>{register ? "Vamos nos conhecer." : "Bom ter você aqui."}</h2>
          <p>
            {register
              ? "Crie sua conta e faça parte da próxima aula."
              : "Entre na sua conta para continuar aprendendo."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <>
                <div className="role-select">
                  <button
                    type="button"
                    className={role === "teacher" ? "selected" : ""}
                    onClick={() => setRole("teacher")}
                  >
                    <Video size={18} /> Sou professor
                  </button>
                  <button
                    type="button"
                    className={role === "student" ? "selected" : ""}
                    onClick={() => setRole("student")}
                  >
                    <BookOpen size={18} /> Sou aluno
                  </button>
                </div>
                <label>
                  Seu nome
                  <input
                    name="name"
                    autoComplete="name"
                    placeholder="Como podemos chamar você?"
                    minLength={2}
                    maxLength={80}
                    required
                  />
                </label>
              </>
            )}
            <label>
              E-mail
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                required
                maxLength={200}
              />
            </label>
            <label>
              Senha
              <input
                name="password"
                type="password"
                minLength={8}
                maxLength={72}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder="Pelo menos 8 caracteres"
                required
              />
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            <button className="button primary wide" disabled={busy}>
              {busy
                ? "Só um instante…"
                : register
                  ? "Criar minha conta"
                  : "Entrar na plataforma"}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="auth-switch">
            {register ? "Já faz parte?" : "Sua primeira vez aqui?"}{" "}
            <button
              onClick={() => {
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Entrar na conta" : "Criar uma conta"}
            </button>
          </p>
        </div>
        <footer>
          <CheckCircle2 size={14} /> Sua sala de aula, onde você estiver.
        </footer>
      </section>
    </div>
  );
}
