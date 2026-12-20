import type { Activity, Ticket } from "./model";

// Plantillas de respuesta rápida de soporte. Las fijas viven en código
// (probadas y versionadas); cada agente/coordinador/admin puede guardar
// además las suyas en base de datos (modelo ReplyTemplate). El marcador
// {cliente} se sustituye por el nombre de quien abrió la incidencia y
// el texto queda editable antes de enviar: nunca se envía solo.
export interface PlantillaFija { id: string; titulo: string; texto: string; }

export const PLANTILLAS_FIJAS: PlantillaFija[] = [
  { id: "pedir-info", titulo: "Pedir más información", texto: "Hola {cliente}, para poder ayudarte necesitamos un poco más de información: ¿puedes contarnos qué estabas haciendo cuando ocurrió y adjuntar una captura del error si te sale alguno? Gracias." },
  { id: "revisando", titulo: "Estamos revisándolo", texto: "Hola {cliente}, estamos revisando tu incidencia y te avisaremos por aquí en cuanto tengamos novedades. Gracias por tu paciencia." },
  { id: "reiniciar", titulo: "Reiniciar equipo o router", texto: "Hola {cliente}, ¿puedes probar a reiniciar el equipo (y el router, si es un problema de conexión) y decirnos si sigue igual? A veces con eso se resuelve." },
  { id: "resuelta", titulo: "Resuelta, confirmar", texto: "Hola {cliente}, creemos que la incidencia ya está resuelta. ¿Puedes comprobarlo y confirmarnos que todo funciona? Si sigue fallando, dínoslo y lo seguimos mirando." },
  { id: "escalado", titulo: "Escalado a otro equipo", texto: "Hola {cliente}, hemos pasado tu incidencia al equipo especializado para que la revise. Te avisaremos en cuanto nos respondan." },
  { id: "fuera-sla", titulo: "Fuera de SLA, revisando", texto: "Hola {cliente}, tu incidencia lleva más tiempo del habitual y lo sentimos. Estamos revisando qué ocurre para darte una respuesta cuanto antes." },
];

export function renderPlantilla(texto: string, cliente: string): string {
  const nombre = cliente.trim().split(/\s+/)[0] || "";
  return texto.replaceAll("{cliente}", nombre).replace(/\s{2,}/g, " ").trim();
}

export type ResultadoPlantilla =
  | { ok: true; datos: { title: string; body: string } }
  | { ok: false; error: string };

// Validación compartida cliente/servidor para guardar plantilla propia.
export function validarPlantilla(b: Record<string, unknown>): ResultadoPlantilla {
  const title = typeof b.title === "string" ? b.title.trim() : "";
  const body = typeof b.body === "string" ? b.body.trim() : "";
  if (!title || title.length > 60) return { ok: false, error: "El título de la plantilla es obligatorio (máx. 60 caracteres)." };
  if (!body || body.length > 1000) return { ok: false, error: "El texto de la plantilla es obligatorio (máx. 1000 caracteres)." };
  return { ok: true, datos: { title, body } };
}

// --- Histórico de la incidencia ---
export const TIPOS_HISTORICO: Record<string, string> = {
  CREADA: "Creación",
  ESTADO: "Estado",
  PRIORIDAD: "Prioridad",
  ASIGNACION: "Asignación",
  COMENTARIO: "Comentario",
  SLA: "SLA",
  REAPERTURA: "Reapertura",
  ENVIO: "Envío",
  LLAMADA: "Llamada",
  LOCAL: "Local",
};
export const etiquetaHistorico = (tipo: string) => TIPOS_HISTORICO[tipo] ?? tipo;

// Línea de tiempo completa: actividades registradas más el evento de
// SLA derivado (creación + 48 h) si la incidencia sigue sin resolver
// pasado ese plazo. Orden cronológico ascendente.
export function historicoCompleto(ticket: Ticket, ahora = new Date()): Activity[] {
  const eventos = [...(ticket.actividades ?? [])];
  if (ticket.creadaEn && ticket.estado !== "Resuelta") {
    const limite = new Date(ticket.creadaEn).getTime() + 48 * 3600000;
    if (ahora.getTime() > limite && !eventos.some((e) => e.tipo === "SLA")) {
      eventos.push({
        id: `sla-${ticket.id}`,
        tipo: "SLA",
        descripcion: "Se superó el SLA de 48 horas · revisar qué ocurre",
        autor: "Sistema",
        fecha: new Date(limite).toISOString(),
      });
    }
  }
  return eventos.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function filtrarHistorico(eventos: Activity[], filtro: string): Activity[] {
  return filtro === "TODOS" ? eventos : eventos.filter((e) => e.tipo === filtro);
}
