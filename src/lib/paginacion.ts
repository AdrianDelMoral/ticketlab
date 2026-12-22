// Paginación compartida por los listados que pueden crecer
// (incidencias, agentes, llamadas, notificaciones y usuarios).
// La API pagina en servidor y devuelve siempre esta meta; la UI solo
// pinta la página recibida, nunca miles de filas de golpe.

export const TAMANOS_PAGINA = [5, 10, 25, 50] as const;
export type TamanoPagina = (typeof TAMANOS_PAGINA)[number];
export const TAMANO_PAGINA_DEFECTO: TamanoPagina = 25;

export interface Paginacion {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** Primer elemento visible (1-based); 0 si no hay resultados. */
  desde: number;
  /** Último elemento visible; 0 si no hay resultados. */
  hasta: number;
  tieneAnterior: boolean;
  tieneSiguiente: boolean;
}

const entero = (v: string | number | null | undefined, defecto: number) => {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? Math.trunc(n) : defecto;
};

/** Lee page/pageSize de la query con límites seguros (5/10/25/50).
 * El 5 permite probar la carga progresiva con los datos demo. */
export function leerPaginacion(
  params: URLSearchParams,
  defecto: TamanoPagina = TAMANO_PAGINA_DEFECTO,
): { page: number; pageSize: TamanoPagina; skip: number; take: number } {
  const page = Math.max(1, entero(params.get("page"), 1));
  const pedido = entero(params.get("pageSize"), defecto);
  const pageSize = (TAMANOS_PAGINA.includes(pedido as TamanoPagina)
    ? pedido
    : defecto) as TamanoPagina;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

/**
 * Meta final una vez conocido el total. Si se pide una página fuera de
 * rango (p. ej. tras borrar la última fila), se sirve la última página
 * válida en vez de una lista vacía engañosa.
 */
export function metaPaginacion(page: number, pageSize: number, total: number): Paginacion {
  const totalSeguro = Math.max(0, Math.trunc(total) || 0);
  const totalPages = Math.max(1, Math.ceil(totalSeguro / pageSize));
  const pagina = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  const desde = totalSeguro === 0 ? 0 : (pagina - 1) * pageSize + 1;
  const hasta = totalSeguro === 0 ? 0 : Math.min(totalSeguro, pagina * pageSize);
  return {
    page: pagina,
    pageSize,
    total: totalSeguro,
    totalPages,
    desde,
    hasta,
    tieneAnterior: pagina > 1,
    tieneSiguiente: pagina < totalPages,
  };
}

/** Pagina un array ya agregado (agentes de coordinación). */
export function paginar<T>(items: T[], page: number, pageSize: number): { items: T[]; pagination: Paginacion } {
  const pagination = metaPaginacion(page, pageSize, items.length);
  const inicio = (pagination.page - 1) * pageSize;
  return { items: items.slice(inicio, inicio + pageSize), pagination };
}

// El sustantivo se pasa en singular («agente», «avería»): el total
// manda en la concordancia, «de 1 agente» frente a «de 3 agentes».
export const textoMostrando = (p: Paginacion, sustantivo = "resultado", sustantivoPlural?: string) =>
  p.total === 0
    ? `Sin ${sustantivoPlural ?? `${sustantivo}s`}`
    : `Mostrando ${p.desde}–${p.hasta} de ${plural(p.total, sustantivo, sustantivoPlural)}`;

/**
 * Texto de carga progresiva: cuántos hay ya en pantalla de cuántos
 * existen en servidor («Mostrando 10 de 80 averías»).
 */
export const textoCargados = (cargados: number, total: number, sustantivo = "resultado", sustantivoPlural?: string) =>
  total === 0
    ? `Sin ${sustantivoPlural ?? `${sustantivo}s`}`
    : `Mostrando ${Math.min(cargados, total)} de ${plural(total, sustantivo, sustantivoPlural)}`;

// Concordancia en español para conteos: «1 llamada resuelta»,
// «0 llamadas resueltas», «2 agentes». Evita el «1 llamadas» que se
// veía en coordinación.
export function plural(n: number, singular: string, pluralForma?: string): string {
  if (n === 1) return `${n} ${singular}`;
  return `${n} ${pluralForma ?? `${singular}s`}`;
}

// Número de incidencia único en toda la app: el `number` de la base de
// datos (el mismo en dashboard, detalle, llamadas y notificaciones),
// nunca la posición en la lista visible.
export const numeroIncidencia = (numero: number | null | undefined) =>
  numero === null || numero === undefined ? "—" : `#${numero}`;

// Vista recordada por pantalla (tabla compacta para volumen por
// defecto; tarjetas si la persona lo prefiere).
export type VistaListado = "tabla" | "tarjetas";
export const vistaValida = (v: string | null | undefined, defecto: VistaListado = "tabla"): VistaListado =>
  v === "tabla" || v === "tarjetas" ? v : defecto;
