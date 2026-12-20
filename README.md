# TicketLab

Gestor de incidencias de soporte técnico hecho con Next.js, React,
TypeScript y Tailwind CSS v4.

Proyecto personal de Adrián del Moral para unir su experiencia de
soporte N1 con desarrollo Full Stack.

## Arrancar
npm install
npm run dev

## Tests
npm test

## Usuarios de demo
Sin contraseñas reales; se entra eligiendo rol:
- Adrián — técnico
- Laura — cliente
- Admin — admin

## Datos de demo
Incidencias de ejemplo precargadas. Los cambios se guardan en el
navegador hasta conectar la base de datos.

## Estado
Fase 2: filtros, búsqueda, dashboard, comentarios y avisos visuales
de cambio de estado, con tests de la lógica de incidencias.
Siguiente: base de datos real y despliegue en Vercel.

## Base de datos

TicketLab usa Prisma con PostgreSQL. Configura `DATABASE_URL`, ejecuta `npm run db:push` y `npm run db:seed`. La API vive en `/api/tickets`. Sin `DATABASE_URL`, la demo sigue funcionando con datos locales del navegador.

## Autenticación

Auth.js con credenciales y roles en PostgreSQL. Usuarios demo: tecnico@ticketlab.demo, cliente@ticketlab.demo y admin@ticketlab.demo, contraseña `demo1234`. Requiere `AUTH_SECRET` en producción.
