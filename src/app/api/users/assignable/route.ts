import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { ROLES_ASIGNABLES_API, rolDesdeApi } from "@/lib/roles";

// Personas a las que se puede asignar una incidencia: agentes,
// coordinadores y admin (TECNICO legacy cuenta como agente).
// Solo con sesión y sin exponer passwordHash ni emails.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const prisma = await getPrisma();
  const users = await prisma.user.findMany({
    where: { role: { in: [...ROLES_ASIGNABLES_API] } },
    select: { id: true, name: true, username: true, role: true },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({
    users: users.map((u: { id: string; name: string; username: string | null; role: string }) => ({
      id: u.id,
      nombre: u.name,
      usuario: u.username,
      rol: rolDesdeApi(u.role),
    })),
  });
}
