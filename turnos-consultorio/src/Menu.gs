/** Menú, pantallas, instalación y activadores. */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Turnos')
    .addItem('➕ Nuevo turno', 'mostrarNuevoTurno')
    .addItem('✏️ Modificar turno seleccionado', 'mostrarModificarTurno')
    .addItem('❌ Cancelar turno seleccionado', 'mostrarCancelarTurno')
    .addItem('🗑️ Dar de baja turno seleccionado', 'darDeBajaSeleccionado')
    .addSeparator()
    .addItem('💬 Panel de WhatsApp', 'mostrarPanelWhatsApp')
    .addItem('📧 Enviarme el resumen ahora', 'enviarResumenDiario')
    .addSeparator()
    .addItem('⚙️ Configurar / reinstalar', 'configurarSistema')
    .addToUi();
}

function include(nombre) {
  return HtmlService.createHtmlOutputFromFile(nombre).getContent();
}

function plantilla_(archivo, turnoId) {
  var t = HtmlService.createTemplateFromFile(archivo);
  t.turnoId = turnoId || '';
  return t.evaluate();
}

function mostrarNuevoTurno() {
  SpreadsheetApp.getUi().showSidebar(plantilla_('Formulario').setTitle('Nuevo turno'));
}

function mostrarModificarTurno() {
  var id = idSeleccionado_();
  if (id) SpreadsheetApp.getUi().showSidebar(plantilla_('Formulario', id).setTitle('Modificar turno'));
}

function mostrarCancelarTurno() {
  var id = idSeleccionado_();
  if (id) SpreadsheetApp.getUi().showModalDialog(plantilla_('Cancelar', id).setWidth(420).setHeight(420), 'Cancelar turno');
}

function mostrarPanelWhatsApp() {
  SpreadsheetApp.getUi().showModalDialog(plantilla_('Panel').setWidth(720).setHeight(560), 'Panel de WhatsApp');
}

/**
 * Activador instalable "al editar": cuando cambiás a mano la Confirmación o el Estado de un turno,
 * actualiza el resto (y libera el horario en Calendar si se cancela).
 */
function alEditar(e) {
  try {
    var r = e.range;
    var hoja = r.getSheet();
    if (hoja.getName() !== HOJA_TURNOS || r.getRow() < 2 || r.getNumRows() > 1 || r.getNumColumns() > 1) return;
    var col = r.getColumn();
    if (col !== COL.CONFIRMACION && col !== COL.ESTADO) return;
    var id = String(hoja.getRange(r.getRow(), COL.ID).getDisplayValue()).trim();
    if (!id) return;
    var valor = String(e.value == null ? '' : e.value).trim();
    var anterior = String(e.oldValue == null ? '' : e.oldValue).trim();

    if (col === COL.CONFIRMACION) {
      // Al escribir la celda ya cambió, pero el estado sigue activo: registrarRespuesta lo resuelve.
      if (valor === CONFIRMACION.CONFIRMA || valor === CONFIRMACION.CANCELA) {
        var res = registrarRespuesta(id, valor);
        SpreadsheetApp.getActive().toast(valor === CONFIRMACION.CANCELA
          ? 'Turno cancelado por el paciente: horario liberado.' + (res.advertencia ? ' ' + res.advertencia : '')
          : 'Asistencia confirmada.', 'Turnos');
      }
      return;
    }

    // Columna Estado.
    var t = buscarTurno_(id);
    var config = getConfig_();
    if (ESTADOS_CANCELADOS.indexOf(valor) !== -1 && ESTADOS_ACTIVOS.indexOf(anterior) !== -1) {
      borrarEvento_(t.eventoId, config);
      var cambios = { EVENTO: '' };
      if (valor === ESTADO.CANC_PACIENTE) cambios.CONFIRMACION = CONFIRMACION.CANCELA;
      escribir_(t.fila, cambios);
      SpreadsheetApp.getActive().toast('Turno cancelado: horario liberado en Calendar.', 'Turnos');
    } else if (ESTADOS_ACTIVOS.indexOf(valor) !== -1 && ESTADOS_CANCELADOS.indexOf(anterior) !== -1 && t.inicio) {
      // Se reactivó un turno cancelado: se vuelve a agendar.
      t.fin = t.fin || new Date(t.inicio.getTime() + t.duracion * 60000);
      escribir_(t.fila, { EVENTO: guardarEvento_('', t, config), CONFIRMACION: CONFIRMACION.PENDIENTE });
      SpreadsheetApp.getActive().toast('Turno reactivado y agendado otra vez en Calendar.', 'Turnos');
    }
  } catch (err) {
    SpreadsheetApp.getActive().toast('Error: ' + err.message, 'Turnos', 10);
  }
}

// ---------- Instalación ----------

function configurarSistema() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(Session.getScriptTimeZone());
  crearHojaConfig_(ss);
  crearHojaTurnos_(ss);
  crearHojaPacientes_(ss);
  borrarHojaVacia_(ss);
  instalarActivadores_(ss);
  ss.setActiveSheet(ss.getSheetByName(HOJA_TURNOS));
  SpreadsheetApp.getUi().alert('Listo',
    'La planilla está configurada.\n\n' +
    '1. Completá tus datos en la hoja "' + HOJA_CONFIG + '".\n' +
    '2. Cargá turnos desde Turnos > Nuevo turno.\n' +
    '3. Todos los días a las ' + getConfig_().horaResumen + ' hs vas a recibir un email con los ' +
    'recordatorios de mañana listos para enviar por WhatsApp.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function crearHojaConfig_(ss) {
  var hoja = ss.getSheetByName(HOJA_CONFIG) || ss.insertSheet(HOJA_CONFIG);
  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, 3).setValues([['Parámetro', 'Valor', 'Ayuda']]).setFontWeight('bold');
    hoja.setFrozenRows(1);
  }
  var existentes = hoja.getLastRow() > 1
    ? hoja.getRange(2, 1, hoja.getLastRow() - 1, 1).getDisplayValues().map(function (f) { return String(f[0]).trim(); })
    : [];
  hoja.getRange('B:B').setNumberFormat('@');
  // Solo agrega los parámetros que faltan: nunca pisa lo que ya cargaste.
  CONFIG_DEFS.forEach(function (d) {
    if (existentes.indexOf(d.label) === -1) hoja.appendRow([d.label, d.def, d.help || '']);
  });
  hoja.setColumnWidth(1, 260);
  hoja.setColumnWidth(2, 460);
  hoja.setColumnWidth(3, 380);
  hoja.getRange('B:C').setWrap(true);
  hoja.getRange('A:C').setVerticalAlignment('top');
  hoja.getRange('C:C').setFontColor('#666666');
}

function crearHojaTurnos_(ss) {
  var hoja = ss.getSheetByName(HOJA_TURNOS) || ss.insertSheet(HOJA_TURNOS, 0);
  var n = COLUMNAS_TURNOS.length;
  hoja.getRange(1, 1, 1, n).setValues([COLUMNAS_TURNOS])
    .setFontWeight('bold').setBackground('#e8eaf6');
  hoja.setFrozenRows(1);
  var max = hoja.getMaxRows();
  var columna = function (c) { return hoja.getRange(2, c, max - 1, 1); };
  columna(COL.FECHA).setNumberFormat('dd/MM/yyyy');
  [COL.INICIO, COL.FIN, COL.TELEFONO].forEach(function (c) { columna(c).setNumberFormat('@'); });
  [COL.CREADO, COL.ACTUALIZADO].forEach(function (c) { columna(c).setNumberFormat('dd/MM/yyyy HH:mm'); });

  var lista = function (valores) {
    return SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build();
  };
  var estados = Object.keys(ESTADO).map(function (k) { return ESTADO[k]; });
  var confirmaciones = Object.keys(CONFIRMACION).map(function (k) { return CONFIRMACION[k]; });
  columna(COL.ESTADO).setDataValidation(lista(estados));
  columna(COL.CONFIRMACION).setDataValidation(lista(confirmaciones));
  columna(COL.TIPO).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TIPOS_TURNO, true).setAllowInvalid(true).build());

  var datos = hoja.getRange(2, 1, max - 1, n);
  var letraEstado = columnaALetra_(COL.ESTADO);
  var regla = function (formula, fondo, texto) {
    var b = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula).setRanges([datos]).setBackground(fondo);
    if (texto) b.setFontColor(texto);
    return b.build();
  };
  hoja.setConditionalFormatRules([
    regla('=$' + letraEstado + '2="' + ESTADO.CONFIRMADO + '"', '#d9f2e3'),
    regla('=OR($' + letraEstado + '2="' + ESTADO.CANC_PACIENTE + '",$' + letraEstado + '2="' + ESTADO.CANC_CONSULTORIO + '")', '#f1f1f1', '#9e9e9e'),
    regla('=$' + letraEstado + '2="' + ESTADO.AUSENTE + '"', '#fde2e1')
  ]);

  var anchos = { ID: 80, FECHA: 90, INICIO: 70, FIN: 70, DURACION: 70, PACIENTE: 200, TELEFONO: 130, TIPO: 130,
    ESTADO: 170, CONFIRMACION: 100, AVISO: 120, RECORDATORIO: 120, AVISO_CANCEL: 120, MOTIVO: 180, NOTAS: 220 };
  Object.keys(anchos).forEach(function (k) { hoja.setColumnWidth(COL[k], anchos[k]); });
  hoja.hideColumns(COL.EVENTO);
}

function crearHojaPacientes_(ss) {
  var hoja = ss.getSheetByName(HOJA_PACIENTES) || ss.insertSheet(HOJA_PACIENTES);
  hoja.getRange(1, 1, 1, COLUMNAS_PACIENTES.length).setValues([COLUMNAS_PACIENTES])
    .setFontWeight('bold').setBackground('#e8eaf6');
  hoja.setFrozenRows(1);
  hoja.getRange('B:B').setNumberFormat('@');
  hoja.getRange('E:E').setNumberFormat('dd/MM/yyyy');
  hoja.setColumnWidth(1, 220);
  hoja.setColumnWidth(2, 140);
  hoja.setColumnWidth(3, 200);
  hoja.setColumnWidth(4, 300);
}

/** Borra la "Hoja 1" que trae una planilla nueva, si está vacía. */
function borrarHojaVacia_(ss) {
  ['Hoja 1', 'Hoja1', 'Sheet1'].forEach(function (nombre) {
    var h = ss.getSheetByName(nombre);
    if (h && h.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(h);
  });
}

function instalarActivadores_(ss) {
  var funciones = ['alEditar', 'enviarResumenDiario'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (funciones.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('alEditar').forSpreadsheet(ss).onEdit().create();
  var hora = Math.min(23, Math.max(0, parseInt(getConfig_().horaResumen, 10) || 9));
  ScriptApp.newTrigger('enviarResumenDiario').timeBased().atHour(hora).everyDays(1)
    .inTimezone(Session.getScriptTimeZone()).create();
}

function columnaALetra_(n) {
  var s = '';
  while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
