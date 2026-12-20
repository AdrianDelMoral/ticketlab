"use client";
import { useEffect, useState } from "react";
import { PLANTILLAS_FIJAS, renderPlantilla } from "@/lib/plantillas";

interface PlantillaPropia { id: string; title: string; body: string; }

// Selector de plantillas de respuesta rápida junto al comentario.
// Al insertar, rellena el texto (editable, con el nombre del cliente)
// y nunca envía solo. Permite guardar el comentario actual como
// plantilla propia y borrar las propias.
export default function PlantillasRespuesta({ cliente, textoActual, onElegir, idBase }: {
  cliente: string;
  textoActual: string;
  onElegir: (texto: string) => void;
  idBase: string;
}) {
  const [propias, setPropias] = useState<PlantillaPropia[]>([]);
  const [seleccion, setSeleccion] = useState("");
  const [tituloNueva, setTituloNueva] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch("/api/templates")
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setPropias(d.templates as PlantillaPropia[]); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);

  const textoSeleccionado = () => {
    if (seleccion.startsWith("fija:")) return PLANTILLAS_FIJAS.find((p) => p.id === seleccion.slice(5))?.texto ?? "";
    if (seleccion.startsWith("propia:")) return propias.find((p) => p.id === seleccion.slice(7))?.body ?? "";
    return "";
  };

  async function guardar() {
    if (ocupado || !tituloNueva.trim() || !textoActual.trim()) return;
    setOcupado(true); setAviso("");
    try {
      const r = await fetch("/api/templates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: tituloNueva.trim(), body: textoActual.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "No se pudo guardar la plantilla.");
      setPropias([...propias, d as PlantillaPropia]);
      setTituloNueva("");
      setAviso("Plantilla guardada.");
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "No se pudo guardar la plantilla.");
    } finally { setOcupado(false); }
  }

  async function borrar() {
    if (ocupado || !seleccion.startsWith("propia:")) return;
    const id = seleccion.slice(7);
    setOcupado(true); setAviso("");
    try {
      const r = await fetch("/api/templates", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!r.ok) throw new Error("No se pudo borrar la plantilla.");
      setPropias(propias.filter((p) => p.id !== id));
      setSeleccion("");
      setAviso("Plantilla borrada.");
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "No se pudo borrar la plantilla.");
    } finally { setOcupado(false); }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="font-mono text-caption uppercase tracking-widest text-muted-foreground" htmlFor={`${idBase}-plantilla`}>Plantilla</label>
        <select id={`${idBase}-plantilla`} value={seleccion} onChange={(e) => setSeleccion(e.target.value)}
          className="w-auto max-w-full cursor-pointer rounded-control border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">
          <option value="">Respuesta rápida…</option>
          <optgroup label="De soporte">
            {PLANTILLAS_FIJAS.map((p) => <option key={p.id} value={`fija:${p.id}`}>{p.titulo}</option>)}
          </optgroup>
          {propias.length > 0 && (
            <optgroup label="Mis plantillas">
              {propias.map((p) => <option key={p.id} value={`propia:${p.id}`}>{p.title}</option>)}
            </optgroup>
          )}
        </select>
        <button type="button" disabled={!seleccion}
          onClick={() => onElegir(renderPlantilla(textoSeleccionado(), cliente))}
          className="btn-ghost cursor-pointer px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60">
          Insertar
        </button>
        {seleccion.startsWith("propia:") && (
          <button type="button" disabled={ocupado} onClick={borrar}
            className="cursor-pointer text-sm font-semibold text-destructive disabled:cursor-not-allowed disabled:opacity-60">
            Borrar plantilla
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={tituloNueva} onChange={(e) => setTituloNueva(e.target.value)}
          placeholder="Título para guardar el comentario como plantilla…"
          aria-label="Título de la nueva plantilla"
          className="min-w-52 flex-1 rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground" />
        <button type="button" disabled={ocupado || !tituloNueva.trim() || !textoActual.trim()} onClick={guardar}
          className="btn-ghost cursor-pointer px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60">
          Guardar plantilla
        </button>
      </div>
      {aviso && <p role="status" className="text-sm font-semibold text-primary">{aviso}</p>}
    </div>
  );
}
