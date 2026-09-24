import { useState } from "react";
import { ArrowRight, Video, X } from "lucide-react";
import { api, post } from "./api";

export default function CreateLesson({ onClose, onCreated }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      onCreated(
        await post(
          "/lessons",
          Object.fromEntries(new FormData(e.currentTarget)),
        ),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-title"
        className="modal"
      >
        <button
          className="icon-button close"
          onClick={onClose}
          disabled={busy}
          aria-label="Fechar"
        >
          <X />
        </button>
        <span className="modal-icon">
          <Video />
        </span>
        <h2 id="new-title">Uma nova aula começa aqui.</h2>
        <p>Prepare sua sala. Você decide quando entrar ao vivo.</p>
        <form onSubmit={submit}>
          <label>
            Título da aula
            <input
              autoFocus
              name="title"
              placeholder="Ex.: Introdução aos sistemas multimídia"
              required
              minLength={3}
              maxLength={120}
            />
          </label>
          <label>
            Disciplina
            <input
              name="subject"
              placeholder="Ex.: Sistemas Multimídia"
              required
              minLength={2}
              maxLength={60}
            />
          </label>
          <label>
            Sobre a aula <small>opcional</small>
            <textarea
              name="description"
              rows={3}
              maxLength={2000}
              placeholder="O que vamos aprender juntos?"
            />
          </label>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="modal-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
              disabled={busy}
            >
              Cancelar
            </button>
            <button className="button primary" disabled={busy}>
              {busy ? "Criando…" : "Criar sala de aula"}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
