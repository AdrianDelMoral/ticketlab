export type Rol = "cliente" | "tecnico" | "admin";
export interface User { id: string; nombre: string; email: string; rol: Rol; }
export interface Category { id: string; nombre: string; }
export interface Comment { id: string; ticketId: number; autor: string; texto: string; fecha: string; }
export type Estado = "Abierta" | "En curso" | "Resuelta";
export type Prioridad = "Baja" | "Media" | "Alta";
export interface Ticket { id: number; titulo: string; descripcion: string; cliente: string; categoria: string; prioridad: Prioridad; estado: Estado; tecnico: string; comentarios: Comment[]; }
export const usuariosDemo: User[] = [
  { id: "u1", nombre: "Adrián", email: "tecnico@ticketlab.demo", rol: "tecnico" },
  { id: "u2", nombre: "Laura", email: "cliente@ticketlab.demo", rol: "cliente" },
  { id: "u3", nombre: "Admin", email: "admin@ticketlab.demo", rol: "admin" },
];
export const categorias: Category[] = ["Acceso","Hardware","Aplicación","Cuenta","Red"].map((nombre,i)=>({id:String(i+1),nombre}));
