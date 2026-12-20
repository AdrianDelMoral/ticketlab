import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { ticketDesdeApi, type TicketApi } from "@/lib/api-tickets";
import { ROLES_ASIGNABLES_API, puedeVerCoordinacionApi, rolDesdeApi } from "@/lib/roles";
import {
  CRITERIOS_ORDEN, filtrarAgentes, ordenarAgentes,
  type AgenteCoordinacion, type CriterioOrden, type TotalesEquipo,
} from "@/lib/coordinacion";
import { leerPaginacion, paginar } from "@/lib/paginacion";
import { tiempoMedioResolucionMs, tiempoResolucionMs } from "@/lib/resolucion";
import { usuarioPublicoSelect } from "@/lib/ticket-include";

// Panel de coordinación escalable: agregados en servidor con
// count/groupBy (no se cargan todas las incidencias con comentarios e
// histórico), totales globales y agentes buscados/filtrados/
// ordenados/paginados en servidor. Solo coordinador y admin: agente y
// cliente reciben 403 también por API. Sin emails ni passwordHash.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVerCoordinacionApi((session.user as { role?: string }).role))
    return NextResponse.json(
      { error: "El panel de coordinación es solo para coordinador y admin." },
      { status: 403 },
    );
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });

  const params = new URL(req.url).searchParams;
  const { page, pageSize } = leerPaginacion(params);
  const busqueda = (params.get("q") ?? "").trim().slice(0, 120);
  const filtro = (params.get("filtro") ?? "todos").trim();
  const ordenPedido = (params.get("orden") ?? "gestiones").trim();
  const criterio = (CRITERIOS_ORDEN.some((c) => c.id === ordenPedido)
    ? ordenPedido
    : "gestiones") as CriterioOrden;

  const prisma = await getPrisma();
  const ahora = new Date();
  const limiteSla = new Date(ahora.getTime() - 48 * 3600000);
  const rolesEquipo = { in: [...ROLES_ASIGNABLES_API] };

  const [
    users, porAsignadoEstado, fueraSlaPorAsignado, comentariosPorAutor,
    actividadesPorAutor, llamadasPorAgente, rellamadasPorAgente,
    ultimaComentario, ultimaActividad, ultimaLlamada,
    totalIncidencias, sinAsignar, fueraSlaTotal, resueltasDetalle,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { role: rolesEquipo },
      select: { id: true, name: true, username: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.ticket.groupBy({
      by: ["assigneeId", "status"],
      where: { assigneeId: { not: null } },
      _count: { _all: true },
      _sum: { reopenCount: true },
    }),
    prisma.ticket.groupBy({
      by: ["assigneeId"],
      where: {
        assigneeId: { not: null }, status: { not: "RESUELTA" },
        createdAt: { lt: limiteSla },
      },
      _count: { _all: true },
    }),
    prisma.comment.groupBy({ by: ["authorId"], _count: { _all: true } }),
    prisma.activity.groupBy({
      by: ["authorId", "type"],
      where: {
        authorId: { not: null },
        type: { in: ["ESTADO", "PRIORIDAD", "ASIGNACION", "REAPERTURA", "ENVIO"] },
      },
      _count: { _all: true },
    }),
    prisma.callLog.groupBy({
      by: ["agentId", "outcome"],
      _count: { _all: true },
      _sum: { durationMin: true },
    }),
    prisma.callLog.groupBy({
      by: ["agentId"],
      where: { outcome: "RELLAMADA_PROGRAMADA", callbackAt: { gte: ahora } },
      _count: { _all: true },
    }),
    prisma.comment.groupBy({ by: ["authorId"], _max: { createdAt: true } }),
    prisma.activity.groupBy({
      by: ["authorId"],
      where: {
        authorId: { not: null },
        type: { in: ["ESTADO", "PRIORIDAD", "ASIGNACION", "REAPERTURA", "ENVIO"] },
      },
      _max: { createdAt: true },
    }),
    prisma.callLog.groupBy({ by: ["agentId"], _max: { createdAt: true } }),
    prisma.ticket.count(),
    prisma.ticket.count({ where: { assigneeId: null, status: { not: "RESUELTA" } } }),
    prisma.ticket.count({
      where: { status: { not: "RESUELTA" }, createdAt: { lt: limiteSla } },
    }),
    prisma.ticket.findMany({
      where: { status: "RESUELTA" },
      select: {
        id: true, number: true, title: true, status: true, priority: true,
        creatorId: true, assigneeId: true, createdAt: true, resolvedAt: true,
        reopenCount: true,
        creator: usuarioPublicoSelect, assignee: usuarioPublicoSelect,
        category: { select: { id: true, name: true } },
        activities: {
          where: { type: { in: ["ESTADO", "REAPERTURA"] } },
          select: {
            id: true, type: true, description: true, createdAt: true, authorId: true,
            author: usuarioPublicoSelect,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
  ]);

  const resueltasModelo = (JSON.parse(JSON.stringify(resueltasDetalle)) as TicketApi[])
    .map(ticketDesdeApi);
  const tiemposPorAgente = new Map<string, number[]>();
  for (const t of resueltasModelo) {
    if (!t.asignadoId) continue;
    const ms = tiempoResolucionMs(t);
    if (ms !== null)
      tiemposPorAgente.set(t.asignadoId, [...(tiemposPorAgente.get(t.asignadoId) ?? []), ms]);
  }

  const conteo = (filas: { _count: { _all: number } }[]) =>
    filas.reduce((s, f) => s + f._count._all, 0);
  const ultimaDe = (fechas: (Date | string | null | undefined)[]) => {
    const validas = fechas.filter(Boolean).map((f) => new Date(f as string).toISOString()).sort();
    return validas.length ? validas[validas.length - 1] : null;
  };

  const agentesTodos: AgenteCoordinacion[] = users.map(
    (u: { id: string; name: string; username: string | null; role: string }) => {
      const filas = porAsignadoEstado.filter(
        (f: { assigneeId: string | null }) => f.assigneeId === u.id,
      );
      const porEstado = (estado: string) =>
        conteo(filas.filter((f: { status: string }) => f.status === estado));
      const abiertas = porEstado("ABIERTA");
      const enCurso = porEstado("EN_CURSO");
      const actividad = (tipo: string) =>
        conteo(actividadesPorAutor.filter(
          (f: { authorId: string | null; type: string }) => f.authorId === u.id && f.type === tipo,
        ));
      const comentarios = conteo(comentariosPorAutor.filter(
        (f: { authorId: string }) => f.authorId === u.id,
      ));
      const cambiosEstado = actividad("ESTADO");
      const cambiosPrioridad = actividad("PRIORIDAD");
      const asignaciones = actividad("ASIGNACION");
      const reaperturasRealizadas = actividad("REAPERTURA");
      const enviosGestionados = actividad("ENVIO");
      const llamadasFilas = llamadasPorAgente.filter(
        (f: { agentId: string }) => f.agentId === u.id,
      );
      const llamadas = conteo(llamadasFilas);
      const duracionTotal = llamadasFilas.reduce(
        (s: number, f: { _sum: { durationMin: number | null } }) => s + (f._sum.durationMin ?? 0),
        0,
      );
      const tiempos = tiemposPorAgente.get(u.id) ?? [];
      return {
        id: u.id, nombre: u.name, usuario: u.username, rol: rolDesdeApi(u.role),
        asignadas: conteo(filas),
        abiertas, enCurso, activas: abiertas + enCurso,
        resueltas: porEstado("RESUELTA"),
        fueraSla: fueraSlaPorAsignado.find(
          (f: { assigneeId: string | null }) => f.assigneeId === u.id,
        )?._count._all ?? 0,
        reaperturas: filas.reduce(
          (s: number, f: { _sum: { reopenCount: number | null } }) => s + (f._sum.reopenCount ?? 0),
          0,
        ),
        tiempoMedioMs: tiempos.length
          ? tiempos.reduce((a, b) => a + b, 0) / tiempos.length
          : null,
        comentarios, cambiosEstado, cambiosPrioridad, asignaciones,
        reaperturasRealizadas, enviosGestionados,
        llamadas,
        llamadasResueltas: conteo(llamadasFilas.filter(
          (f: { outcome: string }) => f.outcome === "RESUELTA_EN_LLAMADA",
        )),
        rellamadasPendientes: rellamadasPorAgente.find(
          (f: { agentId: string }) => f.agentId === u.id,
        )?._count._all ?? 0,
        duracionMediaLlamadaMin: llamadas
          ? Math.round((duracionTotal / llamadas) * 10) / 10
          : null,
        gestiones: comentarios + cambiosEstado + cambiosPrioridad +
          asignaciones + reaperturasRealizadas + enviosGestionados,
        ultimaActividad: ultimaDe([
          ultimaComentario.find((f: { authorId: string }) => f.authorId === u.id)?._max.createdAt,
          ultimaActividad.find((f: { authorId: string | null }) => f.authorId === u.id)?._max.createdAt,
          ultimaLlamada.find((f: { agentId: string }) => f.agentId === u.id)?._max.createdAt,
        ]),
      };
    },
  );

  const suma = (f: (a: AgenteCoordinacion) => number) =>
    agentesTodos.reduce((x, a) => x + f(a), 0);
  const totales: TotalesEquipo = {
    agentes: agentesTodos.length,
    incidencias: totalIncidencias,
    asignadas: suma((a) => a.asignadas),
    sinAsignar,
    activas: suma((a) => a.activas),
    resueltas: suma((a) => a.resueltas),
    fueraSla: fueraSlaTotal,
    reaperturas: suma((a) => a.reaperturas),
    gestiones: suma((a) => a.gestiones),
    comentarios: suma((a) => a.comentarios),
    enviosGestionados: suma((a) => a.enviosGestionados),
    llamadas: suma((a) => a.llamadas),
    llamadasResueltas: suma((a) => a.llamadasResueltas),
    rellamadasPendientes: suma((a) => a.rellamadasPendientes),
    tiempoMedioMs: tiempoMedioResolucionMs(resueltasModelo),
    ultimaActividad: ultimaDe(agentesTodos.map((a) => a.ultimaActividad)),
  };

  const filtrados = ordenarAgentes(filtrarAgentes(agentesTodos, busqueda, filtro), criterio);
  const { items: agentes, pagination } = paginar(filtrados, page, pageSize);

  return NextResponse.json({
    source: "postgresql",
    generadoEn: ahora.toISOString(),
    totales,
    agentes,
    pagination,
  });
}
