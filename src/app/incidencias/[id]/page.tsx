"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import type { Ticket, User } from "@/lib/model";
import { estadoHaciaApi, ticketDesdeApi, type ActividadApi, type ComentarioApi, type TicketApi } from "@/lib/api-tickets";
import { TANDA_DETALLE, acumularSinDuplicados, fusionarCronologico } from "@/lib/scroll-progresivo";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";
import { infoSla } from "@/lib/ticket-utils";
import PlantillasRespuesta from "@/components/PlantillasRespuesta";
import ConfirmarBorradoAveria from "@/components/ConfirmarBorrado";
import { DetalleSkeleton, Spinner } from "@/components/Cargando";
import { etiquetaHistorico, filtrarHistorico, historicoCompleto } from "@/lib/plantillas";
import { ESTADOS_ENVIO, MOTIVOS_REAPERTURA, TIPOS_ENVIO, etiquetaEstadoEnvio, etiquetaTipoEnvio, formatearDuracion, tiempoResolucionMs } from "@/lib/resolucion";
import type { RegistroLlamada } from "@/lib/model";
import { llamadaDesdeApi, type LlamadaApi } from "@/lib/llamadas";
import { ListaLlamadas } from "@/components/LlamadasUI";
import { FilasCargando, SelectorAsignable, SentinelCarga } from "@/components/ListadosUI";
import { eventosVisibles } from "@/lib/ticket-detalle";
import { numeroIncidencia, plural } from "@/lib/paginacion";

const fecha = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export default function DetalleIncidencia({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: session, status } = useSession();
  const user: User | null = session?.user
    ? { id: session.user.id || "", nombre: session.user.name || "", email: session.user.email || "", rol: rolDesdeApi((session.user as { role?: string }).role) }
    : null;
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [comentario, setComentario] = useState("");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [accionActual, setAccion] = useState("");
  const [filtroHistorico, setFiltroHistorico] = useState("TODOS");
  const [motivoReapertura, setMotivoReapertura] = useState("SIGUE_FALLANDO");
  const [detalleReapertura, setDetalleReapertura] = useState("");
  const [tipoEnvio, setTipoEnvio] = useState("ROUTER");
  const [estadoEnvio, setEstadoEnvio] = useState("PREPARANDO");
  const [seguimiento, setSeguimiento] = useState("");
  const [notaEnvio, setNotaEnvio] = useState("");
  const [llamadas, setLlamadas] = useState<RegistroLlamada[] | null>(null);
  const [llamadasTotal, setLlamadasTotal] = useState(0);
  const [llamadasPagina, setLlamadasPagina] = useState(1);
  const [paginaComentarios, setPaginaComentarios] = useState(1);
  const [paginaHistorico, setPaginaHistorico] = useState(1);
  const [cargandoTanda, setCargandoTanda] = useState("");
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [errorBorrado, setErrorBorrado] = useState("");
  const tandaRef = useRef("");

  useEffect(() => {
    if (!session?.user) return;
    let vivo = true;
    fetch(`/api/tickets/${id}`)
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "No se pudo cargar la incidencia."); return d as TicketApi; })
      .then((d) => { if (vivo) setTicket(ticketDesdeApi(d)); })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar la incidencia."); });
    if (rolDesdeApi((session.user as { role?: string }).role) !== "cliente") {
      fetch(`/api/calls?ticketId=${encodeURIComponent(id)}&page=1&pageSize=${TANDA_DETALLE}&resumen=0`)
        .then(async (r) => (r.ok ? r.json() : null))
        .then((d) => { if (vivo && d) { setLlamadas((d.calls as LlamadaApi[]).map(llamadaDesdeApi)); setLlamadasTotal(d.pagination?.total ?? (d.calls as unknown[]).length); } })
        .catch(() => {});
    }
    // Sin cargar asignables de entrada: el selector busca en servidor
    // solo cuando se abre.
    return () => { vivo = false; };
  }, [id, session?.user?.id]);

  async function llamar(url: string, method: string, body: unknown): Promise<TicketApi | null> {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "La API devolvió un error.");
    return method === "DELETE" ? null : (d as TicketApi);
  }
  const aplicarTicket = (r: TicketApi) => {
    const nuevo = ticketDesdeApi(r);
    setTicket((prev) => prev ? {
      ...nuevo,
      comentarios: fusionarCronologico(prev.comentarios, nuevo.comentarios, (c) => c.id, (c) => c.fecha),
      actividades: fusionarCronologico(prev.actividades ?? [], nuevo.actividades ?? [], (a) => a.id, (a) => a.fecha),
    } : nuevo);
  };

  const cargarTanda = async (tipo: "comentarios" | "historial" | "llamadas") => {
    if (tandaRef.current) return;
    tandaRef.current = tipo;
    setCargandoTanda(tipo);
    try {
      if (tipo === "llamadas") {
        const siguiente = llamadasPagina + 1;
        const r = await fetch(`/api/calls?ticketId=${encodeURIComponent(id)}&page=${siguiente}&pageSize=${TANDA_DETALLE}&resumen=0`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "No se pudieron cargar más llamadas.");
        setLlamadas((prev) => acumularSinDuplicados(prev ?? [], (d.calls as LlamadaApi[]).map(llamadaDesdeApi), (l) => l.id));
        setLlamadasTotal(d.pagination?.total ?? llamadasTotal);
        setLlamadasPagina(siguiente);
        return;
      }
      const pagina = (tipo === "comentarios" ? paginaComentarios : paginaHistorico) + 1;
      const r = await fetch(`/api/tickets/${id}/detalle?tipo=${tipo}&pagina=${pagina}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "No se pudo cargar la siguiente tanda.");
      if (tipo === "comentarios") {
        const nuevos = (d.items as ComentarioApi[]).map((c) => ({
          id: c.id, ticketId: ticket?.id ?? 0, autor: c.author.name,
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

  async function accion(nombre: string, fn: () => Promise<void>) {
    if (guardando) return;
    setGuardando(true); setAccion(nombre); setError("");
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Algo falló al guardar."); }
    finally { setGuardando(false); setAccion(""); }
  }
  const cambiarEstado = (estado: Ticket["estado"]) => ticket && accion("estado", async () => {
    const r = await llamar("/api/tickets", "PATCH", { id: ticket.apiId, status: estadoHaciaApi(estado), assigneeId: user?.id || undefined });
    if (r) aplicarTicket(r);
    setAviso(`Incidencia #${ticket.id} ahora está ${estado}.`);
  });
  const asignar = (assigneeId: string | null, persona?: { nombre: string }) => ticket && accion("asignar", async () => {
    const r = await llamar("/api/tickets", "PATCH", { id: ticket.apiId, assigneeId });
    if (r) aplicarTicket(r);
    setAviso(assigneeId ? `Incidencia #${ticket.id} asignada a ${persona?.nombre}.` : `Incidencia #${ticket.id} sin asignar.`);
  });
  const comentar = () => ticket && comentario.trim() && accion("comentar", async () => {
    const r = await llamar(`/api/tickets/${ticket.apiId}/comments`, "POST", { body: comentario.trim() });
    if (r) aplicarTicket(r);
    setComentario("");
    setAviso(`Comentario añadido a #${ticket.id}.`);
  });
  const reabrir = () => ticket && accion("reabrir", async () => {
    const r = await llamar(`/api/tickets/${ticket.apiId}/reopen`, "POST", { motivo: motivoReapertura, detalle: detalleReapertura.trim() });
    if (r) aplicarTicket(r);
    setDetalleReapertura("");
    setAviso(`Incidencia #${ticket.id} reabierta. Queda registrado el motivo en el histórico.`);
  });
  const crearEnvio = () => ticket && accion("crear-envio", async () => {
    const r = await llamar(`/api/tickets/${ticket.apiId}/shipments`, "POST", { type: tipoEnvio, status: estadoEnvio, tracking: seguimiento.trim(), note: notaEnvio.trim() });
    if (r) aplicarTicket(r);
    setSeguimiento(""); setNotaEnvio("");
    setAviso(`Envío de ${etiquetaTipoEnvio(tipoEnvio).toLowerCase()} registrado en #${ticket.id}.`);
  });
  const cambiarEnvio = (envioId: string, status: string) => ticket && accion(`envio-${envioId}`, async () => {
    const r = await llamar(`/api/shipments/${envioId}`, "PATCH", { status });
    if (r) aplicarTicket(r);
    setAviso(`Envío actualizado a ${etiquetaEstadoEnvio(status)}.`);
  });
  // Borrar pasa por popup de confirmación con aviso; si la API
  // falla, el popup sigue abierto con el error para reintentar.
  const confirmarBorrado = async () => {
    if (!ticket || guardando) return;
    setGuardando(true); setAccion("borrar"); setErrorBorrado("");
    try {
      await llamar("/api/tickets", "DELETE", { id: ticket.apiId });
      setConfirmandoBorrado(false);
      router.push("/");
    } catch (e) {
      setErrorBorrado(e instanceof Error ? e.message : "No se pudo borrar la avería. Inténtalo de nuevo.");
    } finally { setGuardando(false); setAccion(""); }
  };

  const slaTicket = ticket ? infoSla(ticket) : null;
  if (status === "loading") return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <DetalleSkeleton />
    </main>
  );
  if (!user) return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
      <h1 className="mt-4 font-display text-5xl">Inicia sesión</h1>
      <p className="mt-4 text-muted-foreground">La vista de detalle necesita sesión.</p>
      <Link href="/" className="btn-primary mt-6 inline-block cursor-pointer">Ir a iniciar sesión</Link>
    </main>
  );

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="btn-ghost cursor-pointer font-mono uppercase">← Volver al dashboard</Link>
        <button onClick={() => signOut({ redirect: false })} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground" aria-label="Cerrar sesión"><span aria-hidden="true">⎋</span> Cerrar sesión</button>
      </header>
      {aviso && <p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
      {error && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{error}</p>}
      {!ticket && !error && <DetalleSkeleton />}
      {ticket && (
        <>
          <section className="card mt-6 grid gap-4 p-6">
            <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">Incidencia {numeroIncidencia(ticket.id)} · {ticket.categoria}</p>
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{ticket.titulo}</h1>
            {ticket.descripcion && <p className="text-body text-muted-foreground">{ticket.descripcion}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`pill ${ticket.estado === "Resuelta" ? "bg-success-soft text-success" : ticket.estado === "En curso" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"}`}>{ticket.estado}</span>
              <span className={`pill ${ticket.prioridad === "Alta" ? "bg-destructive-soft text-destructive" : ticket.prioridad === "Media" ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent"}`}>Prioridad {ticket.prioridad}</span>
              {slaTicket && (
                <span className={`pill ${slaTicket.estado.includes("fuera") ? "bg-destructive text-primary-foreground" : "bg-success-soft text-success"}`} title={slaTicket.texto}>
                  {slaTicket.textoCorto}{slaTicket.estado === "fuera-sla" ? " · revisar" : ""}
                </span>
              )}
              {ticket.estado === "Resuelta" && tiempoResolucionMs(ticket) !== null && <span className="pill bg-success-soft text-success">Resuelta en {formatearDuracion(tiempoResolucionMs(ticket))}</span>}
              {(ticket.reaperturas ?? 0) > 0 && <span className="pill bg-warning-soft text-warning">Reabierta {plural(ticket.reaperturas ?? 0, "vez", "veces")}</span>}
            </div>
            <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              {[["Cliente", ticket.cliente], ["Asignado a", ticket.tecnico], ["Categoría", ticket.categoria], ["Creada", fecha(ticket.creadaEn)], ...(ticket.resueltaEn ? [["Resuelta", fecha(ticket.resueltaEn)]] : [])].map(([k, v]) => (
                <div key={k}><dt className="font-mono text-caption uppercase tracking-widest text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              {puedeCambiarEstado(user.rol) && (
                <span className="inline-flex items-center gap-2">
                  <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="detalle-estado">Estado</label>
                  {accionActual === "estado" && <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Guardando estado" />}<select id="detalle-estado" value={ticket.estado} aria-busy={accionActual === "estado"} disabled={guardando} onChange={(e) => cambiarEstado(e.target.value as Ticket["estado"])} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                    <option>Abierta</option><option>En curso</option><option>Resuelta</option>
                  </select>
                </span>
              )}
              {puedeReasignar(user.rol) && (
                <SelectorAsignable id="detalle-asignar" valor={ticket.asignadoId ?? ""}
                  etiquetaValor={ticket.tecnico}
                  onElegir={(idElegido, persona) => asignar(idElegido || null, persona)} />
              )}
              {user.rol !== "cliente" && ticket.apiId && (
                <Link href={`/llamadas?incidencia=${ticket.apiId}`} className="btn-ghost cursor-pointer font-mono uppercase">Registrar llamada</Link>
              )}
              {puedeBorrar(user.rol, ticket.creadorId === user.id) && (
                <button disabled={guardando} onClick={() => { setErrorBorrado(""); setConfirmandoBorrado(true); }} className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-60">Borrar incidencia</button>
              )}
            </div>
          </section>


          {slaTicket && (() => {
            const sla = slaTicket;
            const fuera = sla.estado.includes("fuera");
            const resuelta = ticket.estado === "Resuelta";
            const colorBarra = fuera ? "bg-destructive" : sla.progreso >= 75 ? "bg-warning" : "bg-success";
            return (
              <section id="sla" className="card mt-6 grid scroll-mt-6 gap-3 p-6" aria-label="Estado del SLA">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono text-caption uppercase tracking-widest text-primary">SLA · 48 horas</h2>
                  <span className={`pill ${fuera ? "bg-destructive text-primary-foreground" : "bg-success-soft text-success"}`}>
                    {fuera ? "Fuera de SLA" : resuelta ? "Dentro de SLA" : "En SLA"}
                  </span>
                </div>
                <p className="text-h3">{sla.texto}</p>
                <div>
                  <div role="progressbar" aria-label="Plazo de SLA consumido" aria-valuemin={0} aria-valuemax={100}
                    aria-valuenow={Math.round(sla.progreso)} aria-valuetext={`${Math.round(sla.progreso)} % del plazo de 48 horas`}
                    className="h-3 w-full overflow-hidden rounded-control border border-border bg-muted">
                    <div className={`h-full ${colorBarra}`} style={{ width: `${sla.progreso}%` }} />
                  </div>
                  <p className="mt-1 flex flex-wrap justify-between gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                    <span>Creada {fecha(ticket.creadaEn)}</span>
                    <span>{Math.round(sla.progreso)} % del plazo</span>
                    <span>Límite {fecha(sla.limite)}</span>
                  </p>
                </div>
                <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
                  <div>
                    <dt className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground">{resuelta ? "Tiempo de resolución" : "Lleva abierta"}</dt>
                    <dd className="font-semibold">{formatearDuracion(resuelta ? sla.tiempoResolucionMs : sla.edadMs)}</dd>
                  </div>
                  <div>
                    <dt className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground">{fuera ? "Se pasó por" : "Quedan"}</dt>
                    <dd className={`font-semibold ${fuera ? "text-destructive" : ""}`}>{formatearDuracion(fuera ? sla.excesoMs : sla.restanteMs)}</dd>
                  </div>
                  <div>
                    <dt className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground">Fecha límite</dt>
                    <dd className="font-semibold">{fecha(sla.limite)}</dd>
                  </div>
                </dl>
                {!resuelta && fuera && (
                  <p className="text-sm text-muted-foreground">Pasarse del SLA no la prioriza automáticamente: hay que revisar qué ocurre con esta incidencia.</p>
                )}
              </section>
            );
          })()}

          {ticket.estado === "Resuelta" && (
            <section id="reabrir" className="card mt-6 grid scroll-mt-6 gap-3 p-6">
              <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Reabrir incidencia</h2>
              <p className="text-sm text-muted-foreground">Si se cerró incorrectamente o no quedó bien resuelta, reábrela indicando el motivo. Quedará en el histórico y se avisará al equipo.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="motivo-reapertura">Motivo de la reapertura</label>
                  <select id="motivo-reapertura" value={motivoReapertura} onChange={(e) => setMotivoReapertura(e.target.value)} className="input cursor-pointer">
                    {MOTIVOS_REAPERTURA.map((m) => <option key={m.id} value={m.id}>{m.etiqueta}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="detalle-reapertura">Detalle (obligatorio si es «Otro»)</label>
                  <input id="detalle-reapertura" value={detalleReapertura} onChange={(e) => setDetalleReapertura(e.target.value)} placeholder="Ej.: sigue sin imprimir tras reiniciar" className="input" />
                </div>
              </div>
              <button disabled={guardando} aria-busy={accionActual === "reabrir"} onClick={reabrir} className="btn-primary inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">{accionActual === "reabrir" ? <><Spinner etiqueta="Reabriendo incidencia" /> Reabriendo…</> : "Reabrir incidencia"}</button>
            </section>
          )}

          <section id="envios" className="card diferido-seccion mt-6 grid scroll-mt-6 gap-3 p-6">
            <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Envíos de equipos</h2>
            {(ticket.envios ?? []).length === 0 && <p className="text-muted-foreground">No hay envíos registrados en esta incidencia.</p>}
            {(ticket.envios ?? []).map((e) => (
              <div key={e.id} className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <span className="pill bg-accent-soft text-accent">{etiquetaTipoEnvio(e.tipo)}</span>
                <span className={`pill ${e.estado === "ENTREGADO" ? "bg-success-soft text-success" : e.estado === "DEVUELTO" ? "bg-destructive-soft text-destructive" : "bg-info-soft text-info"}`}>{etiquetaEstadoEnvio(e.estado)}</span>
                <span className="min-w-52 flex-1 text-sm">
                  {e.seguimiento ? <>Seguimiento <strong>{e.seguimiento}</strong>. </> : null}
                  {e.nota ?? ""}
                  <span className="block font-mono text-caption text-muted-foreground">Registrado por {e.autor} · {fecha(e.fecha)}{e.entregadoEn ? ` · Entregado ${fecha(e.entregadoEn)}` : ""}</span>
                </span>
                {user.rol !== "cliente" && (
                  <span className="inline-flex items-center gap-2">
                    <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={`envio-${e.id}`}>Estado</label>
                    {accionActual === `envio-${e.id}` && <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Guardando envío" />}<select id={`envio-${e.id}`} value={e.estado} aria-busy={accionActual === `envio-${e.id}`} disabled={guardando} onChange={(ev) => cambiarEnvio(e.id, ev.target.value)} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                      {ESTADOS_ENVIO.map((x) => <option key={x.id} value={x.id}>{x.etiqueta}</option>)}
                    </select>
                  </span>
                )}
              </div>
            ))}
            {user.rol !== "cliente" && (
              <form className="mt-2 grid gap-3 border-t border-border pt-4 sm:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); crearEnvio(); }}>
                <div>
                  <label className="label" htmlFor="tipo-envio">Tipo de envío</label>
                  <select id="tipo-envio" value={tipoEnvio} onChange={(e) => setTipoEnvio(e.target.value)} className="input cursor-pointer">
                    {TIPOS_ENVIO.map((t) => <option key={t.id} value={t.id}>{t.etiqueta}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="estado-envio">Estado</label>
                  <select id="estado-envio" value={estadoEnvio} onChange={(e) => setEstadoEnvio(e.target.value)} className="input cursor-pointer">
                    {ESTADOS_ENVIO.map((x) => <option key={x.id} value={x.id}>{x.etiqueta}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="seguimiento-envio">Referencia / seguimiento</label>
                  <input id="seguimiento-envio" value={seguimiento} onChange={(e) => setSeguimiento(e.target.value)} placeholder="Ej.: ES123456789" className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="nota-envio">Nota</label>
                  <input id="nota-envio" value={notaEnvio} onChange={(e) => setNotaEnvio(e.target.value)} placeholder="Ej.: router de sustitución" className="input" />
                </div>
                <button disabled={guardando} aria-busy={accionActual === "crear-envio"} className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">{accionActual === "crear-envio" ? <><Spinner etiqueta="Registrando envío" /> Guardando…</> : "Registrar envío"}</button>
              </form>
            )}
          </section>

          {user.rol !== "cliente" && (
            <section id="llamadas" className="card diferido-seccion mt-6 grid scroll-mt-6 gap-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Llamadas vinculadas</h2>
                {ticket.apiId && (
                  <Link href={`/llamadas?incidencia=${ticket.apiId}`} className="cursor-pointer text-sm font-semibold text-primary">Registrar llamada →</Link>
                )}
              </div>
              {llamadas === null ? (
                <p className="text-muted-foreground">Cargando llamadas vinculadas…</p>
              ) : llamadas.length === 0 ? (
                <p className="text-muted-foreground">Todavía no hay llamadas registradas en esta incidencia.</p>
              ) : (
                <>
                  <ListaLlamadas llamadas={llamadas} vacio="" />
                  <SentinelCarga activo={llamadas.length < llamadasTotal && cargandoTanda !== "llamadas"}
                    onVisible={() => cargarTanda("llamadas")} />
                  {cargandoTanda === "llamadas" && <FilasCargando filas={2} etiqueta="Cargando más llamadas" />}
                  {llamadas.length < llamadasTotal ? (
                    <button type="button" disabled={cargandoTanda === "llamadas"}
                      onClick={() => cargarTanda("llamadas")}
                      className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                      {cargandoTanda === "llamadas" ? "Cargando…" : `Cargar más llamadas (${llamadas.length} de ${llamadasTotal})`}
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

          <section className="card mt-6 grid gap-3 p-6">
            <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Comentarios{(ticket.comentariosTotal ?? ticket.comentarios.length) > 0 ? ` · ${ticket.comentariosTotal ?? ticket.comentarios.length}` : ""}</h2>
            {ticket.comentarios.length === 0 && <p className="text-muted-foreground">Todavía no hay comentarios.</p>}
            {ticket.comentarios.map((c) => (
              <p key={c.id} className="diferido-elemento border-t border-border pt-2 text-sm">
                <strong>{c.autor}:</strong> {c.texto}
                <span className="block font-mono text-caption text-muted-foreground">{fecha(c.fecha)}</span>
              </p>
            ))}
            <SentinelCarga activo={(ticket.comentariosTotal ?? 0) > ticket.comentarios.length && cargandoTanda !== "comentarios"}
              onVisible={() => cargarTanda("comentarios")} />
            {cargandoTanda === "comentarios" && <FilasCargando filas={2} etiqueta="Cargando más comentarios" />}
            {(ticket.comentariosTotal ?? 0) > ticket.comentarios.length ? (
              <button type="button" disabled={cargandoTanda === "comentarios"}
                onClick={() => cargarTanda("comentarios")}
                className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                {cargandoTanda === "comentarios" ? "Cargando…" : `Cargar más comentarios (${ticket.comentarios.length} de ${ticket.comentariosTotal})`}
              </button>
            ) : (ticket.comentariosTotal ?? 0) > TANDA_DETALLE && (
              <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                Ya están todos ({ticket.comentarios.length} de {ticket.comentariosTotal})
              </p>
            )}
            {user.rol !== "cliente" && (
              <PlantillasRespuesta idBase="detalle" cliente={ticket.cliente} textoActual={comentario} onElegir={setComentario} />
            )}
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); comentar(); }}>
              <input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Añadir comentario…" className="input" aria-label="Nuevo comentario" />
              <button disabled={guardando} aria-busy={accionActual === "comentar"} className="btn-ghost inline-flex shrink-0 cursor-pointer items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">{accionActual === "comentar" ? <><Spinner className="h-3.5 w-3.5" etiqueta="Enviando comentario" /> Enviando…</> : "Comentar"}</button>
            </form>
          </section>

          <section id="historico" className="card mt-6 grid scroll-mt-6 gap-3 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Histórico de la incidencia</h2>
              <span className="inline-flex items-center gap-2">
                <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="filtro-historico">Tipo</label>
                <select id="filtro-historico" value={filtroHistorico} onChange={(e) => setFiltroHistorico(e.target.value)}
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
            {historicoCompleto(ticket).length === 0 && <p className="text-muted-foreground">Sin actividad registrada.</p>}
            {historicoCompleto(ticket).length > 0 && filtrarHistorico(historicoCompleto(ticket), filtroHistorico).length === 0 && (
              <p className="text-muted-foreground">No hay eventos de este tipo en el histórico.</p>
            )}
            <ol className="relative ml-2 grid gap-4 border-l border-border pl-5">
              {eventosVisibles(filtrarHistorico(historicoCompleto(ticket), filtroHistorico), user.rol).map((a) => (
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
            <SentinelCarga activo={(ticket.actividadesTotal ?? 0) > eventosVisibles(ticket.actividades ?? [], user.rol).length && cargandoTanda !== "historial"}
              onVisible={() => cargarTanda("historial")} />
            {cargandoTanda === "historial" && <FilasCargando filas={2} etiqueta="Cargando más historial" />}
            {(ticket.actividadesTotal ?? 0) > eventosVisibles(ticket.actividades ?? [], user.rol).length ? (
              <button type="button" disabled={cargandoTanda === "historial"}
                onClick={() => cargarTanda("historial")}
                className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                {cargandoTanda === "historial" ? "Cargando…" : `Cargar más historial (${eventosVisibles(ticket.actividades ?? [], user.rol).length} de ${ticket.actividadesTotal})`}
              </button>
            ) : (ticket.actividadesTotal ?? 0) > TANDA_DETALLE && (
              <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                Ya está todo el historial ({eventosVisibles(ticket.actividades ?? [], user.rol).length} de {ticket.actividadesTotal})
              </p>
            )}
          </section>
        </>
      )}
      {confirmandoBorrado && ticket && user && (
        <ConfirmarBorradoAveria
          numero={numeroIncidencia(ticket.id)}
          titulo={ticket.titulo}
          borrando={accionActual === "borrar"}
          error={errorBorrado}
          mostrarLlamadas={user.rol !== "cliente"}
          onCancelar={() => { setConfirmandoBorrado(false); setErrorBorrado(""); }}
          onConfirmar={confirmarBorrado} />
      )}
    </main>
  );
}
