import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { ticketInclude } from "@/lib/ticket-include";
import { ticketDesdeApi, type TicketApi } from "@/lib/api-tickets";
import { ROLES_ASIGNABLES_API, puedeVerCoordinacionApi, rolDesdeApi } from "@/lib/roles";
import { metricasCoordinacion } from "@/lib/coordinacion";

// Panel de coordinación: cómo van los agentes (carga, resueltas,
// fuera de SLA, reaperturas, tiempo medio, gestiones realizadas y
// última actividad). Solo coordinador y admin: agente y cliente
// reciben 403 también por API. Sin emails ni passwordHash.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVerCoordinacionApi((session.user as { role?: string }).role))
    return NextResponse.json(
      { error: "El panel de coordinación es solo para coordinador y admin." },
      { status: 403 },
    );
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const prisma = await getPrisma();
  const [users, rows] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: [...ROLES_ASIGNABLES_API] } },
      select: { id: true, name: true, username: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.ticket.findMany({ include: ticketInclude, orderBy: { createdAt: "desc" } }),
  ]);
  // Fechas Prisma (Date) a ISO para reutilizar el mapeo compartido.
  const tickets = (JSON.parse(JSON.stringify(rows)) as TicketApi[]).map(ticketDesdeApi);
  const personas = users.map((u: { id: string; name: string; username: string | null; role: string }) => ({
    id: u.id, nombre: u.name, usuario: u.username, rol: rolDesdeApi(u.role),
  }));
  const { agentes, totales } = metricasCoordinacion(tickets, personas);
  return NextResponse.json({
    source: "postgresql",
    generadoEn: new Date().toISOString(),
    totales,
    agentes,
  });
}
