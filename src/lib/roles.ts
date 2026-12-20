import type { Rol } from "./model";

// Roles de TicketLab: cliente abre incidencias; agente las trabaja;
// coordinador además reasigna y borra; admin todo. El rol legacy
// TECNICO se trata como agente para no romper datos/sesiones viejas.
export function rolDesdeApi(role: string | undefined | null): Rol {
  switch (String(role ?? "").toUpperCase()) {
    case "ADMIN": return "admin";
    case "COORDINADOR": return "coordinador";
    case "AGENTE":
    case "TECNICO": return "agente";
    default: return "cliente";
  }
}

export const ROLES_ASIGNABLES_API = ["AGENTE", "TECNICO", "COORDINADOR", "ADMIN"] as const;
export const esRolAsignableApi = (role: string | undefined | null) =>
  (ROLES_ASIGNABLES_API as readonly string[]).includes(String(role ?? "").toUpperCase());
export const puedeCambiarEstado = (rol: Rol) => rol !== "cliente";
export const puedeReasignar = (rol: Rol) => rol === "coordinador" || rol === "admin";
export const puedeBorrar = (rol: Rol, esCreador: boolean) =>
  rol === "coordinador" || rol === "admin" || esCreador;

// Panel de coordinación: solo coordinador y admin ven cómo van los
// agentes (ni agente ni cliente, tampoco por API).
export const puedeVerCoordinacion = (rol: Rol) => rol === "coordinador" || rol === "admin";
export const puedeVerCoordinacionApi = (role: string | undefined | null) =>
  puedeVerCoordinacion(rolDesdeApi(role));

// Registro de llamadas: solo equipo de soporte (agente, coordinador,
// admin). El cliente no lo ve ni por API (403).
export const puedeVerLlamadas = (rol: Rol) => rol !== "cliente";
export const puedeVerLlamadasApi = (role: string | undefined | null) =>
  puedeVerLlamadas(rolDesdeApi(role));
