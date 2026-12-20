"use client";
import { useEffect, useRef, useState } from "react";
import {
  TAMANOS_PAGINA, textoMostrando,
  type Paginacion, type VistaListado,
} from "@/lib/paginacion";
import { Spinner } from "@/components/Cargando";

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

/**
 * Selector de persona asignable con búsqueda en servidor: escribe un
 * nombre o usuario y elige entre los primeros resultados. Con cientos
 * de agentes no se cargan todas las opciones.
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
  const caja = useRef<HTMLSpanElement>(null);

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

  useEffect(() => {
    const cerrar = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  const elegir = (idElegido: string, persona?: PersonaAsignable) => {
    setAbierto(false);
    setBusqueda("");
    onElegir(idElegido, persona);
  };

  return (
    <span ref={caja} className="relative inline-flex items-center gap-2">
      {!compacto && (
        <label className="whitespace-nowrap font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={id}>
          {etiqueta}
        </label>
      )}
      <button type="button" id={id} aria-haspopup="listbox" aria-expanded={abierto}
        aria-label={compacto ? etiqueta : undefined}
        onClick={() => setAbierto(!abierto)}
        className="inline-flex max-w-56 cursor-pointer items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground transition hover:ring-1 hover:ring-primary/40">
        <span className="truncate">{etiquetaValor}</span>
        <span aria-hidden="true" className="text-primary">▾</span>
      </button>
      {abierto && (
        <span className="absolute left-0 top-full z-30 mt-2 grid w-72 max-w-[85vw] gap-2 rounded-card bg-card p-3 shadow-card ring-1 ring-border">
          <input autoFocus value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar agente por nombre o usuario…"
            aria-label="Buscar agente"
            className="w-full rounded-control border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary" />
          <span role="listbox" aria-label="Personas asignables" className="grid max-h-64 gap-1 overflow-y-auto">
            {incluirTodas && (
              <button type="button" role="option" aria-selected={valor === "todas"}
                onClick={() => elegir("todas")}
                className="cursor-pointer rounded-control px-3 py-2 text-left text-sm font-semibold hover:bg-muted">
                Todas las personas
              </button>
            )}
            <button type="button" role="option" aria-selected={valor === "" || valor === "sin-asignar"}
              onClick={() => elegir(incluirTodas ? "sin-asignar" : "")}
              className="cursor-pointer rounded-control px-3 py-2 text-left text-sm font-semibold hover:bg-muted">
              Sin asignar
            </button>
            {cargando && (
              <span className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                <Spinner className="h-3.5 w-3.5 text-primary" etiqueta="Buscando agentes" /> Buscando…
              </span>
            )}
            {!cargando && resultados.length === 0 && (
              <span className="px-3 py-2 text-sm text-muted-foreground">Ningún agente coincide.</span>
            )}
            {resultados.map((p) => (
              <button key={p.id} type="button" role="option" aria-selected={valor === p.id}
                onClick={() => elegir(p.id, p)}
                className="cursor-pointer rounded-control px-3 py-2 text-left text-sm hover:bg-muted">
                <strong>{p.nombre}</strong>
                <span className="block font-mono text-caption text-muted-foreground">
                  {p.usuario ?? "sin usuario"} · {p.rol}
                </span>
              </button>
            ))}
          </span>
          {total > resultados.length && (
            <span className="font-mono text-caption text-muted-foreground">
              Mostrando {resultados.length} de {total}: afina la búsqueda.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
