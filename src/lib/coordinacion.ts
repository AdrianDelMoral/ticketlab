import type { Rol, Ticket } from "./model";
import { fueraDeSla } from "./ticket-utils";
import { tiempoMedioResolucionMs, tiempoResolucionMs } from "./resolucion";

// Panel de coordinación: cómo van los agentes. Solo lo ven
// coordinador y admin (ver puedeVerCoordinacion en roles.ts y la
// API /api/coordinacion, que devuelve 403 a agente y cliente).
//
// Qué cuenta como «gestión realizada» de una persona:
// - comentarios que ha escrito (registros de comentario),
// - cambios de estado y de prioridad que ha hecho,
// - asignaciones/desasignaciones que ha hecho,
// - reaperturas que ha realizado,
// - envíos que ha gestionado: registrar un envío o cambiar su
//   estado (eventos ENVIO del histórico).
// La actividad COMENTARIO del histórico no se suma aparte para no
// contar dos veces el mismo comentario. Crear una incidencia no
// cuenta como gestión de soporte. Las llamadas registradas se cuentan
// aparte por agente (llamadas, resueltas en llamada, rellamadas
// pendientes y duración media), sin sumarlas a «gestiones».

export interface PersonaEquipo {
  id: string;
  nombre: string;
  usuario?: string | null;
  rol: Rol;
}

export interface AgenteCoordinacion extends PersonaEquipo {
  asignadas: number;
  abiertas: number;
  enCurso: number;
  /** Carga actual: abiertas + en curso asignadas. */
  activas: number;
  resueltas: number;
  fueraSla: number;
  /** Reaperturas acumuladas en sus incidencias asignadas. */
  reaperturas: number;
  tiempoMedioMs: number | null;
  comentarios: number;
  cambiosEstado: number;
  cambiosPrioridad: number;
  asignaciones: number;
  reaperturasRealizadas: number;
  enviosGestionados: number;
  /** Llamadas registradas por esta persona (tipificación/resultado). */
  llamadas: number;
  llamadasResueltas: number;
  rellamadasPendientes: number;
  duracionMediaLlamadaMin: number | null;
  /** Suma de todas las gestiones definidas arriba. */
  gestiones: number;
  /** Última gestión/comentario/envío suyo (ISO) o null. */
  ultimaActividad: string | null;
}

export interface TotalesEquipo {
  agentes: number;
  incidencias: number;
  asignadas: number;
  sinAsignar: number;
  activas: number;
  resueltas: number;
  fueraSla: number;
  reaperturas: number;
  gestiones: number;
  comentarios: number;
  enviosGestionados: number;
  llamadas: number;
  llamadasResueltas: number;
  rellamadasPendientes: number;
  tiempoMedioMs: number | null;
  ultimaActividad: string | null;
}

const TIPOS_GESTION: Record<string, keyof Pick<AgenteCoordinacion,
  "cambiosEstado" | "cambiosPrioridad" | "asignaciones" | "reaperturasRealizadas" | "enviosGestionados">> = {
  ESTADO: "cambiosEstado",
  PRIORIDAD: "cambiosPrioridad",
  ASIGNACION: "asignaciones",
  REAPERTURA: "reaperturasRealizadas",
  ENVIO: "enviosGestionados",
};

export interface LlamadaCoordinacion {
  agenteId: string;
  resultado: string;
  duracionMin: number;
  fecha: string;
  rellamadaEn?: string | null;
}

export function metricasCoordinacion(
  tickets: Ticket[],
  personas: PersonaEquipo[],
  ahora: Date = new Date(),
  llamadas: LlamadaCoordinacion[] = [],
): { agentes: AgenteCoordinacion[]; totales: TotalesEquipo } {
  const mapa = new Map<string, AgenteCoordinacion & { tiempos: number[]; duracionesLlamada: number[] }>();
  for (const p of personas) {
    mapa.set(p.id, {
      ...p, asignadas: 0, abiertas: 0, enCurso: 0, activas: 0, resueltas: 0,
      fueraSla: 0, reaperturas: 0, tiempoMedioMs: null, comentarios: 0,
      cambiosEstado: 0, cambiosPrioridad: 0, asignaciones: 0,
      reaperturasRealizadas: 0, enviosGestionados: 0, llamadas: 0,
      llamadasResueltas: 0, rellamadasPendientes: 0,
      duracionMediaLlamadaMin: null, gestiones: 0,
      ultimaActividad: null, tiempos: [], duracionesLlamada: [],
    });
  }
  const tocar = (id: string | null | undefined, fecha: string) => {
    if (!id) return;
    const a = mapa.get(id);
    if (a && fecha && (!a.ultimaActividad || fecha > a.ultimaActividad))
      a.ultimaActividad = fecha;
  };

  for (const t of tickets) {
    const asignado = t.asignadoId ? mapa.get(t.asignadoId) : undefined;
    if (asignado) {
      asignado.asignadas += 1;
      asignado.reaperturas += t.reaperturas ?? 0;
      if (t.estado === "Abierta") asignado.abiertas += 1;
      if (t.estado === "En curso") asignado.enCurso += 1;
      if (t.estado === "Resuelta") {
        asignado.resueltas += 1;
        const ms = tiempoResolucionMs(t);
        if (ms !== null) asignado.tiempos.push(ms);
      }
      if (fueraDeSla(t, ahora)) asignado.fueraSla += 1;
    }
    for (const c of t.comentarios ?? []) {
      const autor = c.autorId ? mapa.get(c.autorId) : undefined;
      if (autor) autor.comentarios += 1;
      tocar(c.autorId, c.fecha);
    }
    for (const act of t.actividades ?? []) {
      const campo = TIPOS_GESTION[act.tipo];
      const autor = act.autorId ? mapa.get(act.autorId) : undefined;
      if (autor && campo) autor[campo] += 1;
      if (campo) tocar(act.autorId, act.fecha);
    }
    for (const e of t.envios ?? []) tocar(e.autorId, e.fecha);
  }

  for (const l of llamadas) {
    const autor = mapa.get(l.agenteId);
    if (!autor) continue;
    autor.llamadas += 1;
    if (l.resultado === "RESUELTA_EN_LLAMADA") autor.llamadasResueltas += 1;
    if (
      l.resultado === "RELLAMADA_PROGRAMADA" && l.rellamadaEn &&
      new Date(l.rellamadaEn).getTime() >= ahora.getTime()
    ) autor.rellamadasPendientes += 1;
    autor.duracionesLlamada.push(l.duracionMin);
    tocar(l.agenteId, l.fecha);
  }

  const agentes = [...mapa.values()].map(({ tiempos, duracionesLlamada, ...a }) => ({
    ...a,
    duracionMediaLlamadaMin: duracionesLlamada.length
      ? Math.round(
          (duracionesLlamada.reduce((x, y) => x + y, 0) / duracionesLlamada.length) * 10,
        ) / 10
      : null,
    activas: a.abiertas + a.enCurso,
    tiempoMedioMs: tiempos.length
      ? tiempos.reduce((x, y) => x + y, 0) / tiempos.length
      : null,
    gestiones: a.comentarios + a.cambiosEstado + a.cambiosPrioridad +
      a.asignaciones + a.reaperturasRealizadas + a.enviosGestionados,
  }));

  const suma = (f: (a: AgenteCoordinacion) => number) =>
    agentes.reduce((x, a) => x + f(a), 0);
  const totales: TotalesEquipo = {
    agentes: agentes.length,
    incidencias: tickets.length,
    asignadas: suma((a) => a.asignadas),
    sinAsignar: tickets.filter((t) => !t.asignadoId && t.estado !== "Resuelta").length,
    activas: suma((a) => a.activas),
    resueltas: suma((a) => a.resueltas),
    fueraSla: tickets.filter((t) => fueraDeSla(t, ahora)).length,
    reaperturas: suma((a) => a.reaperturas),
    gestiones: suma((a) => a.gestiones),
    comentarios: suma((a) => a.comentarios),
    enviosGestionados: suma((a) => a.enviosGestionados),
    llamadas: suma((a) => a.llamadas),
    llamadasResueltas: suma((a) => a.llamadasResueltas),
    rellamadasPendientes: suma((a) => a.rellamadasPendientes),
    tiempoMedioMs: tiempoMedioResolucionMs(tickets),
    ultimaActividad: agentes.reduce<string | null>(
      (max, a) => (a.ultimaActividad && (!max || a.ultimaActividad > max) ? a.ultimaActividad : max),
      null,
    ),
  };
  return { agentes: ordenarAgentes(agentes, "gestiones"), totales };
}

export type CriterioOrden = "gestiones" | "carga" | "fueraSla" | "resueltas" | "tiempoMedio";

export const CRITERIOS_ORDEN: { id: CriterioOrden; etiqueta: string }[] = [
  { id: "gestiones", etiqueta: "Más gestiones realizadas" },
  { id: "carga", etiqueta: "Mayor carga activa" },
  { id: "fueraSla", etiqueta: "Más fuera de SLA" },
  { id: "resueltas", etiqueta: "Más resueltas" },
  { id: "tiempoMedio", etiqueta: "Menor tiempo medio" },
];

// Ordena sin mutar; desempata por gestiones y nombre para que el
// orden sea estable. En tiempo medio, quien no tiene resueltas va
// al final.
export function ordenarAgentes(
  agentes: AgenteCoordinacion[],
  criterio: CriterioOrden = "gestiones",
): AgenteCoordinacion[] {
  const clave: Record<CriterioOrden, (a: AgenteCoordinacion) => number> = {
    gestiones: (a) => -a.gestiones,
    carga: (a) => -a.activas,
    fueraSla: (a) => -a.fueraSla,
    resueltas: (a) => -a.resueltas,
    tiempoMedio: (a) => a.tiempoMedioMs ?? Number.POSITIVE_INFINITY,
  };
  return [...agentes].sort((a, b) =>
    clave[criterio](a) - clave[criterio](b) ||
    b.gestiones - a.gestiones ||
    a.nombre.localeCompare(b.nombre),
  );
}

// --- Escalabilidad del panel: búsqueda, filtros y paginación ---
// Con decenas o cientos de agentes no se pintan todas las tarjetas:
// la API agrega por agente, filtra/ordena/pagina en servidor y los
// totales siguen siendo globales.
export const UMBRAL_CARGA_ALTA = 10;

export const FILTROS_AGENTES = [
  { id: "todos", etiqueta: "Todos los agentes" },
  { id: "fuera-sla", etiqueta: "Con fuera de SLA" },
  { id: "carga-alta", etiqueta: `Carga alta (${UMBRAL_CARGA_ALTA}+ activas)` },
  { id: "rellamadas", etiqueta: "Con rellamadas pendientes" },
] as const;
export type FiltroAgentes = (typeof FILTROS_AGENTES)[number]["id"];

export function filtrarAgentes(
  agentes: AgenteCoordinacion[],
  busqueda: string,
  filtro: string,
): AgenteCoordinacion[] {
  const q = busqueda.trim().toLowerCase();
  return agentes.filter((a) => {
    if (filtro === "fuera-sla" && a.fueraSla === 0) return false;
    if (filtro === "carga-alta" && a.activas < UMBRAL_CARGA_ALTA) return false;
    if (filtro === "rellamadas" && a.rellamadasPendientes === 0) return false;
    if (!q) return true;
    return [a.nombre, a.usuario ?? "", a.rol].join(" ").toLowerCase().includes(q);
  });
}
