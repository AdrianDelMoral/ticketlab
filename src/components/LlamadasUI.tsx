"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { RegistroLlamada } from "@/lib/model";
import {
  DIRECCIONES_LLAMADA, RESULTADOS_LLAMADA, TIPIFICACIONES,
  desglosePorTipificacion, esRellamadaPendiente, etiquetaDireccion,
  etiquetaResultado, etiquetaTipificacion, metricasLlamadas,
  validarNuevaLlamada, type DesgloseTipificacion, type MetricasLlamadas,
  type ResultadoNuevaLlamada,
} from "@/lib/llamadas";
import { numeroIncidencia } from "@/lib/paginacion";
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

export function MetricasLlamadasCards({ llamadas, metricas }: { llamadas?: RegistroLlamada[]; metricas?: MetricasLlamadas }) {
  const m = metricas ?? metricasLlamadas(llamadas ?? []);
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

export function DesgloseTipificacion({ llamadas, desglose: desgloseServidor, total }: {
  llamadas?: RegistroLlamada[];
  desglose?: DesgloseTipificacion[];
  total?: number;
}) {
  const desglose = desgloseServidor ?? desglosePorTipificacion(llamadas ?? []);
  const totalLlamadas = total ?? (llamadas ?? []).length;
  return (
    <section className="card mt-6 grid gap-3 p-5" aria-label="Desglose por tipificación">
      <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Desglose por tipificación</h2>
      {totalLlamadas === 0 ? (
        <p className="text-muted-foreground">Todavía no hay llamadas registradas.</p>
      ) : (
        <ul className="grid gap-2">
          {desglose.map((d) => (
            <li key={d.id} className="flex items-center gap-3">
              <span className="w-36 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold sm:w-48 sm:text-sm">{d.etiqueta}</span>
              <span
                role="progressbar" aria-label={`${d.etiqueta}: ${d.total} llamadas`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.porcentaje}
                aria-valuetext={`${d.total} de ${totalLlamadas} llamadas (${d.porcentaje} %)`}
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
          <article key={l.id} className="card diferido-elemento grid gap-2 p-5">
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
                  Incidencia {numeroIncidencia(l.incidenciaNumero)}{l.incidenciaTitulo ? ` · ${l.incidenciaTitulo}` : ""}
                </Link>
              )}
            </p>
          </article>
        );
      })}
    </section>
  );
}

export function TablaLlamadas({ llamadas, vacio }: { llamadas: RegistroLlamada[]; vacio: string }) {
  if (llamadas.length === 0)
    return <p className="card mt-4 p-5 text-muted-foreground">{vacio}</p>;
  const ahora = new Date();
  return (
    <div className="card mt-4 overflow-x-auto">
      {/* table-fixed + anchos relativos y columnas fusionadas
          (cliente/agente, duración en fecha): en PC encaja sin
          scroll horizontal y la incidencia siempre visible. */}
      <table className="w-full min-w-[720px] table-fixed border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-border font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="w-[13%] whitespace-nowrap px-3 py-3">Fecha</th>
            <th scope="col" className="w-[15%] whitespace-nowrap px-3 py-3">Tipificación</th>
            <th scope="col" className="w-[19%] whitespace-nowrap px-3 py-3">Resultado</th>
            <th scope="col" className="w-[31%] px-3 py-3">Resumen</th>
            <th scope="col" className="hidden w-[14%] whitespace-nowrap px-3 py-3 lg:table-cell">Cliente / agente</th>
            <th scope="col" className="w-[8%] whitespace-nowrap px-3 py-3">Incidencia</th>
          </tr>
        </thead>
        <tbody>
          {llamadas.map((l) => {
            const pendiente = esRellamadaPendiente(l, ahora);
            const vencida = l.resultado === "RELLAMADA_PROGRAMADA" && !!l.rellamadaEn && !pendiente;
            const dia = new Date(l.fecha).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
            const hora = new Date(l.fecha).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
            return (
              <tr key={l.id} className="diferido-fila border-b border-border align-middle transition last:border-0 hover:bg-muted/40">
                <td className="px-3 py-3 font-mono text-caption text-muted-foreground">
                  <span className="block whitespace-nowrap">{dia}</span>
                  <span className="block whitespace-nowrap">{hora} · {l.duracionMin} min</span>
                  <span className="block whitespace-nowrap">{etiquetaDireccion(l.direccion)}</span>
                </td>
                <td className="min-w-0 px-3 py-3">
                  <span className="pill inline-block max-w-full truncate align-middle bg-accent-soft text-accent" title={etiquetaTipificacion(l.tipificacion)}>{etiquetaTipificacion(l.tipificacion)}</span>
                </td>
                <td className="min-w-0 px-3 py-3">
                  <span className={`pill inline-block max-w-full truncate align-middle ${COLOR_RESULTADO[l.resultado] ?? "bg-muted text-foreground"}`} title={etiquetaResultado(l.resultado)}>{etiquetaResultado(l.resultado)}</span>
                  {pendiente && <span className="pill mt-1 block w-fit max-w-full truncate bg-warning-soft text-warning" title={`Rellamada ${fechaLlamada(l.rellamadaEn)}`}>Rellamada {fechaLlamada(l.rellamadaEn)}</span>}
                  {vencida && <span className="pill mt-1 block w-fit max-w-full truncate bg-destructive text-primary-foreground" title={`Rellamada vencida ${fechaLlamada(l.rellamadaEn)}`}>Vencida {fechaLlamada(l.rellamadaEn)}</span>}
                </td>
                <td className="min-w-0 px-3 py-3">
                  <p className="line-clamp-2 break-words" title={l.resumen}>{l.resumen}</p>
                  {l.proximaAccion && <p className="mt-1 truncate text-caption text-muted-foreground" title={l.proximaAccion}>Próxima acción: {l.proximaAccion}</p>}
                </td>
                <td className="hidden min-w-0 px-3 py-3 lg:table-cell">
                  <span className="block truncate" title={l.cliente || "Sin cliente indicado"}>{l.cliente || "—"}</span>
                  <span className="block truncate font-mono text-caption text-muted-foreground" title={`Registrada por ${l.agente}`}>{l.agente}</span>
                </td>
                <td className="min-w-0 px-3 py-3">
                  {l.incidenciaId && l.incidenciaNumero !== null ? (
                    <Link href={`/incidencias/${l.incidenciaId}`} className="cursor-pointer whitespace-nowrap font-semibold text-primary"
                      title={l.incidenciaTitulo ? `${numeroIncidencia(l.incidenciaNumero)} · ${l.incidenciaTitulo}` : numeroIncidencia(l.incidenciaNumero)}>
                      {numeroIncidencia(l.incidenciaNumero)}
                    </Link>
                  ) : <span className="text-muted-foreground">—</span>}
                  {l.incidenciaTitulo && (
                    <span className="mt-0.5 hidden truncate text-caption text-muted-foreground xl:block" title={l.incidenciaTitulo}>{l.incidenciaTitulo}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FormularioLlamada({
  incidenciaPreseleccionada, onRegistrar,
}: {
  incidenciaPreseleccionada?: IncidenciaVinculable | null;
  onRegistrar: (datos: DatosNuevaLlamada) => Promise<void>;
}) {
  const [direccion, setDireccion] = useState("ENTRANTE");
  const [tipificacion, setTipificacion] = useState("SIN_CONEXION");
  const [resultado, setResultado] = useState("RESUELTA_EN_LLAMADA");
  const [cliente, setCliente] = useState("");
  const [duracion, setDuracion] = useState("5");
  const [incidencia, setIncidencia] = useState<IncidenciaVinculable | null>(incidenciaPreseleccionada ?? null);
  const [busquedaIncidencia, setBusquedaIncidencia] = useState("");
  const [resultadosIncidencia, setResultadosIncidencia] = useState<IncidenciaVinculable[]>([]);
  const [totalIncidencias, setTotalIncidencias] = useState(0);
  const [buscandoIncidencia, setBuscandoIncidencia] = useState(false);
  const [selectorAbierto, setSelectorAbierto] = useState(false);
  const [selectorArriba, setSelectorArriba] = useState(false);
  const [activoIncidencia, setActivoIncidencia] = useState(0);
  const cajaIncidencia = useRef<HTMLDivElement>(null);
  const entradaIncidencia = useRef<HTMLInputElement>(null);
  const [resumen, setResumen] = useState("");
  const [proximaAccion, setProximaAccion] = useState("");
  const [rellamada, setRellamada] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const preseleccionada = incidenciaPreseleccionada ?? undefined;

  // Selector de incidencia vinculada con búsqueda en servidor: con
  // miles de averías no se cargan todas las opciones.
  useEffect(() => {
    if (!selectorAbierto) return;
    let vivo = true;
    setBuscandoIncidencia(true);
    const t = setTimeout(() => {
      fetch(`/api/tickets?q=${encodeURIComponent(busquedaIncidencia)}&pageSize=10&orden=recientes&resumen=0`)
        .then(async (r) => (r.ok ? r.json() : { tickets: [], pagination: { total: 0 } }))
        .then((d) => {
          if (!vivo) return;
          setResultadosIncidencia((d.tickets as { id: string; number: number; title: string; status: string }[])
            .map((x) => ({ id: x.id, number: x.number, title: x.title, status: x.status })));
          setTotalIncidencias(d.pagination?.total ?? 0);
        })
        .catch(() => { if (vivo) setResultadosIncidencia([]); })
        .finally(() => { if (vivo) setBuscandoIncidencia(false); });
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [selectorAbierto, busquedaIncidencia]);

  useEffect(() => {
    const cerrar = (e: MouseEvent) => {
      if (cajaIncidencia.current && !cajaIncidencia.current.contains(e.target as Node))
        setSelectorAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  // Esc en captura mientras el selector está abierto: antes solo lo
  // escuchaba el input, así que con el foco en una opción no cerraba.
  useEffect(() => {
    if (!selectorAbierto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setSelectorAbierto(false);
      entradaIncidencia.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", alTecla, true);
    return () => document.removeEventListener("keydown", alTecla, true);
  }, [selectorAbierto]);

  useEffect(() => { setActivoIncidencia(0); }, [busquedaIncidencia, resultadosIncidencia]);

  // Mismo desplegable compacto que el selector de asignado: abre
  // hacia arriba si no cabe abajo y se maneja con flechas/Enter/Esc.
  const abrirSelectorIncidencia = (input: HTMLInputElement) => {
    const rect = input.getBoundingClientRect();
    setSelectorArriba(window.innerHeight - rect.bottom < 320 && rect.top > window.innerHeight - rect.bottom);
    setSelectorAbierto(true);
  };
  const elegirIncidencia = (t: IncidenciaVinculable) => {
    setIncidencia(t);
    setSelectorAbierto(false);
    setBusquedaIncidencia("");
  };
  const alTeclaIncidencia = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!selectorAbierto) abrirSelectorIncidencia(e.currentTarget);
      const paso = e.key === "ArrowDown" ? 1 : -1;
      setActivoIncidencia((a) => Math.max(0, Math.min(resultadosIncidencia.length - 1, a + paso)));
    } else if (e.key === "Enter" && selectorAbierto) {
      const t = resultadosIncidencia[activoIncidencia];
      if (t) { e.preventDefault(); elegirIncidencia(t); }
    } else if (e.key === "Escape" && selectorAbierto) {
      e.preventDefault();
      setSelectorAbierto(false);
    }
  };

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    const v = validarNuevaLlamada({
      direction: direccion, category: tipificacion, outcome: resultado,
      customer: cliente, summary: resumen, nextAction: proximaAccion,
      durationMin: duracion, ticketId: incidencia?.id ?? null,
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
          <span className="pill bg-info-soft text-info">Incidencia preseleccionada {numeroIncidencia(preseleccionada.number)}</span>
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
      <div ref={cajaIncidencia} className="relative">
        <label className="label" htmlFor="llamada-incidencia">Incidencia vinculada (opcional)</label>
        {incidencia ? (
          <span className="flex items-center gap-2 rounded-control border border-border bg-card px-3 py-3 text-sm">
            <span className="min-w-0 flex-1 truncate font-semibold">
              {numeroIncidencia(incidencia.number)} · {incidencia.title}
            </span>
            <button type="button" onClick={() => setIncidencia(null)}
              className="shrink-0 cursor-pointer font-semibold text-destructive">
              Quitar
            </button>
          </span>
        ) : (
          <>
            <input ref={entradaIncidencia} id="llamada-incidencia" value={busquedaIncidencia}
              onFocus={(e) => abrirSelectorIncidencia(e.currentTarget)}
              onChange={(e) => { setBusquedaIncidencia(e.target.value); abrirSelectorIncidencia(e.currentTarget); }}
              onKeyDown={alTeclaIncidencia}
              placeholder="Buscar por número (#230), título o cliente…"
              role="combobox" aria-expanded={selectorAbierto}
              aria-controls="llamada-incidencia-lista"
              aria-activedescendant={selectorAbierto && resultadosIncidencia[activoIncidencia]
                ? `llamada-incidencia-opcion-${activoIncidencia}` : undefined}
              className="input" autoComplete="off" />
            {selectorAbierto && (
              <span data-selector-panel
                className={`selector-panel absolute left-0 z-40 w-[min(28rem,calc(100vw-2rem))] ${selectorArriba ? "bottom-full mb-2" : "top-full mt-2"}`}>
                <span role="listbox" id="llamada-incidencia-lista" aria-label="Incidencias vinculables" className="selector-lista">
                  {resultadosIncidencia.map((t, i) => (
                    <button key={t.id} type="button" role="option" tabIndex={-1}
                      id={`llamada-incidencia-opcion-${i}`}
                      aria-selected={i === activoIncidencia}
                      data-activo={i === activoIncidencia}
                      onMouseEnter={() => setActivoIncidencia(i)}
                      onClick={() => elegirIncidencia(t)}
                      className="selector-opcion">
                      <span aria-hidden="true" className="selector-avatar w-auto min-w-11 px-1.5 font-mono text-[11px]">
                        {numeroIncidencia(t.number)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold" title={t.title}>{t.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{{ ABIERTA: "Abierta", EN_CURSO: "En curso", RESUELTA: "Resuelta" }[t.status] ?? t.status}</span>
                    </button>
                  ))}
                  {buscandoIncidencia && (
                    <span className="flex h-10 items-center gap-2 px-2 text-sm text-muted-foreground" aria-live="polite">
                      <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Buscando incidencias" /> Buscando…
                    </span>
                  )}
                  {!buscandoIncidencia && resultadosIncidencia.length === 0 && (
                    <span className="flex h-10 items-center px-2 text-sm text-muted-foreground">
                      Sin resultados{busquedaIncidencia.trim() ? ` para «${busquedaIncidencia.trim()}»` : ""}.
                    </span>
                  )}
                </span>
                {totalIncidencias > resultadosIncidencia.length && (
                  <span className="border-t border-border px-2 pb-1 pt-1.5 font-mono text-xs text-muted-foreground">
                    Mostrando {resultadosIncidencia.length} de {totalIncidencias}: afina la búsqueda.
                  </span>
                )}
              </span>
            )}
          </>
        )}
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
