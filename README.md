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
legacy TECNICO se trata como agente. Coordinador y admin asignan cada
incidencia con el selector «Asignar a» (agentes, coordinadores y admin,
o sin asignar) y el dashboard filtra por asignado, combinable con
búsqueda y estado. Cada incidencia guarda su historial de actividad
(creación, cambios de estado/prioridad, asignación y comentarios, con
autor y fecha). SLA de 48 horas: una incidencia sin resolver creada
hace más de 48 h muestra el aviso «Fuera de SLA · revisar» y se puede
filtrar por fuera de SLA; no se prioriza automáticamente, solo avisa de
que hay que revisar qué ocurre. Coordinador y admin ven estadísticas
por agente (asignadas, resueltas y fuera de SLA). El admin tiene un
vista de detalle por incidencia
(`/incidencias/[id]`, con descripción, fechas, comentarios, historial
y acciones según rol; cliente solo ve las suyas) y notificaciones
dentro de la app: bloque en el dashboard con contador de no leídas,
lista reciente, marcar como leídas y enlace al detalle. Se avisa al
asignar una incidencia, al comentar en una ajena (creador y asignado),
al cambiar el estado (creador) y al crear una nueva (coordinadores y
admin), sin avisar a quien hizo la acción. El admin tiene un
plantillas de respuesta rápida para agente/coordinador/admin (fijas de
soporte en código, con el nombre del cliente, editables antes de
enviar y sin enviarse solas, más plantillas propias guardadas por
usuario en base de datos) junto al comentario en dashboard y detalle.
El histórico de cada incidencia se ve en el detalle como línea de
tiempo con filtro por tipo (creación, estado, prioridad, asignación,
comentarios y el evento de SLA a las 48 h), con acceso «Histórico»
desde la tarjeta del dashboard. El admin tiene un
panel para crear usuarios con usuario tipo nombre y apellidos y rol
agente/coordinador/cliente/admin, y ver la lista de usuarios.
Los enums de la base de datos (ABIERTA/EN_CURSO/RESUELTA,
BAJA/MEDIA/ALTA) se mapean a etiquetas en español en
`src/lib/api-tickets.ts`, con validación compartida entre cliente y
servidor. Si la API no responde, la pantalla lo avisa y entra en modo
local de demostración, sin guardar en servidor.

Endpoints:
- `GET /api/tickets` — lista con creador, técnico, categoría y comentarios.
- `POST /api/tickets` — crear (sesión requerida).
- `PATCH /api/tickets` — estado/prioridad (agente, coordinador o admin); reasignar solo coordinador o admin, a un usuario asignable o sin asignar; el agente solo se autoasigna al cambiar el estado.
- `GET /api/users/assignable` — agentes, coordinadores y admin asignables (sesión requerida, sin emails ni hashes).
- `DELETE /api/tickets` — borrar (creador, coordinador o admin).
- `POST /api/tickets/[id]/comments` — comentar (sesión requerida).
- `GET /api/tickets/[id]` — detalle de una incidencia (sesión requerida; cliente solo las suyas).
- `GET/PATCH /api/notifications` — notificaciones propias y marcar leídas (una o todas).
- `GET/POST/DELETE /api/templates` — plantillas propias de respuesta rápida (solo agente/coordinador/admin, solo las propias).
- `GET/POST /api/admin/users` — listar y crear usuarios con rol (solo admin; contraseña inicial con hash bcrypt).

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
UI conectada a API + PostgreSQL, dashboard, búsqueda, filtros por
estado/asignado/fuera de SLA, comentarios, historial de actividad,
asignación, vista de detalle con histórico en línea de tiempo,
notificaciones, plantillas de respuesta rápida, estadísticas por
agente, panel de admin de usuarios,
avisos visuales y tests de lógica y validación.
