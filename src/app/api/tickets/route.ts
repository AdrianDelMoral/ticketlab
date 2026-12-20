import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { validarNuevoTicket, validarPatchTicket } from "@/lib/api-tickets";
import { ticketInclude } from "@/lib/ticket-include";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";


const sinBd = () => NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
const rolDe = (session: { user?: unknown } | null) =>
  rolDesdeApi((session?.user as { role?: string } | undefined)?.role);

export async function GET() {
  if (!hasDatabase) return NextResponse.json({ source: "local", tickets: [] });
  const prisma = await getPrisma();
  const tickets = await prisma.ticket.findMany({
    include: ticketInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ source: "postgresql", tickets });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return sinBd();
  const v = validarNuevoTicket(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const category = await prisma.category.upsert({
    where: { name: v.datos.category }, update: {}, create: { name: v.datos.category },
  });
  const ticket = await prisma.ticket.create({
    data: {
      title: v.datos.title, description: v.datos.description,
      priority: v.datos.priority, creatorId: session.user.id!, categoryId: category.id,
    },
    include: ticketInclude,
  });
  return NextResponse.json(ticket, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const rol = rolDe(session);
  if (!puedeCambiarEstado(rol))
    return NextResponse.json({ error: "Solo agente, coordinador o admin pueden cambiar estado o prioridad." }, { status: 403 });
  if (!hasDatabase) return sinBd();
  const v = validarPatchTicket(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const existe = await prisma.ticket.findUnique({ where: { id: v.datos.id }, select: { id: true } });
  if (!existe) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  if (v.datos.assigneeId !== undefined && !puedeReasignar(rol) && v.datos.assigneeId !== session.user.id)
    return NextResponse.json({ error: "Solo coordinador o admin pueden reasignar a otra persona." }, { status: 403 });
  if (v.datos.assigneeId) {
    const asignado = await prisma.user.findUnique({ where: { id: v.datos.assigneeId }, select: { id: true } });
    if (!asignado) return NextResponse.json({ error: "La persona asignada no existe." }, { status: 400 });
  }
  const { id, ...cambios } = v.datos;
  const ticket = await prisma.ticket.update({ where: { id }, data: cambios, include: ticketInclude });
  return NextResponse.json(ticket);
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return sinBd();
  const { id } = await req.json().catch(() => ({}));
  if (!id || typeof id !== "string") return NextResponse.json({ error: "Falta el id de la incidencia." }, { status: 400 });
  const prisma = await getPrisma();
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { creatorId: true } });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  if (!puedeBorrar(rolDe(session), ticket.creatorId === session.user.id))
    return NextResponse.json({ error: "Solo el creador, un coordinador o un admin pueden borrar la incidencia." }, { status: 403 });
  await prisma.ticket.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
