import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RESULTADOS_LLAMADA, TIPIFICACIONES, desglosePorTipificacion,
  esRellamadaPendiente, etiquetaResultado, etiquetaTipificacion,
  filtrarLlamadas, llamadaDesdeApi, metricasLlamadas, validarNuevaLlamada,
} from "../llamadas";
import { puedeVerLlamadas, puedeVerLlamadasApi } from "../roles";
import { metricasCoordinacion } from "../coordinacion";
import type { RegistroLlamada } from "../model";

const ahora = new Date("2026-12-20T22:00:00Z");
const futura = new Date(ahora.getTime() + 24 * 3600000).toISOString();
const pasada = new Date(ahora.getTime() - 24 * 3600000).toISOString();

const valida = {
  direction: "ENTRANTE", category: "SIN_CONEXION",
  outcome: "RESUELTA_EN_LLAMADA", customer: "Cliente demo A",
  summary: "Se reinició el router y volvió la conexión.",
  nextAction: "Ninguna", durationMin: 8, ticketId: null, callbackAt: "",
};

const llamada = (p: Partial<RegistroLlamada>): RegistroLlamada => ({
  id: "c1", direccion: "ENTRANTE", tipificacion: "WIFI",
  resultado: "RESUELTA_EN_LLAMADA", cliente: "Cliente demo A",
  resumen: "Resumen", proximaAccion: null, duracionMin: 10,
  rellamadaEn: null, agente: "Sara", agenteId: "u-tecnico",
  incidenciaId: null, incidenciaNumero: null, incidenciaTitulo: null,
  fecha: "2026-12-20T20:00:00Z", ...p,
});

describe("tipificación y registro de llamada: catálogo y roles", () => {
  it("tipificaciones y resultados genéricos de soporte con etiqueta en español", () => {
    expect(TIPIFICACIONES.map((t) => t.etiqueta)).toEqual([
      "Sin conexión", "Velocidad lenta", "Wi-Fi", "TV / decodificador",
      "Móvil / SIM", "Envío de equipo", "Estado de incidencia", "Consulta general",
    ]);
    expect(RESULTADOS_LLAMADA.map((r) => r.etiqueta)).toEqual([
      "Resuelta en llamada", "Incidencia creada", "Escalada a N2",
      "Rellamada programada", "Cliente no contesta", "Derivada a otro equipo",
    ]);
    expect(etiquetaTipificacion("WIFI")).toBe("Wi-Fi");
    expect(etiquetaResultado("ESCALADA_N2")).toBe("Escalada a N2");
  });

  it("solo agente, coordinador y admin ven el registro (cliente no)", () => {
    expect(puedeVerLlamadas("agente")).toBe(true);
    expect(puedeVerLlamadas("coordinador")).toBe(true);
    expect(puedeVerLlamadas("admin")).toBe(true);
    expect(puedeVerLlamadas("cliente")).toBe(false);
    expect(puedeVerLlamadasApi("TECNICO")).toBe(true);
    expect(puedeVerLlamadasApi("CLIENTE")).toBe(false);
    expect(puedeVerLlamadasApi(undefined)).toBe(false);
  });
});

describe("validación de nueva llamada", () => {
  it("acepta una llamada válida y normaliza opcionales", () => {
    const v = validarNuevaLlamada({ ...valida, customer: "  ", nextAction: "" }, ahora);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.datos.customer).toBeNull();
      expect(v.datos.nextAction).toBeNull();
      expect(v.datos.callbackAt).toBeNull();
      expect(v.datos.durationMin).toBe(8);
    }
  });

  it("rechaza tipificación, resultado y dirección no válidos", () => {
    expect(validarNuevaLlamada({ ...valida, category: "OTRA" }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...valida, outcome: "OTRO" }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...valida, direction: "INTERNA" }, ahora).ok).toBe(false);
  });

  it("resumen obligatorio y con longitud razonable", () => {
    expect(validarNuevaLlamada({ ...valida, summary: "  " }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...valida, summary: "x".repeat(1001) }, ahora).ok).toBe(false);
  });

  it("duración entera entre 1 y 240 minutos", () => {
    for (const durationMin of [0, 241, 2.5, "abc", ""])
      expect(validarNuevaLlamada({ ...valida, durationMin }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...valida, durationMin: "12" }, ahora).ok).toBe(true);
    expect(validarNuevaLlamada({ ...valida, durationMin: 240 }, ahora).ok).toBe(true);
  });

  it("rellamada programada exige fecha futura", () => {
    const base = { ...valida, outcome: "RELLAMADA_PROGRAMADA" };
    expect(validarNuevaLlamada({ ...base, callbackAt: "" }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...base, callbackAt: pasada }, ahora).ok).toBe(false);
    expect(validarNuevaLlamada({ ...base, callbackAt: "no-es-fecha" }, ahora).ok).toBe(false);
    const v = validarNuevaLlamada({ ...base, callbackAt: futura }, ahora);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.datos.callbackAt?.toISOString()).toBe(futura);
  });

  it("mapea la API sin exponer datos sensibles", () => {
    const l = llamadaDesdeApi({
      id: "c9", direction: "SALIENTE", category: "ENVIO_EQUIPO",
      outcome: "CLIENTE_NO_CONTESTA", customer: "Cliente demo D",
      summary: "No contestó", nextAction: "Reintentar", durationMin: 2,
      callbackAt: null, agentId: "u-coordinador",
      agent: { id: "u-coordinador", name: "Marta", username: "mlopez", role: "COORDINADOR" },
      ticketId: "seed-ticket-8",
      ticket: { id: "seed-ticket-8", number: 8, title: "El mando del televisor no responde" },
      createdAt: "2026-12-20T18:00:00Z",
    });
    expect(l).toMatchObject({
      tipificacion: "ENVIO_EQUIPO", resultado: "CLIENTE_NO_CONTESTA",
      agente: "Marta", incidenciaNumero: 8,
    });
    expect(JSON.stringify(l)).not.toContain("passwordHash");
  });
});

describe("métricas, desglose y filtros de llamadas", () => {
  const llamadas = [
    llamada({ id: "1", tipificacion: "WIFI", resultado: "RESUELTA_EN_LLAMADA", duracionMin: 9 }),
    llamada({ id: "2", tipificacion: "SIN_CONEXION", resultado: "INCIDENCIA_CREADA", duracionMin: 12, cliente: "Laura G. (demo)" }),
    llamada({ id: "3", tipificacion: "ESTADO_INCIDENCIA", resultado: "RELLAMADA_PROGRAMADA", duracionMin: 6, rellamadaEn: futura, agente: "Marta", agenteId: "u-coordinador" }),
    llamada({ id: "4", tipificacion: "WIFI", resultado: "RELLAMADA_PROGRAMADA", duracionMin: 4, rellamadaEn: pasada }),
  ];

  it("total, resueltas, rellamadas pendientes y duración media", () => {
    expect(metricasLlamadas(llamadas, ahora)).toEqual({
      total: 4, resueltasEnLlamada: 1, rellamadasPendientes: 1, duracionMediaMin: 7.8,
    });
    expect(metricasLlamadas([], ahora).duracionMediaMin).toBeNull();
    expect(esRellamadaPendiente(llamadas[2], ahora)).toBe(true);
    expect(esRellamadaPendiente(llamadas[3], ahora)).toBe(false);
  });

  it("desglose por tipificación ordenado con porcentajes", () => {
    const d = desglosePorTipificacion(llamadas);
    expect(d[0]).toEqual({ id: "WIFI", etiqueta: "Wi-Fi", total: 2, porcentaje: 50 });
    expect(d).toHaveLength(TIPIFICACIONES.length);
    expect(d.reduce((s, x) => s + x.total, 0)).toBe(4);
  });

  it("filtra por búsqueda, tipificación y resultado", () => {
    expect(filtrarLlamadas(llamadas, "laura", "TODAS", "TODOS")).toHaveLength(1);
    expect(filtrarLlamadas(llamadas, "", "WIFI", "TODOS")).toHaveLength(2);
    expect(filtrarLlamadas(llamadas, "", "TODAS", "RELLAMADA_PROGRAMADA")).toHaveLength(2);
    expect(filtrarLlamadas(llamadas, "marta", "ESTADO_INCIDENCIA", "RELLAMADA_PROGRAMADA")).toHaveLength(1);
    expect(filtrarLlamadas(llamadas, "nada", "TODAS", "TODOS")).toHaveLength(0);
  });

  it("coordinación cuenta llamadas por agente sin tocar gestiones", () => {
    const personas = [
      { id: "u-tecnico", nombre: "Sara", usuario: "sruiz", rol: "agente" as const },
      { id: "u-coordinador", nombre: "Marta", usuario: "mlopez", rol: "coordinador" as const },
    ];
    const { agentes, totales } = metricasCoordinacion([], personas, ahora, [
      { agenteId: "u-tecnico", resultado: "RESUELTA_EN_LLAMADA", duracionMin: 9, fecha: "2026-12-20T17:00:00Z", rellamadaEn: null },
      { agenteId: "u-tecnico", resultado: "ESCALADA_N2", duracionMin: 18, fecha: "2026-12-20T18:00:00Z", rellamadaEn: null },
      { agenteId: "u-coordinador", resultado: "RELLAMADA_PROGRAMADA", duracionMin: 6, fecha: "2026-12-20T21:00:00Z", rellamadaEn: futura },
    ]);
    const sara = agentes.find((a) => a.nombre === "Sara")!;
    const marta = agentes.find((a) => a.nombre === "Marta")!;
    expect(sara).toMatchObject({ llamadas: 2, llamadasResueltas: 1, rellamadasPendientes: 0, duracionMediaLlamadaMin: 13.5, gestiones: 0 });
    expect(marta).toMatchObject({ llamadas: 1, rellamadasPendientes: 1, duracionMediaLlamadaMin: 6 });
    expect(totales).toMatchObject({ llamadas: 3, llamadasResueltas: 1, rellamadasPendientes: 1 });
  });
});

describe("llamadas: skeleton, API y seed", () => {
  const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");

  it("skeleton propio de /llamadas según sesión, nunca el del dashboard", () => {
    const loading = leer("src/app/llamadas/loading.tsx");
    expect(loading).toContain("SesionRequeridaSkeleton");
    expect(loading).toContain("<LlamadasSkeleton />");
    expect(loading).not.toContain("DashboardSkeleton");
    expect(leer("src/components/Cargando.tsx")).toContain("export function LlamadasSkeleton");
  });

  it("API protegida: 401 sin sesión, 403 cliente, sin passwordHash", () => {
    const api = leer("src/app/api/calls/route.ts");
    expect(api).toContain("status: 401");
    expect(api).toContain("status: 403");
    expect(api).toContain("puedeVerLlamadasApi");
    expect(api).not.toContain("passwordHash: true");
    expect(api).toContain("La incidencia vinculada no existe.");
  });

  it("seed con seis llamadas demo solo si faltan", () => {
    const seed = leer("prisma/seed.mjs");
    for (let i = 1; i <= 6; i++) expect(seed).toContain(`seed-call-${i}`);
    expect(seed).toContain("crearSiFalta(prisma.callLog");
    expect(seed).toContain('outcome: "RELLAMADA_PROGRAMADA"');
    expect(seed).toContain('outcome: "RESUELTA_EN_LLAMADA"');
    expect(seed).toContain('outcome: "ESCALADA_N2"');
    expect(seed).toContain('ticketId: "seed-ticket-5"');
  });
});
