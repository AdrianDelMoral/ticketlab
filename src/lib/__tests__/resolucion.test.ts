import { describe, expect, it } from "vitest";
import {
  estadoTrasReapertura, formatearDuracion, tieneEnvioEnCurso,
  tiempoMedioResolucionMs, tiempoResolucionMs, validarNuevoEnvio,
  validarPatchEnvio, validarReapertura,
} from "../resolucion";
import { filtrarTickets } from "../ticket-utils";
import type { Ticket } from "../model";

const base: Ticket = {
  id: 1, titulo: "Router", cliente: "Laura", categoria: "Red", prioridad: "Media",
  estado: "Resuelta", tecnico: "Sara", asignadoId: "u1", descripcion: "",
  creadaEn: "2026-12-18T10:00:00Z", resueltaEn: "2026-12-19T10:00:00Z",
  comentarios: [], actividades: [],
};

describe("reapertura con motivo", () => {
  it("exige motivo válido y detalle si es otro", () => {
    expect(validarReapertura({}).ok).toBe(false);
    expect(validarReapertura({ motivo: "INVENTADO" }).ok).toBe(false);
    expect(validarReapertura({ motivo: "OTRO" }).ok).toBe(false);
    expect(validarReapertura({ motivo: "OTRO", detalle: "Se cerró por error" }).ok).toBe(true);
    expect(validarReapertura({ motivo: "SIGUE_FALLANDO" }).ok).toBe(true);
    expect(validarReapertura({ motivo: "sin_confirmar", detalle: "x".repeat(501) }).ok).toBe(false);
  });
  it("vuelve a En curso con asignado y a Abierta sin asignado", () => {
    expect(estadoTrasReapertura("u1")).toBe("EN_CURSO");
    expect(estadoTrasReapertura(null)).toBe("ABIERTA");
    expect(estadoTrasReapertura(undefined)).toBe("ABIERTA");
  });
});

describe("tiempo de resolución", () => {
  it("sin histórico usa creación a resolución", () => {
    expect(tiempoResolucionMs(base)).toBe(24 * 3600000);
    expect(tiempoResolucionMs({ ...base, estado: "Abierta" })).toBeNull();
  });
  it("con reapertura no cuenta el tiempo que pasó resuelta", () => {
    const t: Ticket = {
      ...base,
      resueltaEn: "2026-12-20T22:00:00Z",
      reaperturas: 1,
      actividades: [
        { id: "a1", tipo: "ESTADO", descripcion: "Sara cambió el estado a Resuelta", autor: "Sara", fecha: "2026-12-19T10:00:00Z" },
        { id: "a2", tipo: "REAPERTURA", descripcion: "Laura reabrió la incidencia: Sigue fallando", autor: "Laura", fecha: "2026-12-20T10:00:00Z" },
        { id: "a3", tipo: "ESTADO", descripcion: "Sara cambió el estado a Resuelta", autor: "Sara", fecha: "2026-12-20T22:00:00Z" },
      ],
    };
    // 24 h hasta la primera resolución + 12 h tras reabrir = 36 h.
    expect(tiempoResolucionMs(t)).toBe(36 * 3600000);
  });
  it("tiempo medio y formato legible en español", () => {
    const otra: Ticket = { ...base, id: 2, resueltaEn: "2026-12-18T22:00:00Z" };
    expect(tiempoMedioResolucionMs([base, otra])).toBe(18 * 3600000);
    expect(tiempoMedioResolucionMs([])).toBeNull();
    expect(formatearDuracion(30 * 60000)).toBe("30 min");
    expect(formatearDuracion(5.5 * 3600000)).toBe("5 h 30 min");
    expect(formatearDuracion(60 * 3600000)).toBe("2 d 12 h");
    expect(formatearDuracion(null)).toBe("—");
  });
});

describe("envíos de equipos", () => {
  it("valida tipo, estado, seguimiento y nota", () => {
    expect(validarNuevoEnvio({ type: "ROUTER" }).ok).toBe(true);
    expect(validarNuevoEnvio({ type: "SIM", status: "ENVIADO", tracking: "ES1" }).ok).toBe(true);
    expect(validarNuevoEnvio({ type: "NEVERA" }).ok).toBe(false);
    expect(validarNuevoEnvio({ type: "MANDO", status: "VOLANDO" }).ok).toBe(false);
    expect(validarPatchEnvio({ status: "ENTREGADO" }).ok).toBe(true);
    expect(validarPatchEnvio({}).ok).toBe(false);
  });
  it("filtro de incidencias con envío en curso", () => {
    const conEnvio: Ticket = {
      ...base, estado: "En curso",
      envios: [{ id: "e1", tipo: "ROUTER", estado: "ENVIADO", autor: "Sara", fecha: "2026-12-20T10:00:00Z" }],
    };
    const entregado: Ticket = {
      ...base, id: 2, estado: "En curso",
      envios: [{ id: "e2", tipo: "SIM", estado: "ENTREGADO", autor: "Sara", fecha: "2026-12-20T10:00:00Z" }],
    };
    expect(tieneEnvioEnCurso(conEnvio)).toBe(true);
    expect(tieneEnvioEnCurso(entregado)).toBe(false);
    const lista = filtrarTickets([conEnvio, entregado], "", "Todas", "todas", false, new Date(), true);
    expect(lista.map((t) => t.id)).toEqual([1]);
  });
});
