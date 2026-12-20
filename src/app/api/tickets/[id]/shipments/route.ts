import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { ticketInclude } from "@/lib/ticket-include";
import { rolDesdeApi } from "@/lib/roles";
import { etiquetaEstadoEnvio, etiquetaTipoEnvio, validarNuevoEnvio } from "@/lib/resolucion";
import { notificar } from "@/lib/notificar";
import { textoEnvio } from "@/lib/notifications";

// Registrar un envío de equipo (router, mando, decodificador, SIM...)
// en una incidencia. Solo personal de soporte; el cliente lo ve en el
// detalle de sus incidencias pero no crea envíos.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  if (rol === "cliente")
    return NextResponse.json({ error: "Solo agente, coordinador o admin pueden registrar envíos." }, { status: 403 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarNuevoEnvio(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { id } = await params;
  const prisma = await getPrisma();
  const existe = await prisma.ticket.findUnique({
    where: { id }, select: { id: true, number: true, creatorId: true },
  });
  if (!existe) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  const actor = session.user.name ?? "Alguien";
  const equipo = etiquetaTipoEnvio(v.datos.type).toLowerCase();
  const estado = etiquetaEstadoEnvio(v.datos.status);
  const ahora = new Date();
  await prisma.shipment.create({
    data: {
      type: v.datos.type, status: v.datos.status, tracking: v.datos.tracking,
      note: v.datos.note, ticketId: id, authorId: session.user.id!,
      shippedAt: ["ENVIADO", "EN_REPARTO", "ENTREGADO"].includes(v.datos.status) ? ahora : null,
      deliveredAt: v.datos.status === "ENTREGADO" ? ahora : null,
    },
  });
  await prisma.activity.create({
    data: {
      type: "ENVIO", ticketId: id, authorId: session.user.id!,
      description: `${actor} registró un envío de ${equipo} (${estado})${v.datos.tracking ? ` · seguimiento ${v.datos.tracking}` : ""}`,
    },
  });
  if (["ENVIADO", "ENTREGADO"].includes(v.datos.status))
    await notificar(prisma, [existe.creatorId], session.user.id!, "ENVIO",
      textoEnvio(actor, existe.number, equipo, estado), id);
  const ticket = await prisma.ticket.findUnique({ where: { id }, include: ticketInclude });
  return NextResponse.json(ticket, { status: 201 });
}
