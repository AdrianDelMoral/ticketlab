import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { validarComentario } from "@/lib/api-tickets";
import { usuarioPublicoSelect } from "@/lib/ticket-include";
import { cargarDetalle } from "@/lib/ticket-detalle";
import { rolDesdeApi } from "@/lib/roles";
import { notificar } from "@/lib/notificar";
import { textoComentario } from "@/lib/notifications";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarComentario(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { id } = await params;
  const prisma = await getPrisma();
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { id: true, number: true, title: true, creatorId: true, assigneeId: true } });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  await prisma.comment.create({
    data: { body: v.datos.body, ticketId: id, authorId: session.user.id! },
    include: { author: usuarioPublicoSelect },
  });
  await prisma.activity.create({
    data: { type: "COMENTARIO", description: `${session.user.name ?? "Alguien"} comentó en la incidencia`, authorId: session.user.id!, ticketId: id },
  });
  await notificar(prisma, [ticket.creatorId, ticket.assigneeId], session.user.id!, "COMENTARIO",
    textoComentario(session.user.name ?? "Alguien", ticket.number, ticket.title), id);
  const actualizado = await cargarDetalle(prisma, id, rolDesdeApi((session.user as { role?: string }).role));
  return NextResponse.json(actualizado, { status: 201 });
}
