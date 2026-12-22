import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { cargarTandaDetalle } from "@/lib/ticket-detalle";
import { TANDA_DETALLE } from "@/lib/scroll-progresivo";
import { puedeVerTicket } from "@/lib/notifications";
import { rolDesdeApi } from "@/lib/roles";

// Tandas extra de comentarios/historial para la carga progresiva al
// hacer scroll en el popup «Ver» y en la página de detalle:
// GET ?tipo=comentarios|historial&pagina=2 devuelve solo esa tanda de
// 10, no todo el histórico otra vez. Sesión requerida; el cliente solo
// accede a sus incidencias y nunca recibe eventos de llamada.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const { id } = await params;
  const paramsUrl = new URL(req.url).searchParams;
  const tipo = paramsUrl.get("tipo");
  if (tipo !== "comentarios" && tipo !== "historial")
    return NextResponse.json({ error: "Tipo no válido: comentarios o historial." }, { status: 400 });
  const pagina = Number.parseInt(paramsUrl.get("pagina") ?? "2", 10);
  const prisma = await getPrisma();
  const rol = rolDesdeApi((session.user as { role?: string }).role);
  const ticket = await prisma.ticket.findUnique({
    where: { id }, select: { creatorId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  if (!puedeVerTicket(rol, ticket.creatorId, session.user.id!))
    return NextResponse.json({ error: "No tienes acceso a esta incidencia." }, { status: 403 });
  const tanda = await cargarTandaDetalle(
    prisma, id, rol, tipo,
    Number.isFinite(pagina) ? pagina : 2,
    TANDA_DETALLE,
  );
  return NextResponse.json({ tipo, ...tanda });
}
