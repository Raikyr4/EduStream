import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  MonitorPlay,
  Plus,
  Radio,
  Search,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { api } from "./api";
import { Badge, initials, date } from "./shared";
export default function Dashboard({ user, lessons, onOpen, onCreate, tab }) {
  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState("");
  const own = user.role === "teacher";
  let scope = lessons.filter((l) =>
    tab === "mine"
      ? l.teacher_id === user.id
      : tab === "history"
        ? l.status === "ended"
        : true,
  );
  const filtered = scope.filter(
    (l) =>
      (filter === "all" || l.status === filter) &&
      `${l.title} ${l.subject} ${l.teacher_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const live = lessons.filter((l) => l.status === "live");
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="overline">SEU ESPAÇO DE CONEXÃO E CONHECIMENTO</div>
          <h1>
            {tab === "history"
              ? "Cada aula, uma nova descoberta."
              : tab === "mine"
                ? "Suas ideias ganham uma sala."
                : `Olá, ${user.name.split(" ")[0]}. Vamos ${own ? "ensinar" : "aprender"}?`}{" "}
            <span className="wave">✳</span>
          </h1>
          <p>
            {own
              ? "Prepare sua próxima aula e aproxime o conhecimento."
              : "Sua próxima descoberta começa em uma aula ao vivo."}
          </p>
        </div>
        {own && (
          <button className="button primary" onClick={onCreate}>
            <Plus size={18} /> Nova aula
          </button>
        )}
      </div>
      <div className="dashboard-top">
        <section className="hero">
          <span className="eyebrow">
            <i /> O CONHECIMENTO ACONTECE AO VIVO
          </span>
          <h2>
            Uma aula.
            <br />
            Infinitas possibilidades<span>.</span>
          </h2>
          <p>
            {own
              ? "Você compartilha o que sabe. A gente conecta sua turma."
              : "Conecte-se à sua turma. Pergunte, participe e vá além."}
          </p>
          <button
            onClick={
              own
                ? onCreate
                : () =>
                    document
                      .querySelector("#classes")
                      ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            {own ? "Preparar minha próxima aula" : "Explorar as aulas"}
            <ArrowUpRight size={19} />
          </button>
          <div className="hero-orbit">
            <div className="orbit o1" />
            <div className="orbit o2" />
            <div className="orbit o3" />
            <div className="orbit-core">
              <Radio size={46} />
            </div>
            <span className="orbit-chip">
              <i /> Conexões que ensinam
            </span>
            <span className="orbit-spark">✦</span>
          </div>
        </section>
        <section className="overview">
          <div className="overline">
            ACONTECENDO POR AQUI <Zap size={16} />
          </div>
          <div className="stat">
            <div>
              <Radio size={19} />
              <span>Aulas ao vivo</span>
            </div>
            <strong>
              {String(live.length).padStart(2, "0")}
              <span className="stat-dot" />
            </strong>
          </div>
          <div className="stat">
            <div>
              <BookOpen size={19} />
              <span>{own ? "Suas aulas" : "Aulas disponíveis"}</span>
            </div>
            <strong>
              {String(
                own
                  ? lessons.filter((l) => l.teacher_id === user.id).length
                  : lessons.filter(
                      (l) => l.status === "ready" || l.status === "live",
                    ).length,
              ).padStart(2, "0")}
            </strong>
          </div>
          <div className="overview-footer">
            <span className="green-dot" /> Atualizado em tempo real
          </div>
        </section>
      </div>
      <section id="classes" className="classes">
        <div className="classes-title">
          <div>
            <h2>
              {tab === "mine"
                ? "Minhas aulas"
                : tab === "history"
                  ? "Aulas encerradas"
                  : "Explore as aulas"}
              <span>{scope.length}</span>
            </h2>
            <p>
              {tab === "history"
                ? "O histórico dos encontros da plataforma."
                : "Encontre uma sala, conecte-se e faça parte."}
            </p>
          </div>
          <label className="search">
            <Search size={17} />
            <input
              placeholder="Buscar uma aula…"
              aria-label="Buscar uma aula"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div className="filters" role="group" aria-label="Filtrar aulas">
          {[
            ["all", "Todas as aulas"],
            ["live", "Ao vivo agora"],
            ["ready", "Prontas para começar"],
            ["ended", "Encerradas"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={filter === key ? "active" : ""}
              onClick={() => setFilter(key)}
            >
              {key === "live" && <i />}
              {label}
            </button>
          ))}
        </div>
        {filtered.length ? (
          <div className="lesson-grid">
            {filtered.map((l, i) => (
              <button
                className="lesson-card"
                key={l.id}
                onClick={() => onOpen(l.id)}
              >
                <div className={`card-art art-${i % 4}`}>
                  <Badge status={l.status} />
                  <span className="art-lines" />
                  <span className="art-symbol">
                    {i % 3 === 0 ? (
                      <MonitorPlay />
                    ) : i % 3 === 1 ? (
                      <BookOpen />
                    ) : (
                      <GraduationCap />
                    )}
                  </span>
                  <span className="art-subject">{l.subject}</span>
                  <ArrowUpRight className="art-arrow" size={20} />
                </div>
                <div className="card-body">
                  <span className="card-subject">{l.subject}</span>
                  <h3>{l.title}</h3>
                  <p>
                    {l.description ||
                      "Conhecimento compartilhado em tempo real."}
                  </p>
                  <div className="card-footer">
                    <div className="teacher">
                      <span className="avatar-small">
                        {initials(l.teacher_name)}
                      </span>
                      <span>{l.teacher_name}</span>
                    </div>
                    <span className="card-date">
                      {l.status === "live" ? (
                        <>
                          <Users size={14} />
                          {l.viewers}
                        </>
                      ) : (
                        date(l.created_at)
                      )}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">
            <span>
              <Video size={30} />
            </span>
            <h3>
              {search
                ? "Nenhuma aula encontrada."
                : "As próximas conexões começam aqui."}
            </h3>
            <p>
              {search
                ? "Tente outro título, disciplina ou professor."
                : own
                  ? "Crie sua primeira aula e deixe tudo pronto para receber a turma."
                  : "Assim que um professor criar uma aula, ela aparecerá neste espaço."}
            </p>
            {own && !search && (
              <button className="button secondary" onClick={onCreate}>
                <Plus size={16} /> Criar uma aula
              </button>
            )}
          </div>
        )}
      </section>
      <footer className="main-footer">
        <span>
          EduStream <span>·</span> Feito para compartilhar conhecimento.
        </span>
        <span>
          Menos distância. Mais possibilidades. <ArrowUpRight size={14} />
        </span>
      </footer>
    </>
  );
}
