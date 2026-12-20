import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const HASH_ADMIN_DEMO = "$2b$10$Vabur/TYv5Oqurzqacih3.E/yGhilpzUUe37t2CQgY4.fJSZyR0WC";
const HASH_DEMO = "$2b$10$NkaXPwGsYLF0yEpYl.eQq.81CbKM5XpyMME4v4h1A8m11sMH29GbK";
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
    await prisma.user.update({where:{id:existente.id},data:{...datos,...(esAdmin&&!existente.passwordHash?{passwordHash:HASH_ADMIN_DEMO}:{})}});
  } else {
    await prisma.user.create({data:{id,email,...datos,passwordHash:esAdmin?HASH_ADMIN_DEMO:HASH_DEMO}});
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
for (const [id,title,description,status,priority,categoria,creatorId,assigneeId] of demo)
  await prisma.ticket.upsert({
    where:{id},
    update:{title,description,status,priority,categoryId:categorias[categoria].id,creatorId,assigneeId},
    create:{id,title,description,status,priority,categoryId:categorias[categoria].id,creatorId,assigneeId},
  });
const comentarios = [
 ["seed-comment-1","seed-ticket-2","u-tecnico","Estoy revisando la cola de impresión y el cable de red de la impresora."],
 ["seed-comment-2","seed-ticket-4","u-tecnico","Correo de facturación actualizado. La próxima factura ya llegará al nuevo."],
];
for (const [id,ticketId,authorId,body] of comentarios)
  await prisma.comment.upsert({where:{id},update:{body},create:{id,ticketId,authorId,body}});
await prisma.$disconnect();
