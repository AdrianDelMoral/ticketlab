import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  leerPaginacion, metaPaginacion, numeroIncidencia, paginar, plural,
  textoMostrando, vistaValida,
} from "../paginacion";
import {
  leerFiltrosIncidencias, leerFiltrosLlamadas, ordenIncidencias,
  ordenLlamadas, whereIncidencias, whereLlamadas,
} from "../listados";
import { filtrarAgentes, UMBRAL_CARGA_ALTA, type AgenteCoordinacion } from "../coordinacion";
import { cargarDetalle, eventosVisibles, limiteDetalle } from "../ticket-detalle";
import { llamadaDesdeApi } from "../llamadas";
import { ticketDesdeApi } from "../api-tickets";

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");
const params = (qs: string) => new URLSearchParams(qs);

describe("paginación de listados grandes", () => {
  it("lee page/pageSize con límites 5/10/25/50 y valores seguros", () => {
    expect(leerPaginacion(params("page=2&pageSize=5"))).toMatchObject({ page: 2, pageSize: 5, skip: 5, take: 5 });
    expect(leerPaginacion(params("page=3&pageSize=50"))).toMatchObject({ page: 3, pageSize: 50, skip: 100, take: 50 });
    expect(leerPaginacion(params("page=0&pageSize=999"))).toMatchObject({ page: 1, pageSize: 25 });
    expect(leerPaginacion(params("page=abc&pageSize=7"), 10)).toMatchObject({ page: 1, pageSize: 10 });
    expect(leerPaginacion(params(""))).toMatchObject({ page: 1, pageSize: 25 });
  });

  it("meta con totalPages, desde/hasta y página fuera de rango a la última válida", () => {
    expect(metaPaginacion(2, 25, 230)).toMatchObject({
      page: 2, totalPages: 10, desde: 26, hasta: 50,
      tieneAnterior: true, tieneSiguiente: true,
    });
    expect(metaPaginacion(99, 25, 230)).toMatchObject({ page: 10, desde: 226, hasta: 230, tieneSiguiente: false });
    expect(metaPaginacion(5, 25, 0)).toMatchObject({ page: 1, totalPages: 1, desde: 0, hasta: 0 });
    expect(textoMostrando(metaPaginacion(2, 25, 230), "avería")).toBe("Mostrando 26–50 de 230 averías");
    expect(textoMostrando(metaPaginacion(1, 25, 0), "avería")).toBe("Sin averías");
  });

  it("paginar corta la página sin perder el total global", () => {
    const items = Array.from({ length: 137 }, (_, i) => i + 1);
    const { items: pagina, pagination } = paginar(items, 3, 50);
    expect(pagina).toHaveLength(37);
    expect(pagina[0]).toBe(101);
    expect(pagination.total).toBe(137);
  });

  it("concordancia en paginación filtrada: singular con total 1", () => {
    expect(textoMostrando(metaPaginacion(1, 25, 1), "agente")).toBe("Mostrando 1–1 de 1 agente");
    expect(textoMostrando(metaPaginacion(1, 25, 1), "avería")).toBe("Mostrando 1–1 de 1 avería");
    expect(textoMostrando(metaPaginacion(1, 25, 1), "llamada")).toBe("Mostrando 1–1 de 1 llamada");
    expect(textoMostrando(metaPaginacion(1, 25, 1), "usuario")).toBe("Mostrando 1–1 de 1 usuario");
    expect(textoMostrando(metaPaginacion(1, 25, 1), "notificación", "notificaciones"))
      .toBe("Mostrando 1–1 de 1 notificación");
    expect(textoMostrando(metaPaginacion(1, 25, 3), "agente")).toBe("Mostrando 1–3 de 3 agentes");
    expect(textoMostrando(metaPaginacion(1, 25, 0), "agente")).toBe("Sin agentes");
    expect(textoMostrando(metaPaginacion(1, 25, 0), "notificación", "notificaciones"))
      .toBe("Sin notificaciones");
  });

  it("vista recordada válida, tabla por defecto", () => {
    expect(vistaValida("tarjetas")).toBe("tarjetas");
    expect(vistaValida("tabla")).toBe("tabla");
    expect(vistaValida("otra")).toBe("tabla");
    expect(vistaValida(null)).toBe("tabla");
  });
});

describe("filtros y ordenación en servidor", () => {
  const ahora = new Date("2026-12-20T22:00:00Z");

  it("incidencias: estado, prioridad, asignado, categoría, SLA y envío", () => {
    const f = leerFiltrosIncidencias(params("estado=EN_CURSO&prioridad=ALTA&asignado=sin-asignar&categoria=Red&sla=fuera&envio=curso&orden=prioridad"));
    const where = whereIncidencias({}, f, ahora) as Record<string, unknown>;
    expect(where.priority).toBe("ALTA");
    expect(where.assigneeId).toBeNull();
    expect(where.category).toEqual({ name: "Red" });
    expect(where.status).toBe("EN_CURSO");
    expect((where.createdAt as { lt: Date }).lt.toISOString()).toBe("2026-12-18T22:00:00.000Z");
    expect(where.shipments).toEqual({ some: { status: { in: ["PREPARANDO", "ENVIADO", "EN_REPARTO"] } } });
    expect(ordenIncidencias(f.orden)).toEqual([{ priority: "desc" }, { createdAt: "desc" }]);
  });

  it("incidencias: búsqueda por número y valores inválidos ignorados", () => {
    const f = leerFiltrosIncidencias(params("q=%23230&estado=INVENTADO&orden=raro"));
    expect(f.estado).toBe("");
    expect(f.orden).toBe("recientes");
    const where = whereIncidencias({ creatorId: "u-cliente" }, f, ahora) as { OR: unknown[]; creatorId: string };
    expect(where.creatorId).toBe("u-cliente");
    expect(where.OR).toContainEqual({ number: 230 });
    expect(ordenIncidencias("sla")).toEqual([{ status: "asc" }, { createdAt: "asc" }]);
    expect(ordenIncidencias("antiguas")).toEqual([{ createdAt: "asc" }]);
  });

  it("llamadas: tipificación, resultado, agente, incidencia y orden", () => {
    const f = leerFiltrosLlamadas(params("tipificacion=WIFI&resultado=RELLAMADA_PROGRAMADA&agente=sara&ticketId=seed-ticket-5&orden=rellamada"));
    const where = whereLlamadas(f) as Record<string, unknown>;
    expect(where.category).toBe("WIFI");
    expect(where.outcome).toBe("RELLAMADA_PROGRAMADA");
    expect(where.ticketId).toBe("seed-ticket-5");
    expect(JSON.stringify(where.agent)).toContain("sara");
    expect(ordenLlamadas(f.orden)[0]).toEqual({ callbackAt: { sort: "asc", nulls: "last" } });
    const invalido = leerFiltrosLlamadas(params("tipificacion=OTRA&resultado=OTRO&orden=raro"));
    expect(invalido).toMatchObject({ tipificacion: "", resultado: "", orden: "recientes" });
  });

  it("agentes: búsqueda y filtros de coordinación", () => {
    const agente = (p: Partial<AgenteCoordinacion>): AgenteCoordinacion => ({
      id: "a1", nombre: "Sara", usuario: "sruiz", rol: "agente",
      asignadas: 0, abiertas: 0, enCurso: 0, activas: 0, resueltas: 0,
      fueraSla: 0, reaperturas: 0, tiempoMedioMs: null, comentarios: 0,
      cambiosEstado: 0, cambiosPrioridad: 0, asignaciones: 0,
      reaperturasRealizadas: 0, enviosGestionados: 0, llamadas: 0,
      llamadasResueltas: 0, rellamadasPendientes: 0,
      duracionMediaLlamadaMin: null, gestiones: 0, ultimaActividad: null, ...p,
    });
    const agentes = [
      agente({ id: "a1", nombre: "Sara", fueraSla: 2, activas: UMBRAL_CARGA_ALTA }),
      agente({ id: "a2", nombre: "Marta", usuario: "mlopez", rol: "coordinador", rellamadasPendientes: 1 }),
      agente({ id: "a3", nombre: "Luis", usuario: "lgarcia2" }),
    ];
    expect(filtrarAgentes(agentes, "sruiz", "todos")).toHaveLength(1);
    expect(filtrarAgentes(agentes, "", "fuera-sla").map((a) => a.nombre)).toEqual(["Sara"]);
    expect(filtrarAgentes(agentes, "", "carga-alta").map((a) => a.nombre)).toEqual(["Sara"]);
    expect(filtrarAgentes(agentes, "", "rellamadas").map((a) => a.nombre)).toEqual(["Marta"]);
    expect(filtrarAgentes(agentes, "coordinador", "todos")).toHaveLength(1);
  });
});

describe("numeración unificada y concordancia", () => {
  it("el número mostrado es el de la base de datos en llamadas y dashboard", () => {
    expect(numeroIncidencia(230)).toBe("#230");
    expect(numeroIncidencia(null)).toBe("—");
    const llamada = llamadaDesdeApi({
      id: "c1", direction: "ENTRANTE", category: "WIFI",
      outcome: "RESUELTA_EN_LLAMADA", customer: "Cliente demo",
      summary: "Resumen", durationMin: 5, agentId: "u-tecnico",
      agent: { id: "u-tecnico", name: "Sara", username: "sruiz", role: "AGENTE" },
      ticketId: "seed-ticket-5",
      ticket: { id: "seed-ticket-5", number: 230, title: "Sin conexión en el despacho" },
      createdAt: "2026-12-20T20:00:00Z",
    });
    expect(llamada.incidenciaNumero).toBe(230);
    const ticket = ticketDesdeApi({
      id: "seed-ticket-5", number: 230, title: "Sin conexión en el despacho",
      status: "ABIERTA", priority: "ALTA", creatorId: "u-cliente",
      creator: { id: "u-cliente", name: "Laura", email: "x@x", role: "CLIENTE" },
      assignee: null, category: { id: "c", name: "Red" },
      _count: { comments: 3, activities: 9 },
    });
    expect(ticket.id).toBe(230);
    expect(ticket.comentarios).toEqual([]);
    expect(ticket.comentariosTotal).toBe(3);
    expect(ticket.actividadesTotal).toBe(9);
  });

  it("plural correcto: 0, 1 y varios", () => {
    expect(plural(1, "llamada resuelta en llamada", "llamadas resueltas en llamada"))
      .toBe("1 llamada resuelta en llamada");
    expect(plural(0, "llamada resuelta en llamada", "llamadas resueltas en llamada"))
      .toBe("0 llamadas resueltas en llamada");
    expect(plural(2, "agente")).toBe("2 agentes");
    expect(plural(1, "vez", "veces")).toBe("1 vez");
    expect(plural(3, "vez", "veces")).toBe("3 veces");
  });
});

describe("cliente sin eventos de llamada", () => {
  it("eventosVisibles oculta LLAMADA solo al cliente", () => {
    const eventos = [
      { tipo: "CREADA" }, { tipo: "LLAMADA" }, { tipo: "ESTADO" },
    ];
    expect(eventosVisibles(eventos, "cliente").map((e) => e.tipo)).toEqual(["CREADA", "ESTADO"]);
    expect(eventosVisibles(eventos, "agente")).toHaveLength(3);
    expect(eventosVisibles(eventos, "coordinador")).toHaveLength(3);
  });

  it("el total del historial se cuenta sobre eventos visibles por rol", async () => {
    // Regresión: cliente con 1 evento visible + 1 llamada interna veía
    // «1 de 2» y un «Mostrar más» que no desplegaba nada.
    const capturar = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const caja: { args?: any } = {};
      const prisma = {
        ticket: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          findUnique: async (args: any) => {
            caja.args = args;
            return {
              id: "seed-ticket-5", comments: [], shipments: [],
              activities: [{ id: "a1", type: "CREADA" }],
              _count: { comments: 0, activities: 1 },
            };
          },
        },
      };
      return { prisma, caja };
    };
    const cliente = capturar();
    const detalleCliente = await cargarDetalle(cliente.prisma, "seed-ticket-5", "cliente");
    expect(cliente.caja.args.include.activities.where).toEqual({ type: { not: "LLAMADA" } });
    expect(cliente.caja.args.include._count.select.activities)
      .toEqual({ where: { type: { not: "LLAMADA" } } });
    expect(detalleCliente._count.activities).toBe(1);
    expect(detalleCliente.activities).toHaveLength(1);

    const agente = capturar();
    await cargarDetalle(agente.prisma, "seed-ticket-5", "agente");
    expect(agente.caja.args.include.activities.where).toBeUndefined();
    expect(agente.caja.args.include._count.select.activities).toBe(true);

    // La UI calcula «Mostrar más» sobre visibles, no sobre el total bruto.
    const modal = leer("src/components/DetalleIncidenciaModal.tsx");
    expect(modal).toContain("historialVisible");
    expect(modal).toContain("(t.actividadesTotal ?? 0) > historialVisible");
  });

  it("la API de detalle excluye LLAMADA para cliente y limita comentarios/histórico", () => {
    const detalle = leer("src/lib/ticket-detalle.ts");
    expect(detalle).toContain('where: { type: { not: "LLAMADA" } }');
    expect(detalle).toContain("take: limiteComentarios");
    expect(detalle).toContain("take: limiteHistorico");
    // Tanda pequeña por defecto (10) y techo claro: nada de traer
    // historiales enormes de golpe.
    expect(limiteDetalle(null)).toBe(10);
    expect(limiteDetalle("20")).toBe(20);
    expect(limiteDetalle("99999")).toBe(50);
    expect(limiteDetalle("2")).toBe(2);
  });
});

describe("APIs escalables y listados limpios", () => {
  it("tickets: sesión, paginación, agregados y sin comentarios/histórico en el listado", () => {
    const api = leer("src/app/api/tickets/route.ts");
    expect(api).toContain('if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 })');
    expect(api).toContain("leerPaginacion");
    expect(api).toContain("metaPaginacion");
    expect(api).toContain("groupBy");
    const get = api.slice(api.indexOf("export async function GET"), api.indexOf("export async function POST"));
    expect(get).not.toContain("comments: {");
    expect(get).not.toContain("activities: { include");
    expect(get).toContain("_count: { select: { comments: true, activities: true } }");
    expect(api).not.toContain("passwordHash: true");
  });

  it("llamadas y coordinación: agregados groupBy y paginación en servidor", () => {
    const calls = leer("src/app/api/calls/route.ts");
    expect(calls).toContain("groupBy");
    expect(calls).toContain("aggregate");
    expect(calls).toContain("pagination");
    expect(calls).toContain("incidenciaPreseleccionada");
    const coord = leer("src/app/api/coordinacion/route.ts");
    expect(coord).toContain("groupBy");
    expect(coord).toContain("filtrarAgentes");
    expect(coord).toContain("paginar");
    expect(coord).not.toContain("ticketInclude");
  });

  it("notificaciones, usuarios y asignables paginados con búsqueda", () => {
    for (const ruta of [
      "src/app/api/notifications/route.ts",
      "src/app/api/admin/users/route.ts",
      "src/app/api/users/assignable/route.ts",
    ]) {
      const api = leer(ruta);
      expect(api).toContain("leerPaginacion");
      expect(api).toContain("pagination");
    }
    expect(leer("src/app/api/users/assignable/route.ts")).toContain("contains: q");
    expect(leer("src/app/api/admin/users/route.ts")).toContain("contains: q");
  });

  it("índices Prisma para filtros y ordenación frecuentes", () => {
    const schema = leer("prisma/schema.prisma");
    for (const indice of [
      "@@index([status, createdAt])",
      "@@index([assigneeId, status])",
      "@@index([creatorId, createdAt])",
      "@@index([category, createdAt])",
      "@@index([outcome, callbackAt])",
      "@@index([agentId, createdAt])",
      "@@index([ticketId, createdAt])",
      "@@index([role, name])",
    ]) expect(schema).toContain(indice);
  });

  it("seed de volumen solo manual con confirmación, fuera de vercel-build", () => {
    const script = leer("prisma/seed-volumen.mjs");
    expect(script).toContain('TICKETLAB_SEED_VOLUMEN !== "confirmo"');
    expect(script).toContain("process.env.VERCEL");
    expect(script).toContain("skipDuplicates: true");
    const pkg = JSON.parse(leer("package.json")) as { scripts: Record<string, string> };
    expect(pkg.scripts["seed:volumen"]).toContain("seed-volumen");
    expect(pkg.scripts["vercel-build"]).not.toContain("volumen");
    expect(leer("prisma/seed.mjs")).not.toContain("vol-ticket");
  });
});

describe("popup Ver y listados sin historial de entrada", () => {
  it("dashboard: resumen limpio, botón Ver, tabla/tarjetas y paginación", () => {
    const page = leer("src/app/page.tsx");
    expect(page).toContain("DetalleIncidenciaModal");
    expect(page).toContain("aria-label={`Ver avería");
    expect(page).toMatch(/>\s*Ver\s*<\/button>/);
    expect(page).toContain("SelectorVista");
    expect(page).toContain("ControlesPaginacion");
    expect(page).toContain("Limpiar filtros");
    // Sin historial ni comentarios pintados en el listado.
    expect(page).not.toContain("Historial</p>");
    expect(page).not.toContain("t.comentarios.map");
    expect(page).not.toContain("PlantillasRespuesta");
    expect(page).toContain("ticketlab:vista-incidencias");
  });

  it("popup accesible con toda la info, acciones y carga bajo demanda", () => {
    const modal = leer("src/components/DetalleIncidenciaModal.tsx");
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain('e.key === "Escape"');
    expect(modal).toContain("Cerrar detalle de la avería");
    expect(modal).toContain("document.body.style.overflow");
    expect(modal).toContain("focoPrevio");
    expect(modal).toContain("/api/tickets/${resumen.apiId}/detalle?tipo=");
    expect(modal).toContain("Abrir página completa");
    expect(modal).toContain("Registrar llamada");
    expect(modal).toContain("PlantillasRespuesta");
    expect(modal).toContain("Historial");
    expect(modal).toContain("Cargar más comentarios");
    expect(modal).toContain("Cargar más historial");
    // Cliente: sin sección de llamadas ni filtro de llamadas.
    expect(modal).toContain('user.rol !== "cliente" && t.apiId');
    expect(modal).toContain("eventosVisibles");
    expect(modal).toContain('user.rol !== "cliente" && <option value="LLAMADA">');
  });

  it("popup Ver grande en PC, con bordes y aire interior", () => {
    // Petición de Adrian (2026-12-22): el recuadro se veía pequeño
    // para tanta información y casi sin bordes laterales/superior.
    const css = leer("src/app/globals.css");
    const modal = leer("src/components/DetalleIncidenciaModal.tsx");
    const coord = leer("src/app/coordinacion/page.tsx");
    // Panel compartido: ancho de PC, margen exterior y borde presente.
    expect(css).toContain(".modal-panel");
    expect(css).toContain("max-w-[min(72rem,94vw)]");
    expect(css).toContain("border-2 border-foreground/60");
    expect(css).toContain("lg:max-h-[calc(100dvh-4rem)]");
    expect(css).toContain("scrollbar-gutter: stable");
    expect(css).toContain("sm:px-8");
    // Ambos popups usan el mismo panel; ya no el ancho pequeño.
    for (const fuente of [modal, coord]) {
      expect(fuente).toContain('className="modal-overlay"');
      expect(fuente).toContain('className="modal-panel"');
      expect(fuente).toContain('className="modal-cabecera"');
      expect(fuente).toContain('className="modal-cuerpo"');
      expect(fuente).not.toContain("max-w-3xl");
      expect(fuente).not.toContain("max-w-2xl flex-col");
    }
    // El ancho se aprovecha: secciones en dos columnas en PC.
    expect(modal).toContain("xl:grid-cols-6");
    expect(modal.match(/xl:grid-cols-2/g)?.length).toBeGreaterThanOrEqual(2);
    expect(coord).toContain("lg:grid-cols-6");
  });

  it("tablas de coordinación y llamadas encajan en PC sin scroll horizontal", () => {
    // Regresión: min-w-[820px] + layout automático + nowrap desbordaba
    // el contenedor en PC y dejaba Ver/incidencia fuera de pantalla.
    const coord = leer("src/app/coordinacion/page.tsx");
    const ui = leer("src/components/LlamadasUI.tsx");
    for (const fuente of [coord, ui]) {
      expect(fuente).toContain("table-fixed");
      expect(fuente).toContain('min-w-[720px]');
      expect(fuente).not.toContain('min-w-[820px]');
    }
    // Coordinación: anchos relativos que suman 100 y Ver siempre visible.
    expect(coord).toContain('w-[19%]');
    expect(coord).toContain('w-[8%] whitespace-nowrap px-3 py-3">Acciones');
    expect(coord).not.toContain('hidden whitespace-nowrap px-4 py-3 xl:table-cell">Última actividad');
    expect(coord).toContain("fechaPartes");
    // Llamadas: incidencia visible sin depender de xl ni de scroll.
    expect(ui).toContain('w-[8%] whitespace-nowrap px-3 py-3">Incidencia');
    expect(ui).not.toContain('hidden whitespace-nowrap px-4 py-3 xl:table-cell">Incidencia');
    expect(ui).toContain("Cliente / agente");
  });

  it("coordinación y llamadas: Ver, vistas, filtros y concordancia", () => {
    const coord = leer("src/app/coordinacion/page.tsx");
    expect(coord).toContain("DetalleAgenteModal");
    expect(coord).toContain("aria-label={`Ver detalle de ${a.nombre}`}");
    expect(coord).toContain("FILTROS_AGENTES");
    expect(coord).toContain("plural(t.llamadasResueltas");
    expect(coord).not.toContain("llamadas resueltas en llamada\n");
    const llamadas = leer("src/app/llamadas/page.tsx");
    expect(llamadas).toContain("TablaLlamadas");
    expect(llamadas).toContain("ControlesScrollProgresivo");
    expect(llamadas).toContain("filtroAgente");
    const ui = leer("src/components/LlamadasUI.tsx");
    expect(ui).toContain("numeroIncidencia(incidencia.number)");
    expect(ui).toContain("/api/tickets?q=");
  });
});
