import type { RegistroLlamada } from "./model";

// Tipificación y registro de llamada de soporte N1: cada llamada que
// atiende o hace el equipo queda registrada con su motivo
// (tipificación), su resultado y la próxima acción, vinculada a una
// incidencia si la hay. Solo personal de soporte (agente, coordinador
// o admin) ve y crea registros; el cliente no accede ni por API.
// Todo genérico/demo: sin datos reales de clientes ni de empresa.

export const DIRECCIONES_LLAMADA = [
  { id: "ENTRANTE", etiqueta: "Entrante" },
  { id: "SALIENTE", etiqueta: "Saliente" },
] as const;
export type DireccionLlamada = (typeof DIRECCIONES_LLAMADA)[number]["id"];

export const TIPIFICACIONES = [
  { id: "SIN_CONEXION", etiqueta: "Sin conexión" },
  { id: "VELOCIDAD_LENTA", etiqueta: "Velocidad lenta" },
  { id: "WIFI", etiqueta: "Wi-Fi" },
  { id: "TV_DECODIFICADOR", etiqueta: "TV / decodificador" },
  { id: "MOVIL_SIM", etiqueta: "Móvil / SIM" },
  { id: "ENVIO_EQUIPO", etiqueta: "Envío de equipo" },
  { id: "ESTADO_INCIDENCIA", etiqueta: "Estado de incidencia" },
  { id: "CONSULTA_GENERAL", etiqueta: "Consulta general" },
] as const;
export type Tipificacion = (typeof TIPIFICACIONES)[number]["id"];

export const RESULTADOS_LLAMADA = [
  { id: "RESUELTA_EN_LLAMADA", etiqueta: "Resuelta en llamada" },
  { id: "INCIDENCIA_CREADA", etiqueta: "Incidencia creada" },
  { id: "ESCALADA_N2", etiqueta: "Escalada a N2" },
  { id: "RELLAMADA_PROGRAMADA", etiqueta: "Rellamada programada" },
  { id: "CLIENTE_NO_CONTESTA", etiqueta: "Cliente no contesta" },
  { id: "DERIVADA_OTRO_EQUIPO", etiqueta: "Derivada a otro equipo" },
] as const;
export type ResultadoLlamada = (typeof RESULTADOS_LLAMADA)[number]["id"];

export const etiquetaDireccion = (id: string) =>
  DIRECCIONES_LLAMADA.find((d) => d.id === id)?.etiqueta ?? id;
export const etiquetaTipificacion = (id: string) =>
  TIPIFICACIONES.find((t) => t.id === id)?.etiqueta ?? id;
export const etiquetaResultado = (id: string) =>
  RESULTADOS_LLAMADA.find((r) => r.id === id)?.etiqueta ?? id;

// --- Mapeo API -> modelo de pantalla (sin passwordHash nunca) ---
export interface LlamadaApi {
  id: string;
  direction: string;
  category: string;
  outcome: string;
  customer?: string | null;
  summary: string;
  nextAction?: string | null;
  durationMin: number;
  callbackAt?: string | null;
  agentId: string;
  agent: { id: string; name: string; username?: string | null; role: string };
  ticketId?: string | null;
  ticket?: { id: string; number: number; title: string } | null;
  createdAt: string;
}

export function llamadaDesdeApi(c: LlamadaApi): RegistroLlamada {
  return {
    id: c.id,
    direccion: c.direction,
    tipificacion: c.category,
    resultado: c.outcome,
    cliente: c.customer ?? "",
    resumen: c.summary,
    proximaAccion: c.nextAction ?? null,
    duracionMin: c.durationMin,
    rellamadaEn: c.callbackAt ?? null,
    agente: c.agent.name,
    agenteId: c.agentId,
    incidenciaId: c.ticketId ?? null,
    incidenciaNumero: c.ticket?.number ?? null,
    incidenciaTitulo: c.ticket?.title ?? null,
    fecha: c.createdAt,
  };
}

// --- Validación compartida cliente/servidor ---
export type ResultadoNuevaLlamada =
  | {
      ok: true;
      datos: {
        direction: DireccionLlamada;
        category: Tipificacion;
        outcome: ResultadoLlamada;
        customer: string | null;
        summary: string;
        nextAction: string | null;
        durationMin: number;
        callbackAt: Date | null;
        ticketId: string | null;
      };
    }
  | { ok: false; error: string };

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function validarNuevaLlamada(
  b: Record<string, unknown>,
  ahora: Date = new Date(),
): ResultadoNuevaLlamada {
  const direction = texto(b.direction).toUpperCase() || "ENTRANTE";
  const category = texto(b.category).toUpperCase();
  const outcome = texto(b.outcome).toUpperCase();
  const customer = texto(b.customer);
  const summary = texto(b.summary);
  const nextAction = texto(b.nextAction);
  const ticketId = texto(b.ticketId) || null;

  if (!DIRECCIONES_LLAMADA.some((d) => d.id === direction))
    return { ok: false, error: "La dirección de la llamada debe ser entrante o saliente." };
  if (!TIPIFICACIONES.some((t) => t.id === category))
    return { ok: false, error: "Elige la tipificación de la llamada (sin conexión, Wi-Fi, TV / decodificador…)." };
  if (!RESULTADOS_LLAMADA.some((r) => r.id === outcome))
    return { ok: false, error: "Elige el resultado de la llamada (resuelta en llamada, escalada a N2, rellamada programada…)." };
  if (customer.length > 80)
    return { ok: false, error: "El cliente o alias supera 80 caracteres." };
  if (!summary || summary.length > 1000)
    return { ok: false, error: "El resumen de la llamada es obligatorio (máx. 1000 caracteres)." };
  if (nextAction.length > 300)
    return { ok: false, error: "La próxima acción supera 300 caracteres." };

  const duracionCruda =
    typeof b.durationMin === "number" ? b.durationMin : Number(texto(b.durationMin));
  if (!Number.isInteger(duracionCruda) || duracionCruda < 1 || duracionCruda > 240)
    return { ok: false, error: "La duración debe ser un número entero de minutos entre 1 y 240." };

  let callbackAt: Date | null = null;
  const rellamadaCruda = texto(b.callbackAt);
  if (rellamadaCruda) {
    const fecha = new Date(rellamadaCruda);
    if (Number.isNaN(fecha.getTime()))
      return { ok: false, error: "La fecha y hora de rellamada no es válida." };
    callbackAt = fecha;
  }
  if (outcome === "RELLAMADA_PROGRAMADA") {
    if (!callbackAt)
      return { ok: false, error: "Si el resultado es «Rellamada programada», indica la fecha y hora de la rellamada." };
    if (callbackAt.getTime() <= ahora.getTime())
      return { ok: false, error: "La rellamada debe programarse en el futuro." };
  } else if (callbackAt && callbackAt.getTime() <= ahora.getTime()) {
    return { ok: false, error: "La fecha de rellamada debe ser futura." };
  }

  return {
    ok: true,
    datos: {
      direction: direction as DireccionLlamada,
      category: category as Tipificacion,
      outcome: outcome as ResultadoLlamada,
      customer: customer || null,
      summary,
      nextAction: nextAction || null,
      durationMin: duracionCruda,
      callbackAt,
      ticketId,
    },
  };
}

// --- Métricas, desglose y filtros de la pantalla /llamadas ---
export interface MetricasLlamadas {
  total: number;
  resueltasEnLlamada: number;
  rellamadasPendientes: number;
  duracionMediaMin: number | null;
}

// Rellamada pendiente: programada y todavía por hacer (fecha futura).
export const esRellamadaPendiente = (l: RegistroLlamada, ahora: Date = new Date()) =>
  l.resultado === "RELLAMADA_PROGRAMADA" &&
  !!l.rellamadaEn &&
  new Date(l.rellamadaEn).getTime() >= ahora.getTime();

export function metricasLlamadas(
  llamadas: RegistroLlamada[],
  ahora: Date = new Date(),
): MetricasLlamadas {
  const total = llamadas.length;
  return {
    total,
    resueltasEnLlamada: llamadas.filter((l) => l.resultado === "RESUELTA_EN_LLAMADA").length,
    rellamadasPendientes: llamadas.filter((l) => esRellamadaPendiente(l, ahora)).length,
    duracionMediaMin: total
      ? Math.round((llamadas.reduce((s, l) => s + l.duracionMin, 0) / total) * 10) / 10
      : null,
  };
}

export interface DesgloseTipificacion {
  id: string;
  etiqueta: string;
  total: number;
  porcentaje: number;
}

// Todas las tipificaciones (también las de cero), de más a menos
// llamadas; desempate por etiqueta para un orden estable. La versión
// desde conteos la usa la API con groupBy, sin cargar todas las
// llamadas para el desglose.
export function desgloseDesdeConteos(
  conteos: Map<string, number>,
  total: number,
): DesgloseTipificacion[] {
  return TIPIFICACIONES.map((t) => {
    const n = conteos.get(t.id) ?? 0;
    return {
      id: t.id,
      etiqueta: t.etiqueta,
      total: n,
      porcentaje: total ? Math.round((n / total) * 100) : 0,
    };
  }).sort((a, b) => b.total - a.total || a.etiqueta.localeCompare(b.etiqueta));
}

export function desglosePorTipificacion(llamadas: RegistroLlamada[]): DesgloseTipificacion[] {
  const conteos = new Map<string, number>();
  for (const l of llamadas) conteos.set(l.tipificacion, (conteos.get(l.tipificacion) ?? 0) + 1);
  return desgloseDesdeConteos(conteos, llamadas.length);
}

export function filtrarLlamadas(
  llamadas: RegistroLlamada[],
  busqueda: string,
  tipificacion: string,
  resultado: string,
): RegistroLlamada[] {
  const q = busqueda.trim().toLowerCase();
  return llamadas.filter((l) => {
    if (tipificacion !== "TODAS" && l.tipificacion !== tipificacion) return false;
    if (resultado !== "TODOS" && l.resultado !== resultado) return false;
    if (!q) return true;
    const textoBuscable = [
      l.cliente, l.resumen, l.proximaAccion ?? "", l.agente,
      etiquetaTipificacion(l.tipificacion), etiquetaResultado(l.resultado),
      l.incidenciaTitulo ?? "",
      l.incidenciaNumero ? `#${l.incidenciaNumero}` : "",
    ].join(" ").toLowerCase();
    return textoBuscable.includes(q);
  });
}
