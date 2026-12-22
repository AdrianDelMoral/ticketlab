"use client";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Spinner } from "@/components/Cargando";

/**
 * Confirmación propia antes de borrar una avería, pedida por
 * Adrian: nada de borrar solo con pulsar ni window.confirm. Popup
 * con el estilo TicketLab, foco inicial en Cancelar (la opción
 * segura), Esc y clic en el fondo cancelan, y si la API falla el
 * popup sigue abierto con el error para cancelar o reintentar.
 */
export default function ConfirmarBorradoAveria({
  numero, titulo, borrando = false, error = "", mostrarLlamadas = false,
  onCancelar, onConfirmar,
}: {
  /** Número visible, p. ej. «#230». */
  numero: string;
  titulo: string;
  borrando?: boolean;
  error?: string;
  /** Solo soporte ve que las llamadas vinculadas se conservan. */
  mostrarLlamadas?: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
}) {
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const borrarRef = useRef<HTMLButtonElement>(null);
  const focoPrevio = useRef<Element | null>(null);
  const borrandoRef = useRef(borrando);
  borrandoRef.current = borrando;
  const cancelarCallbackRef = useRef(onCancelar);
  cancelarCallbackRef.current = onCancelar;
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const tituloId = `confirmar-borrado-titulo-${idBase}`;
  const descripcionId = `confirmar-borrado-descripcion-${idBase}`;

  useEffect(() => {
    focoPrevio.current = document.activeElement;
    cancelarRef.current?.focus({ preventScroll: true });
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Esc en captura: cancela solo esta confirmación, sin cerrar
    // también el popup Ver que pueda contenerla.
    const alTecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || borrandoRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      cancelarCallbackRef.current();
    };
    document.addEventListener("keydown", alTecla, true);
    return () => {
      document.body.style.overflow = overflowPrevio;
      document.removeEventListener("keydown", alTecla, true);
      (focoPrevio.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, []);

  // Tab queda dentro del popup: solo Cancelar y Borrar avería.
  const alTabular = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const botones = [cancelarRef.current, borrarRef.current]
      .filter((b): b is HTMLButtonElement => Boolean(b && !b.disabled));
    if (!botones.length) return;
    const actual = botones.indexOf(document.activeElement as HTMLButtonElement);
    const siguiente = e.shiftKey
      ? botones[(actual <= 0 ? botones.length : actual) - 1]
      : botones[(actual + 1) % botones.length];
    e.preventDefault();
    siguiente.focus({ preventScroll: true });
  };

  return createPortal(
    <div className="modal-overlay z-[80]" role="presentation" onKeyDown={alTabular}>
      <button type="button" aria-label="Cancelar borrado" disabled={borrando}
        onClick={onCancelar}
        className="absolute inset-0 cursor-pointer bg-background/85 backdrop-blur-sm disabled:cursor-not-allowed" />
      <section role="alertdialog" aria-modal="true"
        aria-labelledby={tituloId} aria-describedby={descripcionId}
        aria-busy={borrando}
        className="modal-panel confirmar-borrado-panel">
        <header className="modal-cabecera">
          <span aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-destructive-soft text-xl font-bold text-destructive ring-1 ring-destructive/30">
            !
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-caption uppercase tracking-[.3em] text-destructive">
              Aviso · Avería {numero}
            </p>
            <h2 id={tituloId} className="mt-1 font-display text-3xl leading-tight">
              Borrar avería
            </h2>
          </div>
        </header>
        <div className="grid gap-4 px-5 py-6 sm:px-8 sm:py-7">
          <div id={descripcionId} className="grid gap-3 text-body text-muted-foreground">
            <p>
              Vas a borrar la avería <strong className="text-foreground">{numero} «{titulo}»</strong>.
            </p>
            <p>
              Se borrarán también sus comentarios, su historial, sus envíos
              y sus notificaciones.
              {mostrarLlamadas && (
                <> Las llamadas vinculadas se conservarán, pero ya sin
                vincular a esta avería.</>
              )}
            </p>
            <p className="font-semibold text-destructive">
              Esta acción no se puede deshacer.
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
            <button ref={cancelarRef} type="button" disabled={borrando}
              onClick={onCancelar}
              className="btn-ghost inline-flex cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-60">
              Cancelar
            </button>
            <button ref={borrarRef} type="button" disabled={borrando}
              aria-busy={borrando}
              onClick={onConfirmar}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-control bg-destructive px-5 py-2.5 font-semibold text-primary-foreground transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-destructive/30 disabled:cursor-not-allowed disabled:opacity-60">
              {borrando
                ? <><Spinner etiqueta="Borrando avería" /> Borrando…</>
                : "Borrar avería"}
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
