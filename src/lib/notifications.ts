import type { Rol } from "./model";

// Lógica pura de notificaciones y acceso al detalle, testeable sin BD.
// Nunca se avisa a quien hizo la acción ni se duplica destinatario.
export function destinatarios(ids: (string | null | undefined)[], actorId: string): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id) && id !== actorId))];
}

export const textoAsignacion = (actor: string, numero: number, titulo: string) =>
  `${actor} te asignó la incidencia #${numero} «${titulo}»`;
export const textoComentario = (actor: string, numero: number, titulo: string) =>
  `${actor} comentó en la incidencia #${numero} «${titulo}»`;
export const textoEstado = (actor: string, numero: number, estado: string) =>
  `${actor} cambió el estado de tu incidencia #${numero} a ${estado}`;
export const textoNueva = (actor: string, numero: number, titulo: string) =>
  `${actor} creó la incidencia #${numero} «${titulo}»`;

// Detalle: cliente solo ve las suyas; agente/coordinador/admin, todas.
export const puedeVerTicket = (rol: Rol, creatorId: string, userId: string) =>
  rol !== "cliente" || creatorId === userId;

export const contarNoLeidas = (ns: { leida: boolean }[]) =>
  ns.filter((n) => !n.leida).length;

export const textoReapertura = (actor: string, numero: number, motivo: string) =>
  `${actor} reabrió la incidencia #${numero}: ${motivo}`;
export const textoEnvio = (actor: string, numero: number, equipo: string, estado: string) =>
  `${actor} actualizó el envío de ${equipo} de tu incidencia #${numero}: ${estado}`;
