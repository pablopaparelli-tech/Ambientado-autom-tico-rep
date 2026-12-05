const test = require('node:test');
const assert = require('node:assert/strict');
const { crearEntorno } = require('./entorno');

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const enDias = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
/** Próximo día hábil (lunes a viernes) a partir de dentro de 3 días. */
const diaHabil = () => { let d = enDias(3); while ([0, 6].includes(d.getDay())) d = new Date(d.getTime() + 864e5); return d; };

function nuevo(e, extra) {
  return e.g.guardarTurno({ paciente: 'Ana Gómez', telefono: '11 15 1234-5678', fecha: iso(diaHabil()),
    hora: '10:00', duracion: '50', tipo: 'Sesión', notas: '', ...extra });
}

test('alta: guarda el turno, crea el evento, registra al paciente y arma el aviso', () => {
  const e = crearEntorno();
  const r = nuevo(e);
  assert.equal(r.ok, true, JSON.stringify(r.errores));
  assert.match(r.linkAviso, /^https:\/\/wa\.me\/5491112345678\?text=Hola%20Ana!/);

  const [t] = e.g.leerTurnos_();
  assert.equal(t.estado, 'Asignado');
  assert.equal(t.confirmacion, 'Pendiente');
  assert.equal(t.horaFin, '10:50');
  assert.equal(t.telefono, '5491112345678');
  assert.equal(e.calendario.eventos.size, 1);
  assert.equal(e.calendario.getEventById(t.eventoId).titulo, 'Sesión - A. G.'); // privacidad por defecto
  assert.equal(e.pacientes.getLastRow(), 2);

  e.g.marcarEnviado(t.id, 'aviso');
  assert.match(e.g.buscarTurno_(t.id).aviso, /^Enviado/);
  assert.equal(e.g.pendientesWhatsApp().avisos.length, 0);
});

test('alta: rechaza superposiciones y conflictos con Calendar (salvo "Guardar igual")', () => {
  const e = crearEntorno();
  nuevo(e);
  const choque = nuevo(e, { paciente: 'Beto', hora: '10:30' });
  assert.equal(choque.ok, false);
  assert.match(choque.errores[0], /Se superpone con el turno de Ana Gómez/);

  const d = diaHabil();
  e.calendario.crearEvento('Dentista', new Date(d.getFullYear(), d.getMonth(), d.getDate(), 15), new Date(d.getFullYear(), d.getMonth(), d.getDate(), 16));
  e.calendario.crearEvento('Feriado', new Date(d.getFullYear(), d.getMonth(), d.getDate()), new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), true);
  const conCalendar = nuevo(e, { paciente: 'Beto', hora: '15:30' });
  assert.equal(conCalendar.ok, false);
  assert.match(conCalendar.errores[0], /Dentista/);
  assert.doesNotMatch(conCalendar.errores[0], /Feriado/); // los eventos de día completo no bloquean
  assert.equal(nuevo(e, { paciente: 'Beto', hora: '15:30', forzar: true }).ok, true);
  assert.equal(nuevo(e, { paciente: 'Carla', hora: '12:00' }).ok, true);
});

test('modificación: al cambiar el horario se mueve el evento y hay que volver a avisar', () => {
  const e = crearEntorno();
  const { id } = nuevo(e);
  e.g.marcarEnviado(id, 'aviso');
  e.g.registrarRespuesta(id, 'Confirma');

  const r = nuevo(e, { id, hora: '11:00' });
  assert.equal(r.ok, true, JSON.stringify(r.errores));
  assert.ok(r.linkAviso);
  const t = e.g.buscarTurno_(id);
  assert.equal(t.horaInicio, '11:00');
  assert.equal(t.estado, 'Asignado');
  assert.equal(t.aviso, '');
  assert.equal(e.calendario.eventos.size, 1);
  assert.equal(e.calendario.getEventById(t.eventoId).inicio.getHours(), 11);

  // Cambiar solo las notas no exige un nuevo aviso.
  const soloNotas = nuevo(e, { id, hora: '11:00', notas: 'Trae informe' });
  assert.equal(soloNotas.linkAviso, '');
});

test('recordatorio del día anterior: aparece en el panel, sale en el email y se registra la respuesta', () => {
  const e = crearEntorno();
  const manana = e.g.guardarTurno({ paciente: 'Dora Paz', telefono: '0351 15 412-3456', fecha: iso(enDias(1)),
    hora: '18:00', duracion: '50', tipo: 'Sesión', forzar: true });
  assert.equal(manana.ok, true, JSON.stringify(manana.errores));
  nuevo(e); // otro turno, no es de mañana

  const p = e.g.pendientesWhatsApp();
  assert.equal(p.recordatorios.length, 1);
  assert.match(decodeURIComponent(p.recordatorios[0].link), /Te recuerdo tu turno de mañana .* a las 18:00 hs/);

  e.g.enviarResumenDiario({ triggerUid: 'diario' });
  assert.equal(e.emails.length, 1);
  assert.match(e.emails[0].subject, /1 recordatorio/);
  assert.match(e.emails[0].htmlBody, /wa\.me\/5493514123456/);
  assert.match(e.g.buscarTurno_(manana.id).recordatorio, /^Preparado/);

  e.g.marcarEnviado(manana.id, 'recordatorio');
  assert.equal(e.g.pendientesWhatsApp().recordatorios[0].enviado, true);

  e.g.registrarRespuesta(manana.id, 'Confirma');
  assert.equal(e.g.buscarTurno_(manana.id).estado, 'Confirmado');
});

test('si el paciente responde que no asiste, el turno se libera solo', () => {
  const e = crearEntorno();
  const { id } = nuevo(e);
  const r = e.g.registrarRespuesta(id, 'Cancela');
  assert.equal(r.estado, 'Cancelado por paciente');
  const t = e.g.buscarTurno_(id);
  assert.equal(t.confirmacion, 'Cancela');
  assert.equal(t.eventoId, '');
  assert.equal(e.calendario.eventos.size, 0);
  assert.equal(nuevo(e, { paciente: 'Beto' }).ok, true, 'el horario quedó libre');
});

test('cancelación por el consultorio: libera el horario y queda pendiente avisar al paciente', () => {
  const e = crearEntorno();
  const { id } = nuevo(e);
  const r = e.g.cancelarTurno(id, 'consultorio', 'Por enfermedad.');
  assert.equal(r.estado, 'Cancelado por consultorio');
  assert.match(decodeURIComponent(r.link), /quedó cancelado\. Por enfermedad\./);
  assert.equal(e.calendario.eventos.size, 0);
  assert.equal(e.g.pendientesWhatsApp().cancelaciones.length, 1);
  e.g.marcarEnviado(id, 'cancelacion');
  assert.equal(e.g.pendientesWhatsApp().cancelaciones.length, 0);
  assert.throws(() => e.g.cancelarTurno(id, 'consultorio', ''), /ya está/);
  assert.throws(() => nuevo(e, { id }), /no se puede modificar/);
});
