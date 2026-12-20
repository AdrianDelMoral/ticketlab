import type { Ticket } from "./model";
import { tieneEnvioEnCurso, tiempoResolucionMs } from "./resolucion";

// SLA de Adrian: 48 horas. Pasarse no prioriza automáticamente; solo
// marca la incidencia como fuera de plazo para revisar qué ocurre.
export const SLA_HORAS = 48;

export function fueraDeSla(t: Ticket, ahora: Date = new Date()): boolean {
  if (t.estado === "Resuelta" || !t.creadaEn) return false;
  const creada = new Date(t.creadaEn).getTime();
  if (Number.isNaN(creada)) return false;
  return ahora.getTime() - creada > SLA_HORAS * 60 * 60 * 1000;
}

export function filtrarTickets(
  tickets: Ticket[],
  texto: string,
  estado: string,
  asignado = "todas",
  soloFueraSla = false,
  ahora: Date = new Date(),
  soloEnvioEnCurso = false,
): Ticket[] {
  const q = texto.trim().toLowerCase();
  return tickets.filter(t =>
    (estado === "Todas" || t.estado === estado) &&
    (!soloFueraSla || fueraDeSla(t, ahora)) &&
    (!soloEnvioEnCurso || tieneEnvioEnCurso(t)) &&
    (asignado === "todas" ||
      (asignado === "sin-asignar" ? !t.asignadoId && t.tecnico === "Sin asignar" : t.asignadoId === asignado)) &&
    (!q || [t.titulo, t.cliente, t.categoria, t.tecnico, String(t.id)].join(" ").toLowerCase().includes(q))
  );
}

export function metricas(tickets: Ticket[], ahora: Date = new Date()) {
  return {
    total: tickets.length,
    abiertas: tickets.filter(t => t.estado === "Abierta").length,
    enCurso: tickets.filter(t => t.estado === "En curso").length,
    resueltas: tickets.filter(t => t.estado === "Resuelta").length,
    altas: tickets.filter(t => t.prioridad === "Alta" && t.estado !== "Resuelta").length,
    fueraSla: tickets.filter(t => fueraDeSla(t, ahora)).length,
  };
}

export function cambiarEstado(t: Ticket, estado: Ticket["estado"], tecnico: string): Ticket {
  return { ...t, estado, tecnico };
}

export interface EstadisticaAgente {
  id: string;
  nombre: string;
  asignadas: number;
  resueltas: number;
  fueraSla: number;
  reaperturas: number;
  tiempoMedioMs: number | null;
}

// Estadísticas por persona asignada para coordinador/admin.
export function estadisticasPorAgente(
  tickets: Ticket[],
  personas: { id: string; nombre: string }[] = [],
  ahora: Date = new Date(),
): EstadisticaAgente[] {
  const mapa = new Map<string, EstadisticaAgente & { tiempos: number[] }>();
  const nueva = (id: string, nombre: string) =>
    ({ id, nombre, asignadas: 0, resueltas: 0, fueraSla: 0, reaperturas: 0, tiempoMedioMs: null, tiempos: [] as number[] });
  for (const p of personas) mapa.set(p.id, nueva(p.id, p.nombre));
  for (const t of tickets) {
    if (!t.asignadoId) continue;
    const e = mapa.get(t.asignadoId) ?? nueva(t.asignadoId, t.tecnico);
    e.asignadas += 1;
    e.reaperturas += t.reaperturas ?? 0;
    if (t.estado === "Resuelta") {
      e.resueltas += 1;
      const ms = tiempoResolucionMs(t);
      if (ms !== null) e.tiempos.push(ms);
    }
    if (fueraDeSla(t, ahora)) e.fueraSla += 1;
    mapa.set(t.asignadoId, e);
  }
  return [...mapa.values()]
    .map(({ tiempos, ...e }) => ({
      ...e,
      tiempoMedioMs: tiempos.length ? tiempos.reduce((a, b) => a + b, 0) / tiempos.length : null,
    }))
    .sort((a, b) => b.asignadas - a.asignadas || a.nombre.localeCompare(b.nombre));
}
