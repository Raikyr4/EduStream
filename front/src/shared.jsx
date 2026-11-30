export const statusLabel = {
  ready: "Programada",
  starting: "Conectando",
  live: "Ao vivo",
  ended: "Encerrada",
  failed: "Interrompida",
};

export const statusStyle = {
  ready: "bg-blue-50 text-blue-800",
  starting: "bg-amber-50 text-amber-800",
  live: "bg-rose-50 text-rose-800",
  ended: "bg-slate-100 text-slate-700",
  failed: "bg-amber-50 text-amber-800",
};

export function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function date(value) {
  return value
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "";
}
