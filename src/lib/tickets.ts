export type Estado = "Abierta" | "En curso" | "Resuelta";
export type Prioridad = "Baja" | "Media" | "Alta";
export interface Ticket { id: number; titulo: string; cliente: string; categoria: string; prioridad: Prioridad; estado: Estado; tecnico: string; }
export const ticketsDemo: Ticket[] = [
  { id: 1042, titulo: "No puedo entrar en mi cuenta", cliente: "Laura G.", categoria: "Acceso", prioridad: "Alta", estado: "Abierta", tecnico: "Sin asignar" },
  { id: 1041, titulo: "La impresora de planta no responde", cliente: "Oficina Valencia", categoria: "Hardware", prioridad: "Media", estado: "En curso", tecnico: "Adrián" },
  { id: 1038, titulo: "Error al guardar un pedido", cliente: "Tienda online", categoria: "Aplicación", prioridad: "Alta", estado: "En curso", tecnico: "Adrián" },
  { id: 1035, titulo: "Cambiar el correo de facturación", cliente: "Marc P.", categoria: "Cuenta", prioridad: "Baja", estado: "Resuelta", tecnico: "Sara" },
];
