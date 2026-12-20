import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";

// Notificaciones propias: lista reciente y contador de no leídas.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ notifications: [], unread: 0 });
  const prisma = await getPrisma();
  const [notifications, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: session.user.id! },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, type: true, text: true, ticketId: true, read: true, createdAt: true },
    }),
    prisma.notification.count({ where: { userId: session.user.id!, read: false } }),
  ]);
  return NextResponse.json({ notifications, unread });
}

// Marcar como leídas: una con {id} o todas con {all:true}. Solo propias.
export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const prisma = await getPrisma();
  if (body.all === true) {
    await prisma.notification.updateMany({
      where: { userId: session.user.id!, read: false },
      data: { read: true },
    });
  } else if (typeof body.id === "string" && body.id) {
    await prisma.notification.updateMany({
      where: { id: body.id, userId: session.user.id! },
      data: { read: true },
    });
  } else {
    return NextResponse.json({ error: "Indica id o all." }, { status: 400 });
  }
  const unread = await prisma.notification.count({
    where: { userId: session.user.id!, read: false },
  });
  return NextResponse.json({ ok: true, unread });
}
