// Filtros y ordenación de listados grandes, resueltos en servidor.
// Las funciones puras traducen la query a objetos `where`/`orderBy`
// de Prisma (sin importar Prisma: testeables sin base de datos) y
// validan cada valor contra una lista cerrada.

export const ORDENES_INCIDENCIAS = [
  { id: "recientes", etiqueta: "Más recientes" },
  { id: "antiguas", etiqueta: "Más antiguas" },
  { id: "prioridad", etiqueta: "Prioridad alta primero" },
  { id: "sla", etiqueta: "Fuera de SLA primero" },
] as const;
export type OrdenIncidencias = (typeof ORDENES_INCIDENCIAS)[number]["id"];

export const ORDENES_LLAMADAS = [
  { id: "recientes", etiqueta: "Más recientes" },
  { id: "antiguas", etiqueta: "Más antiguas" },
  { id: "duracion", etiqueta: "Mayor duración" },
  { id: "rellamada", etiqueta: "Rellamada más próxima" },
] as const;
export type OrdenLlamadas = (typeof ORDENES_LLAMADAS)[number]["id"];

const ESTADOS = ["ABIERTA", "EN_CURSO", "RESUELTA"];
const PRIORIDADES = ["BAJA", "MEDIA", "ALTA"];
const TIPIFICACIONES = [
  "SIN_CONEXION", "VELOCIDAD_LENTA", "WIFI", "TV_DECODIFICADOR",
  "MOVIL_SIM", "ENVIO_EQUIPO", "ESTADO_INCIDENCIA", "CONSULTA_GENERAL",
];
const RESULTADOS = [
  "RESUELTA_EN_LLAMADA", "INCIDENCIA_CREADA", "ESCALADA_N2",
  "RELLAMADA_PROGRAMADA", "CLIENTE_NO_CONTESTA", "DERIVADA_OTRO_EQUIPO",
];

type Where = Record<string, unknown>;
const texto = (params: URLSearchParams, clave: string) =>
  (params.get(clave) ?? "").trim().slice(0, 120);
const contiene = (valor: string) => ({ contains: valor, mode: "insensitive" });

export interface FiltrosIncidencias {
  q: string;
  estado: string;
  prioridad: string;
  asignado: string;
  categoria: string;
  soloSla: boolean;
  soloEnvio: boolean;
  orden: OrdenIncidencias;
}

export function leerFiltrosIncidencias(params: URLSearchParams): FiltrosIncidencias {
  const estado = texto(params, "estado").toUpperCase();
  const prioridad = texto(params, "prioridad").toUpperCase();
  const orden = texto(params, "orden");
  return {
    q: texto(params, "q"),
    estado: ESTADOS.includes(estado) ? estado : "",
    prioridad: PRIORIDADES.includes(prioridad) ? prioridad : "",
    asignado: texto(params, "asignado"),
    categoria: texto(params, "categoria"),
    soloSla: params.get("sla") === "fuera",
    soloEnvio: params.get("envio") === "curso",
    orden: (ORDENES_INCIDENCIAS.some((o) => o.id === orden) ? orden : "recientes") as OrdenIncidencias,
  };
}

/** Where de incidencias sobre la base por rol (cliente: solo suyas). */
export function whereIncidencias(
  base: Where,
  f: FiltrosIncidencias,
  ahora: Date = new Date(),
): Where {
  const where: Where = { ...base };
  if (f.estado) where.status = f.estado;
  if (f.prioridad) where.priority = f.prioridad;
  if (f.asignado === "sin-asignar") where.assigneeId = null;
  else if (f.asignado && f.asignado !== "todas") where.assigneeId = f.asignado;
  if (f.categoria) where.category = { name: f.categoria };
  if (f.soloSla) {
    // Fuera de SLA: sin resolver y creada hace más de 48 h.
    where.status = f.estado && f.estado !== "RESUELTA" ? f.estado : { not: "RESUELTA" };
    where.createdAt = { lt: new Date(ahora.getTime() - 48 * 3600000) };
  }
  if (f.soloEnvio) {
    where.shipments = { some: { status: { in: ["PREPARANDO", "ENVIADO", "EN_REPARTO"] } } };
  }
  if (f.q) {
    const numero = Number.parseInt(f.q.replace(/^#/, ""), 10);
    where.OR = [
      { title: contiene(f.q) },
      { description: contiene(f.q) },
      { creator: { name: contiene(f.q) } },
      { assignee: { name: contiene(f.q) } },
      { category: { name: contiene(f.q) } },
      ...(Number.isInteger(numero) && numero > 0 ? [{ number: numero }] : []),
    ];
  }
  return where;
}

export function ordenIncidencias(orden: OrdenIncidencias): Record<string, string>[] {
  switch (orden) {
    case "antiguas": return [{ createdAt: "asc" }];
    // El enum Priority se declara BAJA < MEDIA < ALTA: desc pone ALTA primero.
    case "prioridad": return [{ priority: "desc" }, { createdAt: "desc" }];
    // Sin resolver primero (ABIERTA < EN_CURSO < RESUELTA) y, dentro,
    // las más antiguas: son las que antes se salen del SLA.
    case "sla": return [{ status: "asc" }, { createdAt: "asc" }];
    default: return [{ createdAt: "desc" }];
  }
}

export interface FiltrosLlamadas {
  q: string;
  tipificacion: string;
  resultado: string;
  agente: string;
  ticketId: string;
  orden: OrdenLlamadas;
}

export function leerFiltrosLlamadas(params: URLSearchParams): FiltrosLlamadas {
  const tipificacion = texto(params, "tipificacion").toUpperCase();
  const resultado = texto(params, "resultado").toUpperCase();
  const orden = texto(params, "orden");
  return {
    q: texto(params, "q"),
    tipificacion: TIPIFICACIONES.includes(tipificacion) ? tipificacion : "",
    resultado: RESULTADOS.includes(resultado) ? resultado : "",
    agente: texto(params, "agente"),
    ticketId: texto(params, "ticketId"),
    orden: (ORDENES_LLAMADAS.some((o) => o.id === orden) ? orden : "recientes") as OrdenLlamadas,
  };
}

export function whereLlamadas(f: FiltrosLlamadas): Where {
  const where: Where = {};
  if (f.tipificacion) where.category = f.tipificacion;
  if (f.resultado) where.outcome = f.resultado;
  if (f.ticketId) where.ticketId = f.ticketId;
  if (f.agente) {
    where.agent = {
      OR: [{ name: contiene(f.agente) }, { username: contiene(f.agente) }],
    };
  }
  if (f.q) {
    const numero = Number.parseInt(f.q.replace(/^#/, ""), 10);
    where.OR = [
      { customer: contiene(f.q) },
      { summary: contiene(f.q) },
      { nextAction: contiene(f.q) },
      { agent: { name: contiene(f.q) } },
      { ticket: { title: contiene(f.q) } },
      ...(Number.isInteger(numero) && numero > 0 ? [{ ticket: { number: numero } }] : []),
    ];
  }
  return where;
}

export function ordenLlamadas(orden: OrdenLlamadas): Record<string, unknown>[] {
  switch (orden) {
    case "antiguas": return [{ createdAt: "asc" }];
    case "duracion": return [{ durationMin: "desc" }, { createdAt: "desc" }];
    case "rellamada":
      return [{ callbackAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }];
    default: return [{ createdAt: "desc" }];
  }
}
