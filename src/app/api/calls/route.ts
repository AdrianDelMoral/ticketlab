import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { puedeVerLlamadasApi } from "@/lib/roles";
import {
  TIPIFICACIONES, desgloseDesdeConteos, etiquetaResultado,
  etiquetaTipificacion, validarNuevaLlamada,
} from "@/lib/llamadas";
import { leerPaginacion, metaPaginacion } from "@/lib/paginacion";
import { leerFiltrosLlamadas, ordenLlamadas, whereLlamadas } from "@/lib/listados";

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

// Listado escalable: paginación, búsqueda y filtros en servidor;
// métricas y desglose globales con agregados, no de la página visible.
// ?ticketId= filtra por incidencia vinculada (detalle) y
// ?incidencia=<id> devuelve esa incidencia para preseleccionarla en el
// formulario aunque no salga en ninguna lista.
export async function GET(req: Request) {
  const { session, error } = await sesionSoporte();
  if (error || !session) return error;
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const params = new URL(req.url).searchParams;
  const { page, pageSize } = leerPaginacion(params);
  const filtros = leerFiltrosLlamadas(params);
  const where = whereLlamadas(filtros);
  const incidenciaParam = params.get("incidencia")?.trim() || null;
  const prisma = await getPrisma();
  const ahora = new Date();

  const total = await prisma.callLog.count({ where });
  const pagination = metaPaginacion(page, pageSize, total);
  // Carga progresiva y detalle: con ?resumen=0 solo viaja la tanda de
  // llamadas; métricas/desglose/preseleccionada van en la primera.
  if (params.get("resumen") === "0") {
    const calls = await prisma.callLog.findMany({
      where,
      include: llamadaInclude,
      orderBy: ordenLlamadas(filtros.orden),
      skip: (pagination.page - 1) * pageSize,
      take: pageSize,
    });
    return NextResponse.json({ source: "postgresql", calls, pagination });
  }

  const [calls, totalGlobal, resueltas, rellamadas, duracion, porTipificacion, preseleccionada] =
    await Promise.all([
      prisma.callLog.findMany({
        where,
        include: llamadaInclude,
        orderBy: ordenLlamadas(filtros.orden),
        skip: (pagination.page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.callLog.count(),
      prisma.callLog.count({ where: { outcome: "RESUELTA_EN_LLAMADA" } }),
      prisma.callLog.count({
        where: { outcome: "RELLAMADA_PROGRAMADA", callbackAt: { gte: ahora } },
      }),
      prisma.callLog.aggregate({ _avg: { durationMin: true } }),
      prisma.callLog.groupBy({ by: ["category"], _count: { _all: true } }),
      incidenciaParam
        ? prisma.ticket.findUnique({
            where: { id: incidenciaParam },
            select: { id: true, number: true, title: true, status: true },
          })
        : Promise.resolve(null),
    ]);

  const conteos = new Map<string, number>(
    porTipificacion.map((f: { category: string; _count: { _all: number } }) =>
      [f.category, f._count._all]),
  );
  return NextResponse.json({
    source: "postgresql",
    calls,
    pagination,
    metricas: {
      total: totalGlobal,
      resueltasEnLlamada: resueltas,
      rellamadasPendientes: rellamadas,
      duracionMediaMin: duracion._avg.durationMin === null
        ? null
        : Math.round(duracion._avg.durationMin * 10) / 10,
    },
    desglose: desgloseDesdeConteos(conteos, totalGlobal),
    tipificaciones: TIPIFICACIONES.map((t) => t.id),
    incidenciaPreseleccionada: preseleccionada,
  });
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
