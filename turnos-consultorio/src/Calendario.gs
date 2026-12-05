/** Sincronización de turnos con Google Calendar. */

function calendario_(config) {
  var id = String(config.calendarId || '').trim();
  if (!id || id === 'primary') return CalendarApp.getDefaultCalendar();
  var cal = CalendarApp.getCalendarById(id);
  if (!cal) throw new Error('No encuentro el calendario "' + id + '". Revisá el ID en la hoja Configuración.');
  return cal;
}

function tituloEvento_(turno, config) {
  var nombre = nombreEnCalendar_(config) ? turno.paciente : iniciales(turno.paciente);
  return turno.tipo + ' - ' + nombre;
}

function descripcionEvento_(turno) {
  var lineas = ['Paciente: ' + turno.paciente, 'WhatsApp: +' + turno.telefono];
  if (turno.notas) lineas.push('Notas: ' + turno.notas);
  lineas.push('', 'Turno ' + turno.id + ' (gestionado desde la planilla de turnos; modificalo desde ahí).');
  return lineas.join('\n');
}

/** Crea o actualiza el evento del turno. Devuelve el ID del evento. */
function guardarEvento_(eventoId, turno, config) {
  var cal = calendario_(config);
  var evento = eventoId ? cal.getEventById(eventoId) : null;
  if (evento) {
    evento.setTime(turno.inicio, turno.fin);
    evento.setTitle(tituloEvento_(turno, config));
    evento.setDescription(descripcionEvento_(turno));
  } else {
    evento = cal.createEvent(tituloEvento_(turno, config), turno.inicio, turno.fin, {
      description: descripcionEvento_(turno),
      location: config.direccion
    });
  }
  return evento.getId();
}

function borrarEvento_(eventoId, config) {
  if (!eventoId) return;
  var evento = calendario_(config).getEventById(eventoId);
  if (evento) evento.deleteEvent();
}

/** Títulos de los eventos que se superponen con el horario (sin contar eventos de día completo ni turnos propios). */
function eventosEnConflicto_(inicio, fin, config, idsPropios) {
  return calendario_(config).getEvents(inicio, fin).filter(function (ev) {
    return !ev.isAllDayEvent() && !idsPropios[ev.getId()];
  }).map(function (ev) {
    return '"' + ev.getTitle() + '" (' + Utilities.formatDate(ev.getStartTime(), zona_(), 'HH:mm') + ')';
  });
}
