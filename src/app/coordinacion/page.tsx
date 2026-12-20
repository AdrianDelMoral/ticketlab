"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { puedeVerCoordinacion, rolDesdeApi } from "@/lib/roles";
import {
  CRITERIOS_ORDEN, ordenarAgentes,
  type AgenteCoordinacion, type CriterioOrden, type TotalesEquipo,
} from "@/lib/coordinacion";
import { formatearDuracion } from "@/lib/resolucion";
import { CoordinacionSkeleton } from "@/components/Cargando";

interface DatosCoordinacion {
  generadoEn: string;
  totales: TotalesEquipo;
  agentes: AgenteCoordinacion[];
}

const fecha = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-ES", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : "Sin actividad";

function Metrica({ etiqueta, valor, alerta = false }: { etiqueta: string; valor: string | number; alerta?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="whitespace-nowrap font-mono text-[10px] uppercase tracking-wide sm:text-[11px] text-muted-foreground">{etiqueta}</p>
      <p className={`mt-1 text-h2 ${alerta ? "text-destructive" : ""}`}>{valor}</p>
    </div>
  );
}

export default function Coordinacion() {
  const { data: session, status } = useSession();
  const rol = session?.user
    ? rolDesdeApi((session.user as { role?: string }).role)
    : null;
  const [datos, setDatos] = useState<DatosCoordinacion | null>(null);
  const [error, setError] = useState("");
  const [criterio, setCriterio] = useState<CriterioOrden>("gestiones");

  useEffect(() => {
    if (!rol || !puedeVerCoordinacion(rol)) return;
    let vivo = true;
    fetch("/api/coordinacion")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "No se pudo cargar el panel de coordinación.");
        return d as DatosCoordinacion;
      })
      .then((d) => { if (vivo) setDatos(d); })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar el panel."); });
    return () => { vivo = false; };
  }, [rol]);

  if (status === "loading") return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <CoordinacionSkeleton />
    </main>
  );
  if (!session?.user || !rol) return (
    <main className="mx-auto max-w-5xl px-5 py-16">
      <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
      <h1 className="mt-4 font-display text-5xl">Inicia sesión</h1>
      <p className="mt-4 text-muted-foreground">El panel de coordinación necesita sesión.</p>
      <Link href="/" className="btn-primary mt-6 inline-block cursor-pointer">Ir a iniciar sesión</Link>
    </main>
  );
  if (!puedeVerCoordinacion(rol)) return (
    <main className="mx-auto max-w-5xl px-5 py-16">
      <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
      <h1 className="mt-4 font-display text-5xl">Solo coordinación</h1>
      <p className="mt-4 max-w-xl text-muted-foreground">
        Este panel muestra cómo van los agentes y es solo para coordinador y admin.
        Tu rol es {rol}, así que no puedes verlo.
      </p>
      <Link href="/" className="btn-primary mt-6 inline-block cursor-pointer">Volver al dashboard</Link>
    </main>
  );

  const agentes = datos ? ordenarAgentes(datos.agentes, criterio) : [];
  const t = datos?.totales;

  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn-ghost cursor-pointer font-mono uppercase">← Volver al dashboard</Link>
          <Link href="/llamadas" className="btn-ghost cursor-pointer font-mono uppercase">Llamadas</Link>
        </span>
        <button onClick={() => signOut({ redirect: false })} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground" aria-label="Cerrar sesión"><span aria-hidden="true">⎋</span> Cerrar sesión</button>
      </header>
      <p className="mt-8 font-mono text-caption uppercase tracking-[.3em] text-primary">Coordinación · Equipo de soporte</p>
      <h1 className="mt-3 font-display text-5xl leading-tight">Cómo van los agentes</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Carga, resueltas, fuera de SLA, reaperturas, tiempo medio y gestiones
        realizadas por cada persona. Una gestión es un comentario, un cambio de
        estado o prioridad, una asignación, una reapertura o un envío gestionado.
        Las llamadas registradas se cuentan aparte por agente.
      </p>
      {error && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
      {!datos && !error && <CoordinacionSkeleton />}
      {datos && t && (
        <>
          <section aria-label="Totales del equipo" className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {([
              ["Gestiones", t.gestiones],
              ["Activas", t.activas],
              ["Resueltas", t.resueltas],
              ["Fuera de SLA", t.fueraSla],
              ["Sin asignar", t.sinAsignar],
              ["Tiempo medio", formatearDuracion(t.tiempoMedioMs)],
            ] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
                <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
                <p className={`mt-1 text-h1 ${k === "Fuera de SLA" && t.fueraSla > 0 ? "text-destructive" : ""}`}>{v}</p>
              </div>
            ))}
          </section>
          <p className="mt-3 font-mono text-caption uppercase tracking-widest text-muted-foreground">
            {t.agentes} personas en el equipo · {t.incidencias} incidencias · {t.reaperturas} reaperturas · {t.llamadas} llamadas registradas ({t.llamadasResueltas} resueltas en llamada) · {t.rellamadasPendientes} rellamadas pendientes · última actividad {fecha(t.ultimaActividad)}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Agentes</h2>
            <span className="inline-flex items-center gap-2">
              <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="orden-agentes">Ordenar por</label>
              <select id="orden-agentes" value={criterio} onChange={(e) => setCriterio(e.target.value as CriterioOrden)}
                className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">
                {CRITERIOS_ORDEN.map((c) => <option key={c.id} value={c.id}>{c.etiqueta}</option>)}
              </select>
            </span>
          </div>

          {agentes.length === 0 && (
            <p className="card mt-4 p-5 text-muted-foreground">Todavía no hay agentes, coordinadores ni admin en el equipo.</p>
          )}
          <section className="mt-4 grid gap-4 lg:grid-cols-2">
            {agentes.map((a, i) => (
              <article key={a.id} className="card grid content-start gap-4 p-5">
                <header className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-caption text-primary">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="min-w-0 flex-1 truncate text-h3">{a.nombre}</h3>
                  <span className="pill bg-accent-soft text-accent">{a.rol}</span>
                  {a.fueraSla > 0 && <span className="pill bg-destructive text-primary-foreground">{a.fueraSla} fuera de SLA</span>}
                </header>
                <p className="-mt-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                  {a.usuario ?? "sin usuario"} · última actividad {fecha(a.ultimaActividad)}
                </p>
                <div className="grid grid-cols-3 gap-3 border-t border-border pt-4">
                  <Metrica etiqueta="Gestiones" valor={a.gestiones} />
                  <Metrica etiqueta="Activas" valor={a.activas} />
                  <Metrica etiqueta="Resueltas" valor={a.resueltas} />
                  <Metrica etiqueta="Asignadas" valor={a.asignadas} />
                  <Metrica etiqueta="Abiertas" valor={a.abiertas} />
                  <Metrica etiqueta="En curso" valor={a.enCurso} />
                  <Metrica etiqueta="Fuera de SLA" valor={a.fueraSla} alerta={a.fueraSla > 0} />
                  <Metrica etiqueta="Reaperturas" valor={a.reaperturas} />
                  <Metrica etiqueta="Tiempo medio" valor={formatearDuracion(a.tiempoMedioMs)} />
                  <Metrica etiqueta="Llamadas" valor={a.llamadas} />
                  <Metrica etiqueta="Rellamadas" valor={a.rellamadasPendientes} />
                  <Metrica etiqueta="Duración media" valor={a.duracionMediaLlamadaMin === null ? "—" : `${String(a.duracionMediaLlamadaMin).replace(".", ",")} min`} />
                </div>
                <p className="border-t border-border pt-3 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                  {a.comentarios} comentarios · {a.cambiosEstado} cambios de estado ·{" "}
                  {a.asignaciones} asignaciones · {a.reaperturasRealizadas} reaperturas hechas ·{" "}
                  {a.enviosGestionados} envíos gestionados · {a.llamadasResueltas} llamadas resueltas en llamada
                  {a.cambiosPrioridad > 0 ? ` · ${a.cambiosPrioridad} cambios de prioridad` : ""}
                </p>
              </article>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
