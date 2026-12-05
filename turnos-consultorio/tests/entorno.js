// Carga los archivos .gs en un contexto de Node con imitaciones mínimas de los servicios de Google
// (planilla en memoria, Google Calendar, Lock, Utilities, Session), para probar el flujo completo.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src');
const pad = (n) => String(n).padStart(2, '0');
// Las fechas creadas dentro del contexto vm son de otro 'realm': no sirve instanceof.
const esFecha = (v) => Object.prototype.toString.call(v) === '[object Date]';
const textoCelda = (v) => (esFecha(v)
  ? `${pad(v.getDate())}/${pad(v.getMonth() + 1)}/${v.getFullYear()}`
  : v == null ? '' : String(v));

class Hoja {
  constructor(nombre) { this.nombre = nombre; this.filas = []; }
  getName() { return this.nombre; }
  getLastRow() { return this.filas.length; }
  getMaxRows() { return 1000; }
  celda(f, c) { return (this.filas[f - 1] || [])[c - 1]; }
  poner(f, c, v) {
    while (this.filas.length < f) this.filas.push([]);
    this.filas[f - 1][c - 1] = v;
  }
  getRange(f, c, nf = 1, nc = 1) {
    const hoja = this;
    const recorrer = (fn) => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => fn(f + i, c + j)));
    return {
      getValues: () => recorrer((a, b) => (hoja.celda(a, b) === undefined ? '' : hoja.celda(a, b))),
      getDisplayValues: () => recorrer((a, b) => textoCelda(hoja.celda(a, b))),
      getDisplayValue: () => textoCelda(hoja.celda(f, c)),
      getValue: () => hoja.celda(f, c),
      setValue: (v) => { hoja.poner(f, c, v); },
      setValues: (vals) => { vals.forEach((fila, i) => fila.forEach((v, j) => hoja.poner(f + i, c + j, v))); },
      setNumberFormat() { return this; },
      sort(criterios) {
        const bloque = hoja.filas.slice(f - 1, f - 1 + nf);
        bloque.sort((x, y) => {
          for (const { column, ascending } of criterios) {
            const a = x[column - 1], b = y[column - 1];
            const va = esFecha(a) ? a.getTime() : a, vb = esFecha(b) ? b.getTime() : b;
            if (va < vb) return ascending ? -1 : 1;
            if (va > vb) return ascending ? 1 : -1;
          }
          return 0;
        });
        hoja.filas.splice(f - 1, nf, ...bloque);
      }
    };
  }
  appendRow(v) { this.filas.push(v.slice()); }
  deleteRow(f) { this.filas.splice(f - 1, 1); }
}

class Calendario {
  constructor() { this.eventos = new Map(); this.n = 0; }
  crearEvento(titulo, inicio, fin, allDay = false) {
    const cal = this;
    const ev = {
      id: `ev${++this.n}@google.com`, titulo, inicio, fin, allDay,
      getId: () => ev.id, getTitle: () => ev.titulo, getStartTime: () => ev.inicio,
      isAllDayEvent: () => ev.allDay,
      setTime(i, f) { ev.inicio = i; ev.fin = f; }, setTitle(t) { ev.titulo = t; }, setDescription() {},
      deleteEvent() { cal.eventos.delete(ev.id); }
    };
    this.eventos.set(ev.id, ev);
    return ev;
  }
  createEvent(titulo, inicio, fin) { return this.crearEvento(titulo, inicio, fin); }
  getEventById(id) { return this.eventos.get(id) || null; }
  getEvents(inicio, fin) { return [...this.eventos.values()].filter((e) => e.inicio < fin && inicio < e.fin); }
}

function crearEntorno() {
  const hojas = new Map();
  const toasts = [];
  const emails = [];
  const calendario = new Calendario();
  let uuid = 0;
  const libro = {
    getSheetByName: (n) => hojas.get(n) || null,
    toast: (m) => toasts.push(m),
    getUrl: () => 'https://docs.google.com/spreadsheets/d/prueba'
  };
  const contexto = {
    console,
    SpreadsheetApp: { getActive: () => libro, getActiveSheet: () => null, getUi: () => ({}) },
    CalendarApp: { getDefaultCalendar: () => calendario, getCalendarById: () => calendario },
    LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'UTC', getEffectiveUser: () => ({ getEmail: () => 'yo@example.com' }) },
    MailApp: { sendEmail: (m) => emails.push(m) },
    Utilities: {
      getUuid: () => `0000000${++uuid}-aaaa`.slice(-13),
      formatDate: (d, _tz, fmt) => fmt.replace('dd', pad(d.getDate())).replace('MM', pad(d.getMonth() + 1))
        .replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes()))
    }
  };
  vm.createContext(contexto);
  for (const archivo of fs.readdirSync(SRC).filter((a) => a.endsWith('.gs')).sort()) {
    vm.runInContext(fs.readFileSync(path.join(SRC, archivo), 'utf8'), contexto, { filename: archivo });
  }

  // Hojas mínimas: encabezados de Turnos y Pacientes, y configuración por defecto.
  const turnos = new Hoja(contexto.HOJA_TURNOS);
  turnos.appendRow(contexto.COLUMNAS_TURNOS);
  const pacientes = new Hoja(contexto.HOJA_PACIENTES);
  pacientes.appendRow(contexto.COLUMNAS_PACIENTES);
  const config = new Hoja(contexto.HOJA_CONFIG);
  config.appendRow(['Parámetro', 'Valor']);
  contexto.CONFIG_DEFS.forEach((d) => config.appendRow([d.label, d.def]));
  [turnos, pacientes, config].forEach((h) => hojas.set(h.getName(), h));

  return { g: contexto, turnos, pacientes, config, calendario, toasts, emails };
}

module.exports = { crearEntorno };
