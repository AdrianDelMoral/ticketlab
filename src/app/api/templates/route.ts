import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { rolDesdeApi } from "@/lib/roles";
import { validarPlantilla } from "@/lib/plantillas";

// Plantillas propias de respuesta rápida: solo personal de soporte
// (agente, coordinador, admin) y solo las de cada usuario.
async function sesionSoporte() {
  const session = await auth();
  if (!session?.user) return null;
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  return rol === "cliente" ? null : session;
}

export async function GET() {
  const session = await sesionSoporte();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  if (!hasDatabase) return NextResponse.json({ templates: [] });
  const prisma = await getPrisma();
  const templates = await prisma.replyTemplate.findMany({
    where: { userId: session.user!.id! },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, body: true },
  });
  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  const session = await sesionSoporte();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const v = validarPlantilla(body as Record<string, unknown>);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const total = await prisma.replyTemplate.count({ where: { userId: session.user!.id! } });
  if (total >= 30) return NextResponse.json({ error: "Máximo 30 plantillas propias." }, { status: 400 });
  const template = await prisma.replyTemplate.create({
    data: { title: v.datos.title, body: v.datos.body, userId: session.user!.id! },
    select: { id: true, title: true, body: true },
  });
  return NextResponse.json(template, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await sesionSoporte();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.id !== "string" || !body.id)
    return NextResponse.json({ error: "Indica la plantilla a borrar." }, { status: 400 });
  const prisma = await getPrisma();
  await prisma.replyTemplate.deleteMany({ where: { id: body.id, userId: session.user!.id! } });
  return NextResponse.json({ ok: true });
}
