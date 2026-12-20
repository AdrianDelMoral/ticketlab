import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { cargarDetalle, limiteDetalle } from "@/lib/ticket-detalle";
import { puedeVerTicket } from "@/lib/notifications";
import { rolDesdeApi } from "@/lib/roles";

// Detalle de una incidencia: sesión requerida; cliente solo las suyas.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const { id } = await params;
  const prisma = await getPrisma();
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  const paramsUrl = new URL(req.url).searchParams;
  const ticket = await cargarDetalle(prisma, id, rol, {
    comentarios: limiteDetalle(paramsUrl.get("comentarios")),
    historico: limiteDetalle(paramsUrl.get("historico")),
  });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  if (!puedeVerTicket(rol, ticket.creatorId, session.user.id!))
    return NextResponse.json({ error: "No tienes acceso a esta incidencia." }, { status: 403 });
  return NextResponse.json(ticket);
}
