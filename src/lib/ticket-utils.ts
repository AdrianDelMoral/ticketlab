import type { Ticket } from "./model";
import { formatearDuracion, tieneEnvioEnCurso, tiempoResolucionMs } from "./resolucion";

// SLA de Adrian: 48 horas. Pasarse no prioriza automáticamente; solo
// marca la incidencia como fuera de plazo para revisar qué ocurre.
export const SLA_HORAS = 48;
export const SLA_MS = SLA_HORAS * 60 * 60 * 1000;

export function fueraDeSla(t: Ticket, ahora: Date = new Date()): boolean {
  if (t.estado === "Resuelta" || !t.creadaEn) return false;
  const creada = new Date(t.creadaEn).getTime();
  if (Number.isNaN(creada)) return false;
  return ahora.getTime() - creada > SLA_MS;
}


// Edad/exceso en días cuando pasa de 24 h («lleva 3 d 1 h»,
// «se pasó hace 1 d 1 h»); lo que queda se lee mejor en horas
// («quedan 43 h»), así que eso usa formatearDuracion tal cual.
function formatearEdad(ms: number): string {
  if (ms < 24 * 60 * 60 * 1000) return formatearDuracion(ms);
  const horas = Math.round(ms / 3600000);
  const dias = Math.floor(horas / 24);
  const h = horas - dias * 24;
  return h ? `${dias} d ${h} h` : `${dias} d`;
}

export type EstadoSla = "en-sla" | "fuera-sla" | "resuelta-en-sla" | "resuelta-fuera-sla";

export interface InfoSla {
  estado: EstadoSla;
  /** Fecha/hora límite: creación + 48 h (ISO). */
  limite: string;
  /** Tiempo desde la creación hasta ahora (o hasta resolverse). */
  edadMs: number;
  /** Lo que queda para el límite; negativo si ya se pasó. */
  restanteMs: number;
  /** Cuánto se ha pasado del límite (0 si está en plazo). */
  excesoMs: number;
  /** Tiempo activo de resolución si está resuelta; null si no consta. */
  tiempoResolucionMs: number | null;
  /** Progreso del plazo consumido, 0-100 (capado). */
  progreso: number;
  /** Texto completo para el apartado de SLA del detalle. */
  texto: string;
  /** Texto corto para la tarjeta del dashboard. */
  textoCorto: string;
}

// Apartado de SLA con tiempo: cuánto lleva abierta, cuánto queda o
// cuánto se pasó y cuál es el límite. En resueltas se juzga por el
// tiempo activo de resolución (sin contar lo que pasó resuelta antes
// de una reapertura), igual que el tiempo medio de resolución.
export function infoSla(t: Ticket, ahora: Date = new Date()): InfoSla | null {
  if (!t.creadaEn) return null;
  const creada = new Date(t.creadaEn).getTime();
  if (Number.isNaN(creada)) return null;
  const limiteMs = creada + SLA_MS;
  const limite = new Date(limiteMs).toISOString();
  const progresoDe = (ms: number) => Math.min(100, Math.max(0, (ms / SLA_MS) * 100));

  if (t.estado === "Resuelta") {
    const tiempo = tiempoResolucionMs(t);
    if (tiempo === null) {
      return {
        estado: "resuelta-en-sla", limite, edadMs: 0, restanteMs: SLA_MS,
        excesoMs: 0, tiempoResolucionMs: null, progreso: 0,
        texto: "Resuelta · sin fecha de resolución registrada para juzgar el SLA",
        textoCorto: "Resuelta",
      };
    }
    const dentro = tiempo <= SLA_MS;
    const excesoMs = Math.max(0, tiempo - SLA_MS);
    return {
      estado: dentro ? "resuelta-en-sla" : "resuelta-fuera-sla",
      limite, edadMs: tiempo, restanteMs: SLA_MS - tiempo, excesoMs,
      tiempoResolucionMs: tiempo, progreso: progresoDe(tiempo),
      texto: dentro
        ? `Resuelta dentro de SLA · en ${formatearDuracion(tiempo)}`
        : `Resuelta fuera de SLA · tardó ${formatearEdad(tiempo)} · se pasó por ${formatearEdad(excesoMs)}`,
      textoCorto: dentro
        ? `SLA cumplido · ${formatearDuracion(tiempo)}`
        : `Fuera de SLA · +${formatearEdad(excesoMs)}`,
    };
  }

  const edadMs = Math.max(0, ahora.getTime() - creada);
  const restanteMs = SLA_MS - edadMs;
  const excesoMs = Math.max(0, -restanteMs);
  const fuera = edadMs > SLA_MS;
  return {
    estado: fuera ? "fuera-sla" : "en-sla",
    limite, edadMs, restanteMs, excesoMs, tiempoResolucionMs: null,
    progreso: progresoDe(edadMs),
    texto: fuera
      ? `Fuera de SLA · lleva ${formatearEdad(edadMs)} abierta · se pasó hace ${formatearEdad(excesoMs)}`
      : `En SLA · lleva ${formatearEdad(edadMs)} abierta · quedan ${formatearDuracion(restanteMs)}`,
    textoCorto: fuera
      ? `Fuera de SLA · +${formatearEdad(excesoMs)}`
      : `En SLA · quedan ${formatearDuracion(restanteMs)}`,
  };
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
