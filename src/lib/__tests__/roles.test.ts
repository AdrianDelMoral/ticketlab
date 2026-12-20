import { describe, expect, it } from "vitest";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "../roles";

describe("roles agente/coordinador/admin", () => {
  it("mapea roles de la API y trata TECNICO legacy como agente", () => {
    expect(rolDesdeApi("AGENTE")).toBe("agente");
    expect(rolDesdeApi("TECNICO")).toBe("agente");
    expect(rolDesdeApi("COORDINADOR")).toBe("coordinador");
    expect(rolDesdeApi("ADMIN")).toBe("admin");
    expect(rolDesdeApi("CLIENTE")).toBe("cliente");
    expect(rolDesdeApi(undefined)).toBe("cliente");
  });
  it("permisos por rol", () => {
    expect(puedeCambiarEstado("cliente")).toBe(false);
    expect(puedeCambiarEstado("agente")).toBe(true);
    expect(puedeReasignar("agente")).toBe(false);
    expect(puedeReasignar("coordinador")).toBe(true);
    expect(puedeReasignar("admin")).toBe(true);
    expect(puedeBorrar("agente", false)).toBe(false);
    expect(puedeBorrar("agente", true)).toBe(true);
    expect(puedeBorrar("coordinador", false)).toBe(true);
    expect(puedeBorrar("cliente", true)).toBe(true);
    expect(puedeBorrar("cliente", false)).toBe(false);
  });
});
