"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { categorias, usuariosDemo, type Notificacion, type Ticket, type User } from "@/lib/model";
import { ticketsDemo } from "@/lib/tickets";
import { estadisticasPorAgente, filtrarTickets, infoSla, metricas } from "@/lib/ticket-utils";
import { estadoHaciaApi, notificacionDesdeApi, prioridadHaciaApi, ticketDesdeApi, type NotificacionApi, type TicketApi } from "@/lib/api-tickets";
import { signIn, signOut, useSession } from "next-auth/react";
import { puedeBorrar, puedeCambiarEstado, puedeReasignar, puedeVerCoordinacion, puedeVerLlamadas, rolDesdeApi } from "@/lib/roles";
import { AccesoSkeleton, DashboardSkeleton, Spinner } from "@/components/Cargando";
import { etiquetaEstadoEnvio, etiquetaTipoEnvio, formatearDuracion, tiempoMedioResolucionMs } from "@/lib/resolucion";
import { ControlesPaginacion, ControlesScrollProgresivo, MenuMasOpciones, SelectorAsignable, SelectorVista, SentinelCarga, type PersonaAsignable } from "@/components/ListadosUI";
import DetalleIncidenciaModal from "@/components/DetalleIncidenciaModal";
import ConfirmarBorradoAveria from "@/components/ConfirmarBorrado";
import { metaPaginacion, numeroIncidencia, plural, vistaValida, type Paginacion, type VistaListado } from "@/lib/paginacion";
import { acumularSinDuplicados, esRespuestaVigente, hayMasPorCargar, siguientePagina } from "@/lib/scroll-progresivo";
import { ORDENES_INCIDENCIAS } from "@/lib/listados";

// Dashboard pensado para volumen: listado limpio y compacto (sin
// historial ni comentarios de entrada), carga progresiva al hacer
// scroll (tandas del servidor conforme te acercas al final, sin
// traer todo de golpe), filtros/orden en servidor, vista tabla o
// tarjetas y botón «Ver» que abre el popup con toda la información
// de la avería cargada bajo demanda. Lo que queda fuera de pantalla
// se descarga con content-visibility (clases diferido-*).

interface Asignable { id: string; nombre: string; usuario?: string | null; rol: User["rol"]; }
interface AgenteResumen { id: string; nombre: string; asignadas: number; resueltas: number; fueraSla: number; reaperturas: number; tiempoMedioMs: number | null; }
const inicial: Ticket[] = ticketsDemo.map((t, i) => ({ ...t, descripcion: "Incidencia de demostración.", asignadoId: t.tecnico === "Sara" ? "u1" : t.tecnico === "Adrián" ? "u-admin" : null, creadaEn: new Date(Date.now() - (i === 0 ? 72 : 10) * 3600000).toISOString(), comentarios: [], actividades: [{ id: `demo-act-${t.id}`, tipo: "CREADA", descripcion: `${t.cliente} creó la incidencia`, autor: t.cliente, fecha: new Date(Date.now() - (i === 0 ? 72 : 10) * 3600000).toISOString() }] }));
const fechaCorta = (iso?: string) => iso ? new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
const ESTADO_API: Record<string, string> = { Abierta: "ABIERTA", "En curso": "EN_CURSO", Resuelta: "RESUELTA" };
const PRIORIDAD_API: Record<string, string> = { Baja: "BAJA", Media: "MEDIA", Alta: "ALTA" };

export default function Home() {
  const { data: session, status } = useSession();
  const user: User | null = session?.user ? { id: session.user.id || "", nombre: session.user.name || "", email: session.user.email || "", rol: rolDesdeApi((session.user as { role?: string }).role) } : null;
  const [email, setEmail] = useState("sruiz");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketsLocal, setTicketsLocal] = useState<Ticket[]>([]);
  const [pagination, setPagination] = useState<Paginacion>(metaPaginacion(1, 25, 0));
  const [metricasServidor, setMetricasServidor] = useState<ReturnType<typeof metricas> | null>(null);
  const [tiempoMedioServidor, setTiempoMedioServidor] = useState<number | null>(null);
  const [agentesResumen, setAgentesResumen] = useState<AgenteResumen[]>([]);
  const [categoriasApi, setCategoriasApi] = useState<string[]>(categorias.map((c) => c.nombre));
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("Acceso");
  const [prioridad, setPrioridad] = useState<Ticket["prioridad"]>("Media");
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("Todas");
  const [filtroPrioridad, setFiltroPrioridad] = useState("Todas");
  const [filtroAsignado, setFiltroAsignado] = useState("todas");
  const [etiquetaAsignado, setEtiquetaAsignado] = useState("Todas las personas");
  const [filtroCategoria, setFiltroCategoria] = useState("Todas");
  const [soloSla, setSoloSla] = useState(false);
  const [soloEnvio, setSoloEnvio] = useState(false);
  const [orden, setOrden] = useState("recientes");
  const [paginaCargada, setPaginaCargada] = useState(1);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [cargandoMasNotif, setCargandoMasNotif] = useState(false);
  const [tamano, setTamano] = useState(25);
  const [vista, setVista] = useState<VistaListado>("tabla");
  const [aviso, setAviso] = useState("");
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [claveAdmin, setClaveAdmin] = useState("");
  const [usuariosAdmin, setUsuariosAdmin] = useState<Asignable[]>([]);
  const [usuariosPagination, setUsuariosPagination] = useState<Paginacion>(metaPaginacion(1, 10, 0));
  const [busquedaUsuarios, setBusquedaUsuarios] = useState("");
  const [paginaUsuarios, setPaginaUsuarios] = useState(1);
  const [tamanoUsuarios, setTamanoUsuarios] = useState(10);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoUsuario, setNuevoUsuario] = useState("");
  const [nuevoRol, setNuevoRol] = useState<User["rol"]>("agente");
  const [nuevaClave, setNuevaClave] = useState("");
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [notifPagination, setNotifPagination] = useState<Paginacion>(metaPaginacion(1, 10, 0));
  const [noLeidasTotal, setNoLeidasTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [accion, setAccion] = useState("");
  const [entrando, setEntrando] = useState("");
  const [marcando, setMarcando] = useState("");
  const [modoLocal, setModoLocal] = useState(false);
  const [errorApi, setErrorApi] = useState("");
  const [averiaAbierta, setAveriaAbierta] = useState<Ticket | null>(null);
  const [averiaABorrar, setAveriaABorrar] = useState<Ticket | null>(null);
  const [errorBorrado, setErrorBorrado] = useState("");
  const primeraCarga = useRef(true);
  // Guarda anti-obsoletos: cada cambio de filtros/vista/tamaño sube la
  // secuencia y las respuestas de tandas anteriores se descartan.
  const secuenciaRef = useRef(0);
  const cargandoMasRef = useRef(false);
  const notifScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVista(vistaValida(window.localStorage.getItem("ticketlab:vista-incidencias")));
  }, []);
  const cambiarVista = (v: VistaListado) => {
    setVista(v);
    window.localStorage.setItem("ticketlab:vista-incidencias", v);
    // Al cambiar de vista se reinicia a la primera tanda.
    secuenciaRef.current += 1;
    setPaginaCargada(1);
    if (session?.user && !modoLocal) {
      setCargandoLista(true);
      cargarLista(1, false, secuenciaRef.current)
        .catch(() => setErrorApi("No se pudo actualizar el listado. Inténtalo de nuevo."))
        .finally(() => setCargandoLista(false));
    }
  };

  const cargarLista = useCallback(async (
    paginaObjetivo = 1,
    anadir = false,
    secuencia = secuenciaRef.current,
    soloResumen = false,
  ) => {
    const params = new URLSearchParams({ page: String(paginaObjetivo), pageSize: String(tamano), orden });
    if (busqueda.trim()) params.set("q", busqueda.trim());
    if (filtroEstado !== "Todas") params.set("estado", ESTADO_API[filtroEstado]);
    if (filtroPrioridad !== "Todas") params.set("prioridad", PRIORIDAD_API[filtroPrioridad]);
    if (filtroAsignado !== "todas") params.set("asignado", filtroAsignado);
    if (filtroCategoria !== "Todas") params.set("categoria", filtroCategoria);
    if (soloSla) params.set("sla", "fuera");
    if (soloEnvio) params.set("envio", "curso");
    // Las tandas siguientes no repiten métricas/agregados pesados.
    if (anadir) params.set("resumen", "0");
    const r = await fetch(`/api/tickets?${params}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.source !== "postgresql") throw new Error(d.error || "Sin API");
    if (!esRespuestaVigente(secuencia, secuenciaRef.current)) return;
    if (!soloResumen) {
      const nuevas = (d.tickets as TicketApi[]).map(ticketDesdeApi);
      setTickets((prev) => anadir
        ? acumularSinDuplicados(prev, nuevas, (t) => t.apiId ?? String(t.id))
        : nuevas);
      setPagination(d.pagination as Paginacion);
      setPaginaCargada(d.pagination.page);
    }
    if (d.metricas) setMetricasServidor(d.metricas);
    if (d.resumen) {
      setTiempoMedioServidor(d.resumen.tiempoMedioMs ?? null);
      setAgentesResumen(d.resumen.agentes ?? []);
    }
    if (Array.isArray(d.categorias) && d.categorias.length) setCategoriasApi(d.categorias);
    setErrorApi("");
  }, [tamano, orden, busqueda, filtroEstado, filtroPrioridad, filtroAsignado, filtroCategoria, soloSla, soloEnvio]);

  useEffect(() => {
    if (!session?.user || modoLocal) return;
    let vivo = true;
    secuenciaRef.current += 1;
    const secuencia = secuenciaRef.current;
    setPaginaCargada(1);
    setCargandoLista(true);
    const t = setTimeout(() => {
      cargarLista(1, false, secuencia)
        .catch(() => {
          if (!vivo) return;
          if (primeraCarga.current) {
            setTicketsLocal(inicial);
            setModoLocal(true);
            setErrorApi("No se pudo conectar con la API: estás en modo local de demostración y los cambios no se guardan en el servidor.");
          } else {
            setErrorApi("No se pudo actualizar el listado. Inténtalo de nuevo.");
          }
        })
        .finally(() => {
          if (!vivo) return;
          primeraCarga.current = false;
          setCargando(false);
          setCargandoLista(false);
        });
    }, primeraCarga.current ? 0 : 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [session?.user?.id, modoLocal, cargarLista]);

  const cargarNotificaciones = useCallback(async (paginaNotif: number, acumular = false) => {
    const r = await fetch(`/api/notifications?page=${paginaNotif}&pageSize=10`);
    if (!r.ok) return;
    const d = await r.json();
    const nuevas = (d.notifications as NotificacionApi[]).map(notificacionDesdeApi);
    setNotificaciones((prev) => acumular ? acumularSinDuplicados(prev, nuevas, (n) => n.id) : nuevas);
    setNotifPagination(d.pagination);
    setNoLeidasTotal(d.unread ?? nuevas.filter((n) => !n.leida).length);
  }, []);

  const cargarUsuarios = useCallback(async () => {
    const params = new URLSearchParams({ page: String(paginaUsuarios), pageSize: String(tamanoUsuarios) });
    if (busquedaUsuarios.trim()) params.set("q", busquedaUsuarios.trim());
    const r = await fetch(`/api/admin/users?${params}`);
    if (!r.ok) return;
    const d = await r.json();
    setUsuariosAdmin(d.users as Asignable[]);
    setUsuariosPagination(d.pagination);
  }, [paginaUsuarios, tamanoUsuarios, busquedaUsuarios]);

  useEffect(() => {
    if (!session?.user) return;
    cargarNotificaciones(1).catch(() => {});
    if (rolDesdeApi((session.user as { role?: string }).role) === "admin")
      cargarUsuarios().catch(() => {});
  }, [session?.user?.id, cargarNotificaciones, cargarUsuarios]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (entrando) return;
    setEntrando("credenciales"); setError("");
    try {
      const r = await signIn("credentials", { username: email, password, redirect: false });
      if (r?.error) setError("Usuario o contraseña incorrectos.");
    } finally { setEntrando(""); }
  }
  function salir() { signOut({ redirect: false }); }
  async function llamar(url: string, method: string, body: unknown): Promise<TicketApi | null> {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "La API devolvió un error.");
    return method === "DELETE" ? null : (d as TicketApi);
  }
  function fallo(e: unknown) { setErrorApi(e instanceof Error ? e.message : "Algo falló al guardar. Inténtalo de nuevo."); }
  const alCambiarFiltro = () => setPaginaCargada(1);
  const hayFiltros = Boolean(busqueda || filtroEstado !== "Todas" || filtroPrioridad !== "Todas" || filtroAsignado !== "todas" || filtroCategoria !== "Todas" || soloSla || soloEnvio);
  function limpiarFiltros() {
    setBusqueda(""); setFiltroEstado("Todas"); setFiltroPrioridad("Todas");
    setFiltroAsignado("todas"); setEtiquetaAsignado("Todas las personas");
    setFiltroCategoria("Todas"); setSoloSla(false); setSoloEnvio(false);
    setOrden("recientes"); setPaginaCargada(1);
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim() || !user || guardando) return;
    if (modoLocal) {
      setTicketsLocal([{ id: Math.max(0, ...ticketsLocal.map((t) => t.id)) + 1, titulo, descripcion: "", cliente: user.nombre, categoria, prioridad, estado: "Abierta", tecnico: "Sin asignar", asignadoId: null, creadaEn: new Date().toISOString(), comentarios: [], actividades: [] }, ...ticketsLocal]);
      setTitulo(""); setAviso("Incidencia creada en modo local."); return;
    }
    setGuardando(true); setAccion("crear"); setErrorApi("");
    try {
      await llamar("/api/tickets", "POST", { title: titulo, description: "", category: categoria, priority: prioridadHaciaApi(prioridad) });
      setTitulo(""); setAviso("Incidencia creada y guardada en PostgreSQL.");
      setPaginaCargada(1); setOrden("recientes");
      secuenciaRef.current += 1;
      await cargarLista(1, false, secuenciaRef.current).catch(() => {});
    } catch (err) { fallo(err); } finally { setGuardando(false); setAccion(""); }
  }

  async function cambiarEstadoApi(t: Ticket, estado: Ticket["estado"]) {
    if (guardando) return;
    if (modoLocal || !t.apiId) {
      setTicketsLocal(ticketsLocal.map((x) => x.id === t.id ? { ...x, estado, tecnico: user?.nombre ?? x.tecnico, asignadoId: user?.id ?? x.asignadoId } : x));
      setAviso(`Incidencia ${numeroIncidencia(t.id)} ahora está ${estado}.`); return;
    }
    setGuardando(true); setAccion(`estado-${t.id}`); setErrorApi("");
    try {
      const r = await llamar("/api/tickets", "PATCH", { id: t.apiId, status: estadoHaciaApi(estado), assigneeId: user?.id || undefined });
      if (r) setTickets((prev) => prev.map((x) => x.apiId === t.apiId ? { ...x, ...ticketDesdeApi(r), comentarios: x.comentarios, actividades: x.actividades } : x));
      setAviso(`Incidencia ${numeroIncidencia(t.id)} ahora está ${estado}.`);
      await cargarLista(1, false, secuenciaRef.current, true).catch(() => {});
    } catch (err) { fallo(err); } finally { setGuardando(false); setAccion(""); }
  }

  async function asignar(t: Ticket, assigneeId: string, persona?: PersonaAsignable) {
    if (guardando) return;
    if (modoLocal || !t.apiId) {
      setTicketsLocal(ticketsLocal.map((x) => x.id === t.id ? { ...x, tecnico: persona?.nombre ?? "Sin asignar", asignadoId: assigneeId || null } : x));
      setAviso(assigneeId ? `Incidencia ${numeroIncidencia(t.id)} asignada a ${persona?.nombre}.` : `Incidencia ${numeroIncidencia(t.id)} sin asignar.`); return;
    }
    setGuardando(true); setAccion(`asignar-${t.id}`); setErrorApi("");
    try {
      const r = await llamar("/api/tickets", "PATCH", { id: t.apiId, assigneeId: assigneeId || null });
      if (r) setTickets((prev) => prev.map((x) => x.apiId === t.apiId ? { ...x, ...ticketDesdeApi(r), comentarios: x.comentarios, actividades: x.actividades } : x));
      setAviso(assigneeId ? `Incidencia ${numeroIncidencia(t.id)} asignada a ${persona?.nombre} y guardada en PostgreSQL.` : `Incidencia ${numeroIncidencia(t.id)} sin asignar.`);
      await cargarLista(1, false, secuenciaRef.current, true).catch(() => {});
    } catch (err) { fallo(err); } finally { setGuardando(false); setAccion(""); }
  }

  // Borrar nunca es solo pulsar: primero popup de confirmación
  // propio con aviso, y solo al confirmar se llama a la API. Si
  // falla, el popup sigue abierto con el error para reintentar.
  function pedirBorrado(t: Ticket) {
    if (guardando) return;
    setErrorBorrado("");
    setAveriaABorrar(t);
  }
  async function confirmarBorrado() {
    const t = averiaABorrar;
    if (!t || guardando) return;
    if (modoLocal || !t.apiId) {
      setTicketsLocal((prev) => prev.filter((x) => x.id !== t.id));
      setAveriaABorrar(null);
      if (averiaAbierta?.id === t.id) setAveriaAbierta(null);
      setAviso(`Incidencia ${numeroIncidencia(t.id)} borrada en modo local.`);
      return;
    }
    setGuardando(true); setAccion(`borrar-${t.id}`); setErrorApi(""); setErrorBorrado("");
    try {
      await llamar("/api/tickets", "DELETE", { id: t.apiId });
      setTickets((prev) => prev.filter((x) => x.apiId !== t.apiId));
      setPagination((prev) => metaPaginacion(prev.page, prev.pageSize, Math.max(0, prev.total - 1)));
      setAveriaABorrar(null);
      if (averiaAbierta?.apiId === t.apiId) setAveriaAbierta(null);
      setAviso(`Incidencia ${numeroIncidencia(t.id)} borrada.`);
      await cargarLista(1, false, secuenciaRef.current, true).catch(() => {});
    } catch (err) {
      setErrorBorrado(err instanceof Error ? err.message : "No se pudo borrar la avería. Inténtalo de nuevo.");
    } finally { setGuardando(false); setAccion(""); }
  }
  // Borrada desde el popup Ver: quitar la fila sin perder las
  // tandas ya cargadas y refrescar solo métricas.
  function alBorrarDesdePopup(t: Ticket) {
    if (modoLocal || !t.apiId) {
      setTicketsLocal((prev) => prev.filter((x) => x.id !== t.id));
    } else {
      setTickets((prev) => prev.filter((x) => x.apiId !== t.apiId));
      setPagination((prev) => metaPaginacion(prev.page, prev.pageSize, Math.max(0, prev.total - 1)));
      cargarLista(1, false, secuenciaRef.current, true).catch(() => {});
    }
    setAviso(`Incidencia ${numeroIncidencia(t.id)} borrada.`);
  }

  async function marcarLeida(n: Notificacion) {
    setMarcando(n.id);
    setNotificaciones(notificaciones.map((x) => x.id === n.id ? { ...x, leida: true } : x));
    if (!n.leida) setNoLeidasTotal(Math.max(0, noLeidasTotal - 1));
    try {
      if (!modoLocal) await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: n.id }) }).catch(() => {});
    } finally { setMarcando(""); }
  }
  async function marcarTodasLeidas() {
    setMarcando("todas");
    setNotificaciones(notificaciones.map((x) => ({ ...x, leida: true })));
    setNoLeidasTotal(0);
    try {
      if (!modoLocal) await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) }).catch(() => {});
    } finally { setMarcando(""); }
  }

  // Modo local: mismos filtros/paginación, calculados en cliente.
  const localesFiltrados = modoLocal
    ? filtrarTickets(ticketsLocal, busqueda, filtroEstado, filtroAsignado, soloSla, new Date(), soloEnvio)
        .filter((t) => (filtroPrioridad === "Todas" || t.prioridad === filtroPrioridad) && (filtroCategoria === "Todas" || t.categoria === filtroCategoria))
        .sort((a, b) => orden === "antiguas" || orden === "sla"
          ? String(a.creadaEn).localeCompare(String(b.creadaEn))
          : orden === "prioridad"
            ? ({ Alta: 0, Media: 1, Baja: 2 }[a.prioridad] - { Alta: 0, Media: 1, Baja: 2 }[b.prioridad])
            : String(b.creadaEn).localeCompare(String(a.creadaEn)))
    : [];
  const visibles = modoLocal
    ? localesFiltrados.slice(0, paginaCargada * tamano)
    : tickets;
  const totalVisible = modoLocal ? localesFiltrados.length : pagination.total;
  const hayMas = hayMasPorCargar(visibles.length, totalVisible);
  const cargarMas = () => {
    if (cargandoMasRef.current || cargandoLista) return;
    if (modoLocal) {
      if (hayMas) setPaginaCargada((p) => p + 1);
      return;
    }
    const siguiente = siguientePagina(paginaCargada, tickets.length, pagination.total);
    if (siguiente === null) return;
    cargandoMasRef.current = true;
    setCargandoMas(true);
    cargarLista(siguiente, true, secuenciaRef.current)
      .catch(() => setErrorApi("No se pudo cargar la siguiente tanda. Inténtalo de nuevo."))
      .finally(() => { cargandoMasRef.current = false; setCargandoMas(false); });
  };
  const m = modoLocal ? metricas(ticketsLocal) : (metricasServidor ?? metricas([]));
  const stats: AgenteResumen[] = modoLocal
    ? estadisticasPorAgente(ticketsLocal, usuariosDemo.filter((u) => u.rol !== "cliente").map((u) => ({ id: u.id, nombre: u.nombre })))
    : agentesResumen;
  const tiempoMedioGlobal = modoLocal ? tiempoMedioResolucionMs(ticketsLocal) : tiempoMedioServidor;

  const pillEstado = (t: Ticket) => (
    <span className={`pill whitespace-nowrap ${t.estado === "Resuelta" ? "bg-success-soft text-success" : t.estado === "En curso" ? "bg-info-soft text-info" : "bg-warning-soft text-warning"}`}>{t.estado}</span>
  );
  const pillPrioridad = (t: Ticket) => (
    <span className={`pill whitespace-nowrap ${t.prioridad === "Alta" ? "bg-destructive-soft text-destructive" : t.prioridad === "Media" ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent"}`}>{t.prioridad}</span>
  );
  const pillsSlaEnvio = (t: Ticket) => {
    const sla = infoSla(t);
    const envio = (t.envios ?? []).find((e) => !["ENTREGADO", "DEVUELTO"].includes(e.estado));
    return (
      <span className="flex flex-wrap gap-1.5">
        {sla && <span className={`pill whitespace-nowrap ${sla.estado.includes("fuera") ? "bg-destructive text-primary-foreground" : "bg-success-soft text-success"}`} title={sla.texto}>{sla.textoCorto}{sla.estado === "fuera-sla" ? " · revisar" : ""}</span>}
        {(t.reaperturas ?? 0) > 0 && <span className="pill whitespace-nowrap bg-warning-soft text-warning">Reabierta {plural(t.reaperturas ?? 0, "vez", "veces")}</span>}
        {envio && <span className="pill whitespace-nowrap bg-info-soft text-info">Envío {etiquetaTipoEnvio(envio.tipo).toLowerCase()} · {etiquetaEstadoEnvio(envio.estado)}</span>}
        {(t.comentariosTotal ?? t.comentarios.length) > 0 && <span className="pill whitespace-nowrap bg-muted text-foreground">{plural(t.comentariosTotal ?? t.comentarios.length, "comentario")}</span>}
      </span>
    );
  };
  // Opción C elegida por Adrian: fila mínima con Ver + «···» y todo
  // lo demás dentro del menú (estado, asignar, llamada, borrar).
  // Sin selectores ni papelera sueltos, la tabla encaja entera en PC
  // sin scroll lateral y la fila queda baja y limpia.
  const acciones = (t: Ticket) => user && (
    <span className="flex items-center gap-1.5">
      <button type="button" onClick={() => setAveriaAbierta(t)}
        className="btn-primary h-9 shrink-0 cursor-pointer px-3.5 py-0 text-sm"
        aria-label={`Ver avería ${numeroIncidencia(t.id)}: ${t.titulo}`}>
        Ver
      </button>
      <MenuMasOpciones id={`menu-${t.id}`}
        numero={numeroIncidencia(t.id)} titulo={t.titulo} estado={t.estado}
        puedeCambiarEstado={puedeCambiarEstado(user.rol)}
        onCambiarEstado={(estado) => cambiarEstadoApi(t, estado)}
        guardandoEstado={accion === `estado-${t.id}`}
        puedeReasignar={puedeReasignar(user.rol) && !modoLocal}
        asignadoId={t.asignadoId}
        onAsignar={(idElegido, persona) => asignar(t, idElegido, persona)}
        hrefLlamada={puedeVerLlamadas(user.rol) && t.apiId ? `/llamadas?incidencia=${t.apiId}` : undefined}
        puedeBorrar={puedeBorrar(user.rol, t.creadorId === user.id) || (modoLocal && t.cliente === user.nombre)}
        onBorrar={() => pedirBorrado(t)}
        guardandoBorrar={accion === `borrar-${t.id}`}
        onVer={() => setAveriaAbierta(t)} />
    </span>
  );

 if(status==="loading") return <AccesoSkeleton/>;
 if(!user) return <main onMouseMove={e=>setParallax({x:(e.clientX/innerWidth-.5)*18,y:(e.clientY/innerHeight-.5)*12})} className="relative min-h-screen overflow-hidden px-5 py-10 lg:px-16">
  <div aria-hidden="true" className="hero-noise pointer-events-none absolute inset-0 opacity-60" style={{transform:`translate(${parallax.x}px,${parallax.y}px)`}} />
  <div aria-hidden="true" className="pointer-events-none absolute -right-10 top-6 select-none font-display text-[22rem] leading-none text-primary/15" style={{transform:`translate(${-parallax.x}px,${-parallax.y}px)`}}>T</div>
  <div className="relative grid gap-10 lg:grid-cols-12">
   <section className="lg:col-span-5 lg:col-start-2 lg:pt-24">
    <p className="font-mono text-caption uppercase tracking-[.3em] text-primary">01 — TicketLab</p>
    <h1 className="animate-mask mt-6 font-display text-7xl leading-[.95] lg:text-8xl">Inicia sesión</h1>
    <p className="animate-peripheral mt-8 max-w-md text-body text-muted-foreground">Login real con Auth.js. Roles guardados en PostgreSQL. Demo agente/coordinador/cliente con contraseña <strong>demo1234</strong>. Admin solo Adrián, con GitHub o con su usuario adelmor7.</p>
    <p className="animate-peripheral mt-10 font-mono text-caption uppercase tracking-widest text-muted-foreground">02 — Soporte / 03 — Roles / 04 — PostgreSQL</p>
   </section>
   <section className="animate-cta lg:col-span-5 lg:col-start-8 lg:translate-y-16">
    <form onSubmit={entrar} className="card grid gap-4 border p-6"><div><label className="label font-mono uppercase" htmlFor="email">01 Usuario</label><input id="email" type="text" autoComplete="username" placeholder="Ej.: adelmor7" value={email} onChange={e=>setEmail(e.target.value)} className="input" required/></div><div><label className="label font-mono uppercase" htmlFor="password">02 Contraseña</label><input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} className="input" required/></div>{error&&<p role="alert" className="font-semibold text-destructive">{error}</p>}<button disabled={!!entrando} aria-busy={entrando==="credenciales"} className="btn-primary inline-flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60">{entrando==="credenciales"?<><Spinner etiqueta="Entrando"/> Entrando…</>:"Entrar"}</button></form>
    <button disabled={!!entrando} aria-busy={entrando==="github"} onClick={()=>{setEntrando("github"); signIn("github");}} className="btn-ghost mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 font-mono uppercase disabled:cursor-not-allowed disabled:opacity-60">{entrando==="github"?<><Spinner etiqueta="Conectando con GitHub"/> Conectando…</>:"03 Entrar como admin con GitHub"}</button>
    <div className="mt-4 grid gap-2">{usuariosDemo.map((u,i)=><button key={u.id} onClick={()=>setEmail(u.usuario||u.email)} className="card cursor-pointer border p-4 text-left"><span className="font-mono text-caption text-primary">0{i+1}</span> <strong>{u.nombre}</strong><span className="block text-caption text-muted-foreground">{u.usuario||u.email} · {u.rol}</span></button>)}</div>
   </section>
  </div>
 </main>;
  return (
    <main className="mx-auto max-w-7xl px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-primary">TicketLab</p>
          <h1 className="text-h1">Hola, {user.nombre} <span className="text-base font-semibold text-primary">({user.rol})</span></h1>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {user.rol !== "cliente" && <Link href="/llamadas" className="btn-ghost cursor-pointer font-mono uppercase">Llamadas</Link>}
          {puedeVerCoordinacion(user.rol) && <Link href="/coordinacion" className="btn-ghost cursor-pointer font-mono uppercase">Coordinación</Link>}
          <button onClick={salir} className="inline-flex cursor-pointer items-center gap-2 rounded-control bg-destructive-soft px-4 py-2.5 font-semibold text-destructive ring-1 ring-destructive/25 transition hover:bg-destructive hover:text-primary-foreground" aria-label="Cerrar sesión">
            <span aria-hidden="true">⎋</span> Cerrar sesión
          </button>
        </span>
      </header>

      {cargando && !modoLocal ? <DashboardSkeleton vista={vista} /> : (
        <>
          <section aria-label="Métricas de incidencias" className="mt-8 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {([["Total", m.total], ["Abiertas", m.abiertas], ["En curso", m.enCurso], ["Resueltas", m.resueltas], ["Altas sin resolver", m.altas], ["Fuera de SLA", m.fueraSla]] as [string, number][]).map(([k, v]) => (
              <div key={k} className="card flex min-h-32 flex-col justify-between p-4">
                <p className="whitespace-nowrap font-mono text-xs uppercase tracking-wide text-muted-foreground lg:text-[11px] xl:text-xs">{k}</p>
                <p className={`mt-1 text-h1 ${k === "Fuera de SLA" && v > 0 ? "text-destructive" : ""}`}>{v}</p>
              </div>
            ))}
          </section>

          <section className="card mt-6 grid gap-3 p-5" aria-label="Notificaciones">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-caption uppercase tracking-widest text-primary">
                Notificaciones{noLeidasTotal > 0 ? ` · ${plural(noLeidasTotal, "sin leer", "sin leer")}` : ""}
              </h2>
              {noLeidasTotal > 0 && (
                <button disabled={!!marcando} onClick={marcarTodasLeidas}
                  className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60">
                  {marcando === "todas" ? <><Spinner className="h-3.5 w-3.5" etiqueta="Marcando" /> Marcando…</> : "Marcar todas como leídas"}
                </button>
              )}
            </div>
            {notificaciones.length === 0 ? (
              <p className="text-muted-foreground">No tienes notificaciones. Te avisaremos aquí cuando te asignen una incidencia, comenten en una tuya o cambie su estado.</p>
            ) : (
              <>
                <div ref={notifScrollRef} className="max-h-80 overflow-y-auto pr-1" aria-label="Lista de notificaciones con scroll">
                <ul className="grid gap-2">
                  {notificaciones.map((n) => (
                    <li key={n.id} className="diferido-elemento flex flex-wrap items-center gap-2 border-t border-border pt-2">
                      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${n.leida ? "bg-muted" : "bg-primary"}`} />
                      <span className={`min-w-52 flex-1 text-sm ${n.leida ? "text-muted-foreground" : "font-semibold"}`}>
                        {n.texto}
                        <span className="block font-mono text-caption text-muted-foreground">{new Date(n.fecha).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                      </span>
                      {n.ticketApiId && <Link href={`/incidencias/${n.ticketApiId}`} onClick={() => marcarLeida(n)} className="cursor-pointer text-sm font-semibold text-primary">Ver detalle</Link>}
                      {!n.leida && (
                        <button disabled={!!marcando} onClick={() => marcarLeida(n)}
                          className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60">
                          {marcando === n.id ? <><Spinner className="h-3.5 w-3.5" etiqueta="Marcando" /> Marcando…</> : "Marcar leída"}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <SentinelCarga
                  activo={notificaciones.length < notifPagination.total && !cargandoMasNotif}
                  raizRef={notifScrollRef}
                  onVisible={() => {
                    setCargandoMasNotif(true);
                    cargarNotificaciones(notifPagination.page + 1, true)
                      .catch(() => {})
                      .finally(() => setCargandoMasNotif(false));
                  }} />
                </div>
                {notificaciones.length < notifPagination.total ? (
                  <button type="button" disabled={cargandoMasNotif}
                    onClick={async () => {
                      setCargandoMasNotif(true);
                      try { await cargarNotificaciones(notifPagination.page + 1, true); }
                      finally { setCargandoMasNotif(false); }
                    }}
                    className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                    {cargandoMasNotif ? <><Spinner etiqueta="Cargando" /> Cargando…</> : `Cargar más notificaciones (${notificaciones.length} de ${notifPagination.total})`}
                  </button>
                ) : notifPagination.total > 0 && (
                  <p className="font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
                    Ya están todas ({notificaciones.length} de {notifPagination.total})
                  </p>
                )}
              </>
            )}
          </section>

          {aviso && <p role="status" className="mt-4 rounded-control bg-success-soft px-4 py-3 font-semibold text-success">{aviso}</p>}
          {errorApi && <p role="alert" className="mt-4 rounded-control bg-destructive-soft px-4 py-3 font-semibold text-destructive">{errorApi}</p>}

          {user.rol === "admin" && (
            <form className="card mt-6 grid gap-3 p-5" onSubmit={async (e) => {
              e.preventDefault();
              if (claveAdmin.length < 10) { setErrorApi("La contraseña de adelmor7 debe tener al menos 10 caracteres."); return; }
              setGuardando(true); setErrorApi("");
              try {
                await llamar("/api/admin/credentials", "POST", { password: claveAdmin });
                setClaveAdmin(""); setAviso("Contraseña privada de adelmor7 guardada. Ya puedes entrar con ese usuario.");
              } catch (err) { fallo(err); } finally { setGuardando(false); }
            }}>
              <div>
                <label className="label" htmlFor="clave-admin">Contraseña privada de adelmor7 (admin)</label>
                <input id="clave-admin" type="password" autoComplete="new-password" value={claveAdmin}
                  onChange={(e) => setClaveAdmin(e.target.value)}
                  placeholder="Mínimo 10 caracteres, solo la sabes tú" className="input" />
              </div>
              <button disabled={guardando} className="btn-ghost inline-flex cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60">
                {guardando ? <><Spinner etiqueta="Guardando" /> Guardando…</> : "Guardar contraseña de adelmor7"}
              </button>
            </form>
          )}

          {user.rol === "admin" && (
            <section className="card mt-6 grid gap-4 p-5" aria-label="Panel de admin">
              <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Panel de admin · Usuarios y roles</h2>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
                e.preventDefault();
                if (guardando) return;
                setGuardando(true); setErrorApi("");
                try {
                  const r = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nuevoNombre, username: nuevoUsuario, role: nuevoRol.toUpperCase(), password: nuevaClave }) });
                  const d = await r.json().catch(() => ({}));
                  if (!r.ok) throw new Error(d.error || "No se pudo crear el usuario.");
                  setNuevoNombre(""); setNuevoUsuario(""); setNuevaClave("");
                  setAviso(`Usuario ${(d as Asignable).usuario} creado con rol ${(d as Asignable).rol}.`);
                  setPaginaUsuarios(1);
                  await cargarUsuarios().catch(() => {});
                } catch (err) { fallo(err); } finally { setGuardando(false); }
              }}>
                <div><label className="label" htmlFor="nuevo-nombre">Nombre</label><input id="nuevo-nombre" value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej.: Ana Pérez" className="input" required /></div>
                <div><label className="label" htmlFor="nuevo-usuario">Usuario</label><input id="nuevo-usuario" value={nuevoUsuario} onChange={(e) => setNuevoUsuario(e.target.value.toLowerCase())} placeholder="Ej.: aperez3" className="input" required /></div>
                <div><label className="label" htmlFor="nuevo-rol">Rol</label>
                  <select id="nuevo-rol" value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value as User["rol"])} className="input cursor-pointer">
                    <option value="agente">Agente</option><option value="coordinador">Coordinador</option>
                    <option value="cliente">Cliente</option><option value="admin">Admin</option>
                  </select></div>
                <div><label className="label" htmlFor="nueva-clave">Contraseña inicial</label><input id="nueva-clave" type="password" autoComplete="new-password" value={nuevaClave} onChange={(e) => setNuevaClave(e.target.value)} placeholder="Mínimo 8 caracteres" className="input" required /></div>
                <button disabled={guardando} className="btn-primary inline-flex cursor-pointer items-center justify-center gap-2 sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">
                  {guardando ? <><Spinner etiqueta="Guardando" /> Guardando…</> : "Crear usuario"}
                </button>
              </form>
              <div>
                <label className="label" htmlFor="buscar-usuarios">Buscar usuarios</label>
                <input id="buscar-usuarios" value={busquedaUsuarios}
                  onChange={(e) => { setBusquedaUsuarios(e.target.value); setPaginaUsuarios(1); }}
                  placeholder="Nombre o usuario…" className="input" />
              </div>
              <ul className="grid gap-2">
                {usuariosAdmin.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                    <span><strong>{u.nombre}</strong> <span className="font-mono text-caption text-muted-foreground">{u.usuario ?? ""}</span></span>
                    <span className="pill bg-accent-soft text-accent">{u.rol}</span>
                  </li>
                ))}
                {usuariosAdmin.length === 0 && <li className="text-muted-foreground">Ningún usuario coincide con la búsqueda.</li>}
              </ul>
              <ControlesPaginacion pagination={usuariosPagination} sustantivo="usuario"
                onPagina={setPaginaUsuarios}
                onTamano={(n) => { setTamanoUsuarios(n); setPaginaUsuarios(1); }} />
            </section>
          )}

          {(user.rol === "coordinador" || user.rol === "admin") && (
            <section className="card mt-6 grid gap-3 p-5" aria-label="Estadísticas por agente">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-mono text-caption uppercase tracking-widest text-primary">Estadísticas por agente</h2>
                <Link href="/coordinacion" className="cursor-pointer text-sm font-semibold text-primary">Panel de coordinación →</Link>
              </div>
              <p className="text-sm text-muted-foreground">
                Tiempo medio de resolución global: <strong className="text-foreground">{formatearDuracion(tiempoMedioGlobal)}</strong>
                {" "}(tiempo activo hasta resolverse, sin contar lo que pasa resuelta antes de una reapertura).
                {stats.length > 5 && <> Se muestran los 5 agentes con más asignadas de {stats.length}; el resto está en coordinación.</>}
              </p>
              {stats.length === 0 ? (
                <p className="text-muted-foreground">Todavía no hay incidencias asignadas.</p>
              ) : (
                <ul className="grid gap-2">
                  {stats.slice(0, 5).map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                      <strong>{e.nombre}</strong>
                      <span className="font-mono text-caption uppercase tracking-widest text-muted-foreground">
                        {plural(e.asignadas, "asignada")} · {plural(e.resueltas, "resuelta")} · {e.fueraSla} fuera de SLA · {plural(e.reaperturas, "reapertura")} · tiempo medio {formatearDuracion(e.tiempoMedioMs)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <form onSubmit={crear} className="card mt-8 grid gap-4 p-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="titulo">Nueva incidencia</label>
              <input id="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ej.: No puedo acceder a mi cuenta" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="categoria">Categoría</label>
              <select id="categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className="input cursor-pointer">
                {categoriasApi.map((nombre) => <option key={nombre}>{nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="prioridad">Prioridad</label>
              <select id="prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Ticket["prioridad"])} className="input cursor-pointer">
                <option>Baja</option><option>Media</option><option>Alta</option>
              </select>
            </div>
            <button disabled={guardando} className="btn-primary inline-flex cursor-pointer items-center justify-center gap-2 sm:col-span-2 disabled:cursor-not-allowed disabled:opacity-60">
              {accion === "crear" ? <><Spinner etiqueta="Creando incidencia" /> Guardando…</> : "Crear incidencia"}
            </button>
          </form>

          <section aria-label="Averías" className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-3xl">Averías</h2>
              <SelectorVista vista={vista} onVista={cambiarVista} />
            </div>
            <div className="sticky top-0 z-20 mt-4 grid gap-3 rounded-card bg-background/95 p-3 ring-1 ring-border backdrop-blur">
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-end">
                <div>
                  <label className="label" htmlFor="buscar">Buscar averías</label>
                  <input id="buscar" value={busqueda}
                    onChange={(e) => { setBusqueda(e.target.value); alCambiarFiltro(); }}
                    placeholder="Título, cliente, categoría, agente o número (#230)…"
                    className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="orden-incidencias">Ordenar por</label>
                  <select id="orden-incidencias" value={orden}
                    onChange={(e) => { setOrden(e.target.value); alCambiarFiltro(); }}
                    className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                    {ORDENES_INCIDENCIAS.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="filtro-categoria">Categoría</label>
                  <select id="filtro-categoria" value={filtroCategoria}
                    onChange={(e) => { setFiltroCategoria(e.target.value); alCambiarFiltro(); }}
                    className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                    <option>Todas</option>
                    {categoriasApi.map((nombre) => <option key={nombre}>{nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="filtro-prioridad">Prioridad</label>
                  <select id="filtro-prioridad" value={filtroPrioridad}
                    onChange={(e) => { setFiltroPrioridad(e.target.value); alCambiarFiltro(); }}
                    className="w-full cursor-pointer rounded-control border border-border bg-card px-3 py-3 text-sm font-semibold text-foreground lg:w-auto">
                    <option>Todas</option><option>Baja</option><option>Media</option><option>Alta</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {["Todas", "Abierta", "En curso", "Resuelta"].map((f) => (
                  <button key={f} type="button"
                    onClick={() => { setFiltroEstado(f); alCambiarFiltro(); }}
                    aria-pressed={filtroEstado === f}
                    className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${filtroEstado === f ? "bg-primary text-primary-foreground" : "bg-card ring-1 ring-border hover:ring-primary/40"}`}>
                    {f}
                  </button>
                ))}
                <button type="button" aria-pressed={soloSla}
                  onClick={() => { setSoloSla(!soloSla); alCambiarFiltro(); }}
                  className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${soloSla ? "bg-destructive text-primary-foreground" : "bg-card text-destructive ring-1 ring-destructive/40"}`}>
                  Fuera de SLA
                </button>
                <button type="button" aria-pressed={soloEnvio}
                  onClick={() => { setSoloEnvio(!soloEnvio); alCambiarFiltro(); }}
                  className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${soloEnvio ? "bg-primary text-primary-foreground" : "bg-card text-primary ring-1 ring-primary/40"}`}>
                  Con envío en curso
                </button>
                {!modoLocal && (
                  <SelectorAsignable id="filtro-asignado" incluirTodas etiqueta="Asignado"
                    valor={filtroAsignado} etiquetaValor={etiquetaAsignado}
                    onElegir={(idElegido, persona) => {
                      setFiltroAsignado(idElegido);
                      setEtiquetaAsignado(idElegido === "todas" ? "Todas las personas" : idElegido === "sin-asignar" ? "Sin asignar" : persona ? `${persona.nombre}${persona.usuario ? ` (${persona.usuario})` : ""}` : idElegido);
                      alCambiarFiltro();
                    }} />
                )}
                {hayFiltros && (
                  <button type="button" onClick={limpiarFiltros}
                    className="cursor-pointer text-sm font-semibold text-primary">
                    Limpiar filtros
                  </button>
                )}
                {cargandoLista && (
                  <span className="ml-auto flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground">
                    <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Actualizando" /> Actualizando…
                  </span>
                )}
              </div>
            </div>

            {visibles.length === 0 ? (
              <div className="card mt-4 grid gap-3 p-6 text-center">
                <p className="font-display text-2xl">{hayFiltros ? "Ninguna avería coincide" : "Todavía no hay averías"}</p>
                <p className="text-muted-foreground">
                  {hayFiltros ? "Prueba con otra búsqueda o limpia los filtros." : "Crea la primera incidencia con el formulario de arriba."}
                </p>
                {hayFiltros && (
                  <button type="button" onClick={limpiarFiltros} className="btn-ghost mx-auto cursor-pointer">
                    Limpiar filtros
                  </button>
                )}
              </div>
            ) : vista === "tabla" ? (
              <div className="card mt-4 overflow-hidden">
                <table className="w-full table-fixed border-collapse text-left text-sm">
                  <colgroup>
                    <col className="w-[36%] sm:w-[34%]" />
                    <col className="w-[22%] sm:w-[13%]" />
                    <col className="hidden w-[12%] sm:table-column" />
                    <col className="hidden w-[22%] lg:table-column" />
                    <col className="hidden w-[8%] md:table-column" />
                    <col className="w-[42%] sm:w-[11%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-border font-mono text-caption uppercase tracking-widest text-muted-foreground">
                      <th scope="col" className="px-3 py-3 sm:px-4">Avería</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-3">Estado</th>
                      <th scope="col" className="hidden whitespace-nowrap px-3 py-3 sm:table-cell">Asignado</th>
                      <th scope="col" className="hidden px-3 py-3 lg:table-cell">SLA / envío</th>
                      <th scope="col" className="hidden whitespace-nowrap px-3 py-3 md:table-cell">Fecha</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-3 sm:px-4">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((t) => (
                      <tr key={t.id} className="diferido-fila border-b border-border align-middle transition last:border-0 hover:bg-muted/40">
                        <td className="min-w-0 px-3 py-2.5 sm:px-4">
                          <p className="truncate font-semibold" title={t.titulo}>
                            <span className="mr-2 font-mono text-caption font-semibold text-primary">{numeroIncidencia(t.id)}</span>
                            {t.titulo}
                          </p>
                          <p className="truncate font-mono text-caption uppercase tracking-widest text-muted-foreground">
                            {t.cliente} · {t.categoria} · Prioridad {t.prioridad}
                          </p>
                          <span className="mt-1.5 flex lg:hidden">{pillsSlaEnvio(t)}</span>
                        </td>
                        <td className="px-3 py-2.5">{pillEstado(t)}</td>
                        <td className="hidden truncate whitespace-nowrap px-3 py-2.5 sm:table-cell" title={t.tecnico}>{t.tecnico}</td>
                        <td className="hidden min-w-0 px-3 py-2.5 lg:table-cell">{pillsSlaEnvio(t)}</td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 font-mono text-caption text-muted-foreground md:table-cell">{fechaCorta(t.creadaEn)}</td>
                        <td className="px-3 py-2.5 sm:px-4">{acciones(t)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <section className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Averías en tarjetas">
                {visibles.map((t) => (
                  <article key={t.id} className="card diferido-tarjeta grid content-start gap-2.5 p-4">
                    <header className="flex items-start justify-between gap-2">
                      <span className="font-mono text-caption font-semibold text-primary">{numeroIncidencia(t.id)}</span>
                      <span className="font-mono text-caption text-muted-foreground">{fechaCorta(t.creadaEn)}</span>
                    </header>
                    <h3 className="line-clamp-2 font-semibold leading-snug" title={t.titulo}>{t.titulo}</h3>
                    <p className="truncate font-mono text-caption uppercase tracking-widest text-muted-foreground">
                      {t.cliente} · {t.categoria} · {t.tecnico}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pillEstado(t)}{pillPrioridad(t)}
                    </div>
                    {pillsSlaEnvio(t)}
                    <div className="mt-auto flex justify-end border-t border-border pt-2.5">{acciones(t)}</div>
                  </article>
                ))}
              </section>
            )}

            <ControlesScrollProgresivo cargados={visibles.length} total={totalVisible}
              sustantivo="avería" tamano={tamano}
              cargando={cargandoLista} cargandoMas={cargandoMas}
              onCargarMas={cargarMas}
              onTamano={(n) => { setTamano(n); setPaginaCargada(1); }} />
          </section>
        </>
      )}

      {averiaAbierta && user && (
        <DetalleIncidenciaModal resumen={averiaAbierta} user={user}
          onCerrar={() => setAveriaAbierta(null)}
          onBorrada={alBorrarDesdePopup}
          onCambio={() => { if (!modoLocal) cargarLista(1, false, secuenciaRef.current, true).catch(() => {}); }} />
      )}
      {averiaABorrar && user && (
        <ConfirmarBorradoAveria
          numero={numeroIncidencia(averiaABorrar.id)}
          titulo={averiaABorrar.titulo}
          borrando={accion === `borrar-${averiaABorrar.id}`}
          error={errorBorrado}
          mostrarLlamadas={user.rol !== "cliente"}
          onCancelar={() => { setAveriaABorrar(null); setErrorBorrado(""); }}
          onConfirmar={confirmarBorrado} />
      )}
    </main>
  );
}
