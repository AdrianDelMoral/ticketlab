import { auth } from "@/auth";
import { CoordinacionSkeleton, SesionRequeridaSkeleton } from "@/components/Cargando";

export default async function Loading() {
  const session = await auth().catch(() => null);
  if (!session?.user) return <SesionRequeridaSkeleton ancho="max-w-5xl" />;
  return (
    <main className="mx-auto max-w-5xl px-5 py-10">
      <CoordinacionSkeleton />
    </main>
  );
}
