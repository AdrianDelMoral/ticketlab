"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { puedeVerCoordinacion, rolDesdeApi } from "@/lib/roles";
import {
  CRITERIOS_ORDEN, FILTROS_AGENTES,
  type AgenteCoordinacion, type CriterioOrden, type TotalesEquipo,
} from "@/lib/coordinacion";
import { formatearDuracion } from "@/lib/resolucion";
import { CoordinacionSkeleton, Spinner } from "@/components/Cargando";
import { ControlesScrollProgresivo, SelectorVista } from "@/components/ListadosUI";
import { acumularSinDuplicados, esRespuestaVigente, siguientePagina } from "@/lib/scroll-progresivo";
import { metaPaginacion, plural, vistaValida, type Paginacion, type VistaListado } from "@/lib/paginacion";

// Panel de coordinación pensado para muchos agentes: resumen limpio
// en tabla compacta o tarjetas, búsqueda/filtros/orden en servidor,
// carga progresiva al hacer scroll, totales globales y botón «Ver»
// por agente con todo su detalle en popup (sin actividad desplegada
// de entrada). Lo fuera de pantalla se descarga con
// content-visibility (clases diferido-*).

interface DatosCoordinacion {
  generadoEn: string;
  totales: TotalesEquipo;
  agentes: AgenteCoordinacion[];
  pagination: Paginacion;
}

const fecha = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-ES", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : "Sin actividad";

// Fecha en dos líneas (día y hora) para que la columna quepa sin
// empujar la tabla fuera del contenedor.
const fechaPartes = (iso?: string | null): [string, string] =>
  iso
    ? [
        new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }),
        new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }),
      ]
    : ["Sin actividad", ""];

const duracionLlamada = (a: AgenteCoordinacion) =>
  a.duracionMediaLlamadaMin === null
    ? "—"
    : `${String(a.duracionMediaLlamadaMin).replace(".", ",")} min`;

function Metrica({ etiqueta, valor, alerta = false }: { etiqueta: string; valor: string | number; alerta?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="whitespace-nowrap font-mono text-[10px] uppercase tracking-wide text-muted-foreground sm:text-[11px]">{etiqueta}</p>
      <p className={`mt-1 text-h2 ${alerta ? "text-destructive" : ""}`}>{valor}</p>
    </div>
  );
}

function DetalleAgenteModal({ agente, onCerrar }: { agente: AgenteCoordinacion; onCerrar: () => void }) {
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const focoPrevio = useRef<Element | null>(null);
  useEffect(() => {
    focoPrevio.current = document.activeElement;
    cerrarRef.current?.focus();
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const alPulsar = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", alPulsar);
    return () => {
      document.body.style.overflow = overflowPrevio;
      document.removeEventListener("keydown", alPulsar);
      (focoPrevio.current as HTMLElement | null)?.focus?.();
    };
  }, [onCerrar]);
  const a = agente;
  return (
    <div className="modal-overlay" role="presentation">
      <button type="button" aria-label="Cerrar detalle del agente" onClick={onCerrar}
        className="absolute inset-0 cursor-pointer bg-background/80 backdrop-blur-sm" />
      <section role="dialog" aria-modal="true" aria-labelledby="modal-agente-titulo"
        className="modal-panel">
        <header className="modal-cabecera">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">
              Agente · {a.usuario ?? "sin usuario"} · {a.rol}
            </p>
            <h2 id="modal-agente-titulo" className="mt-1 font-display text-3xl leading-tight sm:text-4xl">{a.nombre}</h2>
            <p className="mt-1 font-mono text-caption uppercase tracking-widest text-muted-foreground">
              Última actividad {fecha(a.ultimaActividad)}
            </p>
          </div>
          <button ref={cerrarRef} type="button" onClick={onCerrar}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-3 py-2 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground">
            <span aria-hidden="true">✕</span> Cerrar
          </button>
        </header>
        <div className="modal-cuerpo">
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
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
            <Metrica etiqueta="Duración media" valor={duracionLlamada(a)} />
          </div>
          <p className="border-t border-border pt-5 font-mono text-caption uppercase tracking-widest text-muted-foreground">
            {plural(a.comentarios, "comentario")} · {plural(a.cambiosEstado, "cambio de estado", "cambios de estado")} ·{" "}
            {plural(a.asignaciones, "asignación", "asignaciones")} · {plural(a.reaperturasRealizadas, "reapertura hecha", "reaperturas hechas")} ·{" "}
            {plural(a.enviosGestionados, "envío gestionado", "envíos gestionados")} ·{" "}
            {plural(a.llamadasResueltas, "llamada resuelta en llamada", "llamadas resueltas en llamada")}
            {a.cambiosPrioridad > 0 ? ` · ${plural(a.cambiosPrioridad, "cambio de prioridad", "cambios de prioridad")}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            Una gestión es un comentario, un cambio de estado o prioridad, una
            asignación, una reapertura o un envío gestionado. Las llamadas se
            cuentan aparte, sin sumarlas a las gestiones.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function Coordinacion() {
  const { data: session, status } = useSession();
  const rol = session?.user ? rolDesdeApi((session.user as { role?: string }).role) : null;
  const [datos, setDatos] = useState<DatosCoordinacion | null>(null);
  const [agentesCargados, setAgentesCargados] = useState<AgenteCoordinacion[]>([]);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState("");
  const [criterio, setCriterio] = useState<CriterioOrden>("gestiones");
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [paginaCargada, setPaginaCargada] = useState(1);
  const [tamano, setTamano] = useState(25);
  const [vista, setVista] = useState<VistaListado>("tabla");
  const [cargandoLista, setCargandoLista] = useState(false);
  const [agenteAbierto, setAgenteAbierto] = useState<AgenteCoordinacion | null>(null);
  const secuenciaRef = useRef(0);
  const cargandoMasRef = useRef(false);

  useEffect(() => {
    setVista(vistaValida(window.localStorage.getItem("ticketlab:vista-agentes")));
  }, []);
  const cambiarVista = (v: VistaListado) => {
    setVista(v);
    window.localStorage.setItem("ticketlab:vista-agentes", v);
    secuenciaRef.current += 1;
    setPaginaCargada(1);
    setAgentesCargados([]);
  };

  const cargarAgentes = async (paginaObjetivo: number, anadir: boolean, secuencia: number) => {
    const params = new URLSearchParams({
      page: String(paginaObjetivo), pageSize: String(tamano), orden: criterio, filtro,
    });
    if (busqueda.trim()) params.set("q", busqueda.trim());
    const r = await fetch(`/api/coordinacion?${params}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "No se pudo cargar el panel de coordinación.");
    if (!esRespuestaVigente(secuencia, secuenciaRef.current)) return;
    const datosNuevos = d as DatosCoordinacion;
    setDatos(datosNuevos);
    setAgentesCargados((prev) => anadir
      ? acumularSinDuplicados(prev, datosNuevos.agentes, (a) => a.id)
      : datosNuevos.agentes);
    setPaginaCargada(datosNuevos.pagination.page);
    setError("");
  };

  useEffect(() => {
    if (!rol || !puedeVerCoordinacion(rol)) return;
    let vivo = true;
    secuenciaRef.current += 1;
    const secuencia = secuenciaRef.current;
    setPaginaCargada(1);
    setCargandoLista(true);
    const t = setTimeout(() => {
      cargarAgentes(1, false, secuencia)
        .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar el panel."); })
        .finally(() => { if (vivo) setCargandoLista(false); });
    }, datos ? 300 : 0);
    return () => { vivo = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, tamano, criterio, filtro, busqueda, vista]);

  const cargarMas = () => {
    if (cargandoMasRef.current || cargandoLista || !datos) return;
    const siguiente = siguientePagina(paginaCargada, agentesCargados.length, datos.pagination.total);
    if (siguiente === null) return;
    cargandoMasRef.current = true;
    setCargandoMas(true);
    cargarAgentes(siguiente, true, secuenciaRef.current)
      .catch((e) => setError(e instanceof Error ? e.message : "No se pudo cargar la siguiente tanda."))
      .finally(() => { cargandoMasRef.current = false; setCargandoMas(false); });
  };

  if (status === "loading") return (
    <main className="mx-auto max-w-7xl px-5 py-10"><CoordinacionSkeleton vista={vista} /></main>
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

  const agentes = agentesCargados;
  const t = datos?.totales;
  const pagination = datos?.pagination ?? metaPaginacion(1, tamano, 0);
  const hayFiltros = Boolean(busqueda || filtro !== "todos");
  const limpiar = () => { setBusqueda(""); setFiltro("todos"); setPaginaCargada(1); };

  return (
    <main className="mx-auto max-w-7xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <Link href="/" className="btn-ghost cursor-pointer font-mono uppercase">← Volver al dashboard</Link>
          <Link href="/llamadas" className="btn-ghost cursor-pointer font-mono uppercase">Llamadas</Link>
        </span>
        <button onClick={() => signOut({ redirect: false })}
          className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground"
          aria-label="Cerrar sesión">
          <span aria-hidden="true">⎋</span> Cerrar sesión
        </button>
      </header>
      <p className="mt-8 font-mono text-caption uppercase tracking-[.3em] text-primary">Coordinación · Equipo de soporte</p>
      <h1 className="mt-3 font-display text-5xl leading-tight">Cómo van los agentes</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Resumen limpio por agente, pensado para equipos grandes: busca, filtra
        y ordena, baja para cargar más agentes, y pulsa «Ver» para abrir todo el detalle de cada persona.
        Los totales son del equipo completo, aunque filtres o cargues por tandas.
      </p>
      {error && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
      {!datos && !error && <CoordinacionSkeleton vista={vista} />}
      {datos && t && (
        <>
          <section aria-label="Totales del equipo" className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {([
              ["Gestiones", t.gestiones], ["Activas", t.activas], ["Resueltas", t.resueltas],
              ["Fuera de SLA", t.fueraSla], ["Sin asignar", t.sinAsignar],
              ["Tiempo medio", formatearDuracion(t.tiempoMedioMs)],
            ] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
                <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
                <p className={`mt-1 text-h1 ${k === "Fuera de SLA" && t.fueraSla > 0 ? "text-destructive" : ""}`}>{v}</p>
              </div>
            ))}
          </section>
          <p className="mt-3 font-mono text-caption uppercase tracking-widest text-muted-foreground">
            {plural(t.agentes, "persona", "personas")} en el equipo · {plural(t.incidencias, "incidencia")} ·{" "}
            {plural(t.reaperturas, "reapertura")} · {plural(t.llamadas, "llamada registrada", "llamadas registradas")}{" "}
            ({plural(t.llamadasResueltas, "resuelta en llamada", "resueltas en llamada")}) ·{" "}
            {plural(t.rellamadasPendientes, "rellamada pendiente", "rellamadas pendientes")} · última actividad {fecha(t.ultimaActividad)}
          </p>

          <div className="sticky top-0 z-20 mt-8 grid gap-3 rounded-card bg-background/95 p-3 ring-1 ring-border backdrop-blur">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-end">
              <div>
                <label className="label" htmlFor="buscar-agentes">Buscar agentes</label>
                <input id="buscar-agentes" value={busqueda}
                  onChange={(e) => { setBusqueda(e.target.value); setPaginaCargada(1); }}
                  placeholder="Nombre, usuario o rol…" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="filtro-agentes">Filtro</label>
                <select id="filtro-agentes" value={filtro}
                  onChange={(e) => { setFiltro(e.target.value); setPaginaCargada(1); }}
                  className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                  {FILTROS_AGENTES.map((f) => <option key={f.id} value={f.id}>{f.etiqueta}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="orden-agentes">Ordenar por</label>
                <select id="orden-agentes" value={criterio}
                  onChange={(e) => { setCriterio(e.target.value as CriterioOrden); setPaginaCargada(1); }}
                  className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                  {CRITERIOS_ORDEN.map((c) => <option key={c.id} value={c.id}>{c.etiqueta}</option>)}
                </select>
              </div>
              <SelectorVista vista={vista} onVista={cambiarVista} />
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

          {agentes.length === 0 ? (
            <div className="card mt-4 grid gap-3 p-6 text-center">
              <p className="font-display text-2xl">{hayFiltros ? "Ningún agente coincide" : "Todavía no hay agentes"}</p>
              <p className="text-muted-foreground">
                {hayFiltros ? "Prueba con otra búsqueda o limpia los filtros." : "Cuando haya agentes, coordinadores o admin aparecerán aquí."}
              </p>
              {hayFiltros && <button type="button" onClick={limpiar} className="btn-ghost mx-auto cursor-pointer">Limpiar filtros</button>}
            </div>
          ) : vista === "tabla" ? (
            <div className="card mt-4 overflow-x-auto">
              {/* table-fixed + anchos relativos: en PC encaja en el
                  contenedor sin scroll horizontal y «Ver» siempre
                  visible; el scroll queda solo para móvil. */}
              <table className="w-full min-w-[720px] table-fixed border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="w-[4%] whitespace-nowrap px-3 py-3">#</th>
                    <th scope="col" className="w-[19%] px-3 py-3">Agente</th>
                    <th scope="col" className="w-[9%] whitespace-nowrap px-3 py-3">Gestiones</th>
                    <th scope="col" className="w-[8%] whitespace-nowrap px-3 py-3">Activas</th>
                    <th scope="col" className="hidden w-[9%] whitespace-nowrap px-3 py-3 md:table-cell">Resueltas</th>
                    <th scope="col" className="w-[11%] whitespace-nowrap px-3 py-3">Fuera de SLA</th>
                    <th scope="col" className="hidden w-[11%] whitespace-nowrap px-3 py-3 lg:table-cell">Llamadas</th>
                    <th scope="col" className="hidden w-[10%] whitespace-nowrap px-3 py-3 xl:table-cell">Tiempo medio</th>
                    <th scope="col" className="hidden w-[11%] whitespace-nowrap px-3 py-3 xl:table-cell">Última actividad</th>
                    <th scope="col" className="w-[8%] whitespace-nowrap px-3 py-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {agentes.map((a, i) => (
                    <tr key={a.id} className="diferido-fila border-b border-border align-middle transition last:border-0 hover:bg-muted/40">
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-caption text-primary">
                        {String(i + 1).padStart(2, "0")}
                      </td>
                      <td className="min-w-0 px-3 py-3">
                        <p className="truncate font-semibold" title={a.nombre}>{a.nombre}</p>
                        <p className="truncate font-mono text-caption uppercase tracking-widest text-muted-foreground" title={`${a.usuario ?? "sin usuario"} · ${a.rol}`}>
                          {a.usuario ?? "sin usuario"} · {a.rol}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono">{a.gestiones}</td>
                      <td className="px-3 py-3 font-mono">{a.activas}</td>
                      <td className="hidden px-3 py-3 font-mono md:table-cell">{a.resueltas}</td>
                      <td className="min-w-0 px-3 py-3">
                        {a.fueraSla > 0
                          ? <span className="pill inline-block max-w-full truncate align-middle bg-destructive text-primary-foreground" title={`${a.fueraSla} fuera de SLA`}>{a.fueraSla} fuera de SLA</span>
                          : <span className="font-mono text-muted-foreground">0</span>}
                      </td>
                      <td className="hidden min-w-0 px-3 py-3 lg:table-cell">
                        <span className="font-mono">{a.llamadas}</span>
                        <span className="block truncate font-mono text-caption text-muted-foreground" title={plural(a.rellamadasPendientes, "rellamada pendiente", "rellamadas pendientes")}>
                          {plural(a.rellamadasPendientes, "rellamada")}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-3 font-mono xl:table-cell">{formatearDuracion(a.tiempoMedioMs)}</td>
                      <td className="hidden px-3 py-3 font-mono text-caption text-muted-foreground xl:table-cell">
                        <span className="block whitespace-nowrap">{fechaPartes(a.ultimaActividad)[0]}</span>
                        {fechaPartes(a.ultimaActividad)[1] && (
                          <span className="block whitespace-nowrap">{fechaPartes(a.ultimaActividad)[1]}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <button type="button" onClick={() => setAgenteAbierto(a)}
                          className="btn-primary cursor-pointer whitespace-nowrap px-4 py-2 text-sm"
                          aria-label={`Ver detalle de ${a.nombre}`}>
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <section className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Agentes en tarjetas">
              {agentes.map((a, i) => (
                <article key={a.id} className="card diferido-tarjeta grid content-start gap-3 p-5">
                  <header className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-caption text-primary">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="min-w-0 flex-1 truncate text-h3" title={a.nombre}>{a.nombre}</h3>
                    <span className="pill bg-accent-soft text-accent">{a.rol}</span>
                    {a.fueraSla > 0 && <span className="pill bg-destructive text-primary-foreground">{a.fueraSla} fuera de SLA</span>}
                  </header>
                  <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground">
                    {a.usuario ?? "sin usuario"} · última actividad {fecha(a.ultimaActividad)}
                  </p>
                  <div className="grid grid-cols-3 gap-3 border-t border-border pt-3">
                    <Metrica etiqueta="Gestiones" valor={a.gestiones} />
                    <Metrica etiqueta="Activas" valor={a.activas} />
                    <Metrica etiqueta="Resueltas" valor={a.resueltas} />
                    <Metrica etiqueta="Llamadas" valor={a.llamadas} />
                    <Metrica etiqueta="Rellamadas" valor={a.rellamadasPendientes} />
                    <Metrica etiqueta="Tiempo medio" valor={formatearDuracion(a.tiempoMedioMs)} />
                  </div>
                  <div className="border-t border-border pt-3">
                    <button type="button" onClick={() => setAgenteAbierto(a)}
                      className="btn-primary cursor-pointer px-4 py-2 text-sm"
                      aria-label={`Ver detalle de ${a.nombre}`}>
                      Ver
                    </button>
                  </div>
                </article>
              ))}
            </section>
          )}

          <ControlesScrollProgresivo cargados={agentes.length} total={pagination.total}
            sustantivo="agente" tamano={tamano}
            cargando={cargandoLista} cargandoMas={cargandoMas}
            onCargarMas={cargarMas}
            onTamano={(n) => { setTamano(n); setPaginaCargada(1); }} />
        </>
      )}
      {agenteAbierto && (
        <DetalleAgenteModal agente={agenteAbierto} onCerrar={() => setAgenteAbierto(null)} />
      )}
    </main>
  );
}
