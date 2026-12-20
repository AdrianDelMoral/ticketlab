import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { cargarDetalle } from "@/lib/ticket-detalle";
import { rolDesdeApi } from "@/lib/roles";
import { estadoTrasReapertura, etiquetaMotivo, validarReapertura } from "@/lib/resolucion";
import { notificar } from "@/lib/notificar";
import { textoReapertura } from "@/lib/notifications";

// Reabrir una incidencia resuelta/cerrada incorrectamente, indicando el
// motivo obligatorio. Puede hacerlo el cliente dueño o personal de
// soporte (agente, coordinador, admin). Vuelve a «En curso» si tiene
// asignado y a «Abierta» si no. Queda en el histórico y se avisa al
// asignado, a coordinadores/admin y al cliente si no fue quien reabrió.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarReapertura(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { id } = await params;
  const prisma = await getPrisma();
  const existe = await prisma.ticket.findUnique({
    where: { id },
    select: { id: true, number: true, title: true, status: true, creatorId: true, assigneeId: true },
  });
  if (!existe) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  if (rol === "cliente" && existe.creatorId !== session.user.id)
    return NextResponse.json({ error: "Solo puedes reabrir tus propias incidencias." }, { status: 403 });
  if (existe.status !== "RESUELTA")
    return NextResponse.json({ error: "Solo se puede reabrir una incidencia resuelta." }, { status: 400 });
  const actor = session.user.name ?? "Alguien";
  const motivo = etiquetaMotivo(v.datos.motivo);
  const descripcion = `${actor} reabrió la incidencia: ${motivo}${v.datos.detalle ? `. ${v.datos.detalle}` : ""}`;
  await prisma.ticket.update({
    where: { id },
    data: {
      status: estadoTrasReapertura(existe.assigneeId),
      resolvedAt: null,
      reopenCount: { increment: 1 },
      activities: { create: { type: "REAPERTURA", description: descripcion, authorId: session.user.id! } },
    },
  });
  const ticket = await cargarDetalle(prisma, id, rol);
  const responsables = await prisma.user.findMany({
    where: { role: { in: ["COORDINADOR", "ADMIN"] } }, select: { id: true },
  });
  await notificar(
    prisma,
    [existe.assigneeId, existe.creatorId, ...responsables.map((u: { id: string }) => u.id)],
    session.user.id!, "REAPERTURA", textoReapertura(actor, existe.number, motivo), id,
  );
  return NextResponse.json(ticket);
}
