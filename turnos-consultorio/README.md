# Turnos del consultorio (Google Sheets + Apps Script)

Gestión de turnos para un consultorio psicológico de un solo profesional, hecha con una planilla
de Google Sheets y Apps Script. No necesita servidor ni pagos mensuales.

## Qué hace

| Función | Cómo |
|---|---|
| **Alta de turno** | `Turnos > Nuevo turno` abre un formulario: paciente (se autocompleta), teléfono, fecha, hora, duración, tipo y notas. |
| **Validaciones** | No deja superponer turnos y respeta los días y horarios de atención. También revisa tu Google Calendar. "Guardar igual" permite agendar fuera de horario o sobre otro evento del calendario, pero nunca encima de otro turno. |
| **Google Calendar** | Cada turno se crea como evento (por privacidad, por defecto solo con las iniciales del paciente). Si se modifica o cancela, el evento se mueve o se borra. |
| **Aviso de turno asignado** | Al guardar aparece el botón **Enviar aviso por WhatsApp**: abre el chat con el mensaje ya escrito. |
| **Modificación** | `Turnos > Modificar turno seleccionado`. Si cambia el horario, el turno vuelve a "Asignado" y hay que avisar de nuevo. |
| **Cancelación** | `Turnos > Cancelar turno seleccionado`: indicás quién cancela y el motivo. El turno queda registrado como cancelado y el horario se libera. Ofrece el mensaje de cancelación para el paciente. |
| **Baja** | `Turnos > Dar de baja turno seleccionado`: elimina el turno de la planilla y de Calendar. Es para turnos cargados por error; si el turno no se va a realizar, usá Cancelar. |
| **Recordatorio del día anterior** | Todos los días, a la hora configurada, te llega un **email** con los turnos de mañana. Cada uno trae un botón que abre WhatsApp con el recordatorio y el pedido de confirmación. |
| **Confirmación de asistencia** | Cuando el paciente responde, marcás **Confirma** o **Cancela** en la columna *Confirmación*, o lo hacés desde el **Panel de WhatsApp**. Si responde que no asiste, **el turno se libera solo**: queda "Cancelado por paciente" y se borra de Calendar. |
| **Panel de WhatsApp** | `Turnos > Panel de WhatsApp` reúne todo lo pendiente: recordatorios de mañana, avisos sin enviar y cancelaciones sin avisar. |

### Sobre WhatsApp

Los mensajes se envían con links `wa.me`: la app arma el texto y vos lo mandás con un clic desde tu WhatsApp.
Es gratis y no requiere cuentas de empresa, pero tiene dos límites:

* El envío no es 100 % automático: hace falta tocar "Enviar" en WhatsApp.
* Las respuestas de los pacientes te llegan a tu WhatsApp, no a la planilla. Por eso la confirmación
  se registra con un clic (columna *Confirmación* o Panel).

Si en el futuro querés que todo sea automático, se puede conectar la **WhatsApp Cloud API de Meta**
reemplazando las funciones de `Recordatorios.gs`. El resto de la app queda igual.

## Instalación (una sola vez, unos 10 minutos)

1. Creá una planilla nueva en [sheets.new](https://sheets.new) y ponele un nombre (por ejemplo, "Turnos consultorio").
2. Abrí **Extensiones > Apps Script**.
3. En el editor:
   * Abrí **Configuración del proyecto** (ícono de engranaje), marcá *"Mostrar el archivo de manifiesto appsscript.json"*
     y verificá que la zona horaria sea la tuya (por defecto, `America/Argentina/Buenos_Aires`).
   * Por cada archivo de la carpeta `src/`, creá uno con el **mismo nombre** y pegá su contenido:
     * Archivos de **script** (`+ > Secuencia de comandos`): `Config`, `Utils`, `Turnos`, `Calendario`, `Recordatorios`, `Menu`.
       Borrá el `Código.gs` que viene por defecto.
     * Archivos **HTML** (`+ > HTML`): `Estilos`, `Formulario`, `Cancelar`, `Panel`.
     * Reemplazá el contenido de `appsscript.json` por el de `src/appsscript.json`.
   * Guardá (Ctrl+S).
4. Volvé a la planilla y recargá la página. Aparece el menú **Turnos**.
5. Ejecutá **Turnos > ⚙️ Configurar / reinstalar**. Google te pide autorización: es tu propio script
   y necesita acceso a la planilla, a Calendar y a Gmail para mandarte el resumen.
   Si aparece "Google no verificó esta app", entrá en *Configuración avanzada > Ir a … (no seguro)*.
6. Completá la hoja **Configuración**: tu nombre, dirección, días y horarios de atención, duración de sesión
   y los textos de los mensajes.
   Si cambiás la *Hora del resumen diario*, volvé a ejecutar *Configurar / reinstalar*.

> **Alternativa con clasp** (si usás la terminal): `npm i -g @google/clasp`, `clasp login`,
> copiá `.clasp.json.example` a `.clasp.json` con el ID de tu script y ejecutá `clasp push`.

## Uso diario

1. **Nuevo turno:** `Turnos > Nuevo turno`, completás los datos, guardás y tocás *Enviar aviso por WhatsApp*.
2. **Cada mañana** te llega el email "Turnos: N recordatorio(s) para mañana". Tocá cada botón verde y enviá.
3. **Cuando respondan**, marcá *Confirma* o *Cancela* en la columna *Confirmación*, o desde el Panel de WhatsApp.
4. Para **modificar, cancelar o dar de baja**, hacé clic en cualquier celda del turno en la hoja *Turnos* y elegí la opción del menú.

También podés cambiar a mano la columna **Estado**. Si pasás un turno a "Cancelado…", se borra de Calendar.
Si lo volvés a "Asignado", se agenda otra vez. Los estados *Realizado* y *Ausente* sirven para llevar el registro de asistencia.

## Hojas

* **Turnos**: un turno por fila. No cambies el *ID* ni el orden de las columnas. La columna del evento de Calendar está oculta.
* **Pacientes**: se completa sola con cada turno nuevo. Podés agregar email y notas.
* **Configuración**: parámetros y textos de los mensajes. En los textos podés usar `{nombre}`, `{paciente}`, `{dia}`,
  `{fecha}`, `{hora}`, `{profesional}`, `{consultorio}`, `{direccion}` y, en el de cancelación, `{motivo}`.

## Teléfonos

Se aceptan como se escriben habitualmente: `11 15 1234-5678`, `0351 15 412-3456`, `+54 9 11 1234-5678`, etc.
Se guardan en el formato de WhatsApp (`5491112345678`). Si se escribe sin código de área, se usa el
*Código de área por defecto*. Para números de otros países, escribilos con `+` y el código de país.

## Desarrollo y pruebas

El código está en `src/`. Los tests corren en Node (versión 18 o superior). Usan una imitación en memoria
de la planilla y de Calendar para probar el flujo completo: alta, choques de horario, modificación,
recordatorio, confirmación y cancelación.

```bash
npm test
```

| Archivo | Contenido |
|---|---|
| `Config.gs` | Hojas, columnas, estados y parámetros configurables |
| `Utils.gs` | Lógica pura: teléfonos, plantillas, fechas, validación de turnos |
| `Turnos.gs` | Alta, modificación, cancelación, baja y respuestas |
| `Calendario.gs` | Sincronización con Google Calendar |
| `Recordatorios.gs` | Panel de WhatsApp y email diario |
| `Menu.gs` | Menú, pantallas, instalación y activadores |
| `*.html` | Formulario de turno, cancelación, panel y estilos |
