import type { Activity, Envio, Ticket } from "./model";

// --- Reapertura de un ticket cerrado incorrectamente ---
// Motivo obligatorio: por qué se cerró mal o por qué no quedó bien
// resuelto, con texto libre además del motivo elegido.
export const MOTIVOS_REAPERTURA = [
  { id: "SIGUE_FALLANDO", etiqueta: "Sigue fallando" },
  { id: "SIN_CONFIRMAR", etiqueta: "Se cerró sin confirmar con el cliente" },
  { id: "SOLUCION_INCOMPLETA", etiqueta: "Solución incompleta" },
  { id: "ERROR_DIAGNOSTICO", etiqueta: "Error de diagnóstico" },
  { id: "OTRO", etiqueta: "Otro motivo" },
] as const;
export type MotivoReapertura = (typeof MOTIVOS_REAPERTURA)[number]["id"];
export const etiquetaMotivo = (id: string) =>
  MOTIVOS_REAPERTURA.find((m) => m.id === id)?.etiqueta ?? id;

export type ResultadoReapertura =
  | { ok: true; datos: { motivo: MotivoReapertura; detalle: string } }
  | { ok: false; error: string };

export function validarReapertura(b: Record<string, unknown>): ResultadoReapertura {
  const motivo = typeof b.motivo === "string" ? b.motivo.trim().toUpperCase() : "";
  const detalle = typeof b.detalle === "string" ? b.detalle.trim() : "";
  if (!MOTIVOS_REAPERTURA.some((m) => m.id === motivo))
    return { ok: false, error: "Elige el motivo de la reapertura: por qué se cerró incorrectamente o no quedó bien resuelta." };
  if (detalle.length > 500) return { ok: false, error: "El detalle de la reapertura supera 500 caracteres." };
  if (motivo === "OTRO" && !detalle)
    return { ok: false, error: "Si el motivo es «Otro», explica en el detalle por qué se reabre." };
  return { ok: true, datos: { motivo: motivo as MotivoReapertura, detalle } };
}

// Al reabrir vuelve a «En curso» si ya tiene asignado (hay quien la
// retome) y a «Abierta» si nadie la tiene asignada.
export const estadoTrasReapertura = (asignadoId: string | null | undefined) =>
  asignadoId ? "EN_CURSO" : "ABIERTA";

// --- Tiempo de resolución ---
// Tiempo activo hasta resolverse: desde la creación hasta la primera
// resolución, más los tramos entre cada reapertura y su siguiente
// resolución. El tiempo que pasa resuelta antes de reabrirse no cuenta.
// Se deriva del histórico (eventos ESTADO a Resuelta y REAPERTURA) y,
// si no hay histórico, de creadaEn/resueltaEn.
export function tiempoResolucionMs(t: Ticket): number | null {
  if (t.estado !== "Resuelta" || !t.creadaEn) return null;
  const creada = new Date(t.creadaEn).getTime();
  if (Number.isNaN(creada)) return null;
  const eventos = [...(t.actividades ?? [])]
    .filter((a) => a.tipo === "REAPERTURA" || (a.tipo === "ESTADO" && /Resuelta/.test(a.descripcion)))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!eventos.length) {
    if (!t.resueltaEn) return null;
    const fin = new Date(t.resueltaEn).getTime();
    return Number.isNaN(fin) || fin < creada ? null : fin - creada;
  }
  let total = 0;
  let inicioTramo = creada;
  let resuelta = false;
  for (const e of eventos) {
    const cuando = new Date(e.fecha).getTime();
    if (Number.isNaN(cuando)) continue;
    if (e.tipo === "ESTADO" && !resuelta) { total += Math.max(0, cuando - inicioTramo); resuelta = true; }
    if (e.tipo === "REAPERTURA" && resuelta) { inicioTramo = cuando; resuelta = false; }
  }
  if (!resuelta) {
    // Histórico incompleto: cerrar el tramo con resueltaEn si existe.
    if (!t.resueltaEn) return total > 0 ? total : null;
    const fin = new Date(t.resueltaEn).getTime();
    if (!Number.isNaN(fin)) total += Math.max(0, fin - inicioTramo);
  }
  return total;
}

export function formatearDuracion(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "—";
  const minutos = Math.round(ms / 60000);
  if (minutos < 60) return `${Math.max(1, minutos)} min`;
  const horas = minutos / 60;
  if (horas < 48) {
    const h = Math.floor(horas);
    const m = minutos - h * 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const dias = Math.floor(horas / 24);
  const h = Math.round(horas - dias * 24);
  return h ? `${dias} d ${h} h` : `${dias} d`;
}

export function tiempoMedioResolucionMs(tickets: Ticket[]): number | null {
  const tiempos = tickets.map(tiempoResolucionMs).filter((x): x is number => x !== null);
  if (!tiempos.length) return null;
  return tiempos.reduce((a, b) => a + b, 0) / tiempos.length;
}

// --- Envíos de equipos ---
export const TIPOS_ENVIO = [
  { id: "ROUTER", etiqueta: "Router" },
  { id: "MANDO", etiqueta: "Mando" },
  { id: "DECODIFICADOR", etiqueta: "Decodificador" },
  { id: "SIM", etiqueta: "SIM" },
  { id: "OTRO", etiqueta: "Otro equipo" },
] as const;
export const ESTADOS_ENVIO = [
  { id: "PREPARANDO", etiqueta: "Preparando" },
  { id: "ENVIADO", etiqueta: "Enviado" },
  { id: "EN_REPARTO", etiqueta: "En reparto" },
  { id: "ENTREGADO", etiqueta: "Entregado" },
  { id: "DEVUELTO", etiqueta: "Devuelto" },
] as const;
export type TipoEnvio = (typeof TIPOS_ENVIO)[number]["id"];
export type EstadoEnvio = (typeof ESTADOS_ENVIO)[number]["id"];
export const etiquetaTipoEnvio = (id: string) => TIPOS_ENVIO.find((t) => t.id === id)?.etiqueta ?? id;
export const etiquetaEstadoEnvio = (id: string) => ESTADOS_ENVIO.find((e) => e.id === id)?.etiqueta ?? id;

// En curso = todavía no entregado ni devuelto.
export const envioEnCurso = (e: Envio) => !["ENTREGADO", "DEVUELTO"].includes(e.estado);
export const tieneEnvioEnCurso = (t: Ticket) => (t.envios ?? []).some(envioEnCurso);

export type ResultadoEnvio =
  | { ok: true; datos: { type: TipoEnvio; status: EstadoEnvio; tracking: string | null; note: string | null } }
  | { ok: false; error: string };

export function validarNuevoEnvio(b: Record<string, unknown>): ResultadoEnvio {
  const type = typeof b.type === "string" ? b.type.trim().toUpperCase() : "";
  const status = typeof b.status === "string" && b.status.trim() ? b.status.trim().toUpperCase() : "PREPARANDO";
  const tracking = typeof b.tracking === "string" ? b.tracking.trim() : "";
  const note = typeof b.note === "string" ? b.note.trim() : "";
  if (!TIPOS_ENVIO.some((t) => t.id === type))
    return { ok: false, error: "Elige el tipo de envío: router, mando, decodificador, SIM u otro equipo." };
  if (!ESTADOS_ENVIO.some((e) => e.id === status)) return { ok: false, error: "Estado de envío no válido." };
  if (tracking.length > 80) return { ok: false, error: "La referencia de seguimiento supera 80 caracteres." };
  if (note.length > 500) return { ok: false, error: "La nota del envío supera 500 caracteres." };
  return { ok: true, datos: { type: type as TipoEnvio, status: status as EstadoEnvio, tracking: tracking || null, note: note || null } };
}

export function validarPatchEnvio(b: Record<string, unknown>):
  | { ok: true; datos: { status?: EstadoEnvio; tracking?: string | null; note?: string | null } }
  | { ok: false; error: string } {
  const datos: { status?: EstadoEnvio; tracking?: string | null; note?: string | null } = {};
  if (b.status !== undefined) {
    const status = typeof b.status === "string" ? b.status.trim().toUpperCase() : "";
    if (!ESTADOS_ENVIO.some((e) => e.id === status)) return { ok: false, error: "Estado de envío no válido." };
    datos.status = status as EstadoEnvio;
  }
  if (b.tracking !== undefined) {
    if (b.tracking !== null && typeof b.tracking !== "string") return { ok: false, error: "Referencia de seguimiento no válida." };
    const tracking = typeof b.tracking === "string" ? b.tracking.trim() : "";
    if (tracking.length > 80) return { ok: false, error: "La referencia de seguimiento supera 80 caracteres." };
    datos.tracking = tracking || null;
  }
  if (b.note !== undefined) {
    if (b.note !== null && typeof b.note !== "string") return { ok: false, error: "Nota de envío no válida." };
    const note = typeof b.note === "string" ? b.note.trim() : "";
    if (note.length > 500) return { ok: false, error: "La nota del envío supera 500 caracteres." };
    datos.note = note || null;
  }
  if (!Object.keys(datos).length) return { ok: false, error: "Nada que actualizar en el envío." };
  return { ok: true, datos };
}
