import { usuarioPublicoSelect } from "./ticket-include";
import type { Rol } from "./model";

// Detalle de incidencia por tandas: comentarios e histórico pueden
// crecer mucho, así que el detalle inicial trae solo la primera tanda
// (10) junto al total real, y las siguientes se piden conforme se
// hace scroll (cargarTandaDetalle). Los eventos de llamada son
// internos de soporte: al cliente ni se le envían ni se le cuentan.

export const LIMITE_DETALLE_DEFECTO = 10;
export const LIMITE_DETALLE_MAX = 50;

export const limiteDetalle = (v: string | null | undefined) => {
  const n = Number.parseInt(String(v ?? ""), 10);
  if (!Number.isFinite(n)) return LIMITE_DETALLE_DEFECTO;
  return Math.min(LIMITE_DETALLE_MAX, Math.max(1, n));
};

export const esEventoInterno = (tipo: string) => tipo === "LLAMADA";

/** Defensa en cliente: quita eventos internos si el rol es cliente. */
export function eventosVisibles<T extends { tipo: string }>(eventos: T[], rol: Rol): T[] {
  return rol === "cliente" ? eventos.filter((e) => !esEventoInterno(e.tipo)) : eventos;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function cargarDetalle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  id: string,
  rol: Rol,
  limites: { comentarios?: number; historico?: number } = {},
) {
  const limiteComentarios = limites.comentarios ?? LIMITE_DETALLE_DEFECTO;
  const limiteHistorico = limites.historico ?? LIMITE_DETALLE_DEFECTO;
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      creator: usuarioPublicoSelect,
      assignee: usuarioPublicoSelect,
      category: true,
      comments: {
        include: { author: usuarioPublicoSelect },
        orderBy: { createdAt: "desc" },
        take: limiteComentarios,
      },
      activities: {
        // El evento «registró una llamada» es interno: fuera para cliente.
        ...(rol === "cliente" ? { where: { type: { not: "LLAMADA" } } } : {}),
        include: { author: usuarioPublicoSelect },
        orderBy: { createdAt: "desc" },
        take: limiteHistorico,
      },
      shipments: {
        include: { author: usuarioPublicoSelect },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
      // El total también va filtrado por rol: si contara la llamada
      // interna, el cliente vería «1 de 2 eventos» y un botón de
      // «Mostrar más» que no despliega nada.
      _count: {
        select: {
          comments: true,
          activities: rol === "cliente"
            ? { where: { type: { not: "LLAMADA" } } }
            : true,
        },
      },
    },
  });
  if (!ticket) return null;
  // De la BD vienen los últimos N en descendente; la pantalla los
  // muestra en orden cronológico.
  ticket.comments = [...ticket.comments].reverse();
  ticket.activities = [...ticket.activities].reverse();
  ticket.shipments = [...ticket.shipments].reverse();
  return ticket;
}

/**
 * Una tanda más de comentarios o historial (página 2, 3… de 10 en 10)
 * para la carga progresiva al hacer scroll en popup/detalle. Devuelve
 * solo esa tanda en orden cronológico y el total visible para el rol
 * (al cliente no se le cuentan los eventos de llamada).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function cargarTandaDetalle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  id: string,
  rol: Rol,
  tipo: "comentarios" | "historial",
  pagina: number,
  tamano = LIMITE_DETALLE_DEFECTO,
) {
  const page = Math.max(1, Math.trunc(pagina) || 1);
  const take = limiteDetalle(String(tamano));
  const skip = (page - 1) * take;
  if (tipo === "comentarios") {
    const [total, items] = await Promise.all([
      prisma.comment.count({ where: { ticketId: id } }),
      prisma.comment.findMany({
        where: { ticketId: id },
        include: { author: usuarioPublicoSelect },
        orderBy: { createdAt: "desc" },
        skip, take,
      }),
    ]);
    return { items: [...items].reverse(), total, page, pageSize: take };
  }
  const where = {
    ticketId: id,
    ...(rol === "cliente" ? { type: { not: "LLAMADA" } } : {}),
  };
  const [total, items] = await Promise.all([
    prisma.activity.count({ where }),
    prisma.activity.findMany({
      where,
      include: { author: usuarioPublicoSelect },
      orderBy: { createdAt: "desc" },
      skip, take,
    }),
  ]);
  return { items: [...items].reverse(), total, page, pageSize: take };
}
