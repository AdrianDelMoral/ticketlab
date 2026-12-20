import { usuarioPublicoSelect } from "./ticket-include";
import type { Rol } from "./model";

// Detalle de incidencia con límites: comentarios e histórico pueden
// crecer mucho, así que se cargan los últimos N (50 por defecto, la UI
// pide más con «Mostrar más») junto al total real. Los eventos de
// llamada son internos de soporte: al cliente ni se le envían.

export const LIMITE_DETALLE_DEFECTO = 50;
export const LIMITE_DETALLE_MAX = 500;

export const limiteDetalle = (v: string | null | undefined) => {
  const n = Number.parseInt(String(v ?? ""), 10);
  if (!Number.isFinite(n)) return LIMITE_DETALLE_DEFECTO;
  return Math.min(LIMITE_DETALLE_MAX, Math.max(LIMITE_DETALLE_DEFECTO, n));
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
        orderBy: { createdAt: "asc" },
        take: 100,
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
  return ticket;
}
