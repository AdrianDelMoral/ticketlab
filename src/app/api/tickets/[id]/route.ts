import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { ticketInclude } from "@/lib/ticket-include";
import { puedeVerTicket } from "@/lib/notifications";
import { rolDesdeApi } from "@/lib/roles";

// Detalle de una incidencia: sesión requerida; cliente solo las suyas.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const { id } = await params;
  const prisma = await getPrisma();
  const ticket = await prisma.ticket.findUnique({ where: { id }, include: ticketInclude });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  if (!puedeVerTicket(rol, ticket.creatorId, session.user.id!))
    return NextResponse.json({ error: "No tienes acceso a esta incidencia." }, { status: 403 });
  return NextResponse.json(ticket);
}
