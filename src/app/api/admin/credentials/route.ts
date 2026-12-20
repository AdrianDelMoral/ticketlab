import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { getPrisma, hasDatabase } from "@/lib/prisma";

// Solo un admin con sesión (GitHub o adelmor7) puede fijar la contraseña
// privada del usuario admin adelmor7. La contraseña nunca se guarda en
// claro ni aparece en el repo: solo su hash bcrypt en PostgreSQL.
export async function POST(req: Request) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || role !== "ADMIN") {
    return NextResponse.json({ error: "Solo el admin puede hacer esto." }, { status: 403 });
  }
  if (!hasDatabase) {
    return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const password = String(body.password ?? "");
  if (password.length < 10 || password.length > 128) {
    return NextResponse.json(
      { error: "La contraseña debe tener entre 10 y 128 caracteres." },
      { status: 400 },
    );
  }
  const prisma = await getPrisma();
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { username: "adelmor7" },
    update: { role: "ADMIN", passwordHash },
    create: {
      id: "u-admin",
      name: "Adrián",
      email: "admin@ticketlab.local",
      username: "adelmor7",
      role: "ADMIN",
      passwordHash,
    },
  });
  return NextResponse.json({ ok: true });
}
