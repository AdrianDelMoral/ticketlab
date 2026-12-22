import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  TANDA_DETALLE, acumularSinDuplicados, esRespuestaVigente,
  fusionarCronologico, hayMasPorCargar, siguientePagina,
} from "../scroll-progresivo";
import { TAMANOS_PAGINA, textoCargados } from "../paginacion";
import { cargarTandaDetalle, limiteDetalle } from "../ticket-detalle";
import { generarHistoricasDemo } from "../../../prisma/historicas-demo.mjs";

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");

describe("carga progresiva al hacer scroll", () => {
  it("acumula tandas sin duplicados y conserva el orden", () => {
    const primera = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const segunda = [{ id: "c" }, { id: "d" }, { id: "e" }];
    expect(acumularSinDuplicados(primera, segunda, (x) => x.id).map((x) => x.id))
      .toEqual(["a", "b", "c", "d", "e"]);
    // Reinicio al filtrar: la primera tanda sustituye, no acumula.
    expect(acumularSinDuplicados([], segunda, (x) => x.id)).toHaveLength(3);
  });

  it("fin de lista y siguiente página", () => {
    expect(hayMasPorCargar(10, 80)).toBe(true);
    expect(hayMasPorCargar(80, 80)).toBe(false);
    expect(hayMasPorCargar(0, 0)).toBe(false);
    expect(siguientePagina(1, 10, 80)).toBe(2);
    expect(siguientePagina(8, 80, 80)).toBeNull();
    expect(siguientePagina(1, 5, 5)).toBeNull();
  });

  it("guarda anti-obsoletos: solo vale la secuencia actual", () => {
    expect(esRespuestaVigente(3, 3)).toBe(true);
    expect(esRespuestaVigente(2, 3)).toBe(false);
  });

  it("fusiona tandas de detalle en orden cronológico sin duplicar", () => {
    const recientes = [
      { id: "3", fecha: "2026-12-03" }, { id: "4", fecha: "2026-12-04" },
    ];
    const anteriores = [
      { id: "1", fecha: "2026-12-01" }, { id: "3", fecha: "2026-12-03" },
    ];
    expect(
      fusionarCronologico(recientes, anteriores, (x) => x.id, (x) => x.fecha)
        .map((x) => x.id),
    ).toEqual(["1", "3", "4"]);
  });

  it("tamaños de tanda con 5 para probar con la demo y texto cargados", () => {
    expect(TAMANOS_PAGINA).toEqual([5, 10, 25, 50]);
    expect(textoCargados(10, 80, "avería")).toBe("Mostrando 10 de 80 averías");
    expect(textoCargados(1, 1, "agente")).toBe("Mostrando 1 de 1 agente");
    expect(textoCargados(0, 0, "llamada")).toBe("Sin llamadas");
    expect(TANDA_DETALLE).toBe(10);
    expect(limiteDetalle(null)).toBe(10);
    expect(limiteDetalle("99999")).toBe(50);
  });

  it("tanda de detalle: cliente sin eventos de llamada ni en el total", async () => {
    const caja: { args?: Record<string, unknown> } = {};
    const prisma = {
      activity: {
        findMany: async (args: Record<string, unknown>) => {
          caja.args = args;
          return [{ id: "a1", type: "CREADA" }];
        },
        count: async (args: Record<string, unknown>) => {
          expect(args.where).toMatchObject({ type: { not: "LLAMADA" } });
          return 1;
        },
      },
    };
    const tanda = await cargarTandaDetalle(prisma, "t1", "cliente", "historial", 2);
    expect(caja.args?.where).toMatchObject({ type: { not: "LLAMADA" } });
    expect(caja.args?.skip).toBe(10);
    expect(caja.args?.take).toBe(10);
    expect(tanda.total).toBe(1);
    expect(tanda.items).toHaveLength(1);
  });

  it("sentinel, content-visibility y resumen=0 en las pantallas", () => {
    const listados = leer("src/components/ListadosUI.tsx");
    expect(listados).toContain("IntersectionObserver");
    expect(listados).toContain("ControlesScrollProgresivo");
    expect(listados).toContain("Ya están todas");
    expect(listados).toContain("Cargar más");
    const css = leer("src/app/globals.css");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("contain-intrinsic-size");
    for (const ruta of [
      "src/app/page.tsx", "src/app/coordinacion/page.tsx", "src/app/llamadas/page.tsx",
    ]) {
      const pagina = leer(ruta);
      expect(pagina).toContain("ControlesScrollProgresivo");
      if (!ruta.includes("llamadas")) expect(pagina).toContain("diferido-");
      expect(pagina).toContain("esRespuestaVigente");
    }
    expect(leer("src/app/page.tsx")).toContain('params.set("resumen", "0")');
    expect(leer("src/app/llamadas/page.tsx")).toContain('q.set("resumen", "0")');
    expect(leer("src/components/LlamadasUI.tsx")).toContain("diferido-");
    expect(leer("src/components/DetalleIncidenciaModal.tsx")).toContain("SentinelCarga");
    expect(leer("src/app/incidencias/[id]/page.tsx")).toContain("SentinelCarga");
    expect(leer("src/app/api/tickets/route.ts")).toContain('get("resumen")');
    expect(leer("src/app/api/calls/route.ts")).toContain('get("resumen")');
  });

  it("selector buscable compacto: portal alineado a la derecha, una línea y teclado", () => {
    const listados = leer("src/components/ListadosUI.tsx");
    // Panel en portal con posición fija: no lo recorta la tabla ni el popup.
    expect(listados).toContain("createPortal");
    expect(listados).toContain("selector-panel fixed");
    expect(listados).toContain("Math.min(288, window.innerWidth - 16)");
    expect(listados).toContain("rect.right - ancho");
    // Abre hacia arriba cuando no cabe abajo y cierra con Esc/fuera.
    expect(listados).toContain("haciaArriba");
    expect(listados).toContain('e.key === "Escape"');
    expect(listados).toContain('e.key === "ArrowDown"');
    expect(listados).toContain("aria-activedescendant");
    expect(listados).toContain("Sin resultados");
    // Ya no es el panel enorme anclado a la izquierda de la captura.
    expect(listados).not.toContain("absolute left-0 top-full z-30 mt-2 grid w-72");
    expect(listados).not.toContain("focus:border-primary");
    const css = leer("src/app/globals.css");
    expect(css).toContain(".selector-panel");
    expect(css).toContain("border-2 border-foreground/50");
    expect(css).toContain("box-shadow: 6px 6px 0 0 var(--color-border)");
    expect(css).toContain(".selector-lista");
    expect(css).toContain("max-h-60");
    expect(css).toContain(".selector-opcion");
    expect(css).toContain("h-10");
    expect(css).toContain("focus:border-ring");
    expect(css).not.toContain("focus:border-primary");
    // Mismo patrón en el selector de incidencia vinculada de llamadas.
    const llamadas = leer("src/components/LlamadasUI.tsx");
    expect(llamadas).toContain("selector-panel absolute");
    expect(llamadas).toContain("selectorArriba");
    expect(llamadas).toContain("Sin resultados");
  });

  it("opción C: fila mínima Ver + tres puntos, tabla sin scroll lateral", () => {
    const dashboard = leer("src/app/page.tsx");
    const listados = leer("src/components/ListadosUI.tsx");
    const css = leer("src/app/globals.css");
    // Tabla fija que encaja entera: sin min-width ni scroll lateral,
    // prioridad en el subtítulo y acciones estrechas.
    expect(dashboard).toContain("table-fixed");
    expect(dashboard).toContain("overflow-hidden");
    expect(dashboard).not.toContain("overflow-x-auto");
    expect(dashboard).not.toContain("min-w-[720px]");
    expect(dashboard).not.toContain("w-[27rem]");
    expect(dashboard).toContain("Prioridad {t.prioridad}");
    // Fila: Ver + menú «···»; fuera selectores y papelera sueltos.
    expect(dashboard).toContain("<MenuMasOpciones");
    expect(dashboard).toContain('className="btn-primary h-9');
    expect(dashboard).not.toContain("aria-label={`Estado de la avería");
    expect(dashboard).not.toContain("title=\"Borrar incidencia\"");
    expect(dashboard).not.toContain("window.confirm");
    expect(dashboard).toContain("ConfirmarBorradoAveria");
    // Botón tres puntos accesible, no «Más opciones» de texto.
    expect(listados).toContain("export function MenuMasOpciones");
    expect(listados).toContain('aria-haspopup="menu"');
    expect(listados).toContain("aria-expanded={abierto}");
    expect(listados).toContain("aria-label={`Más opciones de la avería");
    expect(listados).toContain('<span aria-hidden="true">···</span>');
    expect(listados).not.toContain(">Más opciones</button>");
    // Menú como el ejemplo: estado con chips, asignar, llamada, borrar.
    for (const texto of ["Cambiar estado", "Asignar a…", "Registrar llamada", "Borrar avería", "Sin asignar"])
      expect(listados).toContain(texto);
    expect(listados).toContain('role="menuitemradio"');
    expect(listados).toContain("Reabrir con motivo en Ver");
    // Asignar dentro del menú: misma lista/estilo que el selector
    // actual (componente compartido), no chips con el primer nombre.
    expect(listados).toContain("function ListaAsignables");
    expect(listados.match(/<ListaAsignables/g)).toHaveLength(2);
    expect(listados).toContain('id={`${id}-asignar`}');
    expect(listados).toContain('placeholder="Buscar agente…"');
    expect(listados).toContain("selector-avatar");
    expect(listados).toContain("usuario ?? \"sin usuario\"} · ${p.rol}");
    expect(listados).not.toContain("persona.nombre.split");
    expect(css).toContain('.selector-opcion[aria-selected="true"] { @apply bg-muted; }');
    // Roles: cliente sin llamada; asignar solo quien puede reasignar.
    expect(dashboard).toContain("puedeVerLlamadas(user.rol)");
    expect(dashboard).toContain("puedeReasignar(user.rol) && !modoLocal");
    expect(dashboard).toContain("puedeCambiarEstado(user.rol)");
    // Panel alineado a la derecha, hacia arriba si no cabe, Esc/fuera.
    expect(listados).toContain("selector-panel menu-panel fixed");
    expect(listados).toContain("haciaArriba");
    expect(css).toContain(".menu-panel");
    expect(css).toContain("scrollbar-gutter: stable");
  });

  it("Esc cierra menú y selectores esté el foco donde esté", () => {
    const listados = leer("src/components/ListadosUI.tsx");
    const llamadas = leer("src/components/LlamadasUI.tsx");
    // Causa del defecto: el onKeyDown vivía en el panel, pero al
    // abrir el panel aún no existe (posición calculada después) y
    // el foco quedaba en el botón «···», fuera del panel.
    // Corrección: Esc en captura a nivel documento en los tres
    // desplegables, con stopPropagation para no cerrar el popup
    // contenedor y devolviendo el foco al botón/input.
    expect(listados.match(/addEventListener\("keydown", alTecla\w*, true\)/g)).toHaveLength(2);
    expect(listados).toContain("e.stopPropagation();\n      cerrar(true);");
    expect(listados).toContain("focoInicialHecho");
    expect(llamadas).toContain('addEventListener("keydown", alTecla, true)');
    expect(llamadas).toContain("entradaIncidencia.current?.focus");
  });
});

describe("interacciones históricas demo del seed", () => {
  const historicas = generarHistoricasDemo();
  const tickets = historicas.tickets;

  it("70 nuevas: 12 de 2024, 24 de 2025 y 34 de 2026, sin futuro", () => {
    expect(tickets).toHaveLength(70);
    const porAno: Record<string, number> = {};
    for (const t of tickets) porAno[t.createdAt.slice(0, 4)] = (porAno[t.createdAt.slice(0, 4)] ?? 0) + 1;
    expect(porAno).toEqual({ "2024": 12, "2025": 24, "2026": 34 });
    const meses2026 = new Set(
      tickets.filter((t: { createdAt: string }) => t.createdAt.startsWith("2026"))
        .map((t: { createdAt: string }) => t.createdAt.slice(5, 7)),
    );
    expect(meses2026.size).toBe(12);
    for (const t of tickets)
      expect(t.createdAt <= "2026-12-22T23:59:59").toBe(true);
    expect(new Set(tickets.map((t: { id: string }) => t.id)).size).toBe(70);
    expect(new Set(tickets.map((t: { title: string }) => t.title)).size).toBe(70);
  });

  it("mezcla de averías e interacciones de ayuda con categorías nuevas", () => {
    const interacciones = tickets.filter((t: { esInteraccion: boolean }) => t.esInteraccion);
    expect(interacciones.length).toBeGreaterThanOrEqual(25);
    expect(tickets.length - interacciones.length).toBeGreaterThanOrEqual(35);
    const titulos = tickets.map((t: { title: string }) => t.title).join(" | ");
    for (const esperado of ["Netflix", "HBO", "Disney+", "Amazon Prime", "Wi-Fi"])
      expect(titulos).toContain(esperado);
    const categorias = new Set(tickets.map((t: { categoria: string }) => t.categoria));
    for (const c of ["Consulta", "Activación", "Configuración"])
      expect(categorias.has(c)).toBe(true);
    // Interacciones: prioridad baja/media y resolución el mismo día.
    for (const t of interacciones) {
      expect(["BAJA", "MEDIA"]).toContain(t.priority);
      if (t.resolvedAt)
        expect(t.resolvedAt.slice(0, 10) >= t.createdAt.slice(0, 10)).toBe(true);
    }
  });

  it("estados coherentes: casi todo resuelto, sin decenas fuera de SLA", () => {
    const abiertas = tickets.filter((t: { status: string }) => t.status !== "RESUELTA");
    expect(abiertas.length).toBeLessThanOrEqual(2);
    for (const t of tickets) {
      if (t.status === "RESUELTA") {
        expect(t.resolvedAt).toBeTruthy();
        expect(t.resolvedAt >= t.createdAt).toBe(true);
        expect(t.assigneeId).toBeTruthy();
      }
    }
    // Cada una con historial de creación y parte con comentario/envío/llamada.
    const creadas = historicas.actividades.filter((a: { type: string }) => a.type === "CREADA");
    expect(creadas).toHaveLength(70);
    expect(historicas.comentarios.length).toBeGreaterThan(30);
    expect(historicas.envios.length).toBeGreaterThan(3);
    expect(historicas.llamadas.length).toBeGreaterThan(5);
  });

  it("seed por lotes solo-si-falta, sin upsert ni hashes", () => {
    const seed = leer("prisma/seed.mjs");
    expect(seed).toContain("generarHistoricasDemo");
    expect(seed).toContain("createMany");
    expect(seed).toContain("skipDuplicates: true");
    expect(seed).not.toContain(".upsert(");
    expect(seed).toContain('"Consulta", "Activación", "Configuración"');
  });
});
