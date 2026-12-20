import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { validarNuevoTicket, validarPatchTicket } from "@/lib/api-tickets";
import { ticketInclude } from "@/lib/ticket-include";
import { esRolAsignableApi, puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";
import { estadoDesdeApi, prioridadDesdeApi } from "@/lib/api-tickets";
import { notificar } from "@/lib/notificar";
import { textoAsignacion, textoEstado, textoNueva } from "@/lib/notifications";


const sinBd = () => NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
const rolDe = (session: { user?: unknown } | null) =>
  rolDesdeApi((session?.user as { role?: string } | undefined)?.role);

export async function GET() {
  if (!hasDatabase) return NextResponse.json({ source: "local", tickets: [] });
  const session = await auth();
  const prisma = await getPrisma();
  const tickets = await prisma.ticket.findMany({
    ...(session?.user && rolDe(session) === "cliente"
      ? { where: { creatorId: session.user.id! } }
      : {}),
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
  const creada = await prisma.ticket.create({
    data: {
      title: v.datos.title, description: v.datos.description,
      priority: v.datos.priority, creatorId: session.user.id!, categoryId: category.id,
      activities: { create: { type: "CREADA", description: `${session.user.name ?? "Alguien"} creó la incidencia`, authorId: session.user.id! } },
    },
    include: ticketInclude,
  });
  const responsables = await prisma.user.findMany({
    where: { role: { in: ["COORDINADOR", "ADMIN"] } }, select: { id: true },
  });
  await notificar(prisma, responsables.map((u: { id: string }) => u.id), session.user.id!,
    "NUEVA", textoNueva(session.user.name ?? "Alguien", creada.number, creada.title), creada.id);
  return NextResponse.json(creada, { status: 201 });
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
  const existe = await prisma.ticket.findUnique({ where: { id: v.datos.id }, select: { id: true, number: true, title: true, creatorId: true, status: true, priority: true, assigneeId: true, assignee: { select: { name: true } } } });
  if (!existe) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  // Salir de Resuelta exige reapertura con motivo (endpoint /reopen).
  if (existe.status === "RESUELTA" && v.datos.status && v.datos.status !== "RESUELTA")
    return NextResponse.json({ error: "Para volver a abrir una incidencia resuelta usa «Reabrir» indicando el motivo." }, { status: 400 });
  if (v.datos.assigneeId !== undefined && !puedeReasignar(rol) &&
      (v.datos.assigneeId !== session.user.id || v.datos.status === undefined))
    return NextResponse.json({ error: "Solo coordinador o admin pueden reasignar; un agente solo puede autoasignarse al cambiar el estado." }, { status: 403 });
  let nombreAsignado: string | null = null;
  if (v.datos.assigneeId) {
    const asignado = await prisma.user.findUnique({ where: { id: v.datos.assigneeId }, select: { id: true, role: true, name: true } });
    if (!asignado) return NextResponse.json({ error: "La persona asignada no existe." }, { status: 400 });
    if (!esRolAsignableApi(asignado.role))
      return NextResponse.json({ error: "Solo se puede asignar a un agente, coordinador o admin." }, { status: 400 });
    nombreAsignado = asignado.name;
  }
  const { id, ...cambios } = v.datos;
  const actor = session.user.name ?? "Alguien";
  const actividades: { type: string; description: string; authorId: string }[] = [];
  if (cambios.status && cambios.status !== existe.status)
    actividades.push({ type: "ESTADO", description: `${actor} cambió el estado a ${estadoDesdeApi(cambios.status)}`, authorId: session.user.id! });
  if (cambios.priority && cambios.priority !== existe.priority)
    actividades.push({ type: "PRIORIDAD", description: `${actor} cambió la prioridad a ${prioridadDesdeApi(cambios.priority)}`, authorId: session.user.id! });
  if (cambios.assigneeId !== undefined && cambios.assigneeId !== existe.assigneeId)
    actividades.push(cambios.assigneeId
      ? { type: "ASIGNACION", description: `${actor} asignó la incidencia a ${nombreAsignado ?? "otra persona"}`, authorId: session.user.id! }
      : { type: "ASIGNACION", description: `${actor} dejó la incidencia sin asignar`, authorId: session.user.id! });
  const ticket = await prisma.ticket.update({
    where: { id },
    data: {
      ...cambios,
      ...(cambios.status === "RESUELTA" && existe.status !== "RESUELTA" ? { resolvedAt: new Date() } : {}),
      ...(actividades.length ? { activities: { create: actividades } } : {}),
    },
    include: ticketInclude,
  });
  if (cambios.assigneeId && cambios.assigneeId !== existe.assigneeId)
    await notificar(prisma, [cambios.assigneeId], session.user.id!, "ASIGNACION",
      textoAsignacion(actor, existe.number, existe.title), id);
  if (cambios.status && cambios.status !== existe.status)
    await notificar(prisma, [existe.creatorId], session.user.id!, "ESTADO",
      textoEstado(actor, existe.number, estadoDesdeApi(cambios.status)), id);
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
