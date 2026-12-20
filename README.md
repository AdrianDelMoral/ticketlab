# TicketLab

Gestor de incidencias de soporte técnico hecho con Next.js, React,
TypeScript y Tailwind CSS v4.

Proyecto personal de Adrián del Moral para unir su experiencia de
soporte N1 con desarrollo Full Stack.

Demo: https://ticketlab-lac.vercel.app/

## Arrancar
npm install
npm run dev

## Tests
npm test

## Usuarios de demo
- Sara — agente: usuario sruiz / demo1234
- Marta — coordinadora: usuario mlopez / demo1234
- Laura — cliente: usuario lgarcia / demo1234
- Admin: Adrián, con GitHub o con su usuario adelmor7 y contraseña privada fijada desde la app (sin admin demo público).

## Cómo funciona
La interfaz está conectada a la API real (`/api/tickets`) y todo
persiste en PostgreSQL. Roles: cliente crea y comenta (borra solo las
suyas); agente crea, comenta y cambia estado/prioridad autoasignándose;
coordinador además reasigna a otra persona y borra cualquier incidencia;
admin todo, incluido fijar la contraseña privada de adelmor7. El rol
legacy TECNICO se trata como agente.
Los enums de la base de datos (ABIERTA/EN_CURSO/RESUELTA,
BAJA/MEDIA/ALTA) se mapean a etiquetas en español en
`src/lib/api-tickets.ts`, con validación compartida entre cliente y
servidor. Si la API no responde, la pantalla lo avisa y entra en modo
local de demostración, sin guardar en servidor.

Endpoints:
- `GET /api/tickets` — lista con creador, técnico, categoría y comentarios.
- `POST /api/tickets` — crear (sesión requerida).
- `PATCH /api/tickets` — estado/prioridad (agente, coordinador o admin); reasignar a otra persona solo coordinador o admin.
- `DELETE /api/tickets` — borrar (creador, coordinador o admin).
- `POST /api/tickets/[id]/comments` — comentar (sesión requerida).

Las respuestas nunca incluyen `passwordHash`.

## Base de datos
Prisma con PostgreSQL (Neon en Vercel). Configura `DATABASE_URL`,
ejecuta `npm run db:push` y `npm run db:seed`. El seed es idempotente:
crea usuarios demo, categorías y 4 incidencias de ejemplo con id fijo,
sin duplicarlas en cada despliegue.

## Autenticación
Auth.js con credenciales (roles en PostgreSQL) y GitHub para el admin.
Requiere `AUTH_SECRET`, `AUTH_GITHUB_ID` y `AUTH_GITHUB_SECRET` en
producción.

## Estado
UI conectada a API + PostgreSQL, dashboard, búsqueda, filtros,
comentarios, avisos visuales y tests de lógica y validación.
