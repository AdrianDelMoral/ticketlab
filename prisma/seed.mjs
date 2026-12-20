import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();
// Sin hashes ni contraseñas en el código: la demo usa DEMO_PASSWORD
// (por defecto la pública del README) y el admin solo se siembra con
// contraseña si ADMIN_PASSWORD viene por variable de entorno.
const HASH_DEMO = await bcrypt.hash(process.env.DEMO_PASSWORD ?? "demo1234", 10);
const HASH_ADMIN_DEMO = process.env.ADMIN_PASSWORD
  ? await bcrypt.hash(process.env.ADMIN_PASSWORD, 10)
  : null;
const users = [
 ["u-admin","Adrián","admin@ticketlab.local","ADMIN","adelmor7"],
 ["u-tecnico","Sara","tecnico@ticketlab.demo","AGENTE","sruiz"],
 ["u-coordinador","Marta","coordinador@ticketlab.demo","COORDINADOR","mlopez"],
 ["u-cliente","Laura","cliente@ticketlab.demo","CLIENTE","lgarcia"],
];
for (const [id,name,email,role,username] of users) {
  // El admin adelmor7 arranca con contraseña demo elegida por Adrián y
  // puede cambiarla desde la app; el seed no sobrescribe una ya fijada.
  const esAdmin = role === "ADMIN";
  const datos = {name,role,username,...(esAdmin?{}:{passwordHash:HASH_DEMO})};
  // Idempotente aunque ya exista una fila con otro id/email (p. ej. el
  // admin creado al entrar con GitHub): buscar por id, email o usuario.
  const existente = await prisma.user.findFirst({
    where:{OR:[{id},{email},{username}]},
  });
  if (existente) {
    await prisma.user.update({where:{id:existente.id},data:{...datos,...(esAdmin&&!existente.passwordHash&&HASH_ADMIN_DEMO?{passwordHash:HASH_ADMIN_DEMO}:{})}});
  } else {
    await prisma.user.create({data:{id,email,...datos,...(esAdmin?(HASH_ADMIN_DEMO?{passwordHash:HASH_ADMIN_DEMO}:{}):{passwordHash:HASH_DEMO})}});
  }
}
const categorias = {};
for (const name of ["Acceso","Hardware","Aplicación","Cuenta","Red","Software","Cuentas"])
  categorias[name] = await prisma.category.upsert({where:{name},update:{},create:{name}});

// Incidencias demo con id fijo: upsert idempotente, no se duplican en cada despliegue.
const demo = [
 ["seed-ticket-1","No puedo entrar en mi cuenta","Al iniciar sesión me dice que la contraseña no es válida aunque la restablecí ayer.","ABIERTA","ALTA","Acceso","u-cliente",null],
 ["seed-ticket-2","La impresora de planta no responde","La impresora de la planta baja no imprime desde esta mañana y la cola se queda bloqueada.","EN_CURSO","MEDIA","Hardware","u-cliente","u-tecnico"],
 ["seed-ticket-3","Error al guardar un pedido","Al confirmar un pedido la aplicación devuelve un error y no guarda los cambios.","EN_CURSO","ALTA","Aplicación","u-cliente","u-tecnico"],
 ["seed-ticket-4","Cambiar el correo de facturación","Necesito que las facturas lleguen al correo nuevo de administración.","RESUELTA","BAJA","Cuenta","u-cliente","u-tecnico"],
];
// La primera demo se siembra creada hace 72 h para enseñar el aviso
// «Fuera de SLA · revisar» (SLA de 48 h) sin priorizarla automáticamente.
const haceHoras = (h) => new Date(Date.now() - h * 60 * 60 * 1000);
const edadesDemo = { "seed-ticket-1": 72, "seed-ticket-2": 10, "seed-ticket-3": 30, "seed-ticket-4": 96 };
for (const [id,title,description,status,priority,categoria,creatorId,assigneeId] of demo)
  await prisma.ticket.upsert({
    where:{id},
    update:{title,description,status,priority,categoryId:categorias[categoria].id,creatorId,assigneeId,createdAt:haceHoras(edadesDemo[id] ?? 1),...(status==="RESUELTA"?{resolvedAt:haceHoras(90)}:{})},
    create:{id,title,description,status,priority,categoryId:categorias[categoria].id,creatorId,assigneeId,createdAt:haceHoras(edadesDemo[id] ?? 1),...(status==="RESUELTA"?{resolvedAt:haceHoras(90)}:{})},
  });
const comentarios = [
 ["seed-comment-1","seed-ticket-2","u-tecnico","Estoy revisando la cola de impresión y el cable de red de la impresora."],
 ["seed-comment-2","seed-ticket-4","u-tecnico","Correo de facturación actualizado. La próxima factura ya llegará al nuevo."],
];
for (const [id,ticketId,authorId,body] of comentarios)
  await prisma.comment.upsert({where:{id},update:{body},create:{id,ticketId,authorId,body}});
const actividades = [
 ["seed-activity-1","seed-ticket-1","u-cliente","CREADA","Laura creó la incidencia",72],
 ["seed-activity-2","seed-ticket-2","u-cliente","CREADA","Laura creó la incidencia",10],
 ["seed-activity-3","seed-ticket-2","u-coordinador","ASIGNACION","Marta asignó la incidencia a Sara",9],
 ["seed-activity-4","seed-ticket-2","u-tecnico","ESTADO","Sara cambió el estado a En curso",9],
 ["seed-activity-5","seed-ticket-2","u-tecnico","COMENTARIO","Sara comentó en la incidencia",8],
 ["seed-activity-6","seed-ticket-4","u-tecnico","ESTADO","Sara cambió el estado a Resuelta",90],
];
for (const [id,ticketId,authorId,type,description,horas] of actividades)
  await prisma.activity.upsert({
    where:{id},
    update:{type,description,authorId,ticketId,createdAt:haceHoras(horas)},
    create:{id,type,description,authorId,ticketId,createdAt:haceHoras(horas)},
  });
// Notificaciones demo idempotentes; update vacío para no resetear leídas.
const notificaciones = [
 ["seed-notif-1","u-tecnico","ASIGNACION","Marta te asignó la incidencia #2 «La impresora de planta no responde»","seed-ticket-2",9],
 ["seed-notif-2","u-coordinador","NUEVA","Laura creó la incidencia #1 «No puedo entrar en mi cuenta»","seed-ticket-1",72],
 ["seed-notif-3","u-cliente","COMENTARIO","Sara comentó en la incidencia #2 «La impresora de planta no responde»","seed-ticket-2",8],
];
for (const [id,userId,type,text,ticketId,horas] of notificaciones)
  await prisma.notification.upsert({
    where:{id}, update:{},
    create:{id,userId,type,text,ticketId,createdAt:haceHoras(horas)},
  });
// Envío demo idempotente: router enviado para la incidencia #2.
await prisma.shipment.upsert({
  where:{id:"seed-shipment-1"}, update:{},
  create:{id:"seed-shipment-1",type:"ROUTER",status:"ENVIADO",tracking:"DEMO-ROUTER-001",note:"Router de sustitución para la planta baja.",ticketId:"seed-ticket-2",authorId:"u-tecnico",shippedAt:haceHoras(5),createdAt:haceHoras(6)},
});
await prisma.activity.upsert({
  where:{id:"seed-activity-envio-1"},
  update:{type:"ENVIO",description:"Sara registró un envío de router (Enviado) · seguimiento DEMO-ROUTER-001",authorId:"u-tecnico",ticketId:"seed-ticket-2",createdAt:haceHoras(5)},
  create:{id:"seed-activity-envio-1",type:"ENVIO",description:"Sara registró un envío de router (Enviado) · seguimiento DEMO-ROUTER-001",authorId:"u-tecnico",ticketId:"seed-ticket-2",createdAt:haceHoras(5)},
});
await prisma.$disconnect();
