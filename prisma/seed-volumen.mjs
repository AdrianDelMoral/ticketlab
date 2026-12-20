// Datos de VOLUMEN para QA local de escalabilidad (muchos agentes,
// averías y llamadas demo). OPCIONAL y explícito: nunca se ejecuta en
// vercel-build ni en el seed normal, y se niega a correr sin
// confirmación o en producción.
//
// Uso SOLO en local, contra una base de datos de pruebas:
//   TICKETLAB_SEED_VOLUMEN=confirmo npm run seed:volumen
// Cantidades opcionales (con tope): VOLUMEN_AGENTES, VOLUMEN_AVERIAS,
// VOLUMEN_LLAMADAS. Los usuarios de volumen no tienen contraseña: no
// pueden iniciar sesión, solo pueblan listados y estadísticas.
// NO ejecutar contra producción (Neon/Vercel): contaminaría la demo.

if (process.env.TICKETLAB_SEED_VOLUMEN !== "confirmo") {
  console.error(
    "Seed de volumen cancelado: falta la confirmación. " +
      "Ejecuta TICKETLAB_SEED_VOLUMEN=confirmo npm run seed:volumen solo en local.",
  );
  process.exit(1);
}
if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  console.error("Seed de volumen cancelado: entorno de producción detectado.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Seed de volumen cancelado: falta DATABASE_URL (base local de pruebas).");
  process.exit(1);
}

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const conTope = (valor, defecto, max) => {
  const n = Number.parseInt(String(valor ?? ""), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : defecto;
};
const N_AGENTES = conTope(process.env.VOLUMEN_AGENTES, 60, 300);
const N_AVERIAS = conTope(process.env.VOLUMEN_AVERIAS, 600, 5000);
const N_LLAMADAS = conTope(process.env.VOLUMEN_LLAMADAS, 800, 5000);

const ahora = Date.now();
const haceHoras = (h) => new Date(ahora - h * 3600000);
const elige = (arr, i) => arr[i % arr.length];

try {
  const categorias = ["Acceso", "Hardware", "Aplicación", "Cuenta", "Red", "Fibra", "TV", "Móvil"];
  for (const name of categorias)
    await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
  const cats = await prisma.category.findMany({ select: { id: true, name: true } });
  const catId = (nombre) => cats.find((c) => c.name === nombre)?.id ?? cats[0].id;

  const agentes = Array.from({ length: N_AGENTES }, (_, i) => ({
    id: `vol-agente-${i + 1}`,
    name: `Agente Volumen ${String(i + 1).padStart(3, "0")}`,
    email: `vol-agente-${i + 1}@ticketlab.local`,
    username: `volagente${i + 1}`,
    role: i % 10 === 0 ? "COORDINADOR" : "AGENTE",
  }));
  const clientes = Array.from({ length: 40 }, (_, i) => ({
    id: `vol-cliente-${i + 1}`,
    name: `Cliente Volumen ${String(i + 1).padStart(3, "0")}`,
    email: `vol-cliente-${i + 1}@ticketlab.local`,
    username: `volcliente${i + 1}`,
    role: "CLIENTE",
  }));
  await prisma.user.createMany({ data: [...agentes, ...clientes], skipDuplicates: true });

  const titulos = [
    "Sin conexión en el domicilio", "Velocidad lenta por la tarde",
    "El decodificador no arranca", "SIM sin cobertura",
    "Router con luz roja", "Wi-Fi inestable en planta alta",
    "No puedo entrar en mi cuenta", "Mando que no responde",
  ];
  const estados = ["ABIERTA", "EN_CURSO", "EN_CURSO", "RESUELTA"];
  const prioridades = ["BAJA", "MEDIA", "MEDIA", "ALTA"];
  const averias = Array.from({ length: N_AVERIAS }, (_, i) => {
    const estado = elige(estados, i);
    const creada = haceHoras((i * 7) % 240);
    return {
      id: `vol-ticket-${i + 1}`,
      title: `${elige(titulos, i)} (${i + 1})`,
      description: "Avería demo de volumen para probar listados grandes.",
      status: estado,
      priority: elige(prioridades, i),
      creatorId: elige(clientes, i).id,
      assigneeId: i % 8 === 0 ? null : elige(agentes, i).id,
      categoryId: catId(elige(categorias, i)),
      resolvedAt: estado === "RESUELTA" ? new Date(creada.getTime() + 10 * 3600000) : null,
      reopenCount: i % 17 === 0 ? 1 : 0,
      createdAt: creada,
    };
  });
  await prisma.ticket.createMany({ data: averias, skipDuplicates: true });

  const actividades = averias.slice(0, Math.min(N_AVERIAS, 1000)).map((t, i) => ({
    id: `vol-activity-${i + 1}`,
    type: t.status === "RESUELTA" ? "ESTADO" : "ASIGNACION",
    description: t.status === "RESUELTA"
      ? "Agente de volumen cambió el estado a Resuelta"
      : "Coordinación asignó la incidencia (volumen)",
    authorId: elige(agentes, i).id,
    ticketId: t.id,
    createdAt: new Date(t.createdAt.getTime() + 3600000),
  }));
  await prisma.activity.createMany({ data: actividades, skipDuplicates: true });

  const tipificaciones = [
    "SIN_CONEXION", "VELOCIDAD_LENTA", "WIFI", "TV_DECODIFICADOR",
    "MOVIL_SIM", "ENVIO_EQUIPO", "ESTADO_INCIDENCIA", "CONSULTA_GENERAL",
  ];
  const resultados = [
    "RESUELTA_EN_LLAMADA", "INCIDENCIA_CREADA", "ESCALADA_N2",
    "RELLAMADA_PROGRAMADA", "CLIENTE_NO_CONTESTA", "DERIVADA_OTRO_EQUIPO",
  ];
  const llamadas = Array.from({ length: N_LLAMADAS }, (_, i) => {
    const resultado = elige(resultados, i);
    return {
      id: `vol-call-${i + 1}`,
      direction: i % 3 === 0 ? "SALIENTE" : "ENTRANTE",
      category: elige(tipificaciones, i),
      outcome: resultado,
      customer: `Cliente Volumen ${String((i % 40) + 1).padStart(3, "0")}`,
      summary: `Llamada demo de volumen ${i + 1}: tipificación y resultado de ejemplo.`,
      nextAction: resultado === "RELLAMADA_PROGRAMADA" ? "Rellamar al cliente" : null,
      durationMin: 2 + (i % 25),
      callbackAt: resultado === "RELLAMADA_PROGRAMADA"
        ? new Date(ahora + (1 + (i % 72)) * 3600000)
        : null,
      agentId: elige(agentes, i).id,
      ticketId: i % 2 === 0 && averias.length ? elige(averias, i).id : null,
      createdAt: haceHoras((i * 3) % 336),
    };
  });
  await prisma.callLog.createMany({ data: llamadas, skipDuplicates: true });

  console.log(
    `Volumen demo creado (solo si faltaba): ${N_AGENTES} agentes, ` +
      `${N_AVERIAS} averías, ${N_LLAMADAS} llamadas.`,
  );
} finally {
  await prisma.$disconnect();
}
