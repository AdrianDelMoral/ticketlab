"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { RegistroLlamada, Ticket, User } from "@/lib/model";
import { estadoHaciaApi, ticketDesdeApi, type ActividadApi, type ComentarioApi, type TicketApi } from "@/lib/api-tickets";
import { TANDA_DETALLE, acumularSinDuplicados, fusionarCronologico } from "@/lib/scroll-progresivo";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar } from "@/lib/roles";
import { infoSla } from "@/lib/ticket-utils";
import { eventosVisibles } from "@/lib/ticket-detalle";
import { numeroIncidencia, plural } from "@/lib/paginacion";
import PlantillasRespuesta from "@/components/PlantillasRespuesta";
import ConfirmarBorradoAveria from "@/components/ConfirmarBorrado";
import { Skeleton, Spinner } from "@/components/Cargando";
import { FilasCargando, SelectorAsignable, SentinelCarga } from "@/components/ListadosUI";
import { ListaLlamadas } from "@/components/LlamadasUI";
import { llamadaDesdeApi, type LlamadaApi } from "@/lib/llamadas";
import { etiquetaHistorico, filtrarHistorico, historicoCompleto } from "@/lib/plantillas";
import {
  ESTADOS_ENVIO, MOTIVOS_REAPERTURA, etiquetaEstadoEnvio, etiquetaTipoEnvio,
  formatearDuracion, tiempoResolucionMs,
} from "@/lib/resolucion";

// Popup «Ver» de una avería: el listado es un resumen limpio para
// volumen (sin historial ni comentarios de entrada) y la información
// se carga bajo demanda al abrir. Comentarios, historial y llamadas
// llegan por tandas de 10 conforme se hace scroll dentro del popup
// (sentinel + botón de reserva), sin traer historiales enormes de
// golpe. La página /incidencias/[id] se mantiene para enlaces
// directos («Abrir página completa»).

const fecha = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-ES", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      })
    : "—";

export default function DetalleIncidenciaModal({
  resumen, user, onCerrar, onCambio, onBorrada,
}: {
  /** Resumen de la fila/tarjeta; el detalle completo se pide al abrir. */
  resumen: Ticket;
  user: User;
  onCerrar: () => void;
  onCambio: () => void;
  /** Avisar al listado para quitar la fila sin perder tandas. */
  onBorrada?: (ticket: Ticket) => void;
}) {
  const [ticket, setTicket] = useState<Ticket | null>(resumen.apiId ? null : resumen);
  const [llamadas, setLlamadas] = useState<RegistroLlamada[] | null>(null);
  const [llamadasTotal, setLlamadasTotal] = useState(0);
  const [llamadasPagina, setLlamadasPagina] = useState(1);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState("");
  const [comentario, setComentario] = useState("");
  const [filtroHistorico, setFiltroHistorico] = useState("TODOS");
  const [paginaComentarios, setPaginaComentarios] = useState(1);
  const [paginaHistorico, setPaginaHistorico] = useState(1);
  const [cargandoTanda, setCargandoTanda] = useState("");
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [errorBorrado, setErrorBorrado] = useState("");
  const [motivoReapertura, setMotivoReapertura] = useState("SIGUE_FALLANDO");
  const [detalleReapertura, setDetalleReapertura] = useState("");
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const cuerpoRef = useRef<HTMLDivElement>(null);
  const tandaRef = useRef("");
  const focoPrevio = useRef<Element | null>(null);

  const cargar = useCallback(async () => {
    if (!resumen.apiId) return;
    const r = await fetch(`/api/tickets/${resumen.apiId}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "No se pudo cargar la avería.");
    setTicket(ticketDesdeApi(d as TicketApi));
  }, [resumen.apiId]);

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

  useEffect(() => {
    let vivo = true;
    cargar().catch((e) => {
      if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar la avería.");
    });
    if (resumen.apiId && user.rol !== "cliente") {
      fetch(`/api/calls?ticketId=${encodeURIComponent(resumen.apiId)}&page=1&pageSize=${TANDA_DETALLE}&resumen=0`)
        .then(async (r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!vivo || !d) return;
          setLlamadas((d.calls as LlamadaApi[]).map(llamadaDesdeApi));
          setLlamadasTotal(d.pagination?.total ?? (d.calls as unknown[]).length);
        })
        .catch(() => {});
    }
    return () => { vivo = false; };
  }, [cargar, resumen.apiId, user.rol]);

  async function accion(nombre: string, fn: () => Promise<void>) {
    if (guardando) return;
    setGuardando(nombre);
    setError("");
    try { await fn(); } catch (e) {
      setError(e instanceof Error ? e.message : "Algo falló al guardar.");
    } finally { setGuardando(""); }
  }

  // Borrar desde el popup también pasa por confirmación con
  // aviso; si la API falla, la confirmación sigue abierta con el
  // error y el popup Ver no se cierra.
  async function confirmarBorrado() {
    if (!ticket?.apiId || guardando) return;
    setGuardando("borrar");
    setErrorBorrado("");
    try {
      await llamarApi("/api/tickets", "DELETE", { id: ticket.apiId });
      setConfirmandoBorrado(false);
      if (onBorrada) onBorrada(ticket); else onCambio();
      onCerrar();
    } catch (e) {
      setErrorBorrado(e instanceof Error ? e.message : "No se pudo borrar la avería. Inténtalo de nuevo.");
    } finally { setGuardando(""); }
  }

  async function llamarApi(url: string, method: string, body: unknown): Promise<TicketApi | null> {
    const r = await fetch(url, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "La API devolvió un error.");
    return method === "DELETE" ? null : (d as TicketApi);
  }

  // Al mutar, la API devuelve solo la última tanda: se fusiona con lo
  // ya cargado para no perder tandas anteriores ni duplicar.
  const aplicarTicket = (r: TicketApi) => {
    const nuevo = ticketDesdeApi(r);
    setTicket((prev) => prev ? {
      ...nuevo,
      comentarios: fusionarCronologico(prev.comentarios, nuevo.comentarios, (c) => c.id, (c) => c.fecha),
      actividades: fusionarCronologico(prev.actividades ?? [], nuevo.actividades ?? [], (a) => a.id, (a) => a.fecha),
    } : nuevo);
  };

  const cargarTanda = async (tipo: "comentarios" | "historial" | "llamadas") => {
    if (!resumen.apiId || tandaRef.current) return;
    tandaRef.current = tipo;
    setCargandoTanda(tipo);
    try {
      if (tipo === "llamadas") {
        const siguiente = llamadasPagina + 1;
        const r = await fetch(`/api/calls?ticketId=${encodeURIComponent(resumen.apiId)}&page=${siguiente}&pageSize=${TANDA_DETALLE}&resumen=0`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "No se pudieron cargar más llamadas.");
        setLlamadas((prev) => acumularSinDuplicados(prev ?? [], (d.calls as LlamadaApi[]).map(llamadaDesdeApi), (l) => l.id));
        setLlamadasTotal(d.pagination?.total ?? llamadasTotal);
        setLlamadasPagina(siguiente);
        return;
      }
      const pagina = (tipo === "comentarios" ? paginaComentarios : paginaHistorico) + 1;
      const r = await fetch(`/api/tickets/${resumen.apiId}/detalle?tipo=${tipo}&pagina=${pagina}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "No se pudo cargar la siguiente tanda.");
      if (tipo === "comentarios") {
        const nuevos = (d.items as ComentarioApi[]).map((c) => ({
          id: c.id, ticketId: resumen.id, autor: c.author.name,
          autorId: c.authorId ?? c.author.id, texto: c.body, fecha: c.createdAt,
        }));
        setTicket((prev) => prev ? {
          ...prev,
          comentarios: fusionarCronologico(prev.comentarios, nuevos, (c) => c.id, (c) => c.fecha),
          comentariosTotal: d.total,
        } : prev);
        setPaginaComentarios(pagina);
      } else {
        const nuevos = (d.items as ActividadApi[]).map((a) => ({
          id: a.id, tipo: a.type, descripcion: a.description,
          autor: a.author?.name ?? "Sistema", autorId: a.authorId ?? a.author?.id ?? null, fecha: a.createdAt,
        }));
        setTicket((prev) => prev ? {
          ...prev,
          actividades: fusionarCronologico(prev.actividades ?? [], nuevos, (a) => a.id, (a) => a.fecha),
          actividadesTotal: d.total,
        } : prev);
        setPaginaHistorico(pagina);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la siguiente tanda.");
    } finally {
      tandaRef.current = "";
      setCargandoTanda("");
    }
  };

  const t = ticket ?? resumen;
  const sla = ticket ? infoSla(ticket) : infoSla(resumen);
  const eventos = ticket
    ? eventosVisibles(filtrarHistorico(historicoCompleto(ticket), filtroHistorico), user.rol)
    : [];
  // «Mostrar más» se calcula sobre eventos visibles para este rol.
  const historialVisible = eventosVisibles(t.actividades ?? [], user.rol).length;

  return (
    <div className="modal-overlay"
      role="presentation">
      <button type="button" aria-label="Cerrar detalle de la avería" onClick={onCerrar}
        className="absolute inset-0 cursor-pointer bg-background/80 backdrop-blur-sm" />
      <section role="dialog" aria-modal="true"
        aria-labelledby="modal-averia-titulo"
        className="modal-panel">
        <header className="modal-cabecera">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">
              Avería {numeroIncidencia(resumen.id)} · {resumen.categoria}
            </p>
            <h2 id="modal-averia-titulo" className="mt-1 font-display text-3xl leading-tight sm:text-4xl">
              {resumen.titulo}
            </h2>
          </div>
          <button ref={cerrarRef} type="button" onClick={onCerrar}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-3 py-2 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground">
            <span aria-hidden="true">✕</span> Cerrar
          </button>
        </header>

        <div ref={cuerpoRef} className="modal-cuerpo">
          {aviso && <p role="status" className="rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
          {error && <p role="alert" className="rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
          {!ticket && !error && (
            <div aria-busy="true" aria-label="Cargando detalle de la avería" className="grid gap-3">
              <p role="status" className="flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                <Spinner etiqueta="Cargando avería" /> Cargando toda la información…
              </p>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          )}
          {ticket && (
            <>
              {t.descripcion && <p className="max-w-5xl text-body text-muted-foreground">{t.descripcion}</p>}
              <div className="flex flex-wrap items-center gap-2 [&_.pill]:whitespace-nowrap">
                <span className={`pill ${t.estado === "Resuelta" ? "bg-success-soft text-success" : t.estado === "En curso" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"}`}>{t.estado}</span>
                <span className={`pill ${t.prioridad === "Alta" ? "bg-destructive-soft text-destructive" : t.prioridad === "Media" ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent"}`}>Prioridad {t.prioridad}</span>
                {sla && (
                  <span className={`pill ${sla.estado.includes("fuera") ? "bg-destructive text-primary-foreground" : "bg-success-soft text-success"}`} title={sla.texto}>
                    {sla.textoCorto}{sla.estado === "fuera-sla" ? " · revisar" : ""}
                  </span>
                )}
                {t.estado === "Resuelta" && tiempoResolucionMs(t) !== null && (
                  <span className="pill bg-success-soft text-success">Resuelta en {formatearDuracion(tiempoResolucionMs(t))}</span>
                )}
                {(t.reaperturas ?? 0) > 0 && (
                  <span className="pill bg-warning-soft text-warning">Reabierta {plural(t.reaperturas ?? 0, "vez", "veces")}</span>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-3 xl:grid-cols-6">
                {[
                  ["Cliente", t.cliente], ["Asignado a", t.tecnico],
                  ["Categoría", t.categoria], ["Creada", fecha(t.creadaEn)],
                  ...(t.resueltaEn ? [["Resuelta", fecha(t.resueltaEn)]] : []),
                  ...(sla ? [["Límite SLA", fecha(sla.limite)]] : []),
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground">{k}</dt>
                    <dd className="break-words font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              {sla && <p className="rounded-control border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">{sla.texto}</p>}

              <div className="flex flex-wrap items-center gap-4 border-t border-border pt-5">
                {puedeCambiarEstado(user.rol) && t.apiId && (
                  <span className="inline-flex items-center gap-2">
                    <label className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="modal-estado">Estado</label>
                    {guardando === "estado" && <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Guardando estado" />}
                    <select id="modal-estado" value={t.estado} disabled={!!guardando}
                      onChange={(e) => accion("estado", async () => {
                        const r = await llamarApi("/api/tickets", "PATCH", {
                          id: t.apiId, status: estadoHaciaApi(e.target.value as Ticket["estado"]),
                          assigneeId: user.id || undefined,
                        });
                        if (r) aplicarTicket(r);
                        setAviso(`Avería ${numeroIncidencia(t.id)} ahora está ${e.target.value}.`);
                        onCambio();
                      })}
                      className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                      <option>Abierta</option><option>En curso</option><option>Resuelta</option>
                    </select>
                  </span>
                )}
                {puedeReasignar(user.rol) && t.apiId && (
                  <SelectorAsignable id="modal-asignar" valor={t.asignadoId ?? ""}
                    etiquetaValor={t.tecnico}
                    onElegir={(idElegido, persona) => accion("asignar", async () => {
                      const r = await llamarApi("/api/tickets", "PATCH", {
                        id: t.apiId, assigneeId: idElegido || null,
                      });
                      if (r) aplicarTicket(r);
                      setAviso(idElegido
                        ? `Avería ${numeroIncidencia(t.id)} asignada a ${persona?.nombre ?? "otra persona"}.`
                        : `Avería ${numeroIncidencia(t.id)} sin asignar.`);
                      onCambio();
                    })} />
                )}
                {user.rol !== "cliente" && t.apiId && (
                  <Link href={`/llamadas?incidencia=${t.apiId}`} className="btn-ghost cursor-pointer font-mono uppercase">
                    Registrar llamada
                  </Link>
                )}
                {t.apiId && (
                  <Link href={`/incidencias/${t.apiId}`} className="cursor-pointer text-sm font-semibold text-primary">
                    Abrir página completa →
                  </Link>
                )}
                {puedeBorrar(user.rol, t.creadorId === user.id) && t.apiId && (
                  <button type="button" disabled={!!guardando}
                    onClick={() => { setErrorBorrado(""); setConfirmandoBorrado(true); }}
                    className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-60">
                    Borrar avería
                  </button>
                )}
              </div>

              {t.estado === "Resuelta" && t.apiId && (
                <section className="grid gap-3 border-t border-border pt-5" aria-label="Reabrir avería">
                  <h3 className="font-mono text-caption uppercase tracking-widest text-primary">Reabrir si se cerró mal</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="modal-motivo">Motivo de la reapertura</label>
                      <select id="modal-motivo" value={motivoReapertura}
                        onChange={(e) => setMotivoReapertura(e.target.value)} className="input cursor-pointer">
                        {MOTIVOS_REAPERTURA.map((m) => <option key={m.id} value={m.id}>{m.etiqueta}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="modal-detalle-reapertura">Detalle (obligatorio si es «Otro»)</label>
                      <input id="modal-detalle-reapertura" value={detalleReapertura}
                        onChange={(e) => setDetalleReapertura(e.target.value)} className="input" />
                    </div>
                  </div>
                  <button type="button" disabled={!!guardando}
                    onClick={() => accion("reabrir", async () => {
                      const r = await llamarApi(`/api/tickets/${t.apiId}/reopen`, "POST", {
                        motivo: motivoReapertura, detalle: detalleReapertura.trim(),
                      });
                      if (r) aplicarTicket(r);
                      setDetalleReapertura("");
                      setAviso("Avería reabierta con su motivo en el historial.");
                      onCambio();
                    })}
                    className="btn-primary inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                    {guardando === "reabrir" ? <><Spinner etiqueta="Reabriendo" /> Reabriendo…</> : "Reabrir avería"}
                  </button>
                </section>
              )}

              <div className={`grid items-start gap-7 ${user.rol !== "cliente" && t.apiId ? "xl:grid-cols-2" : ""}`}>
              <section className="grid min-w-0 gap-3 border-t border-border pt-5" aria-label="Envíos de equipos">
                <h3 className="font-mono text-caption uppercase tracking-widest text-primary">Envíos de equipos</h3>
                {(t.envios ?? []).length === 0 && <p className="text-muted-foreground">No hay envíos registrados.</p>}
                {(t.envios ?? []).map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center gap-2">
                    <span className="pill bg-accent-soft text-accent">{etiquetaTipoEnvio(e.tipo)}</span>
                    <span className={`pill ${e.estado === "ENTREGADO" ? "bg-success-soft text-success" : e.estado === "DEVUELTO" ? "bg-destructive-soft text-destructive" : "bg-info-soft text-info"}`}>{etiquetaEstadoEnvio(e.estado)}</span>
                    <span className="min-w-0 flex-1 basis-48 text-sm">
                      {e.seguimiento ? <>Seguimiento <strong>{e.seguimiento}</strong>. </> : null}
                      {e.nota ?? ""}
                      <span className="block font-mono text-caption text-muted-foreground">Registrado por {e.autor} · {fecha(e.fecha)}</span>
                    </span>
                    {user.rol !== "cliente" && (
                      <select aria-label={`Estado del envío de ${etiquetaTipoEnvio(e.tipo)}`} value={e.estado}
                        disabled={!!guardando}
                        onChange={(ev) => accion(`envio-${e.id}`, async () => {
                          const r = await llamarApi(`/api/shipments/${e.id}`, "PATCH", { status: ev.target.value });
                          if (r) aplicarTicket(r);
                          onCambio();
                        })}
                        className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                        {ESTADOS_ENVIO.map((x) => <option key={x.id} value={x.id}>{x.etiqueta}</option>)}
                      </select>
                    )}
                  </div>
                ))}
              </section>

              {user.rol !== "cliente" && t.apiId && (
                <section className="grid min-w-0 gap-3 border-t border-border pt-5" aria-label="Llamadas vinculadas">
                  <h3 className="font-mono text-caption uppercase tracking-widest text-primary">
                    Llamadas vinculadas{llamadasTotal > 0 ? ` · ${llamadasTotal}` : ""}
                  </h3>
                  {llamadas === null ? (
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Cargando llamadas" /> Cargando llamadas…
                    </p>
                  ) : llamadas.length === 0 ? (
                    <p className="text-muted-foreground">Todavía no hay llamadas registradas en esta avería.</p>
                  ) : (
                    <>
                      <ListaLlamadas llamadas={llamadas} vacio="" />
                      <SentinelCarga activo={llamadas.length < llamadasTotal && cargandoTanda !== "llamadas"}
                        raizRef={cuerpoRef} onVisible={() => cargarTanda("llamadas")} />
                      {cargandoTanda === "llamadas" && <FilasCargando filas={2} etiqueta="Cargando más llamadas" />}
                      {llamadas.length < llamadasTotal ? (
                        <button type="button" disabled={cargandoTanda === "llamadas"}
                          onClick={() => cargarTanda("llamadas")}
                          className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                          {cargandoTanda === "llamadas" ? <><Spinner etiqueta="Cargando" /> Cargando…</> : `Cargar más llamadas (${llamadas.length} de ${llamadasTotal})`}
                        </button>
                      ) : llamadasTotal > TANDA_DETALLE && (
                        <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                          Ya están todas ({llamadas.length} de {llamadasTotal})
                        </p>
                      )}
                    </>
                  )}
                </section>
              )}

              </div>

              <div className="grid items-start gap-7 xl:grid-cols-2">
              <section className="grid min-w-0 gap-3 border-t border-border pt-5" aria-label="Comentarios">
                <h3 className="font-mono text-caption uppercase tracking-widest text-primary">
                  Comentarios{(t.comentariosTotal ?? t.comentarios.length) > 0 ? ` · ${t.comentariosTotal ?? t.comentarios.length}` : ""}
                </h3>
                {t.comentarios.length === 0 && <p className="text-muted-foreground">Todavía no hay comentarios.</p>}
                {t.comentarios.map((c) => (
                  <p key={c.id} className="diferido-elemento border-t border-border pt-2 text-sm">
                    <strong>{c.autor}:</strong> {c.texto}
                    <span className="block font-mono text-caption text-muted-foreground">{fecha(c.fecha)}</span>
                  </p>
                ))}
                <SentinelCarga activo={(t.comentariosTotal ?? 0) > t.comentarios.length && cargandoTanda !== "comentarios"}
                  raizRef={cuerpoRef} onVisible={() => cargarTanda("comentarios")} />
                {cargandoTanda === "comentarios" && <FilasCargando filas={2} etiqueta="Cargando más comentarios" />}
                {(t.comentariosTotal ?? 0) > t.comentarios.length ? (
                  <button type="button" disabled={cargandoTanda === "comentarios"}
                    onClick={() => cargarTanda("comentarios")}
                    className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                    {cargandoTanda === "comentarios" ? <><Spinner etiqueta="Cargando" /> Cargando…</> : `Cargar más comentarios (${t.comentarios.length} de ${t.comentariosTotal})`}
                  </button>
                ) : (t.comentariosTotal ?? 0) > TANDA_DETALLE && (
                  <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                    Ya están todos ({t.comentarios.length} de {t.comentariosTotal})
                  </p>
                )}
                {user.rol !== "cliente" && (
                  <PlantillasRespuesta idBase="modal" cliente={t.cliente}
                    textoActual={comentario} onElegir={setComentario} />
                )}
                {t.apiId && (
                  <form className="flex gap-2" onSubmit={(e) => {
                    e.preventDefault();
                    if (!comentario.trim()) return;
                    accion("comentar", async () => {
                      const r = await llamarApi(`/api/tickets/${t.apiId}/comments`, "POST", { body: comentario.trim() });
                      if (r) aplicarTicket(r);
                      setComentario("");
                      setAviso("Comentario añadido.");
                      onCambio();
                    });
                  }}>
                    <input value={comentario} onChange={(e) => setComentario(e.target.value)}
                      placeholder="Añadir comentario…" className="input min-w-0" aria-label="Nuevo comentario" />
                    <button disabled={!!guardando}
                      className="btn-ghost inline-flex shrink-0 cursor-pointer items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                      {guardando === "comentar" ? <><Spinner className="h-3.5 w-3.5" etiqueta="Enviando" /> Enviando…</> : "Comentar"}
                    </button>
                  </form>
                )}
              </section>

              <section className="grid min-w-0 gap-3 border-t border-border pt-5" aria-label="Historial de la avería">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-caption uppercase tracking-widest text-primary">Historial</h3>
                  <span className="inline-flex items-center gap-2">
                    <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="modal-filtro-historico">Tipo</label>
                    <select id="modal-filtro-historico" value={filtroHistorico}
                      onChange={(e) => setFiltroHistorico(e.target.value)}
                      className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">
                      <option value="TODOS">Todo</option>
                      <option value="CREADA">Creación</option>
                      <option value="ESTADO">Estado</option>
                      <option value="PRIORIDAD">Prioridad</option>
                      <option value="ASIGNACION">Asignación</option>
                      <option value="COMENTARIO">Comentarios</option>
                      <option value="SLA">SLA</option>
                      <option value="REAPERTURA">Reaperturas</option>
                      <option value="ENVIO">Envíos</option>
                      {user.rol !== "cliente" && <option value="LLAMADA">Llamadas</option>}
                    </select>
                  </span>
                </div>
                {eventos.length === 0 && <p className="text-muted-foreground">Sin eventos de este tipo.</p>}
                <ol className="relative ml-2 grid gap-4 border-l border-border pl-5">
                  {eventos.map((a) => (
                    <li key={a.id} className="diferido-elemento relative">
                      <span aria-hidden="true" className={`absolute -left-[1.65rem] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-card ${a.tipo === "SLA" || a.tipo === "REAPERTURA" ? "bg-destructive" : "bg-primary"}`} />
                      <p className="flex flex-wrap items-center gap-2">
                        <span className={`pill ${a.tipo === "SLA" || a.tipo === "REAPERTURA" ? "bg-destructive text-primary-foreground" : "bg-accent-soft text-accent"}`}>{etiquetaHistorico(a.tipo)}</span>
                        <span className="font-mono text-caption text-muted-foreground">{fecha(a.fecha)} · {a.autor}</span>
                      </p>
                      <p className="mt-1 text-sm">{a.descripcion}</p>
                    </li>
                  ))}
                </ol>
                <SentinelCarga activo={(t.actividadesTotal ?? 0) > historialVisible && cargandoTanda !== "historial"}
                  raizRef={cuerpoRef} onVisible={() => cargarTanda("historial")} />
                {cargandoTanda === "historial" && <FilasCargando filas={2} etiqueta="Cargando más historial" />}
                {(t.actividadesTotal ?? 0) > historialVisible ? (
                  <button type="button" disabled={cargandoTanda === "historial"}
                    onClick={() => cargarTanda("historial")}
                    className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                    {cargandoTanda === "historial" ? <><Spinner etiqueta="Cargando" /> Cargando…</> : `Cargar más historial (${historialVisible} de ${t.actividadesTotal})`}
                  </button>
                ) : (t.actividadesTotal ?? 0) > TANDA_DETALLE && (
                  <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                    Ya está todo el historial ({historialVisible} de {t.actividadesTotal})
                  </p>
                )}
              </section>
              </div>
            </>
          )}
        </div>
      </section>
      {confirmandoBorrado && ticket && (
        <ConfirmarBorradoAveria
          numero={numeroIncidencia(ticket.id)}
          titulo={ticket.titulo}
          borrando={guardando === "borrar"}
          error={errorBorrado}
          mostrarLlamadas={user.rol !== "cliente"}
          onCancelar={() => { setConfirmandoBorrado(false); setErrorBorrado(""); }}
          onConfirmar={confirmarBorrado} />
      )}
    </div>
  );
}
