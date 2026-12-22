export type Rol = "cliente" | "agente" | "coordinador" | "admin";
export interface User { id: string; nombre: string; email: string; usuario?: string; rol: Rol; }
export interface Category { id: string; nombre: string; }
export interface Comment { id: string; ticketId: number; autor: string; autorId?: string; texto: string; fecha: string; }
export interface Notificacion { id: string; tipo: string; texto: string; ticketApiId?: string | null; leida: boolean; fecha: string; }
export interface Activity { id: string; tipo: string; descripcion: string; autor: string; autorId?: string | null; fecha: string; }
export type Estado = "Abierta" | "En curso" | "Resuelta";
export type Prioridad = "Baja" | "Media" | "Alta";
export interface RegistroLlamada { id: string; direccion: string; tipificacion: string; resultado: string; cliente: string; resumen: string; proximaAccion?: string | null; duracionMin: number; rellamadaEn?: string | null; agente: string; agenteId: string; incidenciaId?: string | null; incidenciaNumero?: number | null; incidenciaTitulo?: string | null; fecha: string; }
export interface Envio { id: string; tipo: string; estado: string; seguimiento?: string | null; nota?: string | null; autor: string; autorId?: string; fecha: string; enviadoEn?: string | null; entregadoEn?: string | null; }
export interface Ticket { id: number; apiId?: string; creadorId?: string; titulo: string; descripcion: string; cliente: string; categoria: string; prioridad: Prioridad; estado: Estado; tecnico: string; asignadoId?: string | null; creadaEn?: string; resueltaEn?: string | null; reaperturas?: number; envios?: Envio[]; comentarios: Comment[]; actividades?: Activity[]; comentariosTotal?: number; actividadesTotal?: number; }
export const usuariosDemo: User[] = [
  { id: "u1", nombre: "Sara", email: "tecnico@ticketlab.demo", usuario: "sruiz", rol: "agente" },
  { id: "u3", nombre: "Marta", email: "coordinador@ticketlab.demo", usuario: "mlopez", rol: "coordinador" },
  { id: "u2", nombre: "Laura", email: "cliente@ticketlab.demo", usuario: "lgarcia", rol: "cliente" },
];
export const categorias: Category[] = ["Acceso","Hardware","Aplicación","Cuenta","Red","Software","Consulta","Activación","Configuración"].map((nombre,i)=>({id:String(i+1),nombre}));
