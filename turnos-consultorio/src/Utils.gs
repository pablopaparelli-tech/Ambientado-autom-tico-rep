/**
 * Funciones puras: no usan servicios de Google, así que se pueden probar con Node
 * (ver tests/utils.test.js). Usan `var` y `function` para quedar en el ámbito global.
 */

var DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var ABREV_DIAS = { dom: 0, lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6 };

function soloDigitos(valor) {
  return String(valor == null ? '' : valor).replace(/\D/g, '');
}

/**
 * Convierte un teléfono como lo escribe una persona al formato internacional que usa
 * WhatsApp (solo dígitos). Para Argentina (54) agrega el 9 de celulares y quita el 0 y el 15.
 *   "11 15-1234-5678" -> "5491112345678"
 *   "0351 15 412-3456" -> "5493514123456"
 *   "15 1234 5678" (con código de área por defecto 11) -> "5491112345678"
 * Devuelve '' si no se puede interpretar.
 */
function normalizarTelefono(telefono, codigoPais, codigoArea) {
  var pais = soloDigitos(codigoPais) || '54';
  var area = soloDigitos(codigoArea).replace(/^0+/, '');
  var texto = String(telefono == null ? '' : telefono).trim();
  var d = soloDigitos(texto);
  if (!d) return '';

  var internacional = /^(\+|00)/.test(texto);
  if (internacional) {
    d = d.replace(/^00/, '');
    if (d.indexOf(pais) !== 0) return d.length >= 8 ? d : ''; // número de otro país: tal cual
    d = d.slice(pais.length);
  } else if (d.indexOf(pais) === 0 && d.length >= pais.length + 10) {
    d = d.slice(pais.length); // escrito con código de país pero sin "+"
  }

  if (pais !== '54') {
    d = d.replace(/^0+/, '');
    return d.length >= 6 ? pais + d : '';
  }

  // --- Argentina ---
  if (d.charAt(0) === '9' && d.length === 11) d = d.slice(1); // ya venía con el 9 de celular
  d = d.replace(/^0+/, '');
  if (d.length === 12) {
    // Código de área (2 a 4 dígitos) + "15" + número: se quita el 15.
    for (var i = 2; i <= 4; i++) {
      if (d.substr(i, 2) === '15') { d = d.slice(0, i) + d.slice(i + 2); break; }
    }
  }
  if (d.length === 10 && d.indexOf('15') === 0 && area) d = area + d.slice(2); // "15 1234 5678"
  else if (d.length < 10 && area && (area + d).length === 10) d = area + d; // sin código de área
  return d.length === 10 ? '549' + d : '';
}

function linkWhatsApp(telefonoNormalizado, texto) {
  var tel = soloDigitos(telefonoNormalizado);
  if (!tel) return '';
  return 'https://wa.me/' + tel + '?text=' + encodeURIComponent(texto || '');
}

/** Reemplaza {clave} por datos[clave]. Las claves desconocidas quedan como están. */
function completarPlantilla(plantilla, datos) {
  return String(plantilla || '').replace(/\{(\w+)\}/g, function (todo, clave) {
    return Object.prototype.hasOwnProperty.call(datos, clave) && datos[clave] != null
      ? String(datos[clave]) : todo;
  });
}

/** "9:05", "09:05", "9.05", "9" o "09:05:00" -> minutos desde medianoche. NaN si no es válida. */
function parseHora(texto) {
  var m = String(texto == null ? '' : texto).trim().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?$/);
  if (!m) return NaN;
  var h = Number(m[1]), min = Number(m[2] || 0);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

function formatHora(minutos) {
  var h = Math.floor(minutos / 60), m = minutos % 60;
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function dosDigitos_(n) { return (n < 10 ? '0' : '') + n; }

/** "2026-12-05" -> Date local (sin hora). null si no es válida. */
function parseFechaISO(texto) {
  var m = String(texto || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  var f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return f.getMonth() === Number(m[2]) - 1 ? f : null;
}

/** "05/12/2026" -> Date local. null si no es válida. */
function parseFechaTexto(texto) {
  var m = String(texto || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  var f = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return f.getMonth() === Number(m[2]) - 1 ? f : null;
}

function fechaISO(fecha) {
  return fecha.getFullYear() + '-' + dosDigitos_(fecha.getMonth() + 1) + '-' + dosDigitos_(fecha.getDate());
}

function formatearFecha(fecha) {
  return dosDigitos_(fecha.getDate()) + '/' + dosDigitos_(fecha.getMonth() + 1) + '/' + fecha.getFullYear();
}

function nombreDia(fecha) { return DIAS_SEMANA[fecha.getDay()]; }

function sumarDias(fecha, dias) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
}

function combinarFechaHora(fecha, minutos) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 0, minutos);
}

function seSuperponen(inicioA, finA, inicioB, finB) {
  return inicioA < finB && inicioB < finA;
}

/** "Lun, Mar, Mié" -> [1, 2, 3]. Acepta nombres completos y sin tildes. */
function parseDias(texto) {
  return String(texto || '').split(/[,;\s]+/).map(function (p) {
    var clave = p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().slice(0, 3);
    return ABREV_DIAS[clave];
  }).filter(function (n) { return n !== undefined; });
}

function primerNombre(nombre) {
  return String(nombre || '').trim().split(/\s+/)[0] || '';
}

function iniciales(nombre) {
  return String(nombre || '').trim().split(/\s+/).filter(String).map(function (p) {
    return p.charAt(0).toUpperCase() + '.';
  }).join(' ');
}

function escaparHtml(texto) {
  return String(texto == null ? '' : texto).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

/** Datos disponibles para las plantillas de mensajes. */
function datosMensaje(turno, config, motivo) {
  return {
    nombre: primerNombre(turno.paciente),
    paciente: turno.paciente,
    dia: nombreDia(turno.fecha),
    fecha: formatearFecha(turno.fecha),
    hora: turno.horaInicio,
    profesional: config.profesional,
    consultorio: config.consultorio,
    direccion: config.direccion,
    motivo: motivo || ''
  };
}

/**
 * Valida un turno nuevo o modificado. Devuelve una lista de errores (vacía si está todo bien).
 * turno:      {id, paciente, telefono (normalizado), fecha: Date, inicioMin, duracion}
 * existentes: [{id, paciente, inicio: Date, fin: Date, activo}]
 * opciones:   {forzar: bool (permite fuera de horario), ahora: Date}
 */
function validarTurno(turno, config, existentes, opciones) {
  opciones = opciones || {};
  var errores = [];
  if (!String(turno.paciente || '').trim()) errores.push('Falta el nombre del paciente.');
  if (!turno.telefono) errores.push('El teléfono no es válido para WhatsApp. Escribilo con código de área, por ejemplo 11 1234-5678.');
  if (!turno.fecha) errores.push('La fecha no es válida.');
  if (isNaN(turno.inicioMin)) errores.push('La hora no es válida.');
  var duracion = Number(turno.duracion);
  if (!(duracion >= 5 && duracion <= 480)) errores.push('La duración debe estar entre 5 y 480 minutos.');
  if (errores.length) return errores;

  var inicio = combinarFechaHora(turno.fecha, turno.inicioMin);
  var fin = new Date(inicio.getTime() + duracion * 60000);
  var finMin = turno.inicioMin + duracion;

  if (opciones.ahora && inicio < opciones.ahora) errores.push('La fecha y hora del turno ya pasaron.');
  if (finMin > 24 * 60) errores.push('El turno no puede terminar después de la medianoche.');

  if (!opciones.forzar) {
    var dias = parseDias(config.dias);
    if (dias.length && dias.indexOf(turno.fecha.getDay()) === -1) {
      errores.push('El ' + nombreDia(turno.fecha) + ' no es un día de atención (' + config.dias + ').');
    }
    var desde = parseHora(config.horaDesde), hasta = parseHora(config.horaHasta);
    if (!isNaN(desde) && !isNaN(hasta) && (turno.inicioMin < desde || finMin > hasta)) {
      errores.push('El turno queda fuera del horario de atención (' + config.horaDesde + ' a ' + config.horaHasta + ').');
    }
  }

  (existentes || []).forEach(function (t) {
    if (!t.activo || !t.inicio || !t.fin || (turno.id && t.id === turno.id)) return;
    if (seSuperponen(inicio, fin, t.inicio, t.fin)) {
      var hIni = formatHora(t.inicio.getHours() * 60 + t.inicio.getMinutes());
      var hFin = formatHora(t.fin.getHours() * 60 + t.fin.getMinutes());
      errores.push('Se superpone con el turno de ' + t.paciente + ' (' + hIni + ' a ' + hFin + ').');
    }
  });
  return errores;
}
