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
que hay que revisar qué ocurre. El detalle tiene un apartado propio de
SLA con tiempo: si está en SLA o fuera, cuánto lleva abierta, cuánto
queda para las 48 h o cuánto se ha pasado, la fecha/hora límite y una
barra de progreso del plazo; si está resuelta, si se resolvió dentro o
fuera de SLA y en cuánto tiempo. La tarjeta del dashboard resume ese
tiempo («En SLA · quedan 43 h», «Fuera de SLA · +1 d 1 h»). Coordinador
y admin ven estadísticas por agente (asignadas, resueltas y fuera de
SLA) y tienen un panel de coordinación (`/coordinacion`, enlace desde
las estadísticas del dashboard) para ver cómo van los agentes:
totales del equipo y, por persona, asignadas, abiertas, en curso,
activas, resueltas, fuera de SLA, reaperturas, tiempo medio de
resolución, comentarios, cambios de estado, asignaciones, envíos
gestionados, gestiones realizadas y última actividad, ordenable por
gestiones, carga, fuera de SLA, resueltas o tiempo medio. Una
«gestión realizada» es un comentario escrito, un cambio de estado o
de prioridad, una asignación/desasignación, una reapertura realizada
o un envío gestionado (registrarlo o cambiar su estado); la actividad
de comentario del histórico no se cuenta dos veces y crear una
incidencia no cuenta como gestión. Agente y cliente no pueden ver el
panel ni su API (403). El admin tiene un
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
Una incidencia resuelta puede reabrirse si se cerró incorrectamente,
indicando el motivo obligatorio (sigue fallando, se cerró sin
confirmar con el cliente, solución incompleta, error de diagnóstico u
otro, con detalle libre): puede hacerlo el cliente dueño o personal
de soporte, vuelve a «En curso» si tiene asignado y a «Abierta» si no,
queda en el histórico con motivo y autor, se avisa al asignado, a
coordinadores/admin y al cliente, y se cuentan las reaperturas por
incidencia y por agente. Salir de «Resuelta» por el selector de estado
está bloqueado para obligar a pasar por la reapertura con motivo.
Tiempo medio de resolución: tiempo activo hasta resolverse (desde la
creación a la primera resolución más los tramos tras cada reapertura,
sin contar lo que pasa resuelta antes de reabrirse), mostrado global y
por agente en estadísticas y como «Resuelta en X» en el detalle.
Apartado de envíos de equipos en cada incidencia: personal de soporte
registra envíos de router, mando, decodificador, SIM u otro equipo,
con estado (preparando, enviado, en reparto, entregado, devuelto),
referencia de seguimiento y nota; el cliente ve los de sus
incidencias, los cambios de estado quedan en el histórico y se avisa
al cliente al enviarse o entregarse. El dashboard filtra por
incidencias con envío en curso y la tarjeta muestra el envío activo.
Tipificación y registro de llamada (`/llamadas`, enlace «Llamadas» en
el dashboard para agente/coordinador/admin): cada llamada entrante o
saliente queda registrada con tipificación (sin conexión, velocidad
lenta, Wi-Fi, TV / decodificador, móvil / SIM, envío de equipo,
estado de incidencia o consulta general), resultado (resuelta en
llamada, incidencia creada, escalada a N2, rellamada programada,
cliente no contesta o derivada a otro equipo), cliente/alias demo,
resumen, próxima acción, duración en minutos y, si el resultado es
rellamada programada, fecha y hora futura obligatoria que queda como
rellamada pendiente. Puede vincularse a una incidencia (desde el
detalle, «Registrar llamada» preselecciona la incidencia y el detalle
muestra las llamadas vinculadas; en el histórico solo consta la
tipificación y el resultado, sin el resumen interno). La pantalla
muestra métricas (total registradas, resueltas en llamada,
rellamadas pendientes y duración media), desglose por tipificación
con barras, búsqueda y filtros por tipificación y resultado. El
cliente no accede ni por API (403). El panel de coordinación cuenta
además las llamadas por agente (registradas, resueltas en llamada,
rellamadas pendientes y duración media), sin sumarlas a las
gestiones. Todo demo/genérico, sin datos reales de clientes.
Los enums de la base de datos (ABIERTA/EN_CURSO/RESUELTA,
BAJA/MEDIA/ALTA) se mapean a etiquetas en español en
`src/lib/api-tickets.ts`, con validación compartida entre cliente y
servidor. Si la API no responde, la pantalla lo avisa y entra en modo
local de demostración, sin guardar en servidor.

Endpoints:
- `GET /api/tickets` — listado por tandas en servidor (page/pageSize
  5/10/25/50, búsqueda, estado, prioridad, asignado/sin asignar,
  categoría, fuera de SLA, con envío en curso y ordenación), con
  métricas globales agregadas en la primera tanda y filas mínimas sin
  comentarios ni historial. Las tandas siguientes usan `?resumen=0`
  y devuelven solo las filas. Sesión requerida; el cliente solo ve
  las suyas.
- Estados de carga: skeleton propio por plantilla (acceso, dashboard, detalle, coordinación y llamadas) según haya sesión o no —al recargar sin login se ve el de la pantalla de acceso, nunca el del dashboard—, spinners en botones y selectores al guardar, y respeto a `prefers-reduced-motion`.
- `POST /api/tickets` — crear (sesión requerida).
- `PATCH /api/tickets` — estado/prioridad (agente, coordinador o admin); reasignar solo coordinador o admin, a un usuario asignable o sin asignar; el agente solo se autoasigna al cambiar el estado.
- `GET /api/users/assignable` — agentes, coordinadores y admin
  asignables con búsqueda (`?q=`) y paginación (sesión requerida,
  sin emails ni hashes). Los selectores de asignado buscan en
  servidor: no cargan cientos de opciones.
- `DELETE /api/tickets` — borrar (creador, coordinador o admin).
- `POST /api/tickets/[id]/comments` — comentar (sesión requerida).
- `GET /api/tickets/[id]` — detalle de una incidencia (sesión
  requerida; cliente solo las suyas), con la primera tanda de
  comentarios e histórico (10 y 10, techo 50) y sin eventos de
  llamada para el cliente. `GET /api/tickets/[id]/detalle?tipo=
  comentarios|historial&pagina=2` devuelve las tandas siguientes.
- `GET/PATCH /api/notifications` — notificaciones propias paginadas
  («cargar más») y marcar leídas (una o todas).
- `GET/POST/DELETE /api/templates` — plantillas propias de respuesta rápida (solo agente/coordinador/admin, solo las propias).
- `GET/POST /api/admin/users` — listar usuarios con búsqueda y
  paginación, y crear usuarios con rol (solo admin; contraseña
  inicial con hash bcrypt).
- `POST /api/tickets/[id]/reopen` — reabrir una resuelta con motivo obligatorio (cliente dueño o soporte).
- `POST /api/tickets/[id]/shipments` — registrar envío de equipo (solo soporte).
- `PATCH /api/shipments/[id]` — actualizar estado/seguimiento/nota de un envío (solo soporte).
- `GET /api/coordinacion` — totales globales del equipo y métricas
  por agente agregadas con groupBy, con búsqueda, filtros (fuera de
  SLA, carga alta, rellamadas), ordenación y paginación en servidor
  (solo coordinador y admin; agente y cliente reciben 403).
- `GET/POST /api/calls` — registro de llamadas con tipificación y
  resultado (solo agente/coordinador/admin; sin sesión 401, cliente
  403), paginado y filtrado en servidor (búsqueda, tipificación,
  resultado, agente, orden) con métricas y desglose globales;
  `?ticketId=` filtra por incidencia vinculada y `?incidencia=<id>`
  devuelve la incidencia a preseleccionar en el formulario.

Las respuestas nunca incluyen `passwordHash`.

## Probar el registro de llamadas
Entra como Marta (mlopez / demo1234) o Sara (sruiz / demo1234) y pulsa
«Llamadas» en el dashboard: verás las 6 llamadas de ejemplo, las
métricas y el desglose por tipificación. Registra una llamada nueva
con el formulario (si eliges «Rellamada programada» te pedirá fecha y
hora futura) y filtra por tipificación o resultado. Desde el detalle
de una incidencia, «Registrar llamada» abre el formulario con esa
incidencia preseleccionada. Como cliente (lgarcia / demo1234) la
pantalla y la API devuelven acceso denegado.

## Escalabilidad y popup «Ver»
Pensada para gran volumen de agentes, averías y llamadas, no solo
para los ejemplos actuales:

- **Listados limpios**: en el dashboard cada avería es un resumen
  compacto (nº, título, cliente, categoría, estado, prioridad,
  asignado, SLA/envío, fecha y acciones). El historial y los
  comentarios NO salen de entrada. Con el botón **«Ver»** se abre un
  popup con toda la información (descripción, fechas, SLA, envíos,
  llamadas vinculadas si eres soporte, comentarios e historial en
  línea de tiempo) y las acciones según rol: cambiar estado,
  asignar, comentar con plantillas, registrar llamada, reabrir si
  está resuelta y «Abrir página completa» al detalle, que se
  mantiene para enlaces directos. El popup se cierra con Esc, clic
  en el fondo o botón Cerrar, bloquea el scroll del fondo y en móvil
  ocupa casi toda la pantalla. El detalle se carga bajo demanda al
  pulsar Ver, así el listado no trae comentarios/historial de todas
  las averías. En coordinación igual: resumen por agente y detalle
  completo al pulsar «Ver».
- **Carga progresiva al hacer scroll** en incidencias, agentes y
  llamadas: la primera carga trae solo la primera tanda (5/10/25/50
  por tanda) y, al acercarte al final (IntersectionObserver con
  margen anticipado), se pide la siguiente al servidor y se añade
  sin recargar ni perder la posición. Controles «Mostrando X de Z»,
  selector de tanda, skeletons de filas mientras carga, «Ya están
  todas» al final y botón «Cargar más» como alternativa accesible.
  Al cambiar búsqueda/filtros/orden/vista/tamaño se reinicia a la
  primera tanda y las respuestas obsoletas se descartan (guarda de
  secuencia, sin duplicados por id). Las métricas y totales son
  globales (agregados count/groupBy) y solo viajan en la primera
  tanda (`?resumen=0` en las siguientes). Notificaciones igual
  dentro de su desplegable con scroll. Usuarios de admin mantienen
  paginación clásica.
- **Descarga de lo fuera de pantalla** con `content-visibility:
  auto` y `contain-intrinsic-size` (clases `diferido-fila`,
  `diferido-tarjeta`, `diferido-elemento`, `diferido-seccion`) en
  filas, tarjetas, comentarios, eventos y llamadas: el navegador no
  renderiza lo que está lejos del viewport y lo recupera al volver.
  Se descartó la virtualización completa porque las tablas tienen
  alturas variables y columnas que se ocultan según el ancho;
  virtualizar pondría en riesgo la tabla, la accesibilidad y el
  botón «Ver».
- **Popup y detalle por tandas**: comentarios, historial y llamadas
  vinculadas empiezan con 10 y cargan más al hacer scroll dentro
  del popup/página (sentinel + botón de reserva), con totales por
  rol (el cliente no cuenta eventos de llamada).
- **Acciones de fila mínimas (opción C)**: tabla que encaja entera
  en PC sin scroll lateral, con **Ver + botón «···»** por avería.
  Cambiar estado (chips), asignar a… con la misma lista buscable
  del selector «Asignar a» (buscador, avatar, usuario · rol y check
  en el seleccionado), registrar
  llamada y borrar en rojo viven dentro del menú «···», según el
  rol de cada persona; en tarjetas, Ver + «···» en el pie.
- **Confirmación antes de borrar**: borrar una avería nunca es
  solo pulsar; desde el menú, el popup Ver o el detalle sale antes
  un popup propio con aviso (número, título, qué se pierde y que
  no se puede deshacer), foco inicial en Cancelar y cierre con
  Esc o clic en el fondo. Solo al confirmar se llama a la API.
- **Vista tabla compacta o tarjetas/lista** en dashboard,
  coordinación y llamadas; tabla por defecto para volumen y
  preferencia recordada en el navegador. Barra de herramientas fija
  al hacer scroll y skeletons con la forma de cada vista.
- **Selectores con búsqueda en servidor** para asignado e incidencia
  vinculada: nunca se cargan miles de opciones.
- **Índices Prisma** para estado/asignado/creador/categoría/prioridad/
  fecha en incidencias y tipificación/resultado/agente/rellamada en
  llamadas; se crean al desplegar con el `prisma db push` existente,
  sin borrar datos.
- El número de incidencia es el mismo en toda la app (dashboard,
  detalle, llamadas y notificaciones), la concordancia de conteos es
  correcta («1 llamada resuelta», «0 llamadas resueltas») y el
  cliente no ve llamadas ni eventos de llamada en historial ni popup.

Para probarlo como Marta (mlopez / demo1234): en el dashboard pon
«Por tanda» a 5 y baja haciendo scroll: se irán añadiendo tandas
hasta «Ya están todas» (unas 80 averías/interacciones con las
históricas). Filtra por estado/prioridad/categoría (prueba
«Activación» o «Consulta») y ordena por fecha para ver 2024, 2025 y
2026; pulsa «Ver» en una antigua y en una reciente. En llamadas,
tanda 5 y scroll igual; en coordinación, scroll para agentes. Como
cliente (lgarcia / demo1234) solo ves tus averías y el popup no
muestra llamadas ni eventos de llamada.

### Datos de volumen para QA local (opcional)
Script explícito que genera muchos agentes/averías/llamadas demo
solo si se ejecuta a mano con confirmación, nunca en el despliegue:

    TICKETLAB_SEED_VOLUMEN=confirmo npm run seed:volumen

Solo en local contra una base de datos de pruebas (cantidades con
`VOLUMEN_AGENTES`, `VOLUMEN_AVERIAS`, `VOLUMEN_LLAMADAS`). Se niega
a correr sin confirmación o en producción. **No ejecutarlo contra
producción**: contaminaría la demo. Los usuarios de volumen no
tienen contraseña y no pueden iniciar sesión.

## Base de datos
Prisma con PostgreSQL (Neon en Vercel). Los datos son persistentes:
viven en PostgreSQL, no en memoria ni en el navegador, así que
sobreviven a reinicios de la app y a nuevos despliegues. Configura
`DATABASE_URL`, ejecuta `npm run db:push` y `npm run db:seed`.
El seed es idempotente y no pisa datos: solo crea los registros demo
que faltan (usuarios, categorías, 10 incidencias de ejemplo con id
fijo, comentarios, histórico, notificaciones, envíos, 6 registros
de llamada de ejemplo y unas 70 interacciones históricas con ids
`seed-historica-001…070`: 12 de 2024, 24 de 2025 y 34 de distintos
meses de 2026, mezcla de averías y consultas de ayuda —activar
Netflix/HBO/Disney+/Prime Video, conectar el Wi-Fi, configurar el
mando…— con categorías Consulta/Activación/Configuración, clientes
ficticios variados sin contraseña, casi todas resueltas y solo una
abierta y una en curso recientes, para unas 80 en total) y nunca
actualiza los que ya existen, así que los cambios hechos desde la app
y las contraseñas ya fijadas se mantienen despliegue tras despliegue.
La única excepción es rellenar la contraseña de una cuenta demo si
está vacía. Sin hashes en el código: la demo usa `DEMO_PASSWORD` (por
defecto la pública de arriba) y el admin solo se siembra con
contraseña si `ADMIN_PASSWORD` viene por variable de entorno.
Los ejemplos cubren todos los tipos: abierta reciente sin asignar, en
curso asignada, más de 24 h, fuera de SLA (>48 h), resuelta
correctamente, resuelta lista para reabrir, ya reabierta con motivo y
envíos de router (enviado), mando (en reparto), decodificador
(preparando) y SIM (entregada). Las llamadas de ejemplo cubren
resuelta en llamada, incidencia creada, rellamada programada en el
futuro, escalada a N2, cliente no contesta y derivada a otro equipo,
tres de ellas vinculadas a incidencias de ejemplo.

## Autenticación
Auth.js con credenciales (roles en PostgreSQL) y GitHub para el admin.
Requiere `AUTH_SECRET`, `AUTH_GITHUB_ID` y `AUTH_GITHUB_SECRET` en
producción.

## Estado
UI conectada a API + PostgreSQL, dashboard, búsqueda, filtros por
estado/asignado/fuera de SLA, comentarios, historial de actividad,
asignación, vista de detalle con histórico en línea de tiempo,
notificaciones, plantillas de respuesta rápida, reapertura con
motivo, tiempo medio de resolución, envíos de equipos, apartado de
SLA con tiempo y barra de progreso, estadísticas por agente, panel de
coordinación para ver cómo van los agentes, tipificación y registro
de llamada con métricas y desglose, panel de admin de usuarios,
listados escalables con carga progresiva al hacer scroll, filtros,
vista tabla o tarjetas, popup «Ver» por avería y por agente,
acciones de fila compactas, unas 80 averías/interacciones demo
históricas, avisos visuales y tests de lógica y validación.
