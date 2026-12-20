import { destinatarios } from "./notifications";

// Crea notificaciones para los destinatarios (sin avisar al actor).
// prisma llega como any para no acoplar el tipo generado en local.
export async function notificar(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prisma: any,
  ids: (string | null | undefined)[],
  actorId: string,
  type: string,
  text: string,
  ticketId: string,
) {
  const destino = destinatarios(ids, actorId);
  if (!destino.length) return;
  await prisma.notification.createMany({
    data: destino.map((userId) => ({ userId, type, text, ticketId })),
  });
}
