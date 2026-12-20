import { describe, expect, it } from "vitest";
import { infoSla } from "../ticket-utils";
import { metricasCoordinacion, ordenarAgentes } from "../coordinacion";
import { puedeVerCoordinacion, puedeVerCoordinacionApi } from "../roles";
import type { Ticket } from "../model";

const H = 3600000;
const ahora = new Date("2026-12-20T17:19:00Z");
const base: Ticket = {
  id: 1, titulo: "No puedo entrar en mi cuenta", cliente: "Laura",
  categoria: "Acceso", prioridad: "Alta", estado: "Abierta",
  tecnico: "Sin asignar", asignadoId: null, descripcion: "",
  creadaEn: "2026-12-17T16:19:00Z", comentarios: [], actividades: [],
};

describe("apartado de SLA con tiempo", () => {
  it("fuera de SLA: lleva 3 d 1 h, se pasó hace 1 d 1 h y límite a las 48 h", () => {
    const sla = infoSla(base, ahora)!;
    expect(sla.estado).toBe("fuera-sla");
    expect(sla.edadMs).toBe(73 * H);
    expect(sla.excesoMs).toBe(25 * H);
    expect(sla.restanteMs).toBe(-25 * H);
    expect(sla.limite).toBe("2026-12-19T16:19:00.000Z");
    expect(sla.progreso).toBe(100);
    expect(sla.texto).toBe("Fuera de SLA · lleva 3 d 1 h abierta · se pasó hace 1 d 1 h");
    expect(sla.textoCorto).toBe("Fuera de SLA · +1 d 1 h");
  });

  it("en SLA: cuánto lleva y cuánto queda, con progreso parcial", () => {
    const sla = infoSla({ ...base, creadaEn: "2026-12-20T12:19:00Z" }, ahora)!;
    expect(sla.estado).toBe("en-sla");
    expect(sla.texto).toBe("En SLA · lleva 5 h abierta · quedan 43 h");
    expect(sla.textoCorto).toBe("En SLA · quedan 43 h");
    expect(sla.progreso).toBeCloseTo((5 / 48) * 100);
    expect(sla.excesoMs).toBe(0);
  });

  it("justo en el límite sigue en SLA y sin fecha de creación no hay apartado", () => {
    const sla = infoSla({ ...base, creadaEn: "2026-12-18T17:19:00Z" }, ahora)!;
    expect(sla.estado).toBe("en-sla");
    expect(sla.restanteMs).toBe(0);
    expect(infoSla({ ...base, creadaEn: undefined }, ahora)).toBeNull();
    expect(infoSla({ ...base, creadaEn: "no-es-fecha" }, ahora)).toBeNull();
  });

  it("resuelta dentro y fuera de SLA según su tiempo de resolución", () => {
    const dentro = infoSla({
      ...base, estado: "Resuelta", resueltaEn: "2026-12-18T16:19:00Z",
    }, ahora)!;
    expect(dentro.estado).toBe("resuelta-en-sla");
    expect(dentro.texto).toBe("Resuelta dentro de SLA · en 24 h");
    expect(dentro.textoCorto).toBe("SLA cumplido · 24 h");

    const fuera = infoSla({
      ...base, estado: "Resuelta", resueltaEn: "2026-12-20T16:19:00Z",
    }, ahora)!;
    expect(fuera.estado).toBe("resuelta-fuera-sla");
    expect(fuera.texto).toBe("Resuelta fuera de SLA · tardó 3 d · se pasó por 1 d");
    expect(fuera.progreso).toBe(100);
  });
});

describe("panel de coordinación", () => {
  it("solo coordinador y admin pueden verlo, también por API", () => {
    expect(puedeVerCoordinacion("coordinador")).toBe(true);
    expect(puedeVerCoordinacion("admin")).toBe(true);
    expect(puedeVerCoordinacion("agente")).toBe(false);
    expect(puedeVerCoordinacion("cliente")).toBe(false);
    expect(puedeVerCoordinacionApi("COORDINADOR")).toBe(true);
    expect(puedeVerCoordinacionApi("ADMIN")).toBe(true);
    expect(puedeVerCoordinacionApi("AGENTE")).toBe(false);
    expect(puedeVerCoordinacionApi("TECNICO")).toBe(false);
    expect(puedeVerCoordinacionApi("CLIENTE")).toBe(false);
    expect(puedeVerCoordinacionApi(undefined)).toBe(false);
  });

  const personas = [
    { id: "u1", nombre: "Sara", usuario: "sruiz", rol: "agente" as const },
    { id: "u3", nombre: "Marta", usuario: "mlopez", rol: "coordinador" as const },
    { id: "u9", nombre: "Ana", usuario: "aperez", rol: "agente" as const },
  ];
  const tickets: Ticket[] = [
    {
      ...base, id: 2, estado: "En curso", tecnico: "Sara", asignadoId: "u1",
      creadaEn: "2026-12-20T07:19:00Z",
      comentarios: [
        { id: "c1", ticketId: 2, autor: "Sara", autorId: "u1", texto: "Revisando", fecha: "2026-12-20T09:19:00Z" },
      ],
      actividades: [
        { id: "a1", tipo: "ASIGNACION", descripcion: "Marta asignó la incidencia a Sara", autor: "Marta", autorId: "u3", fecha: "2026-12-20T08:19:00Z" },
        { id: "a2", tipo: "ESTADO", descripcion: "Sara cambió el estado a En curso", autor: "Sara", autorId: "u1", fecha: "2026-12-20T08:20:00Z" },
        // La actividad COMENTARIO no debe duplicar el comentario.
        { id: "a3", tipo: "COMENTARIO", descripcion: "Sara comentó en la incidencia", autor: "Sara", autorId: "u1", fecha: "2026-12-20T09:19:00Z" },
        { id: "a4", tipo: "ENVIO", descripcion: "Sara registró un envío de router", autor: "Sara", autorId: "u1", fecha: "2026-12-20T10:19:00Z" },
      ],
      envios: [
        { id: "e1", tipo: "ROUTER", estado: "ENVIADO", autor: "Sara", autorId: "u1", fecha: "2026-12-20T10:19:00Z" },
      ],
    },
    {
      ...base, id: 3, estado: "Resuelta", tecnico: "Sara", asignadoId: "u1",
      creadaEn: "2026-12-18T17:19:00Z", resueltaEn: "2026-12-19T17:19:00Z",
      reaperturas: 1,
      actividades: [
        { id: "a5", tipo: "ESTADO", descripcion: "Sara cambió el estado a Resuelta", autor: "Sara", autorId: "u1", fecha: "2026-12-19T17:19:00Z" },
        { id: "a6", tipo: "REAPERTURA", descripcion: "Laura reabrió la incidencia", autor: "Laura", autorId: "u2", fecha: "2026-12-19T18:19:00Z" },
      ],
    },
    // Fuera de SLA y sin asignar: cuenta en totales, no en un agente.
    { ...base, id: 4 },
  ];

  it("métricas por agente con gestiones sin duplicar comentarios", () => {
    const { agentes, totales } = metricasCoordinacion(tickets, personas, ahora);
    const sara = agentes.find((a) => a.id === "u1")!;
    expect(sara).toMatchObject({
      asignadas: 2, abiertas: 0, enCurso: 1, activas: 1, resueltas: 1,
      fueraSla: 0, reaperturas: 1, comentarios: 1, cambiosEstado: 2,
      asignaciones: 0, reaperturasRealizadas: 0, enviosGestionados: 1,
      gestiones: 4, ultimaActividad: "2026-12-20T10:19:00Z",
    });
    expect(sara.tiempoMedioMs).toBe(24 * H);
    const marta = agentes.find((a) => a.id === "u3")!;
    expect(marta).toMatchObject({ asignadas: 0, asignaciones: 1, gestiones: 1 });
    const ana = agentes.find((a) => a.id === "u9")!;
    expect(ana).toMatchObject({ asignadas: 0, gestiones: 0, ultimaActividad: null, tiempoMedioMs: null });
    // Orden por defecto: más gestiones primero.
    expect(agentes.map((a) => a.nombre)).toEqual(["Sara", "Marta", "Ana"]);
    expect(totales).toMatchObject({
      agentes: 3, incidencias: 3, asignadas: 2, sinAsignar: 1, activas: 1,
      resueltas: 1, fueraSla: 1, reaperturas: 1, gestiones: 5,
      comentarios: 1, enviosGestionados: 1,
    });
    expect(totales.tiempoMedioMs).toBe(24 * H);
  });

  it("ordenable por carga, fuera de SLA, resueltas y tiempo medio", () => {
    const { agentes } = metricasCoordinacion(tickets, personas, ahora);
    expect(ordenarAgentes(agentes, "carga")[0].nombre).toBe("Sara");
    expect(ordenarAgentes(agentes, "resueltas")[0].nombre).toBe("Sara");
    // Sin resueltas (tiempo medio null) van al final.
    expect(ordenarAgentes(agentes, "tiempoMedio").map((a) => a.nombre))
      .toEqual(["Sara", "Marta", "Ana"]);
    // No muta el array original.
    const copia = [...agentes];
    ordenarAgentes(agentes, "carga");
    expect(agentes).toEqual(copia);
  });
});
