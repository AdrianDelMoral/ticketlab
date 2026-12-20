import { auth } from "@/auth";
import { AccesoSkeleton, DashboardSkeleton } from "@/components/Cargando";

// Skeleton por plantilla y sesión: sin login, el de la pantalla de acceso;
// con login, el del dashboard. Nunca el logado a quien no está logado.
export default async function Loading() {
  const session = await auth().catch(() => null);
  if (!session?.user) return <AccesoSkeleton />;
  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <DashboardSkeleton />
    </main>
  );
}
