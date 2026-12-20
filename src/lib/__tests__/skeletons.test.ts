import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");
const cargando = leer("src/components/Cargando.tsx");
const raiz = leer("src/app/page.tsx");
const loadingRaiz = leer("src/app/loading.tsx");
const loadingDetalle = leer("src/app/incidencias/[id]/loading.tsx");
const loadingCoordinacion = leer("src/app/coordinacion/loading.tsx");

describe("skeletons por plantilla y sesión", () => {
  it("la pantalla de acceso tiene skeleton propio con su forma real", () => {
    expect(cargando).toContain("export function AccesoSkeleton");
    expect(cargando).toContain("01 Usuario");
    expect(cargando).toContain("02 Contraseña");
    expect(cargando).toContain("lg:col-span-5 lg:col-start-8");
  });

  it("sin sesión nunca se enseña el skeleton del dashboard logado", () => {
    // El antiguo SesionSkeleton imitaba las métricas del dashboard.
    expect(cargando).not.toContain("SesionSkeleton");
    expect(raiz).toContain('if(status==="loading") return <AccesoSkeleton/>;');
    expect(loadingRaiz).toContain("if (!session?.user) return <AccesoSkeleton />;");
  });

  it("detalle y coordinación usan su skeleton solo con sesión", () => {
    expect(loadingDetalle).toContain("SesionRequeridaSkeleton");
    expect(loadingDetalle).toContain("<DetalleSkeleton />");
    expect(loadingCoordinacion).toContain("SesionRequeridaSkeleton");
    expect(loadingCoordinacion).toContain("<CoordinacionSkeleton />");
  });

  it("la sesión inicial viene del servidor para no adivinar la plantilla", () => {
    expect(leer("src/app/layout.tsx")).toContain("await auth()");
    expect(leer("src/app/providers.tsx")).toContain("session={session}");
  });
});
