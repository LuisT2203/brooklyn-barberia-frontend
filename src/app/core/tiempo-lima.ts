/**
 * Helpers de fecha y hora para la zona del negocio (America/Lima, UTC-5 sin horario de verano).
 * La API de citas y bloqueos trabaja con fecha-hora local sin offset ("2026-12-21T16:00") y las
 * fechas de agenda con "YYYY-MM-DD". Nunca uses `toISOString().slice(0, 10)` para "hoy": en Lima
 * por la noche ya sería el día siguiente en UTC.
 */
export const ZONA_NEGOCIO = 'America/Lima';

const FMT_FECHA = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_NEGOCIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const FMT_HORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA_NEGOCIO,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function partesDe(formato: Intl.DateTimeFormat, instante: Date): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const parte of formato.formatToParts(instante)) {
    salida[parte.type] = parte.value;
  }
  return salida;
}

/** Fecha local del negocio "YYYY-MM-DD" para un instante dado (por defecto ahora). */
export function fechaEnLima(instante: Date = new Date()): string {
  const p = partesDe(FMT_FECHA, instante);
  return `${p['year']}-${p['month']}-${p['day']}`;
}

/** Hora local del negocio "HH:mm" para un instante dado (por defecto ahora). */
export function horaEnLima(instante: Date = new Date()): string {
  const p = partesDe(FMT_HORA, instante);
  return `${p['hour']}:${p['minute']}`;
}

/** Fecha-hora local del negocio "YYYY-MM-DDTHH:mm" de este momento en Lima. */
export function ahoraLocalLima(instante: Date = new Date()): string {
  return `${fechaEnLima(instante)}T${horaEnLima(instante)}`;
}

/** "2026-12-21T16:00" → "16:00". */
export function horaDeLocal(fechaHoraLocal: string): string {
  return fechaHoraLocal.slice(11, 16);
}

/** "2026-12-21T16:00" → "2026-12-21". */
export function fechaDeLocal(fechaHoraLocal: string): string {
  return fechaHoraLocal.slice(0, 10);
}

/** Convierte "HH:mm" a minutos desde medianoche. */
export function minutosDeHora(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}
