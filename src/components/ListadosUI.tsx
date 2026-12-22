"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  TAMANOS_PAGINA, plural, textoCargados, textoMostrando,
  type Paginacion, type VistaListado,
} from "@/lib/paginacion";
import { Skeleton, Spinner } from "@/components/Cargando";

// Controles compartidos de listados grandes: paginación con
// «Mostrando X–Y de Z», selector de tamaño y de vista, y selectores
// con búsqueda en servidor (asignado e incidencia vinculada) para no
// cargar miles de opciones en un <select>.

export function ControlesPaginacion({
  pagination, sustantivo, sustantivoPlural, onPagina, onTamano, cargando = false,
}: {
  pagination: Paginacion;
  /** En singular («agente»); el plural se deriva o se pasa aparte. */
  sustantivo: string;
  sustantivoPlural?: string;
  onPagina: (page: number) => void;
  onTamano: (pageSize: number) => void;
  cargando?: boolean;
}) {
  const boton =
    "inline-flex cursor-pointer items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition hover:ring-1 hover:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <nav aria-label={`Paginación de ${sustantivoPlural ?? `${sustantivo}s`}`}
      className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
        {cargando && <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Actualizando listado" />}
        {textoMostrando(pagination, sustantivo, sustantivoPlural)}
        {pagination.total > 0 && <> · página {pagination.page} de {pagination.totalPages}</>}
      </p>
      <span className="ml-auto flex flex-wrap items-center gap-2">
        <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={`tamano-${sustantivo}`}>
          Por página
        </label>
        <select id={`tamano-${sustantivo}`} value={pagination.pageSize}
          onChange={(e) => onTamano(Number(e.target.value))}
          className="w-auto cursor-pointer rounded-control border border-border bg-card px-2 py-2 text-sm font-semibold text-foreground">
          {TAMANOS_PAGINA.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <button type="button" className={boton} disabled={!pagination.tieneAnterior || cargando}
          onClick={() => onPagina(pagination.page - 1)}>← Anterior</button>
        <button type="button" className={boton} disabled={!pagination.tieneSiguiente || cargando}
          onClick={() => onPagina(pagination.page + 1)}>Siguiente →</button>
      </span>
    </nav>
  );
}

export function SelectorVista({
  vista, onVista, etiquetaTarjetas = "Tarjetas",
}: {
  vista: VistaListado;
  onVista: (v: VistaListado) => void;
  etiquetaTarjetas?: string;
}) {
  const opciones: [VistaListado, string][] = [["tabla", "Tabla compacta"], ["tarjetas", etiquetaTarjetas]];
  return (
    <span className="inline-flex overflow-hidden rounded-control border border-border" role="group" aria-label="Vista del listado">
      {opciones.map(([id, etiqueta]) => (
        <button key={id} type="button" aria-pressed={vista === id}
          onClick={() => onVista(id)}
          className={`cursor-pointer whitespace-nowrap px-3 py-2 text-sm font-semibold transition ${vista === id ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:ring-1 hover:ring-inset hover:ring-primary/40"}`}>
          {etiqueta}
        </button>
      ))}
    </span>
  );
}

export interface PersonaAsignable {
  id: string;
  nombre: string;
  usuario?: string | null;
  rol: string;
}

interface OpcionAsignable {
  clave: string;
  idElegido: string;
  persona?: PersonaAsignable;
  nombre: string;
  detalle: string;
  inicial: string;
  seleccionada: boolean;
}

interface PosicionPanel {
  left: number;
  ancho: number;
  top?: number;
  bottom?: number;
}

/**
 * Lista buscable de personas asignables, compartida por el selector
 * «Asignar a» y por la sección «Asignar a…» del menú «···» para que
 * se vea exactamente igual en los dos sitios (estilo que Adrian
 * pidió mantener): buscador con lupa, «Sin asignar» con check y
 * fondo destacado cuando está seleccionado, y agentes en filas con
 * avatar de inicial, nombre en negrita y «usuario · rol» en
 * secundario. Busca en servidor con límite: con cientos de agentes
 * no se cargan todas las opciones.
 */
function ListaAsignables({
  id, valor, incluirTodas = false, onElegir, autoFocus = false, onEscape,
}: {
  id: string;
  /** id de la persona, "" sin asignar o "todas" en modo filtro. */
  valor: string;
  incluirTodas?: boolean;
  onElegir: (id: string, persona?: PersonaAsignable) => void;
  autoFocus?: boolean;
  onEscape?: () => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<PersonaAsignable[]>([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [activo, setActivo] = useState(0);
  const lista = useRef<HTMLSpanElement>(null);

  const opciones: OpcionAsignable[] = [
    ...(incluirTodas ? [{
      clave: "todas", idElegido: "todas", nombre: "Todas las personas",
      detalle: "", inicial: "≡", seleccionada: valor === "todas",
    }] : []),
    {
      clave: "sin-asignar", idElegido: incluirTodas ? "sin-asignar" : "",
      nombre: "Sin asignar", detalle: "", inicial: "—",
      seleccionada: valor === "" || valor === "sin-asignar",
    },
    ...resultados.map((p) => ({
      clave: p.id, idElegido: p.id, persona: p, nombre: p.nombre,
      detalle: `${p.usuario ?? "sin usuario"} · ${p.rol}`,
      inicial: p.nombre.trim().charAt(0).toUpperCase() || "?",
      seleccionada: valor === p.id,
    })),
  ];

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    const t = setTimeout(() => {
      fetch(`/api/users/assignable?q=${encodeURIComponent(busqueda)}&pageSize=10`)
        .then(async (r) => (r.ok ? r.json() : { users: [], pagination: { total: 0 } }))
        .then((d) => {
          if (!vivo) return;
          setResultados(d.users as PersonaAsignable[]);
          setTotal(d.pagination?.total ?? (d.users as unknown[]).length);
        })
        .catch(() => { if (vivo) setResultados([]); })
        .finally(() => { if (vivo) setCargando(false); });
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [busqueda]);

  useEffect(() => { setActivo(0); }, [busqueda]);

  useEffect(() => {
    lista.current
      ?.querySelector('[data-activo="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activo, resultados]);

  const alTeclaBuscador = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const paso = e.key === "ArrowDown" ? 1 : -1;
      setActivo((a) => Math.max(0, Math.min(opciones.length - 1, a + paso)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opcion = opciones[activo];
      if (opcion) onElegir(opcion.idElegido, opcion.persona);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onEscape?.();
    }
  };

  const listaId = `${id}-lista`;

  return (
    <>
      <span className="relative block">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <input autoFocus={autoFocus} value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
          onKeyDown={alTeclaBuscador}
          placeholder="Buscar agente…"
          aria-label="Buscar agente por nombre o usuario"
          role="combobox" aria-expanded="true" aria-controls={listaId}
          aria-activedescendant={opciones[activo] ? `${id}-opcion-${activo}` : undefined}
          autoComplete="off"
          className="selector-buscador" />
      </span>
      <span ref={lista} role="listbox" id={listaId} aria-label="Personas asignables" className="selector-lista">
        {opciones.map((opcion, i) => (
          <button key={opcion.clave} type="button" role="option" tabIndex={-1}
            id={`${id}-opcion-${i}`}
            aria-selected={opcion.seleccionada}
            data-activo={i === activo}
            onMouseEnter={() => setActivo(i)}
            onClick={() => onElegir(opcion.idElegido, opcion.persona)}
            className="selector-opcion">
            <span aria-hidden="true" className="selector-avatar">{opcion.inicial}</span>
            <span className="min-w-0 flex-1 truncate">
              <strong className="font-semibold">{opcion.nombre}</strong>
              {opcion.detalle && (
                <span className="ml-2 text-xs text-muted-foreground">{opcion.detalle}</span>
              )}
            </span>
            <span aria-hidden="true" className="w-4 shrink-0 text-center font-bold text-primary">
              {opcion.seleccionada ? "✓" : ""}
            </span>
          </button>
        ))}
        {cargando && (
          <span className="flex h-10 items-center gap-2 px-2 text-sm text-muted-foreground" aria-live="polite">
            <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Buscando agentes" /> Buscando…
          </span>
        )}
        {!cargando && resultados.length === 0 && busqueda.trim() !== "" && (
          <span className="flex h-10 items-center px-2 text-sm text-muted-foreground">
            Sin resultados para «{busqueda.trim()}».
          </span>
        )}
      </span>
      {total > resultados.length && (
        <span className="border-t border-border px-2 pb-1 pt-1.5 font-mono text-xs text-muted-foreground">
          Mostrando {resultados.length} de {total}: afina la búsqueda.
        </span>
      )}
    </>
  );
}

/**
 * Selector de persona asignable: botón con el nombre actual y panel
 * en portal con posición fija (alineado al borde derecho del botón,
 * abre hacia arriba cuando no cabe abajo, nunca recortado por el
 * scroll de la tabla o del popup) que contiene ListaAsignables.
 */
export function SelectorAsignable({
  id, valor, etiquetaValor, onElegir, incluirTodas = false, etiqueta = "Asignar a", compacto = false,
}: {
  id: string;
  /** id de la persona, "" sin asignar o "todas" en modo filtro. */
  valor: string;
  etiquetaValor: string;
  onElegir: (id: string, persona?: PersonaAsignable) => void;
  incluirTodas?: boolean;
  etiqueta?: string;
  compacto?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<PosicionPanel | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);

  const posicionar = useCallback(() => {
    const rect = boton.current?.getBoundingClientRect();
    if (!rect) return;
    const ancho = Math.min(288, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.right - ancho, window.innerWidth - ancho - 8));
    const espacioAbajo = window.innerHeight - rect.bottom;
    const haciaArriba = espacioAbajo < 340 && rect.top > espacioAbajo;
    setPosicion(haciaArriba
      ? { left, ancho, bottom: window.innerHeight - rect.top + 6 }
      : { left, ancho, top: rect.bottom + 6 });
  }, []);

  useLayoutEffect(() => {
    if (!abierto) return;
    posicionar();
    const alMover = () => posicionar();
    window.addEventListener("resize", alMover);
    window.addEventListener("scroll", alMover, true);
    return () => {
      window.removeEventListener("resize", alMover);
      window.removeEventListener("scroll", alMover, true);
    };
  }, [abierto, posicionar]);

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false);
    setPosicion(null);
    if (devolverFoco) boton.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: MouseEvent) => {
      const destino = e.target as Node;
      if (!caja.current?.contains(destino) && !panel.current?.contains(destino))
        cerrar();
    };
    // Esc en captura a nivel documento: cierra esté el foco en el
    // botón, en el buscador o en una opción, y no deja que el mismo
    // Esc cierre también el popup que contiene el selector.
    const alTecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cerrar(true);
    };
    document.addEventListener("mousedown", alPulsar);
    document.addEventListener("keydown", alTecla, true);
    return () => {
      document.removeEventListener("mousedown", alPulsar);
      document.removeEventListener("keydown", alTecla, true);
    };
  }, [abierto, cerrar]);

  const panelId = `${id}-panel`;
  const listaId = `${id}-lista`;

  return (
    <span ref={caja} className="relative inline-flex items-center gap-2">
      {!compacto && (
        <label className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={id}>
          {etiqueta}
        </label>
      )}
      <button ref={boton} type="button" id={id} aria-haspopup="listbox" aria-expanded={abierto}
        aria-controls={abierto ? listaId : undefined}
        aria-label={compacto ? etiqueta : undefined}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        title={compacto ? etiqueta : undefined}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-card text-sm font-semibold text-foreground transition hover:ring-1 hover:ring-ring/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${compacto ? "h-9 max-w-40 px-2.5 py-0" : "h-10 max-w-56 px-3 py-0"}`}>
        <span className="truncate">{etiquetaValor}</span>
        <span aria-hidden="true" className={`shrink-0 text-xs text-muted-foreground transition-transform ${abierto ? "rotate-180" : ""}`}>▾</span>
      </button>
      {abierto && posicion && createPortal(
        <span ref={panel} id={panelId} data-selector-panel
          className="selector-panel fixed z-[70]"
          style={{ left: posicion.left, width: posicion.ancho, top: posicion.top, bottom: posicion.bottom }}>
          <ListaAsignables id={id} valor={valor} incluirTodas={incluirTodas} autoFocus
            onEscape={() => cerrar(true)}
            onElegir={(idElegido, persona) => { cerrar(true); onElegir(idElegido, persona); }} />
        </span>,
        document.body,
      )}
    </span>
  );
}


export type EstadoMenu = "Abierta" | "En curso" | "Resuelta";
const ESTADOS_MENU: EstadoMenu[] = ["Abierta", "En curso", "Resuelta"];

/**
 * Menú «···» de una avería (opción C elegida por Adrian): la fila
 * queda mínima con Ver + tres puntos y todo lo demás vive aquí:
 * cambiar estado con chips, asignar a… con la misma lista
 * buscable del selector actual, registrar
 * llamada y borrar en rojo. Panel en portal alineado a la derecha,
 * abre hacia arriba si no cabe abajo y cierra con Esc/clic fuera.
 * Cada sección aparece solo si el rol puede hacerla; el cliente no
 * ve llamadas. Salir de Resuelta no se hace desde aquí: exige
 * reapertura con motivo en el popup Ver.
 */
export function MenuMasOpciones({
  id, numero, titulo, estado, puedeCambiarEstado, onCambiarEstado,
  guardandoEstado = false, puedeReasignar, asignadoId, onAsignar,
  hrefLlamada, puedeBorrar, onBorrar, guardandoBorrar = false, onVer,
}: {
  id: string;
  numero: string;
  titulo: string;
  estado: EstadoMenu;
  puedeCambiarEstado: boolean;
  onCambiarEstado: (estado: EstadoMenu) => void;
  guardandoEstado?: boolean;
  puedeReasignar: boolean;
  asignadoId?: string | null;
  onAsignar: (id: string, persona?: PersonaAsignable) => void;
  /** Solo soporte: enlace a /llamadas con la incidencia preseleccionada. */
  hrefLlamada?: string;
  puedeBorrar: boolean;
  onBorrar: () => void;
  guardandoBorrar?: boolean;
  onVer: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<PosicionPanel | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focoInicialHecho = useRef(false);

  const hayAcciones = puedeCambiarEstado || puedeReasignar || Boolean(hrefLlamada) || puedeBorrar;

  const posicionar = useCallback(() => {
    const rect = boton.current?.getBoundingClientRect();
    if (!rect) return;
    const ancho = Math.min(330, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.right - ancho, window.innerWidth - ancho - 8));
    const espacioAbajo = window.innerHeight - rect.bottom;
    const haciaArriba = espacioAbajo < 560 && rect.top > espacioAbajo;
    setPosicion(haciaArriba
      ? { left, ancho, bottom: window.innerHeight - rect.top + 6 }
      : { left, ancho, top: rect.bottom + 6 });
  }, []);

  useLayoutEffect(() => {
    if (!abierto) return;
    posicionar();
    const alMover = () => posicionar();
    window.addEventListener("resize", alMover);
    window.addEventListener("scroll", alMover, true);
    return () => {
      window.removeEventListener("resize", alMover);
      window.removeEventListener("scroll", alMover, true);
    };
  }, [abierto, posicionar]);

  const cerrar = useCallback((devolverFoco = false) => {
    focoInicialHecho.current = false;
    setAbierto(false);
    setPosicion(null);
    if (devolverFoco) boton.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: MouseEvent) => {
      const destino = e.target as Node;
      if (!boton.current?.contains(destino) && !panel.current?.contains(destino)) cerrar();
    };
    // Esc en captura a nivel documento. Antes solo lo escuchaba el
    // onKeyDown del panel, pero al abrir el panel aún no existe en
    // el primer render (la posición se calcula después), el foco
    // se quedaba en el botón «···» fuera del panel y Esc nunca
    // llegaba al manejador. Así cierra esté el foco donde esté y
    // devuelve el foco al botón.
    const alTeclaDocumento = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cerrar(true);
    };
    document.addEventListener("mousedown", alPulsar);
    document.addEventListener("keydown", alTeclaDocumento, true);
    return () => {
      document.removeEventListener("mousedown", alPulsar);
      document.removeEventListener("keydown", alTeclaDocumento, true);
    };
  }, [abierto, cerrar]);

  // Foco inicial una sola vez, cuando el panel ya está renderizado
  // (con posición calculada); no robarlo al reposicionar por scroll.
  useEffect(() => {
    if (!abierto || !posicion || focoInicialHecho.current) return;
    const primero = panel.current?.querySelector<HTMLElement>("[data-menu-item]:not([disabled])");
    if (primero) {
      focoInicialHecho.current = true;
      primero.focus({ preventScroll: true });
    }
  }, [abierto, posicion]);

  if (!hayAcciones) return null;

  const alTecla = (e: React.KeyboardEvent) => {
    // El buscador de la lista de asignado gestiona sus flechas/Enter/Esc.
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "Escape") { e.preventDefault(); cerrar(true); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-menu-item]:not([disabled])") ?? []);
    if (!items.length) return;
    const actual = items.indexOf(document.activeElement as HTMLElement);
    const paso = e.key === "ArrowDown" ? 1 : -1;
    items[Math.max(0, Math.min(items.length - 1, actual + paso))]?.focus();
  };

  const chip = (seleccionado: boolean) =>
    `inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${seleccionado ? "border-transparent bg-info-soft text-info" : "border-border bg-background text-foreground hover:ring-1 hover:ring-ring/40"}`;

  return (
    <>
      <button ref={boton} type="button" id={id}
        aria-label={`Más opciones de la avería ${numero}: ${titulo}`}
        aria-haspopup="menu" aria-expanded={abierto}
        aria-controls={abierto ? `${id}-menu` : undefined}
        title="Más opciones"
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        className="inline-flex h-9 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border bg-card text-lg font-bold leading-none text-foreground transition hover:ring-1 hover:ring-ring/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span aria-hidden="true">···</span>
      </button>
      {abierto && posicion && createPortal(
        <div ref={panel} id={`${id}-menu`} role="menu"
          aria-label={`Más opciones de la avería ${numero}`}
          onKeyDown={alTecla}
          className="selector-panel menu-panel fixed z-[70]"
          style={{ left: posicion.left, width: posicion.ancho, top: posicion.top, bottom: posicion.bottom }}>
          <p className="flex items-center justify-between px-1 pt-0.5 font-mono text-caption uppercase tracking-widest text-muted-foreground">
            <span>Más opciones</span>
            <span className="font-semibold text-primary">{numero}</span>
          </p>

          {puedeCambiarEstado && (
            <div className="grid gap-2 px-1 py-1">
              <p className="flex items-center gap-2 font-semibold">
                Cambiar estado
                {guardandoEstado && <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Guardando estado" />}
              </p>
              <span className="flex flex-wrap gap-1.5">
                {ESTADOS_MENU.map((e) => {
                  const bloqueado = estado === "Resuelta" && e !== "Resuelta";
                  return (
                    <button key={e} type="button" role="menuitemradio"
                      aria-checked={estado === e} data-menu-item
                      disabled={guardandoEstado || bloqueado}
                      title={bloqueado ? "Para reabrir hay que indicar el motivo" : undefined}
                      onClick={() => { if (e !== estado) { cerrar(true); onCambiarEstado(e); } }}
                      className={chip(estado === e)}>
                      {estado === e && <span aria-hidden="true">✓</span>}{e}
                    </button>
                  );
                })}
              </span>
              {estado === "Resuelta" && (
                <button type="button" role="menuitem" data-menu-item
                  onClick={() => { cerrar(); onVer(); }}
                  className="cursor-pointer text-left text-sm font-semibold text-primary">
                  Reabrir con motivo en Ver →
                </button>
              )}
            </div>
          )}

          {puedeReasignar && (
            <div className="grid gap-2 border-t border-border px-1 py-2">
              <p className="font-semibold">Asignar a…</p>
              {/* Misma lista y estilo que el selector «Asignar a»
                  actual, como pidió Adrian: buscador, Sin asignar
                  con check y agentes con avatar y usuario · rol. */}
              <ListaAsignables id={`${id}-asignar`} valor={asignadoId ?? ""}
                onEscape={() => cerrar(true)}
                onElegir={(idElegido, persona) => { cerrar(true); onAsignar(idElegido, persona); }} />
            </div>
          )}

          {(hrefLlamada || puedeBorrar) && (
            <div className="grid border-t border-border px-1 py-1">
              {hrefLlamada && (
                <a href={hrefLlamada} role="menuitem" data-menu-item
                  className="flex h-10 cursor-pointer items-center justify-between rounded-control px-2 font-semibold text-foreground outline-none transition hover:bg-muted focus-visible:bg-muted">
                  Registrar llamada <span aria-hidden="true">›</span>
                </a>
              )}
              {puedeBorrar && (
                <button type="button" role="menuitem" data-menu-item
                  disabled={guardandoBorrar}
                  aria-label={`Borrar avería ${numero}: ${titulo}`}
                  onClick={() => { cerrar(true); onBorrar(); }}
                  className="flex h-10 cursor-pointer items-center gap-2 rounded-control px-2 text-left font-semibold text-destructive outline-none transition hover:bg-destructive-soft focus-visible:bg-destructive-soft disabled:cursor-not-allowed disabled:opacity-60">
                  {guardandoBorrar
                    ? <><Spinner className="h-3.5 w-3.5" etiqueta="Borrando" /> Borrando…</>
                    : "Borrar avería"}
                </button>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

/**
 * Centinela de carga progresiva: cuando se acerca al viewport (600 px
 * antes de llegar al final) avisa para pedir la siguiente tanda al
 * servidor. Si el observador no dispara (navegador viejo, foco por
 * teclado), el botón «Cargar más» de los controles hace lo mismo.
 * `raizRef` permite observar dentro de un contenedor con su propio
 * scroll (popup, notificaciones); sin él se observa la ventana.
 */
export function SentinelCarga({
  activo, onVisible, raizRef,
}: {
  activo: boolean;
  onVisible: () => void;
  raizRef?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onVisible);
  callbackRef.current = onVisible;
  useEffect(() => {
    if (!activo || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) callbackRef.current();
      },
      { root: raizRef?.current ?? null, rootMargin: "600px 0px", threshold: 0 },
    );
    observador.observe(ref.current);
    return () => observador.disconnect();
  }, [activo, raizRef]);
  return <div ref={ref} aria-hidden="true" className="h-1" data-sentinel-carga />;
}

/** Filas skeleton con altura reservada mientras llega la tanda. */
export function FilasCargando({ filas = 3, etiqueta = "Cargando más" }: { filas?: number; etiqueta?: string }) {
  return (
    <div aria-hidden="true" className="grid gap-2 py-2" data-filas-cargando>
      {Array.from({ length: filas }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
      <span className="sr-only">{etiqueta}</span>
    </div>
  );
}

/**
 * Controles de carga progresiva al hacer scroll: sustituyen a
 * Anterior/Siguiente en los listados principales. Muestran cuántos
 * hay cargados de cuántos existen, selector de tamaño de tanda
 * (incluye 5 para probarlo con la demo), centinela que pide la
 * siguiente tanda al acercarse al final, botón «Cargar más» como
 * alternativa accesible y mensaje de fin. No roba el foco al cargar.
 */
export function ControlesScrollProgresivo({
  cargados, total, sustantivo, sustantivoPlural, tamano, onTamano,
  onCargarMas, cargando = false, cargandoMas = false, raizRef,
}: {
  cargados: number;
  total: number;
  /** En singular («avería»); el plural se deriva o se pasa aparte. */
  sustantivo: string;
  sustantivoPlural?: string;
  tamano: number;
  onTamano: (pageSize: number) => void;
  onCargarMas: () => void;
  cargando?: boolean;
  cargandoMas?: boolean;
  raizRef?: React.RefObject<HTMLElement | null>;
}) {
  const hayMas = total > 0 && cargados < total;
  const pluralSustantivo = sustantivoPlural ?? `${sustantivo}s`;
  return (
    <div className="mt-4">
      <SentinelCarga activo={hayMas && !cargandoMas && !cargando}
        onVisible={onCargarMas} raizRef={raizRef} />
      {cargandoMas && <FilasCargando etiqueta={`Cargando más ${pluralSustantivo}`} />}
      <nav aria-label={`Carga progresiva de ${pluralSustantivo}`}
        className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex items-center gap-2 font-mono text-caption uppercase tracking-widest text-muted-foreground" aria-live="polite">
          {(cargando || cargandoMas) && (
            <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Cargando" />
          )}
          {cargandoMas
            ? `Cargando más ${pluralSustantivo}…`
            : textoCargados(cargados, total, sustantivo, sustantivoPlural)}
          {!hayMas && total > 0 && !cargandoMas && (
            <> · Ya están todas ({plural(total, sustantivo, sustantivoPlural)})</>
          )}
        </p>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={`tanda-${sustantivo}`}>
            Por tanda
          </label>
          <select id={`tanda-${sustantivo}`} value={tamano}
            onChange={(e) => onTamano(Number(e.target.value))}
            className="w-auto cursor-pointer rounded-control border border-border bg-card px-2 py-2 text-sm font-semibold text-foreground">
            {TAMANOS_PAGINA.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          {hayMas && (
            <button type="button" disabled={cargandoMas || cargando}
              onClick={onCargarMas}
              className="inline-flex cursor-pointer items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition hover:ring-1 hover:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50">
              {cargandoMas
                ? <><Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Cargando" /> Cargando…</>
                : "Cargar más"}
            </button>
          )}
        </span>
      </nav>
    </div>
  );
}
