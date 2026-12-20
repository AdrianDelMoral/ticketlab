import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { puedeVerLlamadasApi } from "@/lib/roles";
import {
  etiquetaResultado, etiquetaTipificacion, validarNuevaLlamada,
} from "@/lib/llamadas";

// Registro de llamadas con tipificación: solo equipo de soporte
// (agente, coordinador, admin). Sin sesión 401; cliente 403 también
// por API. Nunca se devuelve passwordHash ni email del agente.
const llamadaInclude = {
  agent: { select: { id: true, name: true, username: true, role: true } },
  ticket: { select: { id: true, number: true, title: true } },
} as const;

async function sesionSoporte() {
  const session = await auth();
  if (!session?.user) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  if (!puedeVerLlamadasApi((session.user as { role?: string }).role))
    return {
      error: NextResponse.json(
        { error: "El registro de llamadas es solo para agente, coordinador o admin." },
        { status: 403 },
      ),
    };
  return { session };
}

export async function GET(req: Request) {
  const { session, error } = await sesionSoporte();
  if (error || !session) return error;
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const ticketId = new URL(req.url).searchParams.get("ticketId")?.trim() || null;
  const prisma = await getPrisma();
  const [calls, tickets] = await Promise.all([
    prisma.callLog.findMany({
      ...(ticketId ? { where: { ticketId } } : {}),
      include: llamadaInclude,
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    // Incidencias vinculables para el selector del formulario.
    prisma.ticket.findMany({
      select: { id: true, number: true, title: true, status: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return NextResponse.json({ source: "postgresql", calls, tickets });
}

export async function POST(req: Request) {
  const { session, error } = await sesionSoporte();
  if (error || !session) return error;
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarNuevaLlamada(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  if (v.datos.ticketId) {
    const existe = await prisma.ticket.findUnique({
      where: { id: v.datos.ticketId }, select: { id: true },
    });
    if (!existe)
      return NextResponse.json({ error: "La incidencia vinculada no existe." }, { status: 400 });
  }
  const llamada = await prisma.callLog.create({
    data: { ...v.datos, agentId: session.user!.id! },
    include: llamadaInclude,
  });
  // En el histórico de la incidencia solo consta que hubo llamada, su
  // tipificación y su resultado: el resumen es nota interna de soporte
  // y no se expone al cliente en el detalle.
  if (v.datos.ticketId) {
    await prisma.activity.create({
      data: {
        type: "LLAMADA",
        ticketId: v.datos.ticketId,
        authorId: session.user!.id!,
        description: `${session.user!.name ?? "Alguien"} registró una llamada (${etiquetaTipificacion(v.datos.category)}) · ${etiquetaResultado(v.datos.outcome)}`,
      },
    });
  }
  return NextResponse.json(llamada, { status: 201 });
}
