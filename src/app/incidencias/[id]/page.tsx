"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import type { Ticket, User } from "@/lib/model";
import { estadoHaciaApi, ticketDesdeApi, type TicketApi } from "@/lib/api-tickets";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, rolDesdeApi } from "@/lib/roles";
import { fueraDeSla } from "@/lib/ticket-utils";

interface Asignable { id: string; nombre: string; usuario?: string | null; rol: User["rol"]; }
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
  const [asignables, setAsignables] = useState<Asignable[]>([]);
  const [comentario, setComentario] = useState("");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!session?.user) return;
    let vivo = true;
    fetch(`/api/tickets/${id}`)
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "No se pudo cargar la incidencia."); return d as TicketApi; })
      .then((d) => { if (vivo) setTicket(ticketDesdeApi(d)); })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo cargar la incidencia."); });
    fetch("/api/users/assignable")
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setAsignables(d.users as Asignable[]); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [id, session?.user?.id]);

  async function llamar(url: string, method: string, body: unknown): Promise<TicketApi | null> {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "La API devolvió un error.");
    return method === "DELETE" ? null : (d as TicketApi);
  }
  async function accion(fn: () => Promise<void>) {
    if (guardando) return;
    setGuardando(true); setError("");
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Algo falló al guardar."); }
    finally { setGuardando(false); }
  }
  const cambiarEstado = (estado: Ticket["estado"]) => ticket && accion(async () => {
    const r = await llamar("/api/tickets", "PATCH", { id: ticket.apiId, status: estadoHaciaApi(estado), assigneeId: user?.id || undefined });
    if (r) setTicket(ticketDesdeApi(r));
    setAviso(`Incidencia #${ticket.id} ahora está ${estado}.`);
  });
  const asignar = (assigneeId: string | null) => ticket && accion(async () => {
    const persona = asignables.find((a) => a.id === assigneeId);
    const r = await llamar("/api/tickets", "PATCH", { id: ticket.apiId, assigneeId });
    if (r) setTicket(ticketDesdeApi(r));
    setAviso(assigneeId ? `Incidencia #${ticket.id} asignada a ${persona?.nombre}.` : `Incidencia #${ticket.id} sin asignar.`);
  });
  const comentar = () => ticket && comentario.trim() && accion(async () => {
    const r = await llamar(`/api/tickets/${ticket.apiId}/comments`, "POST", { body: comentario.trim() });
    if (r) setTicket(ticketDesdeApi(r));
    setComentario("");
    setAviso(`Comentario añadido a #${ticket.id}.`);
  });
  const borrar = () => ticket && accion(async () => {
    await llamar("/api/tickets", "DELETE", { id: ticket.apiId });
    router.push("/");
  });

  if (status === "loading") return <main className="mx-auto max-w-3xl px-5 py-16"><p>Cargando sesión…</p></main>;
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
      {!ticket && !error && <p role="status" className="mt-8 font-mono text-caption uppercase tracking-widest text-muted-foreground">Cargando incidencia desde PostgreSQL…</p>}
      {ticket && (
        <>
          <section className="card mt-6 grid gap-4 p-6">
            <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">Incidencia #{ticket.id} · {ticket.categoria}</p>
            <h1 className="font-display text-4xl leading-tight sm:text-5xl">{ticket.titulo}</h1>
            {ticket.descripcion && <p className="text-body text-muted-foreground">{ticket.descripcion}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`pill ${ticket.estado === "Resuelta" ? "bg-success-soft text-success" : ticket.estado === "En curso" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"}`}>{ticket.estado}</span>
              <span className={`pill ${ticket.prioridad === "Alta" ? "bg-destructive-soft text-destructive" : ticket.prioridad === "Media" ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent"}`}>Prioridad {ticket.prioridad}</span>
              {fueraDeSla(ticket) && <span className="pill bg-destructive text-primary-foreground" title="Lleva más de 48 horas sin resolverse: revisar qué ocurre">Fuera de SLA · revisar</span>}
            </div>
            <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              {[["Cliente", ticket.cliente], ["Asignado a", ticket.tecnico], ["Categoría", ticket.categoria], ["Creada", fecha(ticket.creadaEn)]].map(([k, v]) => (
                <div key={k}><dt className="font-mono text-caption uppercase tracking-widest text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              {puedeCambiarEstado(user.rol) && (
                <span className="inline-flex items-center gap-2">
                  <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="detalle-estado">Estado</label>
                  <select id="detalle-estado" value={ticket.estado} disabled={guardando} onChange={(e) => cambiarEstado(e.target.value as Ticket["estado"])} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                    <option>Abierta</option><option>En curso</option><option>Resuelta</option>
                  </select>
                </span>
              )}
              {puedeReasignar(user.rol) && (
                <span className="inline-flex items-center gap-2">
                  <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor="detalle-asignar">Asignar a</label>
                  <select id="detalle-asignar" value={ticket.asignadoId ?? ""} disabled={guardando} onChange={(e) => asignar(e.target.value || null)} className="w-auto cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-60">
                    <option value="">Sin asignar</option>
                    {asignables.map((a) => <option key={a.id} value={a.id}>{a.nombre}{a.usuario ? ` (${a.usuario})` : ""} · {a.rol}</option>)}
                  </select>
                </span>
              )}
              {puedeBorrar(user.rol, ticket.creadorId === user.id) && (
                <button disabled={guardando} onClick={borrar} className="cursor-pointer text-sm font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-60">Borrar incidencia</button>
              )}
            </div>
          </section>

          <section className="card mt-6 grid gap-3 p-6">
            <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Comentarios</h2>
            {ticket.comentarios.length === 0 && <p className="text-muted-foreground">Todavía no hay comentarios.</p>}
            {ticket.comentarios.map((c) => (
              <p key={c.id} className="border-t border-border pt-2 text-sm">
                <strong>{c.autor}:</strong> {c.texto}
                <span className="block font-mono text-caption text-muted-foreground">{fecha(c.fecha)}</span>
              </p>
            ))}
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); comentar(); }}>
              <input value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Añadir comentario…" className="input" aria-label="Nuevo comentario" />
              <button disabled={guardando} className="btn-ghost shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">Comentar</button>
            </form>
          </section>

          <section className="card mt-6 grid gap-3 p-6">
            <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Historial de actividad</h2>
            {(ticket.actividades ?? []).length === 0 && <p className="text-muted-foreground">Sin actividad registrada.</p>}
            <ul className="grid gap-1">
              {(ticket.actividades ?? []).map((a) => (
                <li key={a.id} className="font-mono text-caption text-muted-foreground">
                  <span className="text-primary">{fecha(a.fecha)}</span> · {a.descripcion}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
