import { describe, expect, it } from "vitest";
import { cambiarEstado, filtrarTickets, metricas } from "../ticket-utils";
import type { Ticket } from "../model";
const base: Ticket[] = [
  { id: 1, titulo: "No entra", cliente: "Laura", categoria: "Acceso", prioridad: "Alta", estado: "Abierta", tecnico: "Sin asignar", descripcion: "", comentarios: [] },
  { id: 2, titulo: "Impresora", cliente: "Oficina", categoria: "Hardware", prioridad: "Media", estado: "En curso", tecnico: "Adrián", descripcion: "", comentarios: [] },
  { id: 3, titulo: "Correo", cliente: "Marc", categoria: "Cuenta", prioridad: "Baja", estado: "Resuelta", tecnico: "Sara", descripcion: "", comentarios: [] },
];
describe("filtrarTickets", () => {
  it("busca por texto sin importar mayúsculas", () => {
    expect(filtrarTickets(base, "IMPRE", "Todas")).toHaveLength(1);
  });
  it("filtra por estado", () => {
    expect(filtrarTickets(base, "", "Resuelta")[0].id).toBe(3);
  });
});
describe("metricas", () => {
  it("cuenta estados y altas abiertas", () => {
    expect(metricas(base)).toEqual({ total: 3, abiertas: 1, enCurso: 1, resueltas: 1, altas: 1 });
  });
});
describe("cambiarEstado", () => {
  it("asigna técnico y estado sin mutar el original", () => {
    const t = cambiarEstado(base[0], "En curso", "Adrián");
    expect(t.estado).toBe("En curso"); expect(t.tecnico).toBe("Adrián"); expect(base[0].estado).toBe("Abierta");
  });
});
