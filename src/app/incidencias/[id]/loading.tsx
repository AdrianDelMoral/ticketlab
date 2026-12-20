import { auth } from "@/auth";
import { DetalleSkeleton, SesionRequeridaSkeleton } from "@/components/Cargando";

export default async function Loading() {
  const session = await auth().catch(() => null);
  if (!session?.user) return <SesionRequeridaSkeleton ancho="max-w-3xl" />;
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <DetalleSkeleton />
    </main>
  );
}
