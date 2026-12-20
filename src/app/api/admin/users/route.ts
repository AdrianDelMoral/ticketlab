import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";
import { validarNuevoUsuario } from "@/lib/api-tickets";
import { rolDesdeApi } from "@/lib/roles";
import { leerPaginacion, metaPaginacion } from "@/lib/paginacion";

// Panel de admin: listar usuarios y dar de alta nuevos con rol.
// Solo ADMIN. Nunca se devuelve passwordHash; la contraseña inicial
// se guarda solo como hash bcrypt.
async function soloAdmin() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  return session?.user && role === "ADMIN" ? session : null;
}

export async function GET(req: Request) {
  if (!(await soloAdmin()))
    return NextResponse.json({ error: "Solo el admin puede ver los usuarios." }, { status: 403 });
  if (!hasDatabase)
    return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const params = new URL(req.url).searchParams;
  const { page, pageSize } = leerPaginacion(params, 10);
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const rolPedido = (params.get("rol") ?? "").trim().toUpperCase();
  const where: Record<string, unknown> = {};
  if (["CLIENTE", "AGENTE", "TECNICO", "COORDINADOR", "ADMIN"].includes(rolPedido))
    where.role = rolPedido;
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
      id: u.id, nombre: u.name, usuario: u.username, rol: rolDesdeApi(u.role),
    })),
    pagination,
  });
}

export async function POST(req: Request) {
  if (!(await soloAdmin()))
    return NextResponse.json({ error: "Solo el admin puede crear usuarios." }, { status: 403 });
  if (!hasDatabase)
    return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  const v = validarNuevoUsuario(await req.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const prisma = await getPrisma();
  const email = `${v.datos.username}@ticketlab.local`;
  const existe = await prisma.user.findFirst({
    where: { OR: [{ username: v.datos.username }, { email }] },
    select: { id: true },
  });
  if (existe)
    return NextResponse.json({ error: "Ese usuario ya existe." }, { status: 409 });
  const user = await prisma.user.create({
    data: {
      name: v.datos.name,
      username: v.datos.username,
      email,
      role: v.datos.role,
      passwordHash: await bcrypt.hash(v.datos.password, 12),
    },
    select: { id: true, name: true, username: true, role: true },
  });
  return NextResponse.json(
    { id: user.id, nombre: user.name, usuario: user.username, rol: rolDesdeApi(user.role) },
    { status: 201 },
  );
}
