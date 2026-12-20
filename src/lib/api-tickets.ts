import type { Estado, Notificacion, Prioridad, Ticket } from "./model";

export const ESTADOS_API = ["ABIERTA", "EN_CURSO", "RESUELTA"] as const;
export const PRIORIDADES_API = ["BAJA", "MEDIA", "ALTA"] as const;
export type EstadoApi = (typeof ESTADOS_API)[number];
export type PrioridadApi = (typeof PRIORIDADES_API)[number];

const ESTADO_A_ETIQUETA: Record<EstadoApi, Estado> = {
  ABIERTA: "Abierta",
  EN_CURSO: "En curso",
  RESUELTA: "Resuelta",
};
const ETIQUETA_A_ESTADO: Record<Estado, EstadoApi> = {
  Abierta: "ABIERTA",
  "En curso": "EN_CURSO",
  Resuelta: "RESUELTA",
};
const PRIORIDAD_A_ETIQUETA: Record<PrioridadApi, Prioridad> = {
  BAJA: "Baja",
  MEDIA: "Media",
  ALTA: "Alta",
};
const ETIQUETA_A_PRIORIDAD: Record<Prioridad, PrioridadApi> = {
  Baja: "BAJA",
  Media: "MEDIA",
  Alta: "ALTA",
};

export const estadoDesdeApi = (e: string): Estado =>
  ESTADO_A_ETIQUETA[e as EstadoApi] ?? "Abierta";
export const estadoHaciaApi = (e: Estado): EstadoApi => ETIQUETA_A_ESTADO[e];
export const prioridadDesdeApi = (p: string): Prioridad =>
  PRIORIDAD_A_ETIQUETA[p as PrioridadApi] ?? "Media";
export const prioridadHaciaApi = (p: Prioridad): PrioridadApi =>
  ETIQUETA_A_PRIORIDAD[p];

export interface UsuarioApi { id: string; name: string; email: string; username?: string | null; role: string }
export interface ComentarioApi {
  id: string; body: string; createdAt: string; authorId?: string; author: UsuarioApi;
}
export interface ActividadApi {
  id: string; type: string; description: string; createdAt: string;
  authorId?: string | null; author: UsuarioApi | null;
}
export interface EnvioApi {
  id: string; type: string; status: string; tracking?: string | null;
  note?: string | null; createdAt: string; shippedAt?: string | null;
  deliveredAt?: string | null; authorId?: string; author: UsuarioApi;
}
export interface TicketApi {
  id: string; number: number; title: string; description?: string;
  status: string; priority: string; creatorId: string; createdAt?: string;
  resolvedAt?: string | null; reopenCount?: number;
  creator: UsuarioApi; assignee: UsuarioApi | null;
  category: { id: string; name: string }; comments?: ComentarioApi[];
  _count?: { comments?: number; activities?: number };
  activities?: ActividadApi[]; shipments?: EnvioApi[];
}

export function ticketDesdeApi(t: TicketApi): Ticket {
  return {
    id: t.number,
    apiId: t.id,
    creadorId: t.creatorId,
    titulo: t.title,
    descripcion: t.description ?? "",
    cliente: t.creator.name,
    categoria: t.category.name,
    prioridad: prioridadDesdeApi(t.priority),
    estado: estadoDesdeApi(t.status),
    tecnico: t.assignee?.name ?? "Sin asignar",
    asignadoId: t.assignee?.id ?? null,
    creadaEn: t.createdAt,
    resueltaEn: t.resolvedAt ?? null,
    reaperturas: t.reopenCount ?? 0,
    envios: (t.shipments ?? []).map((e) => ({
      id: e.id, tipo: e.type, estado: e.status, seguimiento: e.tracking ?? null,
      nota: e.note ?? null, autor: e.author.name, autorId: e.authorId ?? e.author.id, fecha: e.createdAt,
      enviadoEn: e.shippedAt ?? null, entregadoEn: e.deliveredAt ?? null,
    })),
    comentarios: (t.comments ?? []).map((c) => ({
      id: c.id, ticketId: t.number, autor: c.author.name, autorId: c.authorId ?? c.author.id,
      texto: c.body, fecha: c.createdAt,
    })),
    comentariosTotal: t._count?.comments ?? (t.comments ?? []).length,
    actividadesTotal: t._count?.activities ?? (t.activities ?? []).length,
    actividades: (t.activities ?? []).map((a) => ({
      id: a.id, tipo: a.type, descripcion: a.description,
      autor: a.author?.name ?? "Sistema", autorId: a.authorId ?? a.author?.id ?? null, fecha: a.createdAt,
    })),
  };
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export type Resultado<T> = { ok: true; datos: T } | { ok: false; error: string };

export function validarNuevoTicket(b: Record<string, unknown>): Resultado<{
  title: string; description: string; category: string; priority: PrioridadApi;
}> {
  const title = texto(b.title);
  const description = texto(b.description);
  const category = texto(b.category) || "General";
  const priority = texto(b.priority) || "MEDIA";
  if (!title || title.length > 120) return { ok: false, error: "El título es obligatorio (máx. 120 caracteres)." };
  if (description.length > 2000) return { ok: false, error: "La descripción supera 2000 caracteres." };
  if (category.length > 60) return { ok: false, error: "La categoría supera 60 caracteres." };
  if (!PRIORIDADES_API.includes(priority as PrioridadApi)) return { ok: false, error: "Prioridad no válida." };
  return { ok: true, datos: { title, description, category, priority: priority as PrioridadApi } };
}

export function validarPatchTicket(b: Record<string, unknown>): Resultado<{
  id: string; status?: EstadoApi; priority?: PrioridadApi; assigneeId?: string | null;
}> {
  const id = texto(b.id);
  if (!id) return { ok: false, error: "Falta el id de la incidencia." };
  const datos: { id: string; status?: EstadoApi; priority?: PrioridadApi; assigneeId?: string | null } = { id };
  if (b.status !== undefined) {
    if (!ESTADOS_API.includes(b.status as EstadoApi)) return { ok: false, error: "Estado no válido." };
    datos.status = b.status as EstadoApi;
  }
  if (b.priority !== undefined) {
    if (!PRIORIDADES_API.includes(b.priority as PrioridadApi)) return { ok: false, error: "Prioridad no válida." };
    datos.priority = b.priority as PrioridadApi;
  }
  if (b.assigneeId !== undefined) {
    if (b.assigneeId !== null && typeof b.assigneeId !== "string") return { ok: false, error: "Asignación no válida." };
    datos.assigneeId = b.assigneeId as string | null;
  }
  if (datos.status === undefined && datos.priority === undefined && datos.assigneeId === undefined)
    return { ok: false, error: "Nada que actualizar." };
  return { ok: true, datos };
}

export function validarComentario(b: Record<string, unknown>): Resultado<{ body: string }> {
  const body = texto(b.body);
  if (!body || body.length > 1000) return { ok: false, error: "El comentario es obligatorio (máx. 1000 caracteres)." };
  return { ok: true, datos: { body } };
}

export const ROLES_USUARIO_API = ["CLIENTE", "AGENTE", "COORDINADOR", "ADMIN"] as const;
export type RolUsuarioApi = (typeof ROLES_USUARIO_API)[number];

// Alta de usuario por el admin: usuario tipo nombre+apellidos
// (minúsculas y números, p. ej. adelmor7), rol y contraseña inicial.
export function validarNuevoUsuario(b: Record<string, unknown>): Resultado<{
  name: string; username: string; role: RolUsuarioApi; password: string;
}> {
  const name = texto(b.name);
  const username = texto(b.username).toLowerCase();
  const role = texto(b.role).toUpperCase();
  const password = typeof b.password === "string" ? b.password : "";
  if (!name || name.length > 80) return { ok: false, error: "El nombre es obligatorio (máx. 80 caracteres)." };
  if (!/^[a-z][a-z0-9]{2,19}$/.test(username))
    return { ok: false, error: "El usuario debe ser tipo nombre y apellidos: minúsculas y números, de 3 a 20 caracteres (ej.: adelmor7)." };
  if (!ROLES_USUARIO_API.includes(role as RolUsuarioApi)) return { ok: false, error: "Rol no válido." };
  if (password.length < 8 || password.length > 128)
    return { ok: false, error: "La contraseña inicial debe tener entre 8 y 128 caracteres." };
  return { ok: true, datos: { name, username, role: role as RolUsuarioApi, password } };
}

export interface NotificacionApi {
  id: string; type: string; text: string; ticketId: string | null;
  read: boolean; createdAt: string;
}
export const notificacionDesdeApi = (n: NotificacionApi): Notificacion => ({
  id: n.id, tipo: n.type, texto: n.text, ticketApiId: n.ticketId,
  leida: n.read, fecha: n.createdAt,
});
