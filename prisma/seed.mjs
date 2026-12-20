import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const users = [
 ["u-tecnico","Adrián","tecnico@ticketlab.demo","TECNICO"],
 ["u-cliente","Laura","cliente@ticketlab.demo","CLIENTE"],
 ["u-admin","Admin","admin@ticketlab.demo","ADMIN"],
];
for (const [id,name,email,role] of users) await prisma.user.upsert({where:{email},update:{name,role},create:{id,name,email,role}});
for (const name of ["Red","Hardware","Software","Cuentas"]) await prisma.category.upsert({where:{name},update:{},create:{name}});
await prisma.$disconnect();
