/** Alta, modificación, cancelación y baja de turnos. */

function hoja_(nombre) {
  var hoja = SpreadsheetApp.getActive().getSheetByName(nombre);
  if (!hoja) throw new Error('No existe la hoja "' + nombre + '". Ejecutá Turnos > Configurar / reinstalar.');
  return hoja;
}

function zona_() { return Session.getScriptTimeZone(); }

function sello_() { return Utilities.formatDate(new Date(), zona_(), 'dd/MM HH:mm'); }

function esActivo_(turno) { return ESTADOS_ACTIVOS.indexOf(turno.estado) !== -1; }

function yaEnviado_(valor) { return /^enviado/i.test(String(valor || '')); }

// ---------- Lectura ----------

function leerTurnos_() {
  var hoja = hoja_(HOJA_TURNOS);
  var filas = hoja.getLastRow() - 1;
  if (filas < 1) return [];
  var rango = hoja.getRange(2, 1, filas, COLUMNAS_TURNOS.length);
  var valores = rango.getValues();
  var textos = rango.getDisplayValues();
  return valores.map(function (v, i) { return filaATurno_(v, textos[i], i + 2); })
    .filter(function (t) { return t.id; });
}

function filaATurno_(v, d, fila) {
  var c = function (col) { return String(d[col - 1]).trim(); };
  var fechaCelda = v[COL.FECHA - 1];
  var fecha = fechaCelda instanceof Date ? fechaCelda : parseFechaTexto(c(COL.FECHA));
  var ini = parseHora(c(COL.INICIO));
  var fin = parseHora(c(COL.FIN));
  return {
    fila: fila,
    id: c(COL.ID),
    fecha: fecha,
    horaInicio: isNaN(ini) ? c(COL.INICIO) : formatHora(ini),
    horaFin: isNaN(fin) ? c(COL.FIN) : formatHora(fin),
    inicio: fecha && !isNaN(ini) ? combinarFechaHora(fecha, ini) : null,
    fin: fecha && !isNaN(fin) ? combinarFechaHora(fecha, fin) : null,
    duracion: Number(v[COL.DURACION - 1]) || 0,
    paciente: c(COL.PACIENTE),
    telefono: c(COL.TELEFONO),
    tipo: c(COL.TIPO),
    estado: c(COL.ESTADO),
    confirmacion: c(COL.CONFIRMACION),
    aviso: c(COL.AVISO),
    recordatorio: c(COL.RECORDATORIO),
    avisoCancel: c(COL.AVISO_CANCEL),
    motivo: c(COL.MOTIVO),
    eventoId: c(COL.EVENTO),
    notas: c(COL.NOTAS)
  };
}

function buscarTurno_(id) {
  var turno = leerTurnos_().filter(function (t) { return t.id === String(id); })[0];
  if (!turno) throw new Error('No se encontró el turno ' + id + '.');
  return turno;
}

/** Versión del turno apta para enviar al navegador (sin objetos Date). */
function turnoParaCliente_(t) {
  return {
    id: t.id, fecha: t.fecha ? fechaISO(t.fecha) : '', fechaTexto: t.fecha ? formatearFecha(t.fecha) : '',
    dia: t.fecha ? nombreDia(t.fecha) : '', horaInicio: t.horaInicio, horaFin: t.horaFin,
    duracion: t.duracion, paciente: t.paciente, telefono: t.telefono, tipo: t.tipo, estado: t.estado,
    confirmacion: t.confirmacion, notas: t.notas
  };
}

function escribir_(fila, cambios) {
  var hoja = hoja_(HOJA_TURNOS);
  Object.keys(cambios).forEach(function (campo) {
    hoja.getRange(fila, COL[campo]).setValue(cambios[campo]);
  });
  hoja.getRange(fila, COL.ACTUALIZADO).setValue(new Date());
}

function ordenarTurnos_() {
  var hoja = hoja_(HOJA_TURNOS);
  if (hoja.getLastRow() < 3) return;
  hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_TURNOS.length)
    .sort([{ column: COL.FECHA, ascending: true }, { column: COL.INICIO, ascending: true }]);
}

// ---------- Pacientes ----------

function leerPacientes_() {
  var hoja = SpreadsheetApp.getActive().getSheetByName(HOJA_PACIENTES);
  if (!hoja || hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, 2).getDisplayValues()
    .filter(function (f) { return String(f[0]).trim(); })
    .map(function (f) { return { nombre: String(f[0]).trim(), telefono: String(f[1]).trim() }; });
}

/** Agrega el paciente si es nuevo, o actualiza su teléfono si cambió. */
function registrarPaciente_(nombre, telefono) {
  var hoja = hoja_(HOJA_PACIENTES);
  var clave = nombre.trim().toLowerCase();
  var filas = hoja.getLastRow() - 1;
  var nombres = filas > 0 ? hoja.getRange(2, 1, filas, 2).getDisplayValues() : [];
  for (var i = 0; i < nombres.length; i++) {
    if (String(nombres[i][0]).trim().toLowerCase() === clave) {
      if (String(nombres[i][1]).trim() !== telefono) hoja.getRange(i + 2, 2).setValue(telefono);
      return;
    }
  }
  var fila = hoja.getLastRow() + 1;
  hoja.getRange(fila, 2).setNumberFormat('@');
  hoja.getRange(fila, 1, 1, COLUMNAS_PACIENTES.length).setValues([[nombre.trim(), telefono, '', '', new Date()]]);
}

// ---------- Funciones llamadas desde los formularios (HTML) ----------

function datosFormulario(id) {
  var config = getConfig_();
  return {
    duracion: Number(config.duracion) || 50,
    horaDesde: config.horaDesde,
    tipos: TIPOS_TURNO,
    pacientes: leerPacientes_(),
    turno: id ? turnoParaCliente_(buscarTurno_(id)) : null
  };
}

/**
 * Alta (form.id vacío) o modificación (form.id con valor) de un turno.
 * Devuelve {ok, errores} o {ok, id, resumen, linkAviso, advertencias}.
 */
function guardarTurno(form) {
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var config = getConfig_();
    var fecha = parseFechaISO(form.fecha);
    var inicioMin = parseHora(form.hora);
    var duracion = Number(form.duracion);
    var telefono = normalizarTelefono(form.telefono, config.codigoPais, config.codigoArea);
    var turnos = leerTurnos_();
    var previo = null;
    if (form.id) {
      previo = turnos.filter(function (t) { return t.id === form.id; })[0];
      if (!previo) throw new Error('No se encontró el turno ' + form.id + '.');
      if (!esActivo_(previo)) throw new Error('Ese turno está "' + previo.estado + '" y no se puede modificar. Cargá uno nuevo.');
    }

    var existentes = turnos.map(function (t) {
      return { id: t.id, paciente: t.paciente, inicio: t.inicio, fin: t.fin, activo: esActivo_(t) };
    });
    var errores = validarTurno(
      { id: form.id, paciente: form.paciente, telefono: telefono, fecha: fecha, inicioMin: inicioMin, duracion: duracion },
      config, existentes, { forzar: !!form.forzar, ahora: new Date() });
    if (errores.length) return { ok: false, errores: errores };

    var inicio = combinarFechaHora(fecha, inicioMin);
    var fin = new Date(inicio.getTime() + duracion * 60000);
    var advertencias = [];

    // Otros compromisos en Google Calendar (se ignoran los eventos de turnos activos).
    var propios = {};
    turnos.forEach(function (t) { if (t.eventoId && esActivo_(t)) propios[t.eventoId] = true; });
    try {
      var ocupados = eventosEnConflicto_(inicio, fin, config, propios);
      if (ocupados.length && !form.forzar) {
        return { ok: false, errores: ['En Google Calendar ya tenés en ese horario: ' + ocupados.join(', ') +
          '. Marcá "Guardar igual" si querés agendarlo de todas formas.'] };
      }
    } catch (e) {
      advertencias.push('No se pudo revisar Google Calendar: ' + e.message);
    }

    var datos = {
      paciente: String(form.paciente).trim(), telefono: telefono, fecha: fecha, inicio: inicio, fin: fin,
      horaInicio: formatHora(inicioMin), horaFin: formatHora(inicioMin + duracion), duracion: duracion,
      tipo: form.tipo || TIPOS_TURNO[0], notas: String(form.notas || '').trim()
    };
    registrarPaciente_(datos.paciente, telefono);

    var id, cambioHorario = true;
    if (previo) {
      id = previo.id;
      datos.id = id;
      cambioHorario = previo.inicio.getTime() !== inicio.getTime() || previo.fin.getTime() !== fin.getTime();
      var eventoId = previo.eventoId;
      try { eventoId = guardarEvento_(previo.eventoId, datos, config); }
      catch (e) { advertencias.push('No se pudo actualizar Google Calendar: ' + e.message); }
      var cambios = {
        FECHA: fecha, INICIO: datos.horaInicio, FIN: datos.horaFin, DURACION: duracion,
        PACIENTE: datos.paciente, TELEFONO: telefono, TIPO: datos.tipo, NOTAS: datos.notas, EVENTO: eventoId
      };
      if (cambioHorario) {
        // Turno reprogramado: hay que volver a avisar y a confirmar.
        cambios.ESTADO = ESTADO.ASIGNADO;
        cambios.CONFIRMACION = CONFIRMACION.PENDIENTE;
        cambios.AVISO = '';
        cambios.RECORDATORIO = '';
      }
      escribir_(previo.fila, cambios);
    } else {
      id = Utilities.getUuid().slice(0, 8).toUpperCase();
      datos.id = id;
      var nuevoEvento = '';
      try { nuevoEvento = guardarEvento_('', datos, config); }
      catch (e) { advertencias.push('El turno se guardó, pero no se pudo crear en Google Calendar: ' + e.message); }
      var hoja = hoja_(HOJA_TURNOS);
      var fila = hoja.getLastRow() + 1;
      var ahora = new Date();
      var valores = [];
      valores[COL.ID - 1] = id;
      valores[COL.FECHA - 1] = fecha;
      valores[COL.INICIO - 1] = datos.horaInicio;
      valores[COL.FIN - 1] = datos.horaFin;
      valores[COL.DURACION - 1] = duracion;
      valores[COL.PACIENTE - 1] = datos.paciente;
      valores[COL.TELEFONO - 1] = telefono;
      valores[COL.TIPO - 1] = datos.tipo;
      valores[COL.ESTADO - 1] = ESTADO.ASIGNADO;
      valores[COL.CONFIRMACION - 1] = CONFIRMACION.PENDIENTE;
      valores[COL.AVISO - 1] = '';
      valores[COL.RECORDATORIO - 1] = '';
      valores[COL.AVISO_CANCEL - 1] = '';
      valores[COL.MOTIVO - 1] = '';
      valores[COL.EVENTO - 1] = nuevoEvento;
      valores[COL.NOTAS - 1] = datos.notas;
      valores[COL.CREADO - 1] = ahora;
      valores[COL.ACTUALIZADO - 1] = ahora;
      // Horas y teléfono como texto, para que Sheets no los convierta.
      [COL.INICIO, COL.FIN, COL.TELEFONO].forEach(function (c) { hoja.getRange(fila, c).setNumberFormat('@'); });
      hoja.getRange(fila, 1, 1, valores.length).setValues([valores]);
    }
    ordenarTurnos_();

    var resumen = datos.paciente + ': ' + nombreDia(fecha) + ' ' + formatearFecha(fecha) + ', ' +
      datos.horaInicio + ' a ' + datos.horaFin + ' hs';
    return {
      ok: true, id: id, modificado: !!previo, cambioHorario: cambioHorario, resumen: resumen,
      advertencias: advertencias,
      linkAviso: cambioHorario ? linkWhatsApp(telefono, completarPlantilla(config.msgAsignado, datosMensaje(datos, config))) : ''
    };
  } finally {
    lock.releaseLock();
  }
}

function datosCancelacion(id) {
  var t = buscarTurno_(id);
  if (!esActivo_(t)) throw new Error('Ese turno ya está "' + t.estado + '".');
  return turnoParaCliente_(t);
}

/** Cancela un turno: cambia el estado, guarda el motivo y libera el horario en Calendar. */
function cancelarTurno(id, quien, motivo) {
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var t = buscarTurno_(id);
    if (!esActivo_(t)) throw new Error('Ese turno ya está "' + t.estado + '".');
    var estado = quien === 'paciente' ? ESTADO.CANC_PACIENTE : ESTADO.CANC_CONSULTORIO;
    var advertencia = liberarTurno_(t, estado, motivo);
    var config = getConfig_();
    return {
      ok: true, estado: estado, advertencia: advertencia,
      link: linkWhatsApp(t.telefono, completarPlantilla(config.msgCancelacion, datosMensaje(t, config, motivo)))
    };
  } finally {
    lock.releaseLock();
  }
}

/** Marca el turno como cancelado y borra el evento de Calendar. Devuelve una advertencia o ''. */
function liberarTurno_(t, estado, motivo) {
  var cambios = { ESTADO: estado, EVENTO: '' };
  if (motivo !== undefined) cambios.MOTIVO = motivo || '';
  if (estado === ESTADO.CANC_PACIENTE) cambios.CONFIRMACION = CONFIRMACION.CANCELA;
  var advertencia = '';
  try { borrarEvento_(t.eventoId, getConfig_()); }
  catch (e) { advertencia = 'No se pudo borrar el evento de Google Calendar: ' + e.message; cambios.EVENTO = t.eventoId; }
  escribir_(t.fila, cambios);
  return advertencia;
}

/** Registra la respuesta del paciente al recordatorio ('Confirma' o 'Cancela'). */
function registrarRespuesta(id, respuesta) {
  var t = buscarTurno_(id);
  if (!esActivo_(t)) return { ok: true, estado: t.estado };
  if (respuesta === CONFIRMACION.CONFIRMA) {
    escribir_(t.fila, { ESTADO: ESTADO.CONFIRMADO, CONFIRMACION: CONFIRMACION.CONFIRMA });
    return { ok: true, estado: ESTADO.CONFIRMADO };
  }
  if (respuesta === CONFIRMACION.CANCELA) {
    // El paciente no asiste: el turno se libera automáticamente.
    var advertencia = liberarTurno_(t, ESTADO.CANC_PACIENTE, t.motivo || 'Avisó que no asiste');
    return { ok: true, estado: ESTADO.CANC_PACIENTE, advertencia: advertencia };
  }
  throw new Error('Respuesta desconocida: ' + respuesta);
}

/** Anota que se envió un mensaje de WhatsApp. tipo: 'aviso' | 'recordatorio' | 'cancelacion'. */
function marcarEnviado(id, tipo) {
  var columna = { aviso: 'AVISO', recordatorio: 'RECORDATORIO', cancelacion: 'AVISO_CANCEL' }[tipo];
  if (!columna) throw new Error('Tipo de mensaje desconocido: ' + tipo);
  var cambios = {};
  cambios[columna] = 'Enviado ' + sello_();
  escribir_(buscarTurno_(id).fila, cambios);
  return true;
}

// ---------- Acciones del menú sobre el turno seleccionado ----------

function idSeleccionado_() {
  var hoja = SpreadsheetApp.getActiveSheet();
  var ui = SpreadsheetApp.getUi();
  if (hoja.getName() !== HOJA_TURNOS) {
    ui.alert('Primero andá a la hoja "' + HOJA_TURNOS + '" y hacé clic en una celda del turno.');
    return '';
  }
  var fila = hoja.getActiveRange().getRow();
  var id = fila > 1 ? String(hoja.getRange(fila, COL.ID).getDisplayValue()).trim() : '';
  if (!id) ui.alert('Hacé clic en una celda de la fila del turno y volvé a intentar.');
  return id;
}

function darDeBajaSeleccionado() {
  var id = idSeleccionado_();
  if (!id) return;
  var t = buscarTurno_(id);
  var ui = SpreadsheetApp.getUi();
  var resp = ui.alert('Dar de baja el turno',
    'Se va a ELIMINAR el turno de ' + t.paciente + ' (' + (t.fecha ? formatearFecha(t.fecha) : '') + ' ' +
    t.horaInicio + ' hs) de la planilla y de Google Calendar.\n\n' +
    'Usá esta opción para turnos cargados por error. Si el turno no se va a realizar, ' +
    'es mejor "Cancelar" para que quede registrado.\n\n¿Continuar?', ui.ButtonSet.YES_NO);
  if (resp !== ui.Button.YES) return;
  try { borrarEvento_(t.eventoId, getConfig_()); }
  catch (e) { ui.alert('Aviso: no se pudo borrar el evento de Calendar (' + e.message + '). Borralo a mano.'); }
  hoja_(HOJA_TURNOS).deleteRow(t.fila);
  SpreadsheetApp.getActive().toast('Turno dado de baja.', 'Turnos');
}
