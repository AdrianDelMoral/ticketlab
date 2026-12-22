"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { puedeVerCoordinacion, puedeVerLlamadas, rolDesdeApi } from "@/lib/roles";
import {
  RESULTADOS_LLAMADA, TIPIFICACIONES, llamadaDesdeApi,
  type DesgloseTipificacion, type LlamadaApi, type MetricasLlamadas,
} from "@/lib/llamadas";
import type { RegistroLlamada } from "@/lib/model";
import { LlamadasSkeleton, Spinner } from "@/components/Cargando";
import {
  DesgloseTipificacion as Desglose, FormularioLlamada, ListaLlamadas,
  MetricasLlamadasCards, TablaLlamadas,
  type DatosNuevaLlamada, type IncidenciaVinculable,
} from "@/components/LlamadasUI";
import { ControlesScrollProgresivo, SelectorVista } from "@/components/ListadosUI";
import { acumularSinDuplicados, esRespuestaVigente, siguientePagina } from "@/lib/scroll-progresivo";
import { metaPaginacion, vistaValida, type Paginacion, type VistaListado } from "@/lib/paginacion";
import { ORDENES_LLAMADAS } from "@/lib/listados";

// Tipificación y registro de llamada para volumen: carga progresiva
// al hacer scroll, búsqueda y filtros en servidor, métricas/desglose
// globales en la primera tanda, vista tabla compacta o lista. Solo
// soporte (cliente 403 también por API).
// Desde el detalle/popup se llega con ?incidencia=<id> preseleccionada.

function Llamadas() {
  const { data: session, status } = useSession();
  const rol = session?.user ? rolDesdeApi((session.user as { role?: string }).role) : null;
  const params = useSearchParams();
  const incidenciaParam = params.get("incidencia");
  const [llamadas, setLlamadas] = useState<RegistroLlamada[] | null>(null);
  const [pagination, setPagination] = useState<Paginacion>(metaPaginacion(1, 25, 0));
  const [metricas, setMetricas] = useState<MetricasLlamadas | null>(null);
  const [desglose, setDesglose] = useState<DesgloseTipificacion[]>([]);
  const [preseleccionada, setPreseleccionada] = useState<IncidenciaVinculable | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipificacion, setFiltroTipificacion] = useState("TODAS");
  const [filtroResultado, setFiltroResultado] = useState("TODOS");
  const [filtroAgente, setFiltroAgente] = useState("");
  const [orden, setOrden] = useState("recientes");
  const [paginaCargada, setPaginaCargada] = useState(1);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [tamano, setTamano] = useState(25);
  const [vista, setVista] = useState<VistaListado>("tabla");
  const [cargandoLista, setCargandoLista] = useState(false);
  const secuenciaRef = useRef(0);
  const cargandoMasRef = useRef(false);

  useEffect(() => {
    setVista(vistaValida(window.localStorage.getItem("ticketlab:vista-llamadas")));
  }, []);
  const cambiarVista = (v: VistaListado) => {
    setVista(v);
    window.localStorage.setItem("ticketlab:vista-llamadas", v);
    secuenciaRef.current += 1;
    setPaginaCargada(1);
    setLlamadas([]);
  };

  const cargar = useCallback(async (
    paginaObjetivo = 1,
    anadir = false,
    secuencia = secuenciaRef.current,
  ) => {
    const q = new URLSearchParams({ page: String(paginaObjetivo), pageSize: String(tamano), orden });
    if (busqueda.trim()) q.set("q", busqueda.trim());
    if (filtroTipificacion !== "TODAS") q.set("tipificacion", filtroTipificacion);
    if (filtroResultado !== "TODOS") q.set("resultado", filtroResultado);
    if (filtroAgente.trim()) q.set("agente", filtroAgente.trim());
    if (incidenciaParam && !anadir) q.set("incidencia", incidenciaParam);
    if (anadir) q.set("resumen", "0");
    const r = await fetch(`/api/calls?${q}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "No se pudo cargar el registro de llamadas.");
    if (!esRespuestaVigente(secuencia, secuenciaRef.current)) return;
    const nuevas = (d.calls as LlamadaApi[]).map(llamadaDesdeApi);
    setLlamadas((prev) => anadir && prev
      ? acumularSinDuplicados(prev, nuevas, (l) => l.id)
      : nuevas);
    setPagination(d.pagination as Paginacion);
    setPaginaCargada(d.pagination.page);
    if (d.metricas) setMetricas(d.metricas as MetricasLlamadas);
    if (d.desglose) setDesglose(d.desglose as DesgloseTipificacion[]);
    if (!anadir) setPreseleccionada((d.incidenciaPreseleccionada as IncidenciaVinculable | null) ?? null);
    setError("");
  }, [tamano, orden, busqueda, filtroTipificacion, filtroResultado, filtroAgente, incidenciaParam]);

  useEffect(() => {
    if (!rol || !puedeVerLlamadas(rol)) return;
    let vivo = true;
    secuenciaRef.current += 1;
    const secuencia = secuenciaRef.current;
    setPaginaCargada(1);
    setCargandoLista(true);
    const t = setTimeout(() => {
      cargar(1, false, secuencia)
        .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar el registro."); })
        .finally(() => { if (vivo) setCargandoLista(false); });
    }, llamadas ? 300 : 0);
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, cargar, vista]);

  const cargarMas = () => {
    if (cargandoMasRef.current || cargandoLista || !llamadas) return;
    const siguiente = siguientePagina(paginaCargada, llamadas.length, pagination.total);
    if (siguiente === null) return;
    cargandoMasRef.current = true;
    setCargandoMas(true);
    cargar(siguiente, true, secuenciaRef.current)
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar la siguiente tanda."))
      .finally(() => { cargandoMasRef.current = false; setCargandoMas(false); });
  };

  async function registrar(datos: DatosNuevaLlamada) {
    const r = await fetch("/api/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: datos.direction, category: datos.category, outcome: datos.outcome,
        customer: datos.customer, summary: datos.summary, nextAction: datos.nextAction,
        durationMin: datos.durationMin, ticketId: datos.ticketId,
        callbackAt: datos.callbackAt ? datos.callbackAt.toISOString() : null,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "La API devolvió un error.");
    setError("");
    setAviso("Llamada registrada y guardada en PostgreSQL.");
    setPaginaCargada(1);
    setOrden("recientes");
    secuenciaRef.current += 1;
    await cargar(1, false, secuenciaRef.current).catch(() => {});
  }

  if (status === "loading") return (
    <main className="mx-auto max-w-7xl px-5 py-10"><LlamadasSkeleton vista={vista} /></main>
  );
  if (!session?.user || !rol) return (
    <main className="mx-auto max-w-5xl px-5 py-16">
      <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
      <h1 className="mt-4 font-display text-5xl">Inicia sesión</h1>
      <p className="mt-4 text-muted-foreground">El registro de llamadas necesita sesión.</p>
      <Link href="/" className="btn-primary mt-6 inline-block cursor-pointer">Ir a iniciar sesión</Link>
    </main>
  );
  if (!puedeVerLlamadas(rol)) return (
    <main className="mx-auto max-w-5xl px-5 py-16">
      <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
      <h1 className="mt-4 font-display text-5xl">Solo equipo de soporte</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">
        La tipificación y el registro de llamadas son una herramienta interna
        de agente, coordinador y admin. Tu rol es {rol}, así que no puedes verla.
      </p>
      <Link href="/" className="btn-primary mt-6 inline-block cursor-pointer">Volver al dashboard</Link>
    </main>
  );

  const hayFiltros = Boolean(busqueda || filtroTipificacion !== "TODAS" || filtroResultado !== "TODOS" || filtroAgente);
  const limpiar = () => {
    setBusqueda(""); setFiltroTipificacion("TODAS"); setFiltroResultado("TODOS");
    setFiltroAgente(""); setOrden("recientes"); setPaginaCargada(1);
  };
  const alCambiarFiltro = () => setPaginaCargada(1);

  return (
    <main className="mx-auto max-w-7xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn-ghost cursor-pointer font-mono uppercase">← Volver al dashboard</Link>
          {puedeVerCoordinacion(rol) && (
            <Link href="/coordinacion" className="btn-ghost cursor-pointer font-mono uppercase">Coordinación</Link>
          )}
        </span>
        <button onClick={() => signOut({ redirect: false })}
          className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground"
          aria-label="Cerrar sesión">
          <span aria-hidden="true">⎋</span> Cerrar sesión
        </button>
      </header>
      <p className="mt-8 font-mono text-caption uppercase tracking-[.3em] text-primary">Llamadas · Soporte N1</p>
      <h1 className="mt-3 font-display text-5xl leading-tight">Tipificación y registro de llamada</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Cada llamada queda registrada con su tipificación, resultado, resumen y
        próxima acción, vinculada a una incidencia si la hay. Listado con carga progresiva al hacer scroll,
        pensado para miles de llamadas sin traerlas todas de golpe.
      </p>
      {aviso && <p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
      {!llamadas && !error && <LlamadasSkeleton vista={vista} />}
      {llamadas && metricas && (
        <>
          <MetricasLlamadasCards metricas={metricas} />
          <FormularioLlamada
            key={preseleccionada?.id ?? "sin-preseleccion"}
            incidenciaPreseleccionada={preseleccionada}
            onRegistrar={registrar}
          />
          <Desglose desglose={desglose} total={metricas.total} />

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-3xl">Llamadas registradas</h2>
            <SelectorVista vista={vista} onVista={cambiarVista} etiquetaTarjetas="Lista" />
          </div>
          <div className="sticky top-0 z-20 mt-4 grid gap-3 rounded-card bg-background/95 p-3 ring-1 ring-border backdrop-blur">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] lg:items-end">
              <div>
                <label className="label" htmlFor="buscar-llamadas">Buscar llamadas</label>
                <input id="buscar-llamadas" value={busqueda}
                  onChange={(e) => { setBusqueda(e.target.value); alCambiarFiltro(); }}
                  placeholder="Cliente, resumen, agente o incidencia (#230)…" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="filtro-agente">Agente</label>
                <input id="filtro-agente" value={filtroAgente}
                  onChange={(e) => { setFiltroAgente(e.target.value); alCambiarFiltro(); }}
                  placeholder="Nombre o usuario" className="input lg:w-44" />
              </div>
              <div>
                <label className="label" htmlFor="filtro-tipificacion">Tipificación</label>
                <select id="filtro-tipificacion" value={filtroTipificacion}
                  onChange={(e) => { setFiltroTipificacion(e.target.value); alCambiarFiltro(); }}
                  className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                  <option value="TODAS">Todas</option>
                  {TIPIFICACIONES.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filtro-resultado">Resultado</label>
                <select id="filtro-resultado" value={filtroResultado}
                  onChange={(e) => { setFiltroResultado(e.target.value); alCambiarFiltro(); }}
                  className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                  <option value="TODOS">Todos</option>
                  {RESULTADOS_LLAMADA.map((r) => <option key={r.id} value={r.id}>{r.etiqueta}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="orden-llamadas">Ordenar por</label>
                <select id="orden-llamadas" value={orden}
                  onChange={(e) => { setOrden(e.target.value); alCambiarFiltro(); }}
                  className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                  {ORDENES_LLAMADAS.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}
                </select>
              </div>
            </div>
            {(hayFiltros || cargandoLista) && (
              <p className="flex flex-wrap items-center gap-3">
                {hayFiltros && (
                  <button type="button" onClick={limpiar} className="cursor-pointer text-sm font-semibold text-primary">
                    Limpiar filtros
                  </button>
                )}
                {cargandoLista && (
                  <span className="flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                    <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Actualizando" /> Actualizando…
                  </span>
                )}
              </p>
            )}
          </div>

          {llamadas.length === 0 ? (
            <div className="card mt-4 grid gap-3 p-6 text-center">
              <p className="font-display text-2xl">{hayFiltros ? "Ninguna llamada coincide" : "Todavía no hay llamadas"}</p>
              <p className="text-muted-foreground">
                {hayFiltros ? "Prueba con otra búsqueda o limpia los filtros." : "Registra la primera llamada con el formulario de arriba."}
              </p>
              {hayFiltros && <button type="button" onClick={limpiar} className="btn-ghost mx-auto cursor-pointer">Limpiar filtros</button>}
            </div>
          ) : vista === "tabla" ? (
            <TablaLlamadas llamadas={llamadas} vacio="" />
          ) : (
            <ListaLlamadas llamadas={llamadas} vacio="" />
          )}

          <ControlesScrollProgresivo cargados={llamadas.length} total={pagination.total}
            sustantivo="llamada" tamano={tamano}
            cargando={cargandoLista} cargandoMas={cargandoMas}
            onCargarMas={cargarMas}
            onTamano={(n) => { setTamano(n); setPaginaCargada(1); }} />
        </>
      )}
    </main>
  );
}

export default function PaginaLlamadas() {
  return (
    <Suspense fallback={(
      <main className="mx-auto max-w-7xl px-5 py-10">
        <LlamadasSkeleton />
      </main>
    )}>
      <Llamadas />
    </Suspense>
  );
}
