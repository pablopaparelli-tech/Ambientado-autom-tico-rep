/** Mensajes de WhatsApp pendientes y resumen diario por email. */

function itemWhatsApp_(t, texto, extra) {
  var item = turnoParaCliente_(t);
  item.link = linkWhatsApp(t.telefono, texto);
  Object.keys(extra || {}).forEach(function (k) { item[k] = extra[k]; });
  return item;
}

/**
 * Mensajes para enviar ahora:
 *  - avisos: turnos futuros cuyo aviso de asignación no se envió
 *  - recordatorios: turnos de mañana (con estado de envío y confirmación)
 *  - cancelaciones: turnos cancelados por el consultorio sin avisar al paciente
 */
function pendientesWhatsApp() {
  var config = getConfig_();
  var ahora = new Date();
  var manana = sumarDias(ahora, 1);
  var claveManana = fechaISO(manana);
  var turnos = leerTurnos_();
  var mensaje = function (plantilla, t) { return completarPlantilla(plantilla, datosMensaje(t, config, t.motivo)); };

  return {
    fechaManana: nombreDia(manana) + ' ' + formatearFecha(manana),
    avisos: turnos.filter(function (t) {
      return esActivo_(t) && t.inicio && t.inicio > ahora && !yaEnviado_(t.aviso);
    }).map(function (t) { return itemWhatsApp_(t, mensaje(config.msgAsignado, t)); }),
    recordatorios: turnos.filter(function (t) {
      return esActivo_(t) && t.fecha && fechaISO(t.fecha) === claveManana;
    }).map(function (t) {
      return itemWhatsApp_(t, mensaje(config.msgRecordatorio, t), { enviado: yaEnviado_(t.recordatorio) });
    }),
    cancelaciones: turnos.filter(function (t) {
      return t.estado === ESTADO.CANC_CONSULTORIO && t.inicio && t.inicio > ahora && !yaEnviado_(t.avisoCancel);
    }).map(function (t) { return itemWhatsApp_(t, mensaje(config.msgCancelacion, t)); })
  };
}

/**
 * Se ejecuta todos los días (activador) y te manda un email con los recordatorios de mañana,
 * cada uno con su link de WhatsApp listo para enviar. También se puede correr desde el menú.
 */
function enviarResumenDiario(e) {
  var manual = !e || !e.triggerUid;
  var config = getConfig_();
  var p = pendientesWhatsApp();
  var recordatorios = p.recordatorios.filter(function (r) { return !r.enviado; });

  if (!recordatorios.length && !p.avisos.length && !p.cancelaciones.length) {
    if (manual) SpreadsheetApp.getActive().toast('No hay mensajes pendientes.', 'Turnos');
    return;
  }

  var seccion = function (titulo, items, textoBoton) {
    if (!items.length) return '';
    return '<h3 style="margin:20px 0 8px">' + escaparHtml(titulo) + '</h3>' +
      '<table cellpadding="6" style="border-collapse:collapse">' + items.map(function (i) {
        return '<tr style="border-bottom:1px solid #eee"><td><b>' + escaparHtml(i.horaInicio) + '</b></td>' +
          '<td>' + escaparHtml(i.paciente) + '<br><span style="color:#666">' + escaparHtml(i.dia + ' ' + i.fechaTexto) + '</span></td>' +
          '<td><a href="' + escaparHtml(i.link) + '" style="background:#25D366;color:#fff;padding:6px 12px;' +
          'border-radius:4px;text-decoration:none">' + textoBoton + '</a></td></tr>';
      }).join('') + '</table>';
  };

  var url = SpreadsheetApp.getActive().getUrl();
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">' +
    '<p>Hola! Estos son los mensajes de WhatsApp para enviar hoy. Tocá cada botón para abrir el chat ' +
    'con el mensaje ya escrito.</p>' +
    seccion('Recordatorios para mañana (' + p.fechaManana + ')', recordatorios, 'Enviar recordatorio') +
    seccion('Turnos asignados sin aviso', p.avisos, 'Enviar aviso') +
    seccion('Cancelaciones sin avisar', p.cancelaciones, 'Avisar cancelación') +
    '<p style="margin-top:24px">Cuando los pacientes respondan, registralo en la columna <b>Confirmación</b> ' +
    'o en <b>Turnos &gt; Panel de WhatsApp</b>. Si alguien cancela, el turno se libera solo.</p>' +
    '<p><a href="' + escaparHtml(url) + '">Abrir la planilla de turnos</a></p></div>';

  MailApp.sendEmail({
    to: config.emailResumen || Session.getEffectiveUser().getEmail(),
    subject: 'Turnos: ' + recordatorios.length + ' recordatorio(s) para mañana ' + p.fechaManana,
    htmlBody: html,
    name: config.consultorio
  });

  // Los recordatorios incluidos en el email quedan como "Preparado" hasta que se marquen como enviados.
  var hoja = hoja_(HOJA_TURNOS);
  leerTurnos_().forEach(function (t) {
    var incluido = recordatorios.some(function (r) { return r.id === t.id; });
    if (incluido && !t.recordatorio) hoja.getRange(t.fila, COL.RECORDATORIO).setValue('Preparado ' + sello_());
  });

  if (manual) SpreadsheetApp.getActive().toast('Resumen enviado por email.', 'Turnos');
}
