const test = require('node:test');
const assert = require('node:assert/strict');
const { crearEntorno } = require('./entorno');

const { g } = crearEntorno();
const CONFIG = { dias: 'Lun, Mar, Mié, Jue, Vie', horaDesde: '09:00', horaHasta: '20:00' };

test('normalizarTelefono: formatos argentinos habituales', () => {
  const n = (t) => g.normalizarTelefono(t, '54', '11');
  assert.equal(n('11 1234-5678'), '5491112345678');
  assert.equal(n('11 15 1234-5678'), '5491112345678');
  assert.equal(n('011 15-1234-5678'), '5491112345678');
  assert.equal(n('15 1234 5678'), '5491112345678');
  assert.equal(n('1234-5678'), '5491112345678');
  assert.equal(n('+54 9 11 1234-5678'), '5491112345678');
  assert.equal(n('+54 11 1234 5678'), '5491112345678');
  assert.equal(n('5491112345678'), '5491112345678');
  assert.equal(n('0351 15 412-3456'), '5493514123456');
  assert.equal(n('2994 15 123456'), '5492994123456');
  assert.equal(n('+34 612 345 678'), '34612345678');
  assert.equal(n('123'), '');
  assert.equal(n(''), '');
});

test('normalizarTelefono: otros países', () => {
  assert.equal(g.normalizarTelefono('099 123 456', '598', ''), '59899123456');
});

test('linkWhatsApp y completarPlantilla', () => {
  const texto = g.completarPlantilla('Hola {nombre}, turno el {fecha} {otra}', { nombre: 'Ana', fecha: '05/12/2026' });
  assert.equal(texto, 'Hola Ana, turno el 05/12/2026 {otra}');
  assert.equal(g.linkWhatsApp('5491112345678', 'Hola ¿todo bien?'),
    'https://wa.me/5491112345678?text=Hola%20%C2%BFtodo%20bien%3F');
  assert.equal(g.linkWhatsApp('', 'x'), '');
});

test('horas, fechas y días', () => {
  assert.equal(g.parseHora('9:05'), 545);
  assert.equal(g.parseHora('09:05:00'), 545);
  assert.equal(g.parseHora('18'), 1080);
  assert.ok(Number.isNaN(g.parseHora('25:00')));
  assert.ok(Number.isNaN(g.parseHora('hola')));
  assert.equal(g.formatHora(545), '09:05');
  assert.equal(g.formatearFecha(g.parseFechaISO('2026-12-05')), '05/12/2026');
  assert.equal(g.parseFechaISO('2026-02-31'), null);
  assert.equal(g.fechaISO(g.parseFechaTexto('7/3/2027')), '2027-03-07');
  assert.equal(JSON.stringify(g.parseDias('Lun, Mié, sabado, Domingo')), '[1,3,6,0]');
  assert.equal(g.iniciales('María José Pérez'), 'M. J. P.');
});

test('validarTurno: horario de atención, superposición y forzar', () => {
  const lunes = g.parseFechaISO('2030-01-07'); // lunes
  const base = { paciente: 'Ana', telefono: '5491112345678', fecha: lunes, inicioMin: 600, duracion: 50 };
  const ahora = new Date(2029, 0, 1);
  assert.deepEqual([...g.validarTurno(base, CONFIG, [], { ahora })], []);

  const sabado = g.parseFechaISO('2030-01-05');
  assert.match(g.validarTurno({ ...base, fecha: sabado }, CONFIG, [], { ahora })[0], /no es un día de atención/);
  assert.match(g.validarTurno({ ...base, inicioMin: 19 * 60 + 30 }, CONFIG, [], { ahora })[0], /fuera del horario/);
  assert.equal(g.validarTurno({ ...base, fecha: sabado }, CONFIG, [], { ahora, forzar: true }).length, 0);

  const otro = { id: 'X', paciente: 'Beto', activo: true,
    inicio: new Date(2030, 0, 7, 10, 30), fin: new Date(2030, 0, 7, 11, 20) };
  assert.match(g.validarTurno(base, CONFIG, [otro], { ahora })[0], /Se superpone con el turno de Beto \(10:30 a 11:20\)/);
  // Forzar NO permite superponer turnos; un turno cancelado no ocupa lugar; el propio turno no choca consigo.
  assert.equal(g.validarTurno(base, CONFIG, [otro], { ahora, forzar: true }).length, 1);
  assert.equal(g.validarTurno(base, CONFIG, [{ ...otro, activo: false }], { ahora }).length, 0);
  assert.equal(g.validarTurno({ ...base, id: 'X' }, CONFIG, [otro], { ahora }).length, 0);
  // Termina justo cuando empieza el otro: no se superpone.
  assert.equal(g.validarTurno({ ...base, inicioMin: 9 * 60 + 40 }, CONFIG, [otro], { ahora }).length, 0);

  assert.match(g.validarTurno(base, CONFIG, [], { ahora: new Date(2031, 0, 1) })[0], /ya pasaron/);
  assert.match(g.validarTurno({ ...base, telefono: '' }, CONFIG, [], { ahora })[0], /teléfono/);
});
