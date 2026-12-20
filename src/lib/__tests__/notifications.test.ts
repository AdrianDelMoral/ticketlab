import { describe, expect, it } from "vitest";
import { contarNoLeidas, destinatarios, puedeVerTicket, textoAsignacion, textoEstado } from "../notifications";

describe("notificaciones y detalle", () => {
  it("destinatarios sin duplicados, sin nulos y sin avisar al actor", () => {
    expect(destinatarios(["a", "b", "a", null, undefined], "a")).toEqual(["b"]);
    expect(destinatarios(["a"], "a")).toEqual([]);
    expect(destinatarios([], "a")).toEqual([]);
  });
  it("textos legibles en español con número de incidencia", () => {
    expect(textoAsignacion("Marta", 2, "Impresora")).toContain("#2");
    expect(textoEstado("Sara", 4, "Resuelta")).toContain("Resuelta");
  });
  it("cliente solo ve sus incidencias; el resto ve todas", () => {
    expect(puedeVerTicket("cliente", "u1", "u1")).toBe(true);
    expect(puedeVerTicket("cliente", "u1", "u2")).toBe(false);
    expect(puedeVerTicket("agente", "u1", "u2")).toBe(true);
    expect(puedeVerTicket("coordinador", "u1", "u2")).toBe(true);
    expect(puedeVerTicket("admin", "u1", "u2")).toBe(true);
  });
  it("cuenta no leídas", () => {
    expect(contarNoLeidas([{ leida: true }, { leida: false }, { leida: false }])).toBe(2);
  });
});
