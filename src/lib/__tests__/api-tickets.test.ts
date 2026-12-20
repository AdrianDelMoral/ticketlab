import { describe, expect, it } from "vitest";
import {
  estadoDesdeApi, estadoHaciaApi, prioridadDesdeApi, prioridadHaciaApi,
  ticketDesdeApi, validarComentario, validarNuevoTicket, validarNuevoUsuario, validarPatchTicket,
} from "../api-tickets";

describe("mapeo de enums API <-> etiquetas", () => {
  it("traduce estados en ambos sentidos", () => {
    expect(estadoDesdeApi("EN_CURSO")).toBe("En curso");
    expect(estadoHaciaApi("Resuelta")).toBe("RESUELTA");
    expect(estadoDesdeApi("DESCONOCIDO")).toBe("Abierta");
  });
  it("traduce prioridades en ambos sentidos", () => {
    expect(prioridadDesdeApi("ALTA")).toBe("Alta");
    expect(prioridadHaciaApi("Baja")).toBe("BAJA");
  });
  it("mapea un ticket de la API a la interfaz", () => {
    const t = ticketDesdeApi({
      id: "abc", number: 7, title: "Falla la red", description: "Sin conexión",
      status: "EN_CURSO", priority: "ALTA", creatorId: "u-cliente",
      creator: { id: "u-cliente", name: "Laura", email: "cliente@ticketlab.demo", role: "CLIENTE" },
      assignee: null, category: { id: "c1", name: "Red" },
      comments: [{ id: "m1", body: "Revisando", createdAt: "2026-12-20T00:00:00Z",
        author: { id: "u-tecnico", name: "Adrián", email: "tecnico@ticketlab.demo", role: "TECNICO" } }],
    });
    expect(t).toMatchObject({ id: 7, apiId: "abc", estado: "En curso", prioridad: "Alta", tecnico: "Sin asignar", cliente: "Laura" });
    expect(t.comentarios[0]).toMatchObject({ autor: "Adrián", texto: "Revisando" });
  });
});

describe("validación de la API", () => {
  it("acepta un ticket nuevo válido y pone prioridad por defecto", () => {
    const v = validarNuevoTicket({ title: "  No entra  ", category: "Acceso" });
    expect(v.ok && v.datos).toMatchObject({ title: "No entra", priority: "MEDIA" });
  });
  it("rechaza título vacío o prioridad inventada", () => {
    expect(validarNuevoTicket({ title: " " }).ok).toBe(false);
    expect(validarNuevoTicket({ title: "X", priority: "URGENTISIMA" }).ok).toBe(false);
  });
  it("PATCH de solo estado no exige título (regresión)", () => {
    const v = validarPatchTicket({ id: "abc", status: "RESUELTA" });
    expect(v.ok && v.datos).toEqual({ id: "abc", status: "RESUELTA" });
  });
  it("PATCH rechaza estado inválido y peticiones vacías", () => {
    expect(validarPatchTicket({ id: "abc", status: "CERRADA" }).ok).toBe(false);
    expect(validarPatchTicket({ id: "abc" }).ok).toBe(false);
    expect(validarPatchTicket({ status: "ABIERTA" }).ok).toBe(false);
  });
  it("valida comentarios", () => {
    expect(validarComentario({ body: "  Hola " }).ok).toBe(true);
    expect(validarComentario({ body: "" }).ok).toBe(false);
    expect(validarComentario({ body: "x".repeat(1001) }).ok).toBe(false);
  });
});

describe("validarNuevoUsuario (panel de admin)", () => {
  it("acepta usuario tipo nombre y apellidos con rol válido", () => {
    const r = validarNuevoUsuario({ name: "Ana Pérez", username: "APerez3", role: "agente", password: "clave-inicial-1" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.datos).toMatchObject({ username: "aperez3", role: "AGENTE" });
  });
  it("rechaza usuario con espacios, rol inválido y contraseña corta", () => {
    expect(validarNuevoUsuario({ name: "Ana", username: "ana perez", role: "AGENTE", password: "clave-inicial-1" }).ok).toBe(false);
    expect(validarNuevoUsuario({ name: "Ana", username: "aperez3", role: "JEFE", password: "clave-inicial-1" }).ok).toBe(false);
    expect(validarNuevoUsuario({ name: "Ana", username: "aperez3", role: "AGENTE", password: "corta" }).ok).toBe(false);
  });
});
