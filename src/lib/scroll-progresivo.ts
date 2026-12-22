// Carga progresiva al hacer scroll: los listados piden tandas al
// servidor conforme la persona se acerca al final, en vez de traer
// todo de golpe. Estas funciones puras deciden acumulación, fin de
// lista y respuestas obsoletas; la UI (ListadosUI) pone el
// IntersectionObserver y el botón «Cargar más» de reserva.

/** Tanda pequeña para comentarios/historial/llamadas del detalle. */
export const TANDA_DETALLE = 10;

/**
 * Añade una tanda nueva sin duplicados por id y conservando el orden
 * ya visible (la posición de scroll no salta). Si el servidor repite
 * una fila por un cambio concurrente, se queda la primera copia.
 */
export function acumularSinDuplicados<T>(
  previos: T[],
  nuevos: T[],
  idDe: (item: T) => string,
): T[] {
  const vistos = new Set(previos.map(idDe));
  const salida = [...previos];
  for (const item of nuevos) {
    const id = idDe(item);
    if (vistos.has(id)) continue;
    vistos.add(id);
    salida.push(item);
  }
  return salida;
}

/** ¿Quedan elementos por cargar según el total del servidor? */
export const hayMasPorCargar = (cargados: number, total: number) =>
  total > 0 && cargados < total;

/**
 * Siguiente página a pedir, o null si ya está todo cargado. La página
 * se deriva de la última tanda recibida, no de cuántos hay en pantalla
 * (tras borrar una fila, cargados puede ser menor que página*tamaño).
 */
export function siguientePagina(
  paginaCargada: number,
  cargados: number,
  total: number,
): number | null {
  if (!hayMasPorCargar(cargados, total)) return null;
  return Math.max(1, Math.trunc(paginaCargada) || 1) + 1;
}

/**
 * Guarda anti-obsoletos: cada cambio de filtros/búsqueda incrementa la
 * secuencia; una respuesta solo se aplica si su secuencia sigue siendo
 * la vigente. Así una tanda lenta de los filtros anteriores nunca pisa
 * el listado nuevo.
 */
export const esRespuestaVigente = (secuenciaPeticion: number, secuenciaActual: number) =>
  secuenciaPeticion === secuenciaActual;

/**
 * Fusiona tandas de detalle (comentarios, historial) sin duplicados y
 * en orden cronológico ascendente, para mostrarlas como línea de
 * tiempo aunque las tandas lleguen de más reciente a más antigua.
 */
export function fusionarCronologico<T>(
  previos: T[],
  nuevos: T[],
  idDe: (item: T) => string,
  fechaDe: (item: T) => string,
): T[] {
  return acumularSinDuplicados(previos, nuevos, idDe).sort((a, b) =>
    fechaDe(a).localeCompare(fechaDe(b)),
  );
}
