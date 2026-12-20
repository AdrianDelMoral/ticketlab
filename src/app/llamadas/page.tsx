"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { puedeVerCoordinacion, puedeVerLlamadas, rolDesdeApi } from "@/lib/roles";
import {
  RESULTADOS_LLAMADA, TIPIFICACIONES, filtrarLlamadas, llamadaDesdeApi,
  type LlamadaApi,
} from "@/lib/llamadas";
import type { RegistroLlamada } from "@/lib/model";
import { LlamadasSkeleton } from "@/components/Cargando";
import {
  DesgloseTipificacion, FormularioLlamada, ListaLlamadas,
  MetricasLlamadasCards, type DatosNuevaLlamada, type IncidenciaVinculable,
} from "@/components/LlamadasUI";

// Tipificación y registro de llamada: pantalla del equipo de soporte
// (agente, coordinador, admin). El cliente no la ve ni por API (403).
// Desde el detalle de una incidencia se llega con ?incidencia=<id>
// y el formulario la preselecciona.

function Llamadas() {
  const { data: session, status } = useSession();
  const rol = session?.user
    ? rolDesdeApi((session.user as { role?: string }).role)
    : null;
  const params = useSearchParams();
  const incidenciaParam = params.get("incidencia");
  const [llamadas, setLlamadas] = useState<RegistroLlamada[] | null>(null);
  const [incidencias, setIncidencias] = useState<IncidenciaVinculable[]>([]);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipificacion, setFiltroTipificacion] = useState("TODAS");
  const [filtroResultado, setFiltroResultado] = useState("TODOS");

  useEffect(() => {
    if (!rol || !puedeVerLlamadas(rol)) return;
    let vivo = true;
    fetch("/api/calls")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "No se pudo cargar el registro de llamadas.");
        return d as { calls: LlamadaApi[]; tickets: IncidenciaVinculable[] };
      })
      .then((d) => {
        if (!vivo) return;
        setLlamadas(d.calls.map(llamadaDesdeApi));
        setIncidencias(d.tickets);
      })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar el registro."); });
    return () => { vivo = false; };
  }, [rol]);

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
    setLlamadas((prev) => [llamadaDesdeApi(d as LlamadaApi), ...(prev ?? [])]);
    setError("");
    setAviso("Llamada registrada y guardada en PostgreSQL.");
  }

  if (status === "loading") return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <LlamadasSkeleton />
    </main>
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

  const visibles = llamadas
    ? filtrarLlamadas(llamadas, busqueda, filtroTipificacion, filtroResultado)
    : [];
  // Solo preseleccionar si la incidencia existe de verdad en la lista.
  const preseleccionada = incidenciaParam && incidencias.some((t) => t.id === incidenciaParam)
    ? incidenciaParam
    : null;

  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn-ghost cursor-pointer font-mono uppercase">← Volver al dashboard</Link>
          {puedeVerCoordinacion(rol) && (
            <Link href="/coordinacion" className="btn-ghost cursor-pointer font-mono uppercase">Coordinación</Link>
          )}
        </span>
        <button onClick={() => signOut({ redirect: false })} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground" aria-label="Cerrar sesión"><span aria-hidden="true">⎋</span> Cerrar sesión</button>
      </header>
      <p className="mt-8 font-mono text-caption uppercase tracking-[.3em] text-primary">Llamadas · Soporte N1</p>
      <h1 className="mt-3 font-display text-5xl leading-tight">Tipificación y registro de llamada</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Cada llamada queda registrada con su tipificación, resultado, resumen y
        próxima acción, vinculada a una incidencia si la hay. Las rellamadas
        programadas quedan pendientes hasta su fecha.
      </p>
      {aviso && <p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
      {!llamadas && !error && <LlamadasSkeleton />}
      {llamadas && (
        <>
          <MetricasLlamadasCards llamadas={llamadas} />
          <FormularioLlamada
            incidencias={incidencias}
            incidenciaPreseleccionada={preseleccionada}
            onRegistrar={registrar}
          />
          <DesgloseTipificacion llamadas={llamadas} />
          <div className="mt-8 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
            <div>
              <label className="label" htmlFor="buscar-llamadas">Buscar llamadas</label>
              <input id="buscar-llamadas" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Cliente, resumen, agente o incidencia…" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="filtro-tipificacion">Tipificación</label>
              <select id="filtro-tipificacion" value={filtroTipificacion}
                onChange={(e) => setFiltroTipificacion(e.target.value)}
                className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground sm:w-auto">
                <option value="TODAS">Todas</option>
                {TIPIFICACIONES.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="filtro-resultado">Resultado</label>
              <select id="filtro-resultado" value={filtroResultado}
                onChange={(e) => setFiltroResultado(e.target.value)}
                className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground sm:w-auto">
                <option value="TODOS">Todos</option>
                {RESULTADOS_LLAMADA.map((r) => <option key={r.id} value={r.id}>{r.etiqueta}</option>)}
              </select>
            </div>
          </div>
          <p className="mt-4 font-mono text-caption uppercase tracking-widest text-muted-foreground">
            {visibles.length} de {llamadas.length} llamadas
          </p>
          <ListaLlamadas
            llamadas={visibles}
            vacio={llamadas.length === 0
              ? "Todavía no hay llamadas registradas. Registra la primera arriba."
              : "No hay llamadas que coincidan con la búsqueda o los filtros."}
          />
        </>
      )}
    </main>
  );
}

export default function PaginaLlamadas() {
  return (
    <Suspense fallback={(
      <main className="mx-auto max-w-5xl px-5 py-10">
        <LlamadasSkeleton />
      </main>
    )}>
      <Llamadas />
    </Suspense>
  );
}
