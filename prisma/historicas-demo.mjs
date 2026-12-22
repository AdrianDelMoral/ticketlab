// Interacciones históricas demo para probar la carga progresiva con
// volumen real en la demo pública: unas 70 nuevas (12 de 2024, 24 de
// 2025 y 34 de distintos meses de 2026) que, con las 10 actuales,
// dejan unas 80 averías/interacciones en total.
//
// Mezcla realista de soporte N1, no todo fallos: una parte son
// averías y una parte importante son consultas de ayuda («ayuda para
// activar Netflix», «no sabe conectar el portátil al Wi-Fi»...) que
// se resuelven guiando paso a paso en el mismo contacto. Todo
// ficticio y genérico, sin datos reales ni de ninguna empresa.
//
// Generación determinista (sin aleatoriedad de reloj): mismos ids,
// fechas y textos en cada despliegue, para que el seed solo-si-falta
// detecte que ya están y no duplique ni tarde.

export const CLIENTES_HISTORICOS = [
  ["u-cliente", "Laura"],
  ["seed-cliente-02", "Carmen Ruiz (demo)"],
  ["seed-cliente-03", "José Martínez (demo)"],
  ["seed-cliente-04", "Ana Beltrán (demo)"],
  ["seed-cliente-05", "Miguel Torres (demo)"],
  ["seed-cliente-06", "Lucía Ferrer (demo)"],
  ["seed-cliente-07", "Pablo Navarro (demo)"],
  ["seed-cliente-08", "Elena Vidal (demo)"],
  ["seed-cliente-09", "Raúl Campos (demo)"],
  ["seed-cliente-10", "Nuria Sanz (demo)"],
  ["seed-cliente-11", "Óscar León (demo)"],
  ["seed-cliente-12", "Marta Gil (demo)"],
];

// [título, descripción, categoría, tipificación de llamada, resolución]
const INTERACCIONES = [
  ["Ayuda para activar Netflix en la tele", "Quiere ver Netflix en la tele del salón y no sabe dónde meter el código de activación.", "Activación", "TV_DECODIFICADOR", "Se le guio paso a paso para abrir la app, iniciar sesión y confirmar el código; quedó activado."],
  ["No sabe conectar el portátil al Wi-Fi", "Ha cambiado el router de sitio y el portátil ya no encuentra la red de casa.", "Configuración", "WIFI", "Se le ayudó a olvidar la red antigua y conectar de nuevo con la clave nueva; navega sin cortes."],
  ["Ayuda para activar HBO Max", "Tiene la suscripción incluida pero no sabe cómo entrar con su cuenta.", "Activación", "TV_DECODIFICADOR", "Se le explicó cómo activar el servicio desde la app y quedó viendo la primera serie."],
  ["Cómo conectar la tele a internet", "Tele nueva sin cable de red y no encuentra la opción de Wi-Fi en el menú.", "Configuración", "WIFI", "Se le guio por el menú de red hasta conectar la tele al Wi-Fi de casa."],
  ["Ayuda para activar Disney+", "Los peques quieren ver una película y no sabe activar la cuenta en la tablet.", "Activación", "CONSULTA_GENERAL", "Se le ayudó a crear el perfil infantil y descargar la película para verla sin conexión."],
  ["Cambiar la contraseña del Wi-Fi", "Quiere poner una clave nueva porque la actual la tiene medio vecindario.", "Configuración", "WIFI", "Se le guio para cambiar el nombre de red y la clave, y reconectar los equipos principales."],
  ["Ayuda para activar Amazon Prime Video", "No sabe si Prime Video está incluido ni cómo entrar en la tele.", "Activación", "TV_DECODIFICADOR", "Se le explicó cómo registrar la tele con el código y quedó activado."],
  ["Configurar el mando nuevo", "Mando de sustitución recibido y no sabe emparejarlo con el decodificador.", "Configuración", "TV_DECODIFICADOR", "Se emparejó el mando por Bluetooth siguiendo los pasos; responde a la primera."],
  ["Conectar la impresora al Wi-Fi", "Impresora nueva y solo imprime por cable; quiere imprimir desde el móvil.", "Configuración", "WIFI", "Se conectó la impresora a la red y se hizo una página de prueba desde el móvil."],
  ["Pasar los contactos al móvil nuevo", "Móvil nuevo y miedo a perder la agenda de años.", "Consulta", "MOVIL_SIM", "Se le guio para copiar los contactos con la cuenta y comprobar que estaban todos."],
  ["Configurar el correo en el móvil", "No sabe meter su correo en la app del teléfono nuevo.", "Configuración", "CONSULTA_GENERAL", "Correo configurado y probado enviando y recibiendo un mensaje de prueba."],
  ["Cómo grabar un programa en el decodificador", "Quiere grabar el partido del domingo y no encuentra la opción.", "Consulta", "TV_DECODIFICADOR", "Se le explicó cómo programar la grabación desde la guía y quedó programada."],
  ["Consultar el consumo de datos del mes", "No sabe dónde ver cuántos datos le quedan en la línea móvil.", "Consulta", "MOVIL_SIM", "Se le enseñó dónde consultar el consumo y activar el aviso al llegar al límite."],
  ["Ayuda para conectar la tablet de los niños", "Tablet nueva que no acepta la clave del Wi-Fi de casa.", "Configuración", "WIFI", "Era la banda de 5 GHz; se conectó a la de 2,4 GHz y quedó funcionando."],
  ["Cómo ver un canal que no aparece", "Busca un canal concreto y en la guía no le sale.", "Consulta", "TV_DECODIFICADOR", "Se resintonizaron los canales y el canal apareció en su número habitual."],
  ["Activar la SIM del segundo móvil", "SIM recibida para la segunda línea y no sabe activarla.", "Activación", "MOVIL_SIM", "Se activó la SIM y se comprobó llamada y datos en el segundo móvil."],
  ["Duda con un cargo de la factura", "No reconoce un concepto de la factura y quiere saber qué es.", "Consulta", "CONSULTA_GENERAL", "Se le explicó el concepto en genérico y dónde ver el detalle mes a mes."],
  ["Poner el control parental en la tele", "Quiere limitar lo que pueden ver los niños en el decodificador.", "Configuración", "TV_DECODIFICADOR", "Se activó el PIN parental y se probó que pide código en canales de adultos."],
  ["Conectar los auriculares por Bluetooth", "Auriculares nuevos que no aparecen al buscarlos desde el móvil.", "Configuración", "MOVIL_SIM", "Se puso el modo emparejamiento y quedaron conectados y probados."],
  ["Cómo cambiar el idioma de los subtítulos", "Los subtítulos salen en inglés y los quiere en español.", "Consulta", "TV_DECODIFICADOR", "Se cambió el idioma de subtítulos por defecto y quedó guardado."],
  ["Ayuda para hacer copia de las fotos", "Quiere guardar las fotos del móvil antes de cambiarlo.", "Consulta", "MOVIL_SIM", "Se activó la copia automática y se comprobó que las fotos subían."],
  ["Configurar el repetidor Wi-Fi", "Repetidor comprado para la habitación del fondo y no sabe enlazarlo.", "Configuración", "WIFI", "Se enlazó el repetidor a mitad de camino y la cobertura del fondo mejoró."],
  ["No sabe entrar en el área de cliente", "Quiere descargar una factura y no recuerda cómo acceder.", "Consulta", "CONSULTA_GENERAL", "Se le guio para recuperar el acceso y descargar la factura."],
  ["Poner la tele en modo tienda por error", "La tele muestra carteles de demostración cada pocos minutos.", "Configuración", "TV_DECODIFICADOR", "Se desactivó el modo tienda y la imagen quedó normal."],
  ["Ayuda para compartir internet desde el móvil", "Necesita conectar el portátil en el pueblo usando el móvil.", "Consulta", "MOVIL_SIM", "Se activó el punto de acceso y el portátil navegó sin problema."],
  ["Cambiar el nombre de la red Wi-Fi", "Quiere distinguir su red de la del vecino, que se llama igual.", "Configuración", "WIFI", "Red renombrada y equipos reconectados con el nombre nuevo."],
  ["Cómo pausar y seguir un programa en directo", "Pregunta si puede pausar el telediario cuando le llaman por teléfono.", "Consulta", "TV_DECODIFICADOR", "Se le enseñó la pausa en directo y a retomar donde lo dejó."],
  ["Activar el buzón de voz", "Quiere que salte el buzón cuando no puede coger el móvil.", "Activación", "MOVIL_SIM", "Buzón activado con saludo personalizado y probado con una llamada."],
];

// [título, descripción, categoría, tipificación, resolución, envío?]
const AVERIAS = [
  ["Sin conexión tras la tormenta", "Tras la tormenta el router no sincroniza y no hay internet en toda la casa.", "Red", "SIN_CONEXION", "Se reinició el equipo de red y la línea volvió a sincronizar.", "ROUTER"],
  ["El Wi-Fi se corta en la habitación del fondo", "En la habitación del fondo la señal va y viene y las videollamadas se congelan.", "Red", "WIFI", "Se cambió el canal y se reubicó el router; la señal quedó estable."],
  ["Velocidad muy lenta por las tardes", "Por las tardes la conexión baja a menos de la mitad y no puede trabajar.", "Red", "VELOCIDAD_LENTA", "Se revisó la línea y se ajustó el perfil; la velocidad volvió a lo contratado."],
  ["El decodificador se reinicia solo", "El decodificador se apaga y enciende solo cada pocos minutos.", "Hardware", "TV_DECODIFICADOR", "Se sustituyó el decodificador y el nuevo funciona sin reinicios.", "DECODIFICADOR"],
  ["La tele se ve pixelada en algunos canales", "Varios canales se pixelan y el audio se entrecorta por la noche.", "Hardware", "TV_DECODIFICADOR", "Se revisó el cableado y la señal quedó limpia en todos los canales."],
  ["El móvil no coge cobertura en casa", "Dentro de casa el móvil pierde la cobertura y las llamadas se cortan.", "Cuenta", "MOVIL_SIM", "Se comprobó la línea y se activó la llamada por Wi-Fi; ya no se corta."],
  ["La SIM nueva no se activa", "SIM de sustitución recibida y sigue sin dar servicio tras horas.", "Cuenta", "MOVIL_SIM", "Se reactivó la SIM desde sistemas y cogió cobertura al momento.", "SIM"],
  ["No puedo entrar en mi correo", "El correo rechaza la contraseña aunque la ha restablecido dos veces.", "Acceso", "CONSULTA_GENERAL", "Se desbloqueó la cuenta y pudo entrar con la clave nueva."],
  ["La aplicación de pedidos da error al guardar", "Al confirmar un pedido la aplicación devuelve un error genérico.", "Aplicación", "CONSULTA_GENERAL", "Se localizó el paso que fallaba y el guardado volvió a funcionar."],
  ["La impresora imprime páginas en blanco", "La impresora saca las hojas en blanco aunque tiene tinta.", "Hardware", "CONSULTA_GENERAL", "Se limpió el cabezal y la página de prueba salió correcta."],
  ["El mando no responde ni con pilas nuevas", "Mando sin respuesta tras cambiar pilas y reiniciar el decodificador.", "Hardware", "TV_DECODIFICADOR", "Se envió un mando de sustitución y quedó emparejado.", "MANDO"],
  ["Cortes de internet al usar el microondas", "Cada vez que se usa el microondas se cae el Wi-Fi de la cocina.", "Red", "WIFI", "Se pasó la red principal a la banda de 5 GHz y dejaron los cortes."],
  ["No llegan los SMS de verificación", "Los códigos de verificación no llegan al móvil desde ayer.", "Cuenta", "MOVIL_SIM", "Se revisó el bloqueo de mensajes y los códigos volvieron a llegar."],
  ["La factura llega duplicada", "Recibe dos facturas iguales cada mes en correos distintos.", "Cuenta", "CONSULTA_GENERAL", "Se unificó el correo de facturación y dejó de duplicarse."],
  ["El portátil no detecta ninguna red", "El portátil no ve ninguna red Wi-Fi aunque el móvil sí las ve.", "Hardware", "WIFI", "Se reinstaló el controlador de red y volvió a detectar las redes."],
  ["Audio desincronizado en la tele", "El sonido va por detrás de la imagen en todos los canales.", "Hardware", "TV_DECODIFICADOR", "Se ajustó el retardo de audio y quedó sincronizado."],
  ["La conexión se cae al conectar la consola", "Al encender la consola, el resto de equipos pierden internet.", "Red", "SIN_CONEXION", "Había un conflicto de direcciones; se reservó una fija para la consola."],
  ["No puedo descargar las grabaciones", "Las grabaciones del decodificador no se pueden ver ni descargar.", "Aplicación", "TV_DECODIFICADOR", "Se liberó espacio y las grabaciones volvieron a reproducirse."],
  ["El correo deja de sincronizar en el móvil", "El correo del móvil se quedó parado hace dos días.", "Aplicación", "CONSULTA_GENERAL", "Se rehízo la cuenta en el móvil y sincronizó todo lo pendiente."],
  ["Router con la luz de internet en rojo", "Luz roja fija en el router y sin servicio desde primera hora.", "Red", "SIN_CONEXION", "Se sustituyó el router y la línea levantó con el nuevo.", "ROUTER"],
  ["La tablet se desconecta del Wi-Fi", "La tablet pierde el Wi-Fi cada pocos minutos en el salón.", "Red", "WIFI", "Se fijó el canal y la tablet dejó de desconectarse."],
  ["No funciona el manos libres del coche", "El móvil se conecta al coche pero las llamadas no se oyen.", "Hardware", "MOVIL_SIM", "Se borró el emparejamiento y se rehízo; llamadas claras otra vez."],
  ["La app de televisión no carga", "La aplicación de televisión se queda en la pantalla de inicio.", "Aplicación", "TV_DECODIFICADOR", "Se borró la caché de la app y volvió a cargar."],
  ["Consumo de datos disparado sin usar el móvil", "El consumo subió mucho una noche sin usar el teléfono.", "Cuenta", "MOVIL_SIM", "Era una copia automática; se limitó a Wi-Fi y el consumo se normalizó."],
  ["El decodificador no graba a la hora programada", "Las grabaciones programadas no aparecen al día siguiente.", "Hardware", "TV_DECODIFICADOR", "Se corrigió la hora del equipo y las grabaciones volvieron."],
  ["Sin tono en el teléfono fijo", "El fijo no da tono aunque internet funciona.", "Red", "SIN_CONEXION", "Se revisó el puerto de voz del router y volvió el tono."],
  ["La velocidad por cable es la mitad", "Por cable llega la mitad de lo contratado en todos los equipos.", "Red", "VELOCIDAD_LENTA", "Era un cable antiguo; con uno nuevo la velocidad es la contratada."],
  ["No puedo cambiar la contraseña de la cuenta", "El enlace para cambiar la contraseña caduca al instante.", "Acceso", "CONSULTA_GENERAL", "Se generó un enlace nuevo y pudo cambiarla sin problema."],
  ["La impresora se queda sin conexión", "La impresora aparece sin conexión cada mañana al encenderla.", "Hardware", "WIFI", "Se le asignó dirección fija y ya no se pierde."],
  ["El Wi-Fi de invitados no deja navegar", "Los invitados conectan pero no pueden abrir ninguna página.", "Red", "WIFI", "Se corrigió el aislamiento de la red de invitados y ya navega."],
  ["La tele no reconoce el HDMI del decodificador", "La tele dice «sin señal» en la entrada del decodificador.", "Hardware", "TV_DECODIFICADOR", "Se cambió el cable HDMI y la imagen volvió."],
  ["Llamadas que se cortan a los pocos minutos", "Las llamadas móviles se cortan siempre a los dos o tres minutos.", "Cuenta", "MOVIL_SIM", "Se sustituyó la SIM y las llamadas ya no se cortan.", "SIM"],
  ["La aplicación se cierra al abrir documentos", "Al abrir documentos grandes la aplicación se cierra sin aviso.", "Software", "CONSULTA_GENERAL", "Se actualizó la aplicación y abre documentos sin cerrarse."],
  ["No recibo las notificaciones de la app", "La app dejó de avisar de mensajes nuevos desde la actualización.", "Aplicación", "CONSULTA_GENERAL", "Se reactivaron los permisos de notificación y vuelven los avisos."],
  ["El router se calienta y se apaga", "El router se apaga solo cuando lleva horas encendido.", "Hardware", "SIN_CONEXION", "Se sustituyó el router por uno nuevo y no ha vuelto a apagarse.", "ROUTER"],
  ["Subtítulos que no aparecen en grabaciones", "En directo hay subtítulos pero en las grabaciones no.", "Aplicación", "TV_DECODIFICADOR", "Se activó la pista de subtítulos en grabaciones y ya aparecen."],
  ["No puedo compartir pantalla con la tele", "El móvil no encuentra la tele para enviar la pantalla.", "Configuración", "WIFI", "Estaban en redes distintas; al unirlas apareció la tele."],
  ["La cuenta aparece bloqueada al entrar", "Al iniciar sesión dice que la cuenta está bloqueada por seguridad.", "Acceso", "CONSULTA_GENERAL", "Se verificó la identidad y se desbloqueó la cuenta."],
  ["Eco en las llamadas del fijo", "Se oye eco de la propia voz en las llamadas del teléfono fijo.", "Red", "SIN_CONEXION", "Se ajustó el puerto de voz y el eco desapareció."],
  ["La consola no pasa de la pantalla de carga", "La consola se queda cargando al abrir cualquier juego en línea.", "Red", "VELOCIDAD_LENTA", "Se abrió el puerto necesario y los juegos cargan."],
  ["El decodificador tarda mucho en arrancar", "Al encenderlo tarda varios minutos en dar imagen.", "Hardware", "TV_DECODIFICADOR", "Se desactivó el ahorro profundo y arranca en segundos."],
  ["No llegan los correos de un remitente", "Los correos de un proveedor concreto nunca llegan a la bandeja.", "Aplicación", "CONSULTA_GENERAL", "Estaban en spam por un filtro; se marcó como seguro y ya llegan."],
];

const CONTEXTOS = [
  "en casa", "en la oficina", "en el salón", "en la segunda vivienda",
  "en el despacho", "en la planta baja", "en la habitación de los niños",
  "en el local", "en la casa del pueblo", "en el estudio",
];

const AGENTES = [
  ["u-tecnico", "Sara"], ["u-tecnico", "Sara"], ["u-coordinador", "Marta"],
  ["u-admin", "Adrián"], ["u-tecnico", "Sara"], ["u-coordinador", "Marta"],
];

// Fechas deterministas: 2024 un mes sí y otro también (12), 2025 dos
// por mes (24) y 2026 repartidas por meses hasta diciembre (34),
// nunca después del 2026-12-20.
function fechasHistoricas() {
  const fechas = [];
  for (let mes = 1; mes <= 12; mes++) fechas.push([2024, mes]);
  for (let mes = 1; mes <= 12; mes++) fechas.push([2025, mes], [2025, mes]);
  const porMes2026 = [3, 3, 3, 3, 3, 3, 2, 2, 3, 3, 3, 3];
  porMes2026.forEach((n, i) => {
    for (let k = 0; k < n; k++) fechas.push([2026, i + 1]);
  });
  return fechas.map(([ano, mes], i) => {
    const dia = ano === 2026 && mes === 12
      ? [3, 11, 18][i % 3]
      : 2 + ((i * 7) % 25);
    const hora = 8 + ((i * 3) % 11);
    const minuto = (i * 13) % 60;
    return new Date(Date.UTC(ano, mes - 1, dia, hora, minuto));
  }).sort((a, b) => a - b);
}

const masHoras = (fecha, horas) => new Date(fecha.getTime() + horas * 3600000);
const iso = (fecha) => fecha.toISOString();
const pad = (n) => String(n).padStart(3, "0");

export function generarHistoricasDemo() {
  const fechas = fechasHistoricas();
  const tickets = [];
  const comentarios = [];
  const actividades = [];
  const envios = [];
  const llamadas = [];
  let nInteraccion = 0;
  let nAveria = 0;

  fechas.forEach((creada, i) => {
    const num = i + 1;
    const id = `seed-historica-${pad(num)}`;
    // 2 de cada 5 son interacciones de ayuda; el resto, averías.
    const esInteraccion = i % 5 === 0 || i % 5 === 2;
    const plantilla = esInteraccion
      ? INTERACCIONES[nInteraccion++ % INTERACCIONES.length]
      : AVERIAS[nAveria++ % AVERIAS.length];
    const [tituloBase, descripcion, categoria, tipificacion, resolucion, envioTipo] = plantilla;
    const contexto = CONTEXTOS[i % CONTEXTOS.length];
    const titulo = i >= INTERACCIONES.length + AVERIAS.length || nInteraccion > INTERACCIONES.length || nAveria > AVERIAS.length
      ? `${tituloBase} ${contexto}`
      : tituloBase;
    const [creatorId, cliente] = CLIENTES_HISTORICOS[i % CLIENTES_HISTORICOS.length];
    const reciente = creada >= new Date(Date.UTC(2026, 11, 1));
    const esUltima = num === fechas.length;
    const esPenultima = num === fechas.length - 1;
    const status = esUltima ? "ABIERTA" : esPenultima ? "EN_CURSO" : "RESUELTA";
    const [assigneeId, agente] = status === "ABIERTA"
      ? [null, null]
      : AGENTES[i % AGENTES.length];
    const priority = esInteraccion
      ? (i % 3 === 0 ? "MEDIA" : "BAJA")
      : ["MEDIA", "ALTA", "MEDIA", "BAJA"][i % 4];
    // Interacciones: resueltas el mismo día. Averías: de horas a
    // unos días, para un tiempo medio creíble.
    const horasResolucion = esInteraccion
      ? 1 + (i % 7)
      : 5 + ((i * 11) % 64);
    const resuelta = status === "RESUELTA" ? masHoras(creada, horasResolucion) : null;
    const reabierta = status === "RESUELTA" && !esInteraccion && i % 17 === 8;
    const actualizada = resuelta ?? masHoras(creada, 3);

    tickets.push({
      id, title: titulo,
      description: `${descripcion} (${contexto}, cliente demo).`,
      status, priority, categoria, creatorId, assigneeId,
      reopenCount: reabierta ? 1 : 0,
      createdAt: iso(creada), updatedAt: iso(actualizada),
      resolvedAt: resuelta ? iso(resuelta) : null,
      esInteraccion,
    });

    actividades.push({
      id: `seed-historica-act-${pad(num)}-creada`, ticketId: id,
      authorId: creatorId, type: "CREADA",
      description: `${cliente.split(" ")[0]} creó la incidencia`,
      createdAt: iso(creada),
    });
    if (assigneeId) {
      actividades.push({
        id: `seed-historica-act-${pad(num)}-asignacion`, ticketId: id,
        authorId: "u-coordinador", type: "ASIGNACION",
        description: assigneeId === "u-coordinador"
          ? "Marta se asignó la incidencia"
          : `Marta asignó la incidencia a ${agente}`,
        createdAt: iso(masHoras(creada, 1)),
      });
      actividades.push({
        id: `seed-historica-act-${pad(num)}-encurso`, ticketId: id,
        authorId: assigneeId, type: "ESTADO",
        description: `${agente} cambió el estado a En curso`,
        createdAt: iso(masHoras(creada, 1)),
      });
    }
    if (i % 5 !== 3 && assigneeId) {
      const fechaComentario = resuelta
        ? masHoras(creada, Math.max(1, horasResolucion - 1))
        : masHoras(creada, 2);
      comentarios.push({
        id: `seed-historica-com-${pad(num)}`, ticketId: id,
        authorId: assigneeId,
        body: status === "RESUELTA" ? resolucion : "Estoy revisándolo y te aviso en cuanto tenga novedades.",
        createdAt: iso(fechaComentario),
      });
      actividades.push({
        id: `seed-historica-act-${pad(num)}-comentario`, ticketId: id,
        authorId: assigneeId, type: "COMENTARIO",
        description: `${agente} comentó en la incidencia`,
        createdAt: iso(fechaComentario),
      });
    }
    if (reabierta && resuelta) {
      const primeraResolucion = masHoras(creada, Math.max(4, horasResolucion - 30));
      actividades.push({
        id: `seed-historica-act-${pad(num)}-resuelta1`, ticketId: id,
        authorId: assigneeId, type: "ESTADO",
        description: `${agente} cambió el estado a Resuelta`,
        createdAt: iso(primeraResolucion),
      });
      actividades.push({
        id: `seed-historica-act-${pad(num)}-reapertura`, ticketId: id,
        authorId: creatorId, type: "REAPERTURA",
        description: `${cliente.split(" ")[0]} reabrió la incidencia: Sigue fallando. Volvió a pasar al día siguiente.`,
        createdAt: iso(masHoras(primeraResolucion, 20)),
      });
    }
    if (status === "RESUELTA" && resuelta) {
      actividades.push({
        id: `seed-historica-act-${pad(num)}-resuelta`, ticketId: id,
        authorId: assigneeId, type: "ESTADO",
        description: `${agente} cambió el estado a Resuelta`,
        createdAt: iso(resuelta),
      });
    }

    if (envioTipo && assigneeId) {
      const entregado = status === "RESUELTA";
      const envioId = `seed-historica-envio-${pad(num)}`;
      envios.push({
        id: envioId, type: envioTipo,
        status: entregado ? "ENTREGADO" : "ENVIADO",
        tracking: `DEMO-HIST-${pad(num)}`,
        note: `Equipo de sustitución para la avería ${contexto}.`,
        ticketId: id, authorId: assigneeId,
        createdAt: iso(masHoras(creada, 4)),
        updatedAt: iso(entregado ? masHoras(creada, Math.max(6, horasResolucion - 2)) : masHoras(creada, 8)),
        shippedAt: iso(masHoras(creada, 6)),
        deliveredAt: entregado ? iso(masHoras(creada, Math.max(6, horasResolucion - 2))) : null,
      });
      actividades.push({
        id: `seed-historica-act-${pad(num)}-envio`, ticketId: id,
        authorId: assigneeId, type: "ENVIO",
        description: `${agente} registró un envío de ${envioTipo.toLowerCase()} (${entregado ? "Entregado" : "Enviado"}) · seguimiento DEMO-HIST-${pad(num)}`,
        createdAt: iso(masHoras(creada, 6)),
      });
    }

    if (i % 6 === 2 && assigneeId) {
      const llamadaId = `seed-historica-call-${pad(num)}`;
      const outcome = esInteraccion
        ? "RESUELTA_EN_LLAMADA"
        : i % 12 === 8 ? "ESCALADA_N2" : "INCIDENCIA_CREADA";
      llamadas.push({
        id: llamadaId,
        direction: i % 2 ? "SALIENTE" : "ENTRANTE",
        category: tipificacion, outcome,
        customer: cliente,
        summary: esInteraccion
          ? `${tituloBase}. ${resolucion}`
          : `${tituloBase}. Se comprobó en llamada y quedó registrada la incidencia.`,
        nextAction: status === "RESUELTA" ? "Ninguna; queda registrado por si vuelve a pasar." : "Seguir la incidencia y avisar al cliente.",
        durationMin: 3 + (i % 14),
        agentId: assigneeId, ticketId: id,
        createdAt: iso(masHoras(creada, 1)),
        updatedAt: iso(masHoras(creada, 1)),
      });
      actividades.push({
        id: `seed-historica-act-${pad(num)}-llamada`, ticketId: id,
        authorId: assigneeId, type: "LLAMADA",
        description: `${agente} registró una llamada (${tipificacion}) · ${outcome}`,
        createdAt: iso(masHoras(creada, 1)),
      });
    }
    void reciente;
  });

  return { tickets, comentarios, actividades, envios, llamadas };
}
