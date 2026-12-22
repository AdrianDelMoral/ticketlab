import { NextResponse } from "next/server";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { auth } from "@/auth";
import { validarNuevoTicket, validarPatchTicket } from "@/lib/api-tickets";
import { usuarioPublicoSelect } from "@/lib/ticket-include";
import { cargarDetalle } from "@/lib/ticket-detalle";
import { leerPaginacion, metaPaginacion } from "@/lib/paginacion";
import { leerFiltrosIncidencias, ordenIncidencias, whereIncidencias } from "@/lib/listados";
import { tiempoMedioResolucionMs, tiempoResolucionMs } from "@/lib/resolucion";
import { ticketDesdeApi, type TicketApi } from "@/lib/api-tickets";
import { esRolAsignableApi, puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";
import { estadoDesdeApi, prioridadDesdeApi } from "@/lib/api-tickets";
import { notificar } from "@/lib/notificar";
import { textoAsignacion, textoEstado, textoNueva } from "@/lib/notifications";


const sinBd = () => NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
const rolDe = (session: { user?: unknown } | null) =>
  rolDesdeApi((session?.user as { role?: string } | undefined)?.role);

// Listado escalable: paginación, búsqueda, filtros y ordenación en
// servidor; métricas globales con agregados (no de la página visible)
// y filas mínimas (sin comentarios ni histórico: eso vive en el
// detalle). Sesión requerida; el cliente solo ve las suyas.
export async function GET(req: Request) {
  if (!hasDatabase) return NextResponse.json({ source: "local", tickets: [] });
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const rol = rolDe(session);
  const params = new URL(req.url).searchParams;
  const { page, pageSize } = leerPaginacion(params);
  const filtros = leerFiltrosIncidencias(params);
  const prisma = await getPrisma();
  const ahora = new Date();
  const limiteSla = new Date(ahora.getTime() - 48 * 3600000);
  const base: Record<string, unknown> =
    rol === "cliente" ? { creatorId: session.user.id! } : {};
  const where = whereIncidencias(base, filtros, ahora);

  const total = await prisma.ticket.count({ where });
  const pagination = metaPaginacion(page, pageSize, total);
  // Carga progresiva: las tandas siguientes piden ?resumen=0 y solo
  // viaja la página de filas; métricas, categorías y estadísticas por
  // agente (lo pesado) se calculan una vez, en la primera tanda.
  const conResumen = params.get("resumen") !== "0";
  if (!conResumen) {
    const tickets = await prisma.ticket.findMany({
      where,
      select: {
        id: true, number: true, title: true, status: true, priority: true,
        creatorId: true, assigneeId: true, createdAt: true, resolvedAt: true,
        reopenCount: true,
        creator: usuarioPublicoSelect,
        assignee: usuarioPublicoSelect,
        category: { select: { id: true, name: true } },
        shipments: {
          where: { status: { in: ["PREPARANDO", "ENVIADO", "EN_REPARTO"] } },
          select: {
            id: true, type: true, status: true, tracking: true, note: true,
            createdAt: true, shippedAt: true, deliveredAt: true, authorId: true,
            author: usuarioPublicoSelect,
          },
          orderBy: { createdAt: "asc" },
          take: 5,
        },
        _count: { select: { comments: true, activities: true } },
      },
      orderBy: ordenIncidencias(filtros.orden),
      skip: (pagination.page - 1) * pageSize,
      take: pageSize,
    });
    return NextResponse.json({ source: "postgresql", tickets, pagination });
  }

  const [tickets, categorias, totalGlobal, abiertas, enCurso, resueltas, altas, fueraSla, resueltasDetalle] =
    await Promise.all([
      prisma.ticket.findMany({
        where,
        select: {
          id: true, number: true, title: true, status: true, priority: true,
          creatorId: true, assigneeId: true, createdAt: true, resolvedAt: true,
          reopenCount: true,
          creator: usuarioPublicoSelect,
          assignee: usuarioPublicoSelect,
          category: { select: { id: true, name: true } },
          shipments: {
            where: { status: { in: ["PREPARANDO", "ENVIADO", "EN_REPARTO"] } },
            select: {
              id: true, type: true, status: true, tracking: true, note: true,
              createdAt: true, shippedAt: true, deliveredAt: true, authorId: true,
              author: usuarioPublicoSelect,
            },
            orderBy: { createdAt: "asc" },
            take: 5,
          },
          _count: { select: { comments: true, activities: true } },
        },
        orderBy: ordenIncidencias(filtros.orden),
        skip: (pagination.page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.category.findMany({
        select: { id: true, name: true }, orderBy: { name: "asc" }, take: 100,
      }),
      prisma.ticket.count({ where: base }),
      prisma.ticket.count({ where: { ...base, status: "ABIERTA" } }),
      prisma.ticket.count({ where: { ...base, status: "EN_CURSO" } }),
      prisma.ticket.count({ where: { ...base, status: "RESUELTA" } }),
      prisma.ticket.count({
        where: { ...base, priority: "ALTA", status: { not: "RESUELTA" } },
      }),
      prisma.ticket.count({
        where: { ...base, status: { not: "RESUELTA" }, createdAt: { lt: limiteSla } },
      }),
      // Solo resueltas y campos mínimos para el tiempo medio exacto
      // (con reaperturas) y las estadísticas por agente del dashboard.
      prisma.ticket.findMany({
        where: { ...base, status: "RESUELTA" },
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

  const metricas = {
    total: totalGlobal, abiertas, enCurso, resueltas, altas, fueraSla,
  };
  const resueltasModelo = (JSON.parse(JSON.stringify(resueltasDetalle)) as TicketApi[])
    .map(ticketDesdeApi);
  const tiempoMedioMs = tiempoMedioResolucionMs(resueltasModelo);

  // Estadísticas por agente solo para coordinador/admin, agregadas en
  // servidor con groupBy; el dashboard muestra las primeras y enlaza
  // al panel de coordinación para el resto.
  let agentes: unknown[] = [];
  if (rol === "coordinador" || rol === "admin") {
    const [personas, porAsignado, fueraSlaPorAsignado] = await Promise.all([
      prisma.user.findMany({
        where: { role: { in: ["AGENTE", "TECNICO", "COORDINADOR", "ADMIN"] } },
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
    ]);
    const tiemposPorAgente = new Map<string, number[]>();
    for (const t of resueltasModelo) {
      if (!t.asignadoId) continue;
      const ms = tiempoResolucionMs(t);
      if (ms !== null) tiemposPorAgente.set(t.asignadoId, [...(tiemposPorAgente.get(t.asignadoId) ?? []), ms]);
    }
    agentes = personas.map((persona: { id: string; name: string; username: string | null; role: string }) => {
      const filas = porAsignado.filter(
        (f: { assigneeId: string | null }) => f.assigneeId === persona.id,
      );
      const sumaEstado = (estado: string) =>
        filas.filter((f: { status: string }) => f.status === estado)
          .reduce((s: number, f: { _count: { _all: number } }) => s + f._count._all, 0);
      const tiempos = tiemposPorAgente.get(persona.id) ?? [];
      return {
        id: persona.id, nombre: persona.name, usuario: persona.username,
        rol: rolDesdeApi(persona.role),
        asignadas: filas.reduce((s: number, f: { _count: { _all: number } }) => s + f._count._all, 0),
        resueltas: sumaEstado("RESUELTA"),
        fueraSla: fueraSlaPorAsignado.find(
          (f: { assigneeId: string | null }) => f.assigneeId === persona.id,
        )?._count._all ?? 0,
        reaperturas: filas.reduce(
          (s: number, f: { _sum: { reopenCount: number | null } }) => s + (f._sum.reopenCount ?? 0), 0,
        ),
        tiempoMedioMs: tiempos.length
          ? tiempos.reduce((a: number, b: number) => a + b, 0) / tiempos.length
          : null,
      };
    }).sort((a: { asignadas: number; nombre: string }, b: { asignadas: number; nombre: string }) =>
      b.asignadas - a.asignadas || a.nombre.localeCompare(b.nombre));
  }

  return NextResponse.json({
    source: "postgresql",
    tickets,
    pagination,
    metricas,
    resumen: { tiempoMedioMs, agentes },
    categorias: categorias.map((c: { id: string; name: string }) => c.name),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return sinBd();
  const v = validarNuevoTicket(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const category = await prisma.category.upsert({
    where: { name: v.datos.category }, update: {}, create: { name: v.datos.category },
  });
  const creada = await prisma.ticket.create({
    data: {
      title: v.datos.title, description: v.datos.description,
      priority: v.datos.priority, creatorId: session.user.id!, categoryId: category.id,
      activities: { create: { type: "CREADA", description: `${session.user.name ?? "Alguien"} creó la incidencia`, authorId: session.user.id! } },
    },
    select: { id: true, number: true, title: true },
  });
  const responsables = await prisma.user.findMany({
    where: { role: { in: ["COORDINADOR", "ADMIN"] } }, select: { id: true },
  });
  await notificar(prisma, responsables.map((u: { id: string }) => u.id), session.user.id!,
    "NUEVA", textoNueva(session.user.name ?? "Alguien", creada.number, creada.title), creada.id);
  const detalle = await cargarDetalle(prisma, creada.id, rolDe(session));
  return NextResponse.json(detalle, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const rol = rolDe(session);
  if (!puedeCambiarEstado(rol))
    return NextResponse.json({ error: "Solo agente, coordinador o admin pueden cambiar estado o prioridad." }, { status: 403 });
  if (!hasDatabase) return sinBd();
  const v = validarPatchTicket(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const existe = await prisma.ticket.findUnique({ where: { id: v.datos.id }, select: { id: true, number: true, title: true, creatorId: true, status: true, priority: true, assigneeId: true, assignee: { select: { name: true } } } });
  if (!existe) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  // Salir de Resuelta exige reapertura con motivo (endpoint /reopen).
  if (existe.status === "RESUELTA" && v.datos.status && v.datos.status !== "RESUELTA")
    return NextResponse.json({ error: "Para volver a abrir una incidencia resuelta usa «Reabrir» indicando el motivo." }, { status: 400 });
  if (v.datos.assigneeId !== undefined && !puedeReasignar(rol) &&
      (v.datos.assigneeId !== session.user.id || v.datos.status === undefined))
    return NextResponse.json({ error: "Solo coordinador o admin pueden reasignar; un agente solo puede autoasignarse al cambiar el estado." }, { status: 403 });
  let nombreAsignado: string | null = null;
  if (v.datos.assigneeId) {
    const asignado = await prisma.user.findUnique({ where: { id: v.datos.assigneeId }, select: { id: true, role: true, name: true } });
    if (!asignado) return NextResponse.json({ error: "La persona asignada no existe." }, { status: 400 });
    if (!esRolAsignableApi(asignado.role))
      return NextResponse.json({ error: "Solo se puede asignar a un agente, coordinador o admin." }, { status: 400 });
    nombreAsignado = asignado.name;
  }
  const { id, ...cambios } = v.datos;
  const actor = session.user.name ?? "Alguien";
  const actividades: { type: string; description: string; authorId: string }[] = [];
  if (cambios.status && cambios.status !== existe.status)
    actividades.push({ type: "ESTADO", description: `${actor} cambió el estado a ${estadoDesdeApi(cambios.status)}`, authorId: session.user.id! });
  if (cambios.priority && cambios.priority !== existe.priority)
    actividades.push({ type: "PRIORIDAD", description: `${actor} cambió la prioridad a ${prioridadDesdeApi(cambios.priority)}`, authorId: session.user.id! });
  if (cambios.assigneeId !== undefined && cambios.assigneeId !== existe.assigneeId)
    actividades.push(cambios.assigneeId
      ? { type: "ASIGNACION", description: `${actor} asignó la incidencia a ${nombreAsignado ?? "otra persona"}`, authorId: session.user.id! }
      : { type: "ASIGNACION", description: `${actor} dejó la incidencia sin asignar`, authorId: session.user.id! });
  await prisma.ticket.update({
    where: { id },
    data: {
      ...cambios,
      ...(cambios.status === "RESUELTA" && existe.status !== "RESUELTA" ? { resolvedAt: new Date() } : {}),
      ...(actividades.length ? { activities: { create: actividades } } : {}),
    },
  });
  const ticket = await cargarDetalle(prisma, id, rol);
  if (cambios.assigneeId && cambios.assigneeId !== existe.assigneeId)
    await notificar(prisma, [cambios.assigneeId], session.user.id!, "ASIGNACION",
      textoAsignacion(actor, existe.number, existe.title), id);
  if (cambios.status && cambios.status !== existe.status)
    await notificar(prisma, [existe.creatorId], session.user.id!, "ESTADO",
      textoEstado(actor, existe.number, estadoDesdeApi(cambios.status)), id);
  return NextResponse.json(ticket);
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return sinBd();
  const { id } = await req.json().catch(() => ({}));
  if (!id || typeof id !== "string") return NextResponse.json({ error: "Falta el id de la incidencia." }, { status: 400 });
  const prisma = await getPrisma();
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { creatorId: true } });
  if (!ticket) return NextResponse.json({ error: "Incidencia no encontrada." }, { status: 404 });
  if (!puedeBorrar(rolDe(session), ticket.creatorId === session.user.id))
    return NextResponse.json({ error: "Solo el creador, un coordinador o un admin pueden borrar la incidencia." }, { status: 403 });
  await prisma.ticket.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
