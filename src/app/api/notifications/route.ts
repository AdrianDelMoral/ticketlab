import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { leerPaginacion, metaPaginacion } from "@/lib/paginacion";

// Notificaciones propias paginadas (la UI pide «cargar más») y
// contador global de no leídas.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ notifications: [], unread: 0 });
  const { page, pageSize } = leerPaginacion(new URL(req.url).searchParams, 10);
  const prisma = await getPrisma();
  const where = { userId: session.user.id! };
  const [total, unread] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...where, read: false } }),
  ]);
  const pagination = metaPaginacion(page, pageSize, total);
  const notifications = await prisma.notification.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (pagination.page - 1) * pageSize,
    take: pageSize,
    select: { id: true, type: true, text: true, ticketId: true, read: true, createdAt: true },
  });
  return NextResponse.json({ notifications, unread, pagination });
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
