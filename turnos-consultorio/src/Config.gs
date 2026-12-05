/** Nombres de hojas, columnas, estados y parámetros configurables. */

var HOJA_TURNOS = 'Turnos';
var HOJA_PACIENTES = 'Pacientes';
var HOJA_CONFIG = 'Configuración';

var COLUMNAS_TURNOS = [
  'ID', 'Fecha', 'Hora inicio', 'Hora fin', 'Duración (min)', 'Paciente', 'Teléfono', 'Tipo',
  'Estado', 'Confirmación', 'Aviso asignación', 'Recordatorio', 'Aviso cancelación',
  'Motivo cancelación', 'ID evento Calendar', 'Notas', 'Creado', 'Actualizado'
];

// Número de columna (empezando en 1) de cada campo de la hoja Turnos.
var COL = {
  ID: 1, FECHA: 2, INICIO: 3, FIN: 4, DURACION: 5, PACIENTE: 6, TELEFONO: 7, TIPO: 8,
  ESTADO: 9, CONFIRMACION: 10, AVISO: 11, RECORDATORIO: 12, AVISO_CANCEL: 13,
  MOTIVO: 14, EVENTO: 15, NOTAS: 16, CREADO: 17, ACTUALIZADO: 18
};

var COLUMNAS_PACIENTES = ['Nombre', 'Teléfono', 'Email', 'Notas', 'Alta'];

var ESTADO = {
  ASIGNADO: 'Asignado',
  CONFIRMADO: 'Confirmado',
  CANC_PACIENTE: 'Cancelado por paciente',
  CANC_CONSULTORIO: 'Cancelado por consultorio',
  REALIZADO: 'Realizado',
  AUSENTE: 'Ausente'
};
var ESTADOS_ACTIVOS = [ESTADO.ASIGNADO, ESTADO.CONFIRMADO];
var ESTADOS_CANCELADOS = [ESTADO.CANC_PACIENTE, ESTADO.CANC_CONSULTORIO];

var CONFIRMACION = { PENDIENTE: 'Pendiente', CONFIRMA: 'Confirma', CANCELA: 'Cancela' };

var TIPOS_TURNO = ['Sesión', 'Primera entrevista', 'Sesión online', 'Otro'];

var CONFIG_DEFS = [
  { key: 'consultorio', label: 'Nombre del consultorio', def: 'Consultorio Psicológico' },
  { key: 'profesional', label: 'Nombre del profesional', def: 'Lic. Nombre Apellido' },
  { key: 'direccion', label: 'Dirección o modalidad', def: 'Calle 123, piso 1' },
  { key: 'duracion', label: 'Duración por defecto (min)', def: '50' },
  { key: 'dias', label: 'Días de atención', def: 'Lun, Mar, Mié, Jue, Vie',
    help: 'Separados por coma: Lun, Mar, Mié, Jue, Vie, Sáb, Dom' },
  { key: 'horaDesde', label: 'Atención desde (HH:MM)', def: '09:00' },
  { key: 'horaHasta', label: 'Atención hasta (HH:MM)', def: '20:00' },
  { key: 'codigoPais', label: 'Código de país', def: '54', help: '54 = Argentina' },
  { key: 'codigoArea', label: 'Código de área por defecto', def: '11',
    help: 'Se usa si el teléfono se carga sin código de área' },
  { key: 'calendarId', label: 'ID de Google Calendar', def: 'primary',
    help: '"primary" = tu calendario principal. Para otro: Configuración del calendario > ID del calendario' },
  { key: 'nombreEnCalendar', label: 'Nombre completo en Calendar (Sí/No)', def: 'No',
    help: 'Con "No" el evento muestra solo las iniciales del paciente (más privacidad)' },
  { key: 'emailResumen', label: 'Email para el resumen diario', def: '',
    help: 'Vacío = la cuenta dueña de la planilla' },
  { key: 'horaResumen', label: 'Hora del resumen diario (0-23)', def: '9',
    help: 'Si la cambiás, ejecutá Turnos > Configurar / reinstalar' },
  { key: 'msgAsignado', label: 'Mensaje: turno asignado',
    def: 'Hola {nombre}! Te escribo de {consultorio} para confirmarte tu turno con {profesional} ' +
      'el {dia} {fecha} a las {hora} hs en {direccion}. Si necesitás cambiarlo, avisame por este medio. ¡Gracias!',
    help: 'Variables: {nombre} {paciente} {dia} {fecha} {hora} {profesional} {consultorio} {direccion}' },
  { key: 'msgRecordatorio', label: 'Mensaje: recordatorio día anterior',
    def: 'Hola {nombre}! Te recuerdo tu turno de mañana {dia} {fecha} a las {hora} hs con {profesional}. ' +
      '¿Me confirmás tu asistencia? Respondé SÍ para confirmar o NO si no podés asistir.',
    help: 'Mismas variables que el mensaje anterior' },
  { key: 'msgCancelacion', label: 'Mensaje: turno cancelado',
    def: 'Hola {nombre}. Te aviso que el turno del {dia} {fecha} a las {hora} hs quedó cancelado. {motivo} ' +
      'Escribime por acá para coordinar uno nuevo.',
    help: 'Además: {motivo}' }
];

/** Lee la hoja Configuración y devuelve {clave: valor}, con valores por defecto si faltan. */
function getConfig_() {
  var config = {};
  CONFIG_DEFS.forEach(function (d) { config[d.key] = d.def; });
  var hoja = SpreadsheetApp.getActive().getSheetByName(HOJA_CONFIG);
  if (!hoja || hoja.getLastRow() < 2) return config;
  var porEtiqueta = {};
  CONFIG_DEFS.forEach(function (d) { porEtiqueta[d.label] = d.key; });
  hoja.getRange(2, 1, hoja.getLastRow() - 1, 2).getDisplayValues().forEach(function (fila) {
    var clave = porEtiqueta[String(fila[0]).trim()];
    var valor = String(fila[1]).trim();
    if (clave && valor !== '') config[clave] = valor;
  });
  return config;
}

function nombreEnCalendar_(config) {
  return /^s[ií]/i.test(String(config.nombreEnCalendar).trim());
}
