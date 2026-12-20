import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { ticketInclude } from "@/lib/ticket-include";
import { rolDesdeApi } from "@/lib/roles";
import { etiquetaEstadoEnvio, etiquetaTipoEnvio, validarPatchEnvio } from "@/lib/resolucion";
import { notificar } from "@/lib/notificar";
import { textoEnvio } from "@/lib/notifications";

// Actualizar un envío (estado, seguimiento, nota). Solo personal de
// soporte. El cambio queda en el histórico y se avisa al cliente al
// enviarse o entregarse.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  if (rol === "cliente")
    return NextResponse.json({ error: "Solo agente, coordinador o admin pueden actualizar envíos." }, { status: 403 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarPatchEnvio(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { id } = await params;
  const prisma = await getPrisma();
  const envio = await prisma.shipment.findUnique({
    where: { id },
    select: {
      id: true, type: true, status: true, ticketId: true, shippedAt: true, deliveredAt: true,
      ticket: { select: { number: true, creatorId: true } },
    },
  });
  if (!envio) return NextResponse.json({ error: "Envío no encontrado." }, { status: 404 });
  const ahora = new Date();
  const nuevoEstado = v.datos.status ?? envio.status;
  await prisma.shipment.update({
    where: { id },
    data: {
      ...v.datos,
      shippedAt: envio.shippedAt ?? (["ENVIADO", "EN_REPARTO", "ENTREGADO"].includes(nuevoEstado) ? ahora : null),
      deliveredAt: nuevoEstado === "ENTREGADO" ? (envio.deliveredAt ?? ahora) : envio.deliveredAt,
    },
  });
  const actor = session.user.name ?? "Alguien";
  const equipo = etiquetaTipoEnvio(envio.type).toLowerCase();
  const estado = etiquetaEstadoEnvio(nuevoEstado);
  if (v.datos.status && v.datos.status !== envio.status) {
    await prisma.activity.create({
      data: {
        type: "ENVIO", ticketId: envio.ticketId, authorId: session.user.id!,
        description: `${actor} marcó el envío de ${equipo} como ${estado}`,
      },
    });
    if (["ENVIADO", "ENTREGADO"].includes(v.datos.status))
      await notificar(prisma, [envio.ticket.creatorId], session.user.id!, "ENVIO",
        textoEnvio(actor, envio.ticket.number, equipo, estado), envio.ticketId);
  }
  const ticket = await prisma.ticket.findUnique({ where: { id: envio.ticketId }, include: ticketInclude });
  return NextResponse.json(ticket);
}
