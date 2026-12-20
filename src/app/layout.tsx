import "./globals.css";
import { auth } from "@/auth";
import Providers from "./providers";
export const metadata = { title: "TicketLab | Gestor de incidencias", description: "Gestor de incidencias de soporte técnico hecho con Next.js y React." };
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Sesión inicial desde el servidor: al recargar, cada plantilla sabe ya
  // si hay login y no enseña el skeleton del dashboard a quien no está logado.
  const session = await auth().catch(() => null);
  return <html lang="es"><body><Providers session={session}>{children}</Providers></body></html>;
}
