import { auth } from "@/auth";
import { LlamadasSkeleton, SesionRequeridaSkeleton } from "@/components/Cargando";

// Skeleton por plantilla y sesión: sin login, el aviso de sesión;
// con login, el de llamadas. Nunca el de otra plantilla logada.
export default async function Loading() {
  const session = await auth().catch(() => null);
  if (!session?.user) return <SesionRequeridaSkeleton ancho="max-w-5xl" />;
  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <LlamadasSkeleton />
    </main>
  );
}
