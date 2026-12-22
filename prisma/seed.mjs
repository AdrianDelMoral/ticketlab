import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { CLIENTES_HISTORICOS, generarHistoricasDemo } from "./historicas-demo.mjs";

const prisma = new PrismaClient();

// Persistencia e idempotencia:
// - Los datos viven en PostgreSQL (Neon en producción), no en memoria ni
//   en el navegador, así que sobreviven a reinicios y despliegues.
// - Este seed SOLO crea registros demo ausentes. Si un registro ya
//   existe, no lo actualiza: nunca pisa cambios hechos desde la app ni
//   contraseñas ya fijadas. La única excepción es rellenar passwordHash
//   cuando está vacío, para que una cuenta demo recién creada pueda
//   entrar; si ya tiene contraseña, se respeta tal cual.
// - Incluye unas 70 interacciones históricas (2024/2025/2026, mezcla
//   de averías y consultas de ayuda) para probar la carga progresiva
//   con volumen; se insertan por lotes solo si faltan.
// - Sin hashes ni contraseñas reales en el código: la demo usa
//   DEMO_PASSWORD (por defecto la pública del README) y el admin solo se
//   siembra con contraseña si ADMIN_PASSWORD viene por entorno.
const HASH_DEMO = await bcrypt.hash(process.env.DEMO_PASSWORD ?? "demo1234", 10);
const HASH_ADMIN = process.env.ADMIN_PASSWORD
  ? await bcrypt.hash(process.env.ADMIN_PASSWORD, 10)
  : null;

const haceHoras = (h) => new Date(Date.now() - h * 60 * 60 * 1000);

// Crea el registro solo si falta; si ya existe lo deja exactamente como
// está, aunque alguien lo haya modificado desde la aplicación.
async function crearSiFalta(delegado, datos) {
  const existe = await delegado.findUnique({
    where: { id: datos.id },
    select: { id: true },
  });
  if (!existe) await delegado.create({ data: datos });
}

// Usuarios demo. Se busca por id, email o usuario porque el admin puede
// haberse creado antes al entrar con GitHub con otro id. El mapa guarda
// el id real para enlazar los ejemplos sin tocar la fila existente.
const usuariosDemo = [
  ["u-admin", "Adrián", "admin@ticketlab.local", "ADMIN", "adelmor7"],
  ["u-tecnico", "Sara", "tecnico@ticketlab.demo", "AGENTE", "sruiz"],
  ["u-coordinador", "Marta", "coordinador@ticketlab.demo", "COORDINADOR", "mlopez"],
  ["u-cliente", "Laura", "cliente@ticketlab.demo", "CLIENTE", "lgarcia"],
];
const usuarioId = {};
for (const [id, name, email, role, username] of usuariosDemo) {
  const existente = await prisma.user.findFirst({
    where: { OR: [{ id }, { email }, { username }] },
  });
  if (existente) {
    usuarioId[id] = existente.id;
    const hash = role === "ADMIN" ? HASH_ADMIN : HASH_DEMO;
    if (!existente.passwordHash && hash) {
      await prisma.user.update({
        where: { id: existente.id },
        data: { passwordHash: hash },
      });
    }
  } else {
    const hash = role === "ADMIN" ? HASH_ADMIN : HASH_DEMO;
    const creado = await prisma.user.create({
      data: { id, name, email, role, username, ...(hash ? { passwordHash: hash } : {}) },
    });
    usuarioId[id] = creado.id;
  }
}

const categorias = {};
for (const name of ["Acceso", "Hardware", "Aplicación", "Cuenta", "Red", "Software", "Consulta", "Activación", "Configuración"]) {
  const existente = await prisma.category.findUnique({ where: { name } });
  categorias[name] = existente ?? (await prisma.category.create({ data: { name } }));
}

// Clientes ficticios de las interacciones históricas: sin contraseña
// (no pueden iniciar sesión), solo para que el listado tenga clientes
// variados. Laura (u-cliente) ya existe arriba.
for (const [id, nombre] of CLIENTES_HISTORICOS) {
  if (id === "u-cliente") continue;
  const existe = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  if (!existe) {
    await prisma.user.create({
      data: { id, name: nombre, username: id, email: `${id}@ticketlab.demo`, role: "CLIENTE" },
    });
  }
}
const idReal = (id) => usuarioId[id] ?? id;

// Diez incidencias de ejemplo con id fijo, una de cada tipo para poder
// probar la app sin crear datos a mano. Las fechas son relativas solo en
// la primera creación; después quedan persistidas y el seed no las mueve.
//  1 abierta alta fuera de SLA (>48 h) · 2 en curso con router enviado
//  3 en curso alta con más de 24 h · 4 resuelta correctamente
//  5 abierta reciente (<24 h) sin asignar · 6 resuelta lista para reabrir
//  7 ya reabierta una vez con motivo · 8 mando en reparto
//  9 decodificador preparando · 10 SIM entregada y resuelta
const incidenciasDemo = [
  {
    id: "seed-ticket-1",
    title: "No puedo entrar en mi cuenta",
    description: "Al iniciar sesión me dice que la contraseña no es válida aunque la restablecí ayer.",
    status: "ABIERTA", priority: "ALTA", categoria: "Acceso",
    creatorId: "u-cliente", assigneeId: null, edadHoras: 72,
  },
  {
    id: "seed-ticket-2",
    title: "La impresora de planta no responde",
    description: "La impresora de la planta baja no imprime desde esta mañana y la cola se queda bloqueada.",
    status: "EN_CURSO", priority: "MEDIA", categoria: "Hardware",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 10,
  },
  {
    id: "seed-ticket-3",
    title: "Error al guardar un pedido",
    description: "Al confirmar un pedido la aplicación devuelve un error y no guarda los cambios.",
    status: "EN_CURSO", priority: "ALTA", categoria: "Aplicación",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 30,
  },
  {
    id: "seed-ticket-4",
    title: "Cambiar el correo de facturación",
    description: "Necesito que las facturas lleguen al correo nuevo de administración.",
    status: "RESUELTA", priority: "BAJA", categoria: "Cuenta",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 96,
    resueltaHaceHoras: 90,
  },
  {
    id: "seed-ticket-5",
    title: "Sin conexión en el despacho",
    description: "El router tiene la luz roja y ningún equipo del despacho consigue conectarse.",
    status: "ABIERTA", priority: "ALTA", categoria: "Red",
    creatorId: "u-cliente", assigneeId: null, edadHoras: 2,
  },
  {
    id: "seed-ticket-6",
    title: "La aplicación se cierra al abrir documentos",
    description: "Ejemplo para probar la reapertura: se marcó resuelta tras actualizarla, pero al abrir documentos vuelve a cerrarse.",
    status: "RESUELTA", priority: "MEDIA", categoria: "Software",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 30,
    resueltaHaceHoras: 26,
  },
  {
    id: "seed-ticket-7",
    title: "El correo deja de sincronizar",
    description: "Se resolvió una vez, pero el correo ha vuelto a dejar de sincronizar en el móvil y en el ordenador.",
    status: "EN_CURSO", priority: "ALTA", categoria: "Aplicación",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 40,
    reaperturas: 1, actualizadaHaceHoras: 4,
  },
  {
    id: "seed-ticket-8",
    title: "El mando del televisor no responde",
    description: "He cambiado las pilas y el mando sigue sin responder; necesito uno de sustitución.",
    status: "EN_CURSO", priority: "MEDIA", categoria: "Hardware",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 18,
  },
  {
    id: "seed-ticket-9",
    title: "Decodificador nuevo para la sala de reuniones",
    description: "Hace falta un decodificador para la pantalla de la sala de reuniones.",
    status: "EN_CURSO", priority: "BAJA", categoria: "Hardware",
    creatorId: "u-cliente", assigneeId: "u-coordinador", edadHoras: 8,
  },
  {
    id: "seed-ticket-10",
    title: "SIM nueva sin activar",
    description: "La SIM nueva no coge cobertura y necesito otra activada para el móvil de trabajo.",
    status: "RESUELTA", priority: "MEDIA", categoria: "Cuenta",
    creatorId: "u-cliente", assigneeId: "u-tecnico", edadHoras: 54,
    resueltaHaceHoras: 50,
  },
];

for (const demo of incidenciasDemo) {
  const creada = haceHoras(demo.edadHoras);
  await crearSiFalta(prisma.ticket, {
    id: demo.id,
    title: demo.title,
    description: demo.description,
    status: demo.status,
    priority: demo.priority,
    categoryId: categorias[demo.categoria].id,
    creatorId: usuarioId[demo.creatorId],
    assigneeId: demo.assigneeId ? usuarioId[demo.assigneeId] : null,
    reopenCount: demo.reaperturas ?? 0,
    createdAt: creada,
    updatedAt: haceHoras(
      demo.actualizadaHaceHoras ?? demo.resueltaHaceHoras ?? demo.edadHoras,
    ),
    ...(demo.resueltaHaceHoras
      ? { resolvedAt: haceHoras(demo.resueltaHaceHoras) }
      : {}),
  });
}

const comentariosDemo = [
  ["seed-comment-1", "seed-ticket-2", "u-tecnico", "Estoy revisando la cola de impresión y el cable de red de la impresora.", 8],
  ["seed-comment-2", "seed-ticket-4", "u-tecnico", "Correo de facturación actualizado. La próxima factura ya llegará al nuevo.", 91],
  ["seed-comment-3", "seed-ticket-3", "u-tecnico", "Estoy reproduciendo el error al guardar para localizar en qué paso falla.", 28],
  ["seed-comment-4", "seed-ticket-6", "u-tecnico", "He actualizado la aplicación y ya abre documentos sin cerrarse.", 27],
  ["seed-comment-5", "seed-ticket-7", "u-cliente", "Sigue fallando: ha vuelto a dejar de sincronizar esta mañana.", 5],
  ["seed-comment-6", "seed-ticket-7", "u-tecnico", "Reabierta y revisando la sincronización otra vez, gracias por avisar.", 4],
  ["seed-comment-7", "seed-ticket-8", "u-tecnico", "Te envío un mando de sustitución y te aviso cuando salga a reparto.", 11],
  ["seed-comment-8", "seed-ticket-10", "u-tecnico", "SIM de sustitución enviada; al recibirla debería activarse sola.", 51],
];
for (const [id, ticketId, authorId, body, horas] of comentariosDemo) {
  await crearSiFalta(prisma.comment, {
    id, ticketId, authorId: usuarioId[authorId], body, createdAt: haceHoras(horas),
  });
}

// Histórico coherente con cada ejemplo, incluido el motivo de la
// reapertura y los envíos. El evento de fuera de SLA lo deriva la app
// a las 48 h, así que no se siembra duplicado.
const actividadesDemo = [
  ["seed-activity-1", "seed-ticket-1", "u-cliente", "CREADA", "Laura creó la incidencia", 72],
  ["seed-activity-2", "seed-ticket-2", "u-cliente", "CREADA", "Laura creó la incidencia", 10],
  ["seed-activity-3", "seed-ticket-2", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 9],
  ["seed-activity-4", "seed-ticket-2", "u-tecnico", "ESTADO", "Sara cambió el estado a En curso", 9],
  ["seed-activity-5", "seed-ticket-2", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 8],
  ["seed-activity-6", "seed-ticket-4", "u-tecnico", "ESTADO", "Sara cambió el estado a Resuelta", 90],
  ["seed-activity-7", "seed-ticket-3", "u-cliente", "CREADA", "Laura creó la incidencia", 30],
  ["seed-activity-8", "seed-ticket-3", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 29],
  ["seed-activity-9", "seed-ticket-3", "u-tecnico", "ESTADO", "Sara cambió el estado a En curso", 29],
  ["seed-activity-10", "seed-ticket-3", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 28],
  ["seed-activity-11", "seed-ticket-4", "u-cliente", "CREADA", "Laura creó la incidencia", 96],
  ["seed-activity-12", "seed-ticket-4", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 95],
  ["seed-activity-13", "seed-ticket-4", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 91],
  ["seed-activity-14", "seed-ticket-5", "u-cliente", "CREADA", "Laura creó la incidencia", 2],
  ["seed-activity-15", "seed-ticket-6", "u-cliente", "CREADA", "Laura creó la incidencia", 30],
  ["seed-activity-16", "seed-ticket-6", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 29],
  ["seed-activity-17", "seed-ticket-6", "u-tecnico", "ESTADO", "Sara cambió el estado a En curso", 29],
  ["seed-activity-18", "seed-ticket-6", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 27],
  ["seed-activity-19", "seed-ticket-6", "u-tecnico", "ESTADO", "Sara cambió el estado a Resuelta", 26],
  ["seed-activity-20", "seed-ticket-7", "u-cliente", "CREADA", "Laura creó la incidencia", 40],
  ["seed-activity-21", "seed-ticket-7", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 39],
  ["seed-activity-22", "seed-ticket-7", "u-tecnico", "ESTADO", "Sara cambió el estado a En curso", 39],
  ["seed-activity-23", "seed-ticket-7", "u-tecnico", "ESTADO", "Sara cambió el estado a Resuelta", 34],
  ["seed-activity-24", "seed-ticket-7", "u-cliente", "REAPERTURA", "Laura reabrió la incidencia: Sigue fallando. El correo ha vuelto a dejar de sincronizar.", 5],
  ["seed-activity-25", "seed-ticket-7", "u-cliente", "COMENTARIO", "Laura comentó en la incidencia", 5],
  ["seed-activity-26", "seed-ticket-7", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 4],
  ["seed-activity-27", "seed-ticket-8", "u-cliente", "CREADA", "Laura creó la incidencia", 18],
  ["seed-activity-28", "seed-ticket-8", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 17],
  ["seed-activity-29", "seed-ticket-8", "u-tecnico", "ESTADO", "Sara cambió el estado a En curso", 17],
  ["seed-activity-30", "seed-ticket-8", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 11],
  ["seed-activity-31", "seed-ticket-9", "u-cliente", "CREADA", "Laura creó la incidencia", 8],
  ["seed-activity-32", "seed-ticket-9", "u-coordinador", "ASIGNACION", "Marta se asignó la incidencia", 7],
  ["seed-activity-33", "seed-ticket-9", "u-coordinador", "ESTADO", "Marta cambió el estado a En curso", 7],
  ["seed-activity-34", "seed-ticket-10", "u-cliente", "CREADA", "Laura creó la incidencia", 54],
  ["seed-activity-35", "seed-ticket-10", "u-coordinador", "ASIGNACION", "Marta asignó la incidencia a Sara", 53],
  ["seed-activity-36", "seed-ticket-10", "u-tecnico", "COMENTARIO", "Sara comentó en la incidencia", 51],
  ["seed-activity-37", "seed-ticket-10", "u-tecnico", "ESTADO", "Sara cambió el estado a Resuelta", 50],
];
for (const [id, ticketId, authorId, type, description, horas] of actividadesDemo) {
  await crearSiFalta(prisma.activity, {
    id, ticketId, authorId: usuarioId[authorId], type, description,
    createdAt: haceHoras(horas),
  });
}

// Envíos de ejemplo: router enviado, mando en reparto, decodificador
// preparando y SIM entregada.
const enviosDemo = [
  {
    id: "seed-shipment-1", type: "ROUTER", status: "ENVIADO",
    tracking: "DEMO-ROUTER-001", note: "Router de sustitución para la planta baja.",
    ticketId: "seed-ticket-2", authorId: "u-tecnico",
    creadoHaceHoras: 6, enviadoHaceHoras: 5,
    actividad: "Sara registró un envío de router (Enviado) · seguimiento DEMO-ROUTER-001",
    actividadId: "seed-activity-envio-1",
  },
  {
    id: "seed-shipment-2", type: "MANDO", status: "EN_REPARTO",
    tracking: "DEMO-MANDO-002", note: "Mando de sustitución para el televisor.",
    ticketId: "seed-ticket-8", authorId: "u-tecnico",
    creadoHaceHoras: 12, enviadoHaceHoras: 10,
    actividad: "Sara registró un envío de mando (En reparto) · seguimiento DEMO-MANDO-002",
  },
  {
    id: "seed-shipment-3", type: "DECODIFICADOR", status: "PREPARANDO",
    tracking: null, note: "Decodificador para la sala de reuniones, pendiente de preparar.",
    ticketId: "seed-ticket-9", authorId: "u-coordinador",
    creadoHaceHoras: 3,
    actividad: "Marta registró un envío de decodificador (Preparando)",
  },
  {
    id: "seed-shipment-4", type: "SIM", status: "ENTREGADO",
    tracking: "DEMO-SIM-003", note: "SIM de sustitución activada al entregarla.",
    ticketId: "seed-ticket-10", authorId: "u-tecnico",
    creadoHaceHoras: 53, enviadoHaceHoras: 52, entregadoHaceHoras: 50,
    actividad: "Sara registró un envío de SIM (Entregado) · seguimiento DEMO-SIM-003",
  },
];
for (const envio of enviosDemo) {
  await crearSiFalta(prisma.shipment, {
    id: envio.id,
    type: envio.type,
    status: envio.status,
    tracking: envio.tracking,
    note: envio.note,
    ticketId: envio.ticketId,
    authorId: usuarioId[envio.authorId],
    createdAt: haceHoras(envio.creadoHaceHoras),
    updatedAt: haceHoras(envio.entregadoHaceHoras ?? envio.enviadoHaceHoras ?? envio.creadoHaceHoras),
    ...(envio.enviadoHaceHoras ? { shippedAt: haceHoras(envio.enviadoHaceHoras) } : {}),
    ...(envio.entregadoHaceHoras ? { deliveredAt: haceHoras(envio.entregadoHaceHoras) } : {}),
  });
  await crearSiFalta(prisma.activity, {
    id: envio.actividadId ?? `seed-activity-${envio.id}`,
    ticketId: envio.ticketId,
    authorId: usuarioId[envio.authorId],
    type: "ENVIO",
    description: envio.actividad,
    createdAt: haceHoras(envio.entregadoHaceHoras ?? envio.enviadoHaceHoras ?? envio.creadoHaceHoras),
  });
}
// Notificaciones demo coherentes con los ejemplos. Como el resto, solo
// se crean si faltan: no se resetea si alguien ya las marcó leídas.
const notificacionesDemo = [
  ["seed-notif-1", "u-tecnico", "ASIGNACION", "Marta te asignó la incidencia «La impresora de planta no responde»", "seed-ticket-2", 9],
  ["seed-notif-2", "u-coordinador", "NUEVA", "Laura creó la incidencia «No puedo entrar en mi cuenta»", "seed-ticket-1", 72],
  ["seed-notif-3", "u-cliente", "COMENTARIO", "Sara comentó en la incidencia «La impresora de planta no responde»", "seed-ticket-2", 8],
  ["seed-notif-4", "u-coordinador", "NUEVA", "Laura creó la incidencia «Sin conexión en el despacho»", "seed-ticket-5", 2],
  ["seed-notif-5", "u-admin", "NUEVA", "Laura creó la incidencia «Sin conexión en el despacho»", "seed-ticket-5", 2],
  ["seed-notif-6", "u-cliente", "ESTADO", "Sara resolvió la incidencia «La aplicación se cierra al abrir documentos»", "seed-ticket-6", 26],
  ["seed-notif-7", "u-tecnico", "REAPERTURA", "Laura reabrió la incidencia «El correo deja de sincronizar»: sigue fallando", "seed-ticket-7", 5],
  ["seed-notif-8", "u-coordinador", "REAPERTURA", "Laura reabrió la incidencia «El correo deja de sincronizar»: sigue fallando", "seed-ticket-7", 5],
  ["seed-notif-9", "u-cliente", "ENVIO", "Tu mando va en reparto · seguimiento DEMO-MANDO-002", "seed-ticket-8", 10],
  ["seed-notif-10", "u-cliente", "ENVIO", "Tu SIM ha sido entregada · seguimiento DEMO-SIM-003", "seed-ticket-10", 50],
];
for (const [id, userId, type, text, ticketId, horas] of notificacionesDemo) {
  await crearSiFalta(prisma.notification, {
    id, userId: usuarioId[userId], type, text, ticketId,
    createdAt: haceHoras(horas),
  });
}


// Seis registros de llamada de ejemplo con tipificación y resultado
// variados: resuelta en llamada, incidencia creada (vinculada a la
// incidencia sin conexión), rellamada futura, escalada a N2, cliente
// no contesta (vinculada al envío del mando) y derivada a otro equipo.
// Solo se crean si faltan; las fechas son relativas a la primera
// siembra y la rellamada queda en el futuro en ese momento.
const dentroDeHoras = (h) => new Date(Date.now() + h * 60 * 60 * 1000);
const llamadasDemo = [
  {
    id: "seed-call-1", direction: "ENTRANTE", category: "WIFI",
    outcome: "RESUELTA_EN_LLAMADA", customer: "Cliente demo A",
    summary: "El Wi-Fi se cortaba en la habitación del fondo; se cambió el canal del router y la cobertura quedó estable durante la llamada.",
    nextAction: "Ninguna; si vuelve a cortarse, revisar la ubicación del router.",
    durationMin: 9, agentId: "u-tecnico", ticketId: null, haceHoras: 5,
  },
  {
    id: "seed-call-2", direction: "ENTRANTE", category: "SIN_CONEXION",
    outcome: "INCIDENCIA_CREADA", customer: "Laura G. (demo)",
    summary: "Sin conexión en el despacho con la luz roja en el router; se comprobó el cableado y se creó la incidencia para revisión.",
    nextAction: "Asignar la incidencia y revisar la línea del despacho.",
    durationMin: 12, agentId: "u-tecnico", ticketId: "seed-ticket-5", haceHoras: 2,
    actividad: "Sara registró una llamada (Sin conexión) · Incidencia creada",
  },
  {
    id: "seed-call-3", direction: "SALIENTE", category: "ESTADO_INCIDENCIA",
    outcome: "RELLAMADA_PROGRAMADA", customer: "Cliente demo B",
    summary: "Se llamó para contar el estado de la impresora; el cliente pidió que le llamemos mañana para confirmar que imprime.",
    nextAction: "Llamar para confirmar que la impresora ya imprime.",
    durationMin: 6, agentId: "u-coordinador", ticketId: "seed-ticket-2", haceHoras: 1,
    rellamadaDentroDeHoras: 26,
    actividad: "Marta registró una llamada (Estado de incidencia) · Rellamada programada",
  },
  {
    id: "seed-call-4", direction: "ENTRANTE", category: "TV_DECODIFICADOR",
    outcome: "ESCALADA_N2", customer: "Cliente demo C",
    summary: "El decodificador se reinicia solo cada pocos minutos; se probó otro enchufe y restablecer de fábrica sin resultado.",
    nextAction: "N2 revisa la señal y el equipo; avisar al cliente con la resolución.",
    durationMin: 18, agentId: "u-tecnico", ticketId: null, haceHoras: 26,
  },
  {
    id: "seed-call-5", direction: "SALIENTE", category: "ENVIO_EQUIPO",
    outcome: "CLIENTE_NO_CONTESTA", customer: "Cliente demo D",
    summary: "Llamada para avisar de que el mando de sustitución va en reparto; no contestó tras dos tonos largos.",
    nextAction: "Reintentar la llamada en horario de tarde.",
    durationMin: 2, agentId: "u-coordinador", ticketId: "seed-ticket-8", haceHoras: 4,
    actividad: "Marta registró una llamada (Envío de equipo) · Cliente no contesta",
  },
  {
    id: "seed-call-6", direction: "ENTRANTE", category: "MOVIL_SIM",
    outcome: "DERIVADA_OTRO_EQUIPO", customer: "Cliente demo E",
    summary: "La SIM nueva no se activa; se comprobó el PIN y se derivó al equipo de móvil para revisar la activación.",
    nextAction: "El equipo de móvil confirma la activación de la SIM.",
    durationMin: 7, agentId: "u-tecnico", ticketId: null, haceHoras: 49,
  },
];
for (const llamada of llamadasDemo) {
  await crearSiFalta(prisma.callLog, {
    id: llamada.id,
    direction: llamada.direction,
    category: llamada.category,
    outcome: llamada.outcome,
    customer: llamada.customer,
    summary: llamada.summary,
    nextAction: llamada.nextAction,
    durationMin: llamada.durationMin,
    agentId: usuarioId[llamada.agentId],
    ticketId: llamada.ticketId,
    ...(llamada.rellamadaDentroDeHoras
      ? { callbackAt: dentroDeHoras(llamada.rellamadaDentroDeHoras) }
      : {}),
    createdAt: haceHoras(llamada.haceHoras),
    updatedAt: haceHoras(llamada.haceHoras),
  });
  if (llamada.ticketId && llamada.actividad) {
    await crearSiFalta(prisma.activity, {
      id: `seed-activity-${llamada.id}`,
      ticketId: llamada.ticketId,
      authorId: usuarioId[llamada.agentId],
      type: "LLAMADA",
      description: llamada.actividad,
      createdAt: haceHoras(llamada.haceHoras),
    });
  }
}

// Interacciones históricas demo (unas 70): comprobación en bloque de
// ids existentes e inserción por lotes solo de las ausentes, para que
// los despliegues siguientes ni dupliquen ni tarden.
const historicas = generarHistoricasDemo();
const idsHistoricas = historicas.tickets.map((t) => t.id);
const existentesHistoricas = new Set(
  (await prisma.ticket.findMany({
    where: { id: { in: idsHistoricas } },
    select: { id: true },
  })).map((t) => t.id),
);
const nuevasHistoricas = historicas.tickets.filter((t) => !existentesHistoricas.has(t.id));
if (nuevasHistoricas.length) {
  const idsNuevas = new Set(nuevasHistoricas.map((t) => t.id));
  const soloNuevas = (lista) => lista.filter((x) => idsNuevas.has(x.ticketId));
  await prisma.ticket.createMany({
    data: nuevasHistoricas.map((t) => ({
      id: t.id, title: t.title, description: t.description,
      status: t.status, priority: t.priority,
      categoryId: categorias[t.categoria].id,
      creatorId: idReal(t.creatorId),
      assigneeId: t.assigneeId ? idReal(t.assigneeId) : null,
      reopenCount: t.reopenCount,
      createdAt: new Date(t.createdAt), updatedAt: new Date(t.updatedAt),
      resolvedAt: t.resolvedAt ? new Date(t.resolvedAt) : null,
    })),
    skipDuplicates: true,
  });
  await prisma.comment.createMany({
    data: soloNuevas(historicas.comentarios).map((c) => ({
      id: c.id, ticketId: c.ticketId, authorId: idReal(c.authorId),
      body: c.body, createdAt: new Date(c.createdAt),
    })),
    skipDuplicates: true,
  });
  await prisma.activity.createMany({
    data: soloNuevas(historicas.actividades).map((a) => ({
      id: a.id, ticketId: a.ticketId, authorId: idReal(a.authorId),
      type: a.type, description: a.description, createdAt: new Date(a.createdAt),
    })),
    skipDuplicates: true,
  });
  await prisma.shipment.createMany({
    data: soloNuevas(historicas.envios).map((e) => ({
      id: e.id, type: e.type, status: e.status, tracking: e.tracking,
      note: e.note, ticketId: e.ticketId, authorId: idReal(e.authorId),
      createdAt: new Date(e.createdAt), updatedAt: new Date(e.updatedAt),
      shippedAt: e.shippedAt ? new Date(e.shippedAt) : null,
      deliveredAt: e.deliveredAt ? new Date(e.deliveredAt) : null,
    })),
    skipDuplicates: true,
  });
  await prisma.callLog.createMany({
    data: soloNuevas(historicas.llamadas).map((l) => ({
      id: l.id, direction: l.direction, category: l.category,
      outcome: l.outcome, customer: l.customer, summary: l.summary,
      nextAction: l.nextAction, durationMin: l.durationMin,
      agentId: idReal(l.agentId), ticketId: l.ticketId,
      createdAt: new Date(l.createdAt), updatedAt: new Date(l.updatedAt),
    })),
    skipDuplicates: true,
  });
  console.log(`Interacciones históricas demo creadas: ${nuevasHistoricas.length} (ya existían ${existentesHistoricas.size}).`);
} else {
  console.log(`Interacciones históricas demo ya presentes: ${existentesHistoricas.size}, sin duplicar.`);
}

await prisma.$disconnect();
