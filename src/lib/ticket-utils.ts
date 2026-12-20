import type { Ticket } from "./model";
export function filtrarTickets(tickets: Ticket[], texto: string, estado: string): Ticket[] {
  const q = texto.trim().toLowerCase();
  return tickets.filter(t =>
    (estado === "Todas" || t.estado === estado) &&
    (!q || [t.titulo, t.cliente, t.categoria, t.tecnico, String(t.id)].join(" ").toLowerCase().includes(q))
  );
}
export function metricas(tickets: Ticket[]) {
  return {
    total: tickets.length,
    abiertas: tickets.filter(t => t.estado === "Abierta").length,
    enCurso: tickets.filter(t => t.estado === "En curso").length,
    resueltas: tickets.filter(t => t.estado === "Resuelta").length,
    altas: tickets.filter(t => t.prioridad === "Alta" && t.estado !== "Resuelta").length,
  };
}
export function cambiarEstado(t: Ticket, estado: Ticket["estado"], tecnico: string): Ticket {
  return { ...t, estado, tecnico };
}
