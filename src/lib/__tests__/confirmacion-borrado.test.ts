import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), "utf8");

// Adrian: borrar una avería nunca es solo pulsar; antes sale un
// popup propio de confirmación con aviso, en todos los puntos de
// borrado (menú de fila/tarjetas, popup Ver y página de detalle).
describe("confirmación con popup antes de borrar una avería", () => {
  const componente = leer("src/components/ConfirmarBorrado.tsx");
  const dashboard = leer("src/app/page.tsx");
  const modal = leer("src/components/DetalleIncidenciaModal.tsx");
  const detalle = leer("src/app/incidencias/[id]/page.tsx");
  const css = leer("src/app/globals.css");

  it("popup propio con aviso, número, título y qué se pierde", () => {
    expect(componente).toContain('role="alertdialog"');
    expect(componente).toContain('aria-modal="true"');
    expect(componente).toContain("Borrar avería");
    expect(componente).toContain("Vas a borrar la avería");
    expect(componente).toContain("{numero} «{titulo}»");
    expect(componente).toContain("comentarios, su historial, sus envíos");
    expect(componente).toContain("llamadas vinculadas se conservarán");
    expect(componente).toContain("Esta acción no se puede deshacer.");
    expect(componente).toContain("confirmar-borrado-panel");
    expect(css).toContain(".confirmar-borrado-panel");
  });

  it("Cancelar es la opción segura: foco inicial, Esc y fondo cancelan", () => {
    expect(componente).toContain("cancelarRef.current?.focus");
    expect(componente).toContain('addEventListener("keydown", alTecla, true)');
    expect(componente).toContain("e.stopPropagation()");
    expect(componente).toContain('aria-label="Cancelar borrado"');
    expect(componente).toContain("focoPrevio.current");
    // Mientras borra: spinner y botones deshabilitados.
    expect(componente).toContain("Borrando…");
    expect(componente).toContain("disabled={borrando}");
    // Si la API falla, el error se ve dentro del popup abierto.
    expect(componente).toContain('role="alert"');
  });

  it("ningún borrado directo ni window.confirm en los tres puntos", () => {
    for (const fuente of [dashboard, modal, detalle]) {
      expect(fuente).toContain("ConfirmarBorradoAveria");
      expect(fuente).not.toContain("window.confirm");
    }
    // Menú de fila/tarjetas: pide confirmación, no borra al pulsar.
    expect(dashboard).toContain("onBorrar={() => pedirBorrado(t)}");
    expect(dashboard).toContain("setAveriaABorrar(t)");
    expect(dashboard).toContain("onConfirmar={confirmarBorrado}");
    // Popup Ver y detalle: el botón solo abre la confirmación.
    expect(modal).toContain("setConfirmandoBorrado(true)");
    expect(detalle).toContain("setConfirmandoBorrado(true)");
    // El DELETE solo se llama al confirmar.
    expect(dashboard).toContain('await llamar("/api/tickets", "DELETE"');
    expect(modal).toContain('await llamarApi("/api/tickets", "DELETE"');
    expect(detalle).toContain('await llamar("/api/tickets", "DELETE"');
  });

  it("al borrar desde el popup Ver la fila desaparece sin perder tandas", () => {
    expect(dashboard).toContain("onBorrada={alBorrarDesdePopup}");
    expect(dashboard).toContain("prev.filter((x) => x.apiId !== t.apiId)");
    expect(modal).toContain("onBorrada(ticket)");
  });
});
