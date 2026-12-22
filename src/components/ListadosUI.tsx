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
 * Selector de persona asignable con búsqueda en servidor: escribe un
 * nombre o usuario y elige entre los primeros resultados. Con cientos
 * de agentes no se cargan todas las opciones.
 *
 * El panel es un desplegable compacto renderizado en portal con
 * posición fija: alineado al borde derecho del botón (no desborda por
 * la derecha en las filas del dashboard), abre hacia arriba cuando no
 * cabe abajo y nunca queda recortado por el scroll de la tabla o del
 * popup. Opciones densas en una línea, con teclado (flechas/Enter/Esc).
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
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<PersonaAsignable[]>([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [activo, setActivo] = useState(0);
  const [posicion, setPosicion] = useState<PosicionPanel | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);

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

  useEffect(() => {
    if (!abierto) return;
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
  }, [abierto, busqueda]);

  useEffect(() => { setActivo(0); }, [busqueda]);

  useEffect(() => {
    if (!abierto) return;
    panel.current
      ?.querySelector('[data-activo="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activo, abierto, resultados]);

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false);
    setBusqueda("");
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
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar(true);
    };
    document.addEventListener("mousedown", alPulsar);
    document.addEventListener("keydown", alTecla);
    return () => {
      document.removeEventListener("mousedown", alPulsar);
      document.removeEventListener("keydown", alTecla);
    };
  }, [abierto, cerrar]);

  const elegir = (opcion: OpcionAsignable) => {
    cerrar(true);
    onElegir(opcion.idElegido, opcion.persona);
  };

  const alTeclaBuscador = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const paso = e.key === "ArrowDown" ? 1 : -1;
      setActivo((a) => Math.max(0, Math.min(opciones.length - 1, a + paso)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const opcion = opciones[activo];
      if (opcion) elegir(opcion);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cerrar(true);
    }
  };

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
          <span className="relative block">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
            </svg>
            <input autoFocus value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={alTeclaBuscador}
              placeholder="Buscar agente…"
              aria-label="Buscar agente por nombre o usuario"
              role="combobox" aria-expanded="true" aria-controls={listaId}
              aria-activedescendant={opciones[activo] ? `${id}-opcion-${activo}` : undefined}
              autoComplete="off"
              className="selector-buscador" />
          </span>
          <span role="listbox" id={listaId} aria-label="Personas asignables" className="selector-lista">
            {opciones.map((opcion, i) => (
              <button key={opcion.clave} type="button" role="option" tabIndex={-1}
                id={`${id}-opcion-${i}`}
                aria-selected={opcion.seleccionada}
                data-activo={i === activo}
                onMouseEnter={() => setActivo(i)}
                onClick={() => elegir(opcion)}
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
        </span>,
        document.body,
      )}
    </span>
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
