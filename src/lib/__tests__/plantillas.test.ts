import { describe, expect, it } from "vitest";
import {
  PLANTILLAS_FIJAS, etiquetaHistorico, filtrarHistorico,
  historicoCompleto, renderPlantilla, validarPlantilla,
} from "../plantillas";
import type { Ticket } from "../model";

const ticket = (extra: Partial<Ticket> = {}): Ticket => ({
  id: 1, titulo: "No entra", descripcion: "", cliente: "Laura García",
  categoria: "Acceso", prioridad: "Alta", estado: "Abierta",
  tecnico: "Sin asignar", creadaEn: "2026-12-17T10:00:00.000Z",
  comentarios: [],
  actividades: [
    { id: "a2", tipo: "ESTADO", descripcion: "Sara cambió el estado a En curso", autor: "Sara", fecha: "2026-12-17T12:00:00.000Z" },
    { id: "a1", tipo: "CREADA", descripcion: "Laura creó la incidencia", autor: "Laura", fecha: "2026-12-17T10:00:00.000Z" },
  ],
  ...extra,
});

describe("plantillas de respuesta", () => {
  it("hay plantillas fijas de soporte con marcador de cliente", () => {
    expect(PLANTILLAS_FIJAS.length).toBeGreaterThanOrEqual(6);
    expect(PLANTILLAS_FIJAS.every((p) => p.texto.includes("{cliente}"))).toBe(true);
  });
  it("renderiza el nombre de pila del cliente", () => {
    expect(renderPlantilla("Hola {cliente}, revisamos tu caso.", "Laura García"))
      .toBe("Hola Laura, revisamos tu caso.");
    expect(renderPlantilla("Hola {cliente}.", "")).toBe("Hola .");
  });
  it("valida plantillas propias", () => {
    expect(validarPlantilla({ title: "Saludo", body: "Hola {cliente}" }).ok).toBe(true);
    expect(validarPlantilla({ title: "", body: "Hola" }).ok).toBe(false);
    expect(validarPlantilla({ title: "Saludo", body: "x".repeat(1001) }).ok).toBe(false);
  });
});

describe("histórico de la incidencia", () => {
  it("ordena cronológicamente y añade el evento SLA a las 48 h", () => {
    const h = historicoCompleto(ticket(), new Date("2026-12-20T10:00:00.000Z"));
    expect(h.map((e) => e.tipo)).toEqual(["CREADA", "ESTADO", "SLA"]);
    expect(h[2].fecha).toBe("2026-12-19T10:00:00.000Z");
    expect(h[2].autor).toBe("Sistema");
  });
  it("no añade SLA si está resuelta o aún en plazo", () => {
    expect(historicoCompleto(ticket({ estado: "Resuelta" }), new Date("2026-12-20T10:00:00.000Z"))
      .some((e) => e.tipo === "SLA")).toBe(false);
    expect(historicoCompleto(ticket(), new Date("2026-12-18T10:00:00.000Z"))
      .some((e) => e.tipo === "SLA")).toBe(false);
  });
  it("filtra por tipo y etiqueta en español", () => {
    const h = historicoCompleto(ticket(), new Date("2026-12-20T10:00:00.000Z"));
    expect(filtrarHistorico(h, "TODOS")).toHaveLength(3);
    expect(filtrarHistorico(h, "ESTADO")).toHaveLength(1);
    expect(etiquetaHistorico("ASIGNACION")).toBe("Asignación");
  });
});
