import { DiaSemana, OpcionDia } from './modelos';

/** Zona horaria del negocio (solo referencial; el demo usa fechas fijas). */
export const ZONA_HORARIA = 'America/Lima';

const DIAS_POR_INDICE: DiaSemana[] = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];

const FMT_DIA = new Intl.DateTimeFormat('es-PE', { weekday: 'long', timeZone: 'UTC' });
const FMT_MES = new Intl.DateTimeFormat('es-PE', { month: 'long', timeZone: 'UTC' });
const FMT_MES_CORTO = new Intl.DateTimeFormat('es-PE', { month: 'short', timeZone: 'UTC' });

const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Las fechas del demo son calendario puro (sin hora). Se interpretan al
 * mediodía UTC para que ningún huso horario las corra de día.
 */
export function parsearFecha(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

export function sumarDias(iso: string, dias: number): string {
  const fecha = parsearFecha(iso);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export function diaSemanaDe(iso: string): DiaSemana {
  return DIAS_POR_INDICE[parsearFecha(iso).getUTCDay()];
}

export function capitalizar(texto: string): string {
  if (!texto) return texto;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function nombreDia(iso: string): string {
  return capitalizar(FMT_DIA.format(parsearFecha(iso)));
}

export function nombreMes(iso: string): string {
  return FMT_MES.format(parsearFecha(iso));
}

export function mesCorto(iso: string): string {
  return FMT_MES_CORTO.format(parsearFecha(iso)).replace('.', '').slice(0, 3).toUpperCase();
}

export function diaNumero(iso: string): string {
  return String(parsearFecha(iso).getUTCDate()).padStart(2, '0');
}

/** "Sábado 19 de diciembre" */
export function formatearFechaLarga(iso: string): string {
  return `${nombreDia(iso)} ${parsearFecha(iso).getUTCDate()} de ${nombreMes(iso)}`;
}

/** "Sábado 19 de diciembre de 2026" */
export function formatearFechaCompleta(iso: string): string {
  return `${formatearFechaLarga(iso)} de ${parsearFecha(iso).getUTCFullYear()}`;
}

/** "19 dic 2026" */
export function formatearFechaCorta(iso: string): string {
  const fecha = parsearFecha(iso);
  return `${fecha.getUTCDate()} ${mesCorto(iso).toLowerCase()} ${fecha.getUTCFullYear()}`;
}

/** "SÁB 19 DIC" (para cabeceras tipo TV). */
export function formatearFechaEtiqueta(iso: string): string {
  const dia = formatearFechaLarga(iso).toUpperCase();
  return dia.replace(' DE ', ' · ');
}

/** Próximos `cantidad` días a partir de `desde` (incluido). */
export function proximosDias(desde: string, cantidad: number): OpcionDia[] {
  const opciones: OpcionDia[] = [];
  for (let i = 0; i < cantidad; i++) {
    const iso = sumarDias(desde, i);
    opciones.push({
      iso,
      diaSemana: diaSemanaDe(iso),
      diaNumero: diaNumero(iso),
      mesCorto: mesCorto(iso),
      etiquetaDia: capitalizar(nombreDia(iso)),
      esHoy: i === 0,
    });
  }
  return opciones;
}

export function formatearSoles(precio: number): string {
  const entero = Math.round(precio * 100) % 100 === 0 ? String(Math.round(precio)) : precio.toFixed(2);
  return `S/ ${entero}`;
}

export function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

export function aHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sumarMinutos(hora: string, minutos: number): string {
  return aHora(aMinutos(hora) + minutos);
}

/** "14:30 – 15:10" */
export function rangoHora(hora: string, duracionMin: number): string {
  return `${hora} – ${sumarMinutos(hora, duracionMin)}`;
}

/** "María García" → "María G." · "María G." → "María G." */
export function abreviarNombre(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'Cliente';
  if (partes.length === 1) return capitalizar(partes[0]);
  const primero = capitalizar(partes[0]);
  const inicialApellido = partes[partes.length - 1].charAt(0).toUpperCase();
  return `${primero} ${inicialApellido}.`;
}

export function inicialDe(nombre: string): string {
  const limpio = nombre.trim();
  return limpio ? limpio.charAt(0).toUpperCase() : 'C';
}

/** Formatea una hora militar como "9:05 a. m." (solo para textos largos). */
export function hora12(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${sufijo}`;
}

export function generarCodigo(prefijo = 'BK'): string {
  let cuerpo = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i++) {
      cuerpo += ALFABETO_CODIGO[bytes[i] % ALFABETO_CODIGO.length];
    }
  } else {
    for (let i = 0; i < 4; i++) {
      cuerpo += ALFABETO_CODIGO[Math.floor(Math.random() * ALFABETO_CODIGO.length)];
    }
  }
  return `${prefijo}-${cuerpo}`;
}

/** Origen actual del mock (para que el QR apunte a la URL real de la demo). */
export function origenActual(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://brooklynbarberia.pe';
}

export function urlAbsoluta(ruta: string): string {
  const base = origenActual();
  const limpia = ruta.startsWith('/') ? ruta : `/${ruta}`;
  return `${base}${limpia}`;
}

export function formatearReloj(fecha: Date): { horas: string; segundos: string } {
  const hh = String(fecha.getHours()).padStart(2, '0');
  const mm = String(fecha.getMinutes()).padStart(2, '0');
  const ss = String(fecha.getSeconds()).padStart(2, '0');
  return { horas: `${hh}:${mm}`, segundos: ss };
}
