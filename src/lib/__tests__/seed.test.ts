import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const seed = readFileSync(join(process.cwd(), "prisma/seed.mjs"), "utf8");

describe("seed persistente e idempotente", () => {
  it("solo crea registros ausentes y no sobrescribe datos existentes", () => {
    expect(seed).toContain("crearSiFalta");
    expect(seed).not.toContain(".upsert(");
    // La única actualización permitida es rellenar una contraseña vacía;
    // nunca se pisan incidencias, comentarios, histórico ni envíos.
    expect(seed.match(/\.update\(/g)).toHaveLength(1);
    expect(seed).toContain("if (!existente.passwordHash && hash)");
  });

  it("no lleva hashes en código y usa variables de entorno", () => {
    expect(seed).not.toMatch(/\$2[aby]\$\d{2}\$/);
    expect(seed).toContain("process.env.DEMO_PASSWORD");
    expect(seed).toContain("process.env.ADMIN_PASSWORD");
  });

  it("siembra diez ejemplos de todos los tipos", () => {
    for (let i = 1; i <= 10; i++) expect(seed).toContain(`seed-ticket-${i}`);
    for (const tipo of ["ROUTER", "MANDO", "DECODIFICADOR", "SIM"])
      expect(seed).toContain(`type: "${tipo}"`);
    for (const estado of ["PREPARANDO", "ENVIADO", "EN_REPARTO", "ENTREGADO"])
      expect(seed).toContain(`status: "${estado}"`);
    expect(seed).toContain('"REAPERTURA"');
    expect(seed).toContain("reaperturas: 1");
    expect(seed).toContain("edadHoras: 72"); // fuera de SLA (>48 h)
    expect(seed).toContain("edadHoras: 30"); // más de 24 h
    expect(seed).toContain("edadHoras: 2"); // abierta reciente (<24 h)
  });
});
