import { MonitorPlay } from "lucide-react";
const labels = {
  ready: "Pronta para iniciar",
  starting: "Conectando transmissor",
  live: "Ao vivo",
  ended: "Encerrada",
  failed: "Captura interrompida",
};
export const initials = (name) =>
  name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
export const date = (value) =>
  new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-symbol">
        <MonitorPlay size={23} />
      </span>
      EduStream<span className="brand-dot">.</span>
    </div>
  );
}
export function Badge({ status }) {
  return (
    <span className={`badge ${status}`}>
      <i />
      {labels[status]}
    </span>
  );
}
