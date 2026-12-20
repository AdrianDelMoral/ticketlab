import { describe, expect, it } from "vitest";
import { cambiarEstado, estadisticasPorAgente, filtrarTickets, fueraDeSla, metricas } from "../ticket-utils";
import type { Ticket } from "../model";
const base: Ticket[] = [
  { id: 1, titulo: "No entra", cliente: "Laura", categoria: "Acceso", prioridad: "Alta", estado: "Abierta", tecnico: "Sin asignar", asignadoId: null, descripcion: "", comentarios: [] },
  { id: 2, titulo: "Impresora", cliente: "Oficina", categoria: "Hardware", prioridad: "Media", estado: "En curso", tecnico: "Adrián", asignadoId: "u-admin", descripcion: "", comentarios: [] },
  { id: 3, titulo: "Correo", cliente: "Marc", categoria: "Cuenta", prioridad: "Baja", estado: "Resuelta", tecnico: "Sara", asignadoId: "u1", descripcion: "", comentarios: [] },
];
describe("filtrarTickets", () => {
  it("busca por texto sin importar mayúsculas", () => {
    expect(filtrarTickets(base, "IMPRE", "Todas")).toHaveLength(1);
  });
  it("filtra por asignado y por sin asignar, combinable con estado", () => {
    expect(filtrarTickets(base, "", "Todas", "u1")[0].id).toBe(3);
    expect(filtrarTickets(base, "", "Todas", "sin-asignar")[0].id).toBe(1);
    expect(filtrarTickets(base, "", "En curso", "u-admin")[0].id).toBe(2);
    expect(filtrarTickets(base, "", "Resuelta", "u-admin")).toHaveLength(0);
    expect(filtrarTickets(base, "", "Todas")).toHaveLength(3);
  });
  it("filtra por estado", () => {
    expect(filtrarTickets(base, "", "Resuelta")[0].id).toBe(3);
  });
});
describe("metricas", () => {
  it("cuenta estados y altas abiertas", () => {
    expect(metricas(base)).toEqual({ total: 3, abiertas: 1, enCurso: 1, resueltas: 1, altas: 1, fueraSla: 0 });
  });
});
describe("cambiarEstado", () => {
  it("asigna técnico y estado sin mutar el original", () => {
    const t = cambiarEstado(base[0], "En curso", "Adrián");
    expect(t.estado).toBe("En curso"); expect(t.tecnico).toBe("Adrián"); expect(base[0].estado).toBe("Abierta");
  });
});

describe("SLA de 48 horas", () => {
  const ahora = new Date("2026-12-20T12:00:00Z");
  const vieja: Ticket = { ...base[0], creadaEn: "2026-12-17T11:00:00Z" };
  const reciente: Ticket = { ...base[1], creadaEn: "2026-12-19T12:00:00Z" };
  const resueltaVieja: Ticket = { ...base[2], creadaEn: "2026-12-10T12:00:00Z" };
  it("marca fuera de SLA solo no resueltas de más de 48 h", () => {
    expect(fueraDeSla(vieja, ahora)).toBe(true);
    expect(fueraDeSla(reciente, ahora)).toBe(false);
    expect(fueraDeSla(resueltaVieja, ahora)).toBe(false);
    expect(fueraDeSla(base[0], ahora)).toBe(false);
  });
  it("filtro fuera de SLA combinable con estado y asignado", () => {
    const lista = [vieja, reciente, resueltaVieja];
    expect(filtrarTickets(lista, "", "Todas", "todas", true, ahora).map(t => t.id)).toEqual([1]);
    expect(filtrarTickets(lista, "", "En curso", "todas", true, ahora)).toHaveLength(0);
    expect(metricas(lista, ahora).fueraSla).toBe(1);
  });
  it("estadísticas por agente con asignadas, resueltas y fuera de SLA", () => {
    const lista: Ticket[] = [
      { ...base[1], creadaEn: "2026-12-17T00:00:00Z" },
      { ...base[2] },
      { ...base[0], asignadoId: "u1", tecnico: "Sara", estado: "Resuelta" },
    ];
    const stats = estadisticasPorAgente(lista, [{ id: "u1", nombre: "Sara" }], ahora);
    expect(stats.find(e => e.id === "u1")).toMatchObject({ asignadas: 2, resueltas: 2, fueraSla: 0 });
    expect(stats.find(e => e.id === "u-admin")).toMatchObject({ asignadas: 1, resueltas: 0, fueraSla: 1 });
  });
});
