"use client";
import { useState } from "react";
import Link from "next/link";
import type { RegistroLlamada } from "@/lib/model";
import {
  DIRECCIONES_LLAMADA, RESULTADOS_LLAMADA, TIPIFICACIONES,
  desglosePorTipificacion, esRellamadaPendiente, etiquetaDireccion,
  etiquetaResultado, etiquetaTipificacion, metricasLlamadas,
  validarNuevaLlamada, type ResultadoNuevaLlamada,
} from "@/lib/llamadas";
import { Spinner } from "@/components/Cargando";

// Piezas de la pantalla /llamadas (y de la sección de llamadas del
// detalle): mismo estilo brutalista-editorial, tokens semánticos,
// cursor-pointer en todo lo clicable y etiquetas en una línea.

export type DatosNuevaLlamada = Extract<ResultadoNuevaLlamada, { ok: true }>["datos"];
export interface IncidenciaVinculable { id: string; number: number; title: string; status: string; }

export const fechaLlamada = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-ES", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : "—";

const COLOR_RESULTADO: Record<string, string> = {
  RESUELTA_EN_LLAMADA: "bg-success-soft text-success",
  INCIDENCIA_CREADA: "bg-info-soft text-info",
  ESCALADA_N2: "bg-destructive-soft text-destructive",
  RELLAMADA_PROGRAMADA: "bg-warning-soft text-warning",
  CLIENTE_NO_CONTESTA: "bg-muted text-foreground",
  DERIVADA_OTRO_EQUIPO: "bg-accent-soft text-accent",
};

export function MetricasLlamadasCards({ llamadas }: { llamadas: RegistroLlamada[] }) {
  const m = metricasLlamadas(llamadas);
  const tarjetas: [string, string | number][] = [
    ["Total registradas", m.total],
    ["Resueltas en llamada", m.resueltasEnLlamada],
    ["Rellamadas pendientes", m.rellamadasPendientes],
    ["Duración media", m.duracionMediaMin === null ? "—" : `${String(m.duracionMediaMin).replace(".", ",")} min`],
  ];
  return (
    <section aria-label="Métricas de llamadas" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tarjetas.map(([k, v]) => (
        <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
          <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
          <p className="mt-1 text-h1">{v}</p>
        </div>
      ))}
    </section>
  );
}

export function DesgloseTipificacion({ llamadas }: { llamadas: RegistroLlamada[] }) {
  const desglose = desglosePorTipificacion(llamadas);
  return (
    <section className="card mt-6 grid gap-3 p-5" aria-label="Desglose por tipificación">
      <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Desglose por tipificación</h2>
      {llamadas.length === 0 ? (
        <p className="text-muted-foreground">Todavía no hay llamadas registradas.</p>
      ) : (
        <ul className="grid gap-2">
          {desglose.map((d) => (
            <li key={d.id} className="flex items-center gap-3">
              <span className="w-36 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold sm:w-48 sm:text-sm">{d.etiqueta}</span>
              <span
                role="progressbar" aria-label={`${d.etiqueta}: ${d.total} llamadas`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.porcentaje}
                aria-valuetext={`${d.total} de ${llamadas.length} llamadas (${d.porcentaje} %)`}
                className="h-3 min-w-0 flex-1 overflow-hidden rounded-control border border-border bg-muted"
              >
                <span className="block h-full bg-primary" style={{ width: `${d.porcentaje}%` }} />
              </span>
              <span className="w-16 shrink-0 text-right font-mono text-caption text-muted-foreground">{d.total} · {d.porcentaje} %</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ListaLlamadas({ llamadas, vacio }: { llamadas: RegistroLlamada[]; vacio: string }) {
  if (llamadas.length === 0)
    return <p className="card mt-4 p-5 text-muted-foreground">{vacio}</p>;
  const ahora = new Date();
  return (
    <section className="mt-4 grid gap-4" aria-label="Llamadas registradas">
      {llamadas.map((l) => {
        const pendiente = esRellamadaPendiente(l, ahora);
        const vencida = l.resultado === "RELLAMADA_PROGRAMADA" && !!l.rellamadaEn && !pendiente;
        return (
          <article key={l.id} className="card grid gap-2 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill bg-accent-soft text-accent">{etiquetaTipificacion(l.tipificacion)}</span>
              <span className={`pill ${COLOR_RESULTADO[l.resultado] ?? "bg-muted text-foreground"}`}>{etiquetaResultado(l.resultado)}</span>
              <span className="pill bg-muted text-foreground">{etiquetaDireccion(l.direccion)}</span>
              {pendiente && <span className="pill bg-warning-soft text-warning">Rellamada {fechaLlamada(l.rellamadaEn)}</span>}
              {vencida && <span className="pill bg-destructive text-primary-foreground">Rellamada vencida {fechaLlamada(l.rellamadaEn)}</span>}
              <span className="ml-auto whitespace-nowrap font-mono text-caption text-muted-foreground">{fechaLlamada(l.fecha)} · {l.duracionMin} min</span>
            </div>
            <p className="text-body">{l.resumen}</p>
            {l.proximaAccion && (
              <p className="text-sm text-muted-foreground"><strong className="text-foreground">Próxima acción:</strong> {l.proximaAccion}</p>
            )}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
              <span>{l.cliente || "Sin cliente indicado"} · registrada por {l.agente}</span>
              {l.incidenciaId && l.incidenciaNumero !== null && (
                <Link href={`/incidencias/${l.incidenciaId}`} className="cursor-pointer font-semibold normal-case tracking-normal text-primary">
                  Incidencia #{l.incidenciaNumero}{l.incidenciaTitulo ? ` · ${l.incidenciaTitulo}` : ""}
                </Link>
              )}
            </p>
          </article>
        );
      })}
    </section>
  );
}

export function FormularioLlamada({
  incidencias, incidenciaPreseleccionada, onRegistrar,
}: {
  incidencias: IncidenciaVinculable[];
  incidenciaPreseleccionada?: string | null;
  onRegistrar: (datos: DatosNuevaLlamada) => Promise<void>;
}) {
  const [direccion, setDireccion] = useState("ENTRANTE");
  const [tipificacion, setTipificacion] = useState("SIN_CONEXION");
  const [resultado, setResultado] = useState("RESUELTA_EN_LLAMADA");
  const [cliente, setCliente] = useState("");
  const [duracion, setDuracion] = useState("5");
  const [incidenciaId, setIncidenciaId] = useState(incidenciaPreseleccionada ?? "");
  const [resumen, setResumen] = useState("");
  const [proximaAccion, setProximaAccion] = useState("");
  const [rellamada, setRellamada] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const preseleccionada = incidenciaPreseleccionada
    ? incidencias.find((t) => t.id === incidenciaPreseleccionada)
    : undefined;

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    const v = validarNuevaLlamada({
      direction: direccion, category: tipificacion, outcome: resultado,
      customer: cliente, summary: resumen, nextAction: proximaAccion,
      durationMin: duracion, ticketId: incidenciaId || null,
      callbackAt: rellamada ? new Date(rellamada).toISOString() : "",
    });
    if (!v.ok) { setError(v.error); return; }
    setGuardando(true); setError("");
    try {
      await onRegistrar(v.datos);
      setCliente(""); setResumen(""); setProximaAccion(""); setRellamada("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo falló al guardar. Inténtalo de nuevo.");
    } finally { setGuardando(false); }
  }

  return (
    <form onSubmit={enviar} className="card mt-6 grid gap-4 p-5 sm:grid-cols-2" aria-label="Registrar llamada">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Registrar llamada</h2>
        {preseleccionada && (
          <span className="pill bg-info-soft text-info">Incidencia preseleccionada #{preseleccionada.number}</span>
        )}
      </div>
      <div>
        <label className="label" htmlFor="llamada-direccion">Dirección</label>
        <select id="llamada-direccion" value={direccion} onChange={(e) => setDireccion(e.target.value)} className="input cursor-pointer">
          {DIRECCIONES_LLAMADA.map((d) => <option key={d.id} value={d.id}>{d.etiqueta}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="llamada-tipificacion">Tipificación</label>
        <select id="llamada-tipificacion" value={tipificacion} onChange={(e) => setTipificacion(e.target.value)} className="input cursor-pointer">
          {TIPIFICACIONES.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="llamada-resultado">Resultado</label>
        <select id="llamada-resultado" value={resultado} onChange={(e) => setResultado(e.target.value)} className="input cursor-pointer">
          {RESULTADOS_LLAMADA.map((r) => <option key={r.id} value={r.id}>{r.etiqueta}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="llamada-duracion">Duración (minutos)</label>
        <input id="llamada-duracion" type="number" inputMode="numeric" min={1} max={240} step={1}
          value={duracion} onChange={(e) => setDuracion(e.target.value)} className="input" required />
      </div>
      {resultado === "RELLAMADA_PROGRAMADA" && (
        <div className="sm:col-span-2">
          <label className="label" htmlFor="llamada-rellamada">Fecha y hora de la rellamada</label>
          <input id="llamada-rellamada" type="datetime-local" value={rellamada}
            onChange={(e) => setRellamada(e.target.value)} className="input cursor-pointer" required />
          <p className="mt-1 text-sm text-muted-foreground">Obligatoria y en el futuro: quedará como rellamada pendiente.</p>
        </div>
      )}
      <div>
        <label className="label" htmlFor="llamada-cliente">Cliente / alias (demo)</label>
        <input id="llamada-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}
          placeholder="Ej.: Cliente demo A" className="input" maxLength={80} />
      </div>
      <div>
        <label className="label" htmlFor="llamada-incidencia">Incidencia vinculada (opcional)</label>
        <select id="llamada-incidencia" value={incidenciaId} onChange={(e) => setIncidenciaId(e.target.value)} className="input cursor-pointer">
          <option value="">Sin incidencia vinculada</option>
          {incidencias.map((t) => (
            <option key={t.id} value={t.id}>#{t.number} · {t.title.length > 56 ? `${t.title.slice(0, 56)}…` : t.title}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="llamada-resumen">Resumen de la llamada</label>
        <textarea id="llamada-resumen" value={resumen} onChange={(e) => setResumen(e.target.value)}
          placeholder="Qué contaba el cliente y qué se ha hecho en la llamada…"
          className="input" rows={3} maxLength={1000} required />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="llamada-proxima">Próxima acción (opcional)</label>
        <input id="llamada-proxima" value={proximaAccion} onChange={(e) => setProximaAccion(e.target.value)}
          placeholder="Ej.: comprobar mañana que la conexión sigue estable" className="input" maxLength={300} />
      </div>
      {error && <p role="alert" className="rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive sm:col-span-2">{error}</p>}
      <button disabled={guardando} aria-busy={guardando}
        className="btn-primary inline-flex cursor-pointer items-center justify-center gap-2 sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">
        {guardando ? <><Spinner etiqueta="Registrando llamada" /> Guardando…</> : "Registrar llamada"}
      </button>
    </form>
  );
}
