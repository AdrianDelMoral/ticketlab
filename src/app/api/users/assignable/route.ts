import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { ROLES_ASIGNABLES_API, rolDesdeApi } from "@/lib/roles";
import { leerPaginacion, metaPaginacion } from "@/lib/paginacion";

// Personas a las que se puede asignar una incidencia: agentes,
// coordinadores y admin (TECNICO legacy cuenta como agente).
// Solo con sesión y sin exponer passwordHash ni emails.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!hasDatabase) return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const params = new URL(req.url).searchParams;
  const { page, pageSize } = leerPaginacion(params, 10);
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const where: Record<string, unknown> = { role: { in: [...ROLES_ASIGNABLES_API] } };
  if (q)
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { username: { contains: q, mode: "insensitive" } },
    ];
  const prisma = await getPrisma();
  const total = await prisma.user.count({ where });
  const pagination = metaPaginacion(page, pageSize, total);
  const users = await prisma.user.findMany({
    where,
    select: { id: true, name: true, username: true, role: true },
    orderBy: { name: "asc" },
    skip: (pagination.page - 1) * pageSize,
    take: pageSize,
  });
  return NextResponse.json({
    users: users.map((u: { id: string; name: string; username: string | null; role: string }) => ({
      id: u.id,
      nombre: u.name,
      usuario: u.username,
      rol: rolDesdeApi(u.role),
    })),
    pagination,
  });
}
