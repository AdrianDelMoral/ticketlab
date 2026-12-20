import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const users = [
 ["u-tecnico","Adrián","tecnico@ticketlab.demo","TECNICO"],
 ["u-cliente","Laura","cliente@ticketlab.demo","CLIENTE"],
];
for (const [id,name,email,role] of users) await prisma.user.upsert({where:{email},update:{name,role,passwordHash:"$2b$10$NkaXPwGsYLF0yEpYl.eQq.81CbKM5XpyMME4v4h1A8m11sMH29GbK"},create:{id,name,email,role,passwordHash:"$2b$10$NkaXPwGsYLF0yEpYl.eQq.81CbKM5XpyMME4v4h1A8m11sMH29GbK"}});
for (const name of ["Red","Hardware","Software","Cuentas"]) await prisma.category.upsert({where:{name},update:{},create:{name}});
await prisma.$disconnect();
