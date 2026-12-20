import "./globals.css";
export const metadata = { title: "TicketLab | Gestor de incidencias", description: "Gestor de incidencias de soporte técnico hecho con Next.js y React." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><body>{children}</body></html>;
}
