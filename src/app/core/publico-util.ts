import { formatearTelefono } from './agenda-util';
import {
  capitalizar,
  diaNumero,
  nombreDia,
  nombreMes,
  parsearFecha,
} from './formatos';
import { IconoServicio, TonoBarbero } from './modelos';
import { NegocioPublico, ServicioPublico, TramoHorarioPublico } from './publico-api.service';

/* ==========================================================================
   Helpers puros para la landing, el wizard y la gestión pública.
   Sin estado global ni dependencias de Angular.
   ========================================================================== */

export interface FilaHorarioSemanal {
  dia: number;
  nombre: string;
  rangos: string;
  abierto: boolean;
  esHoy: boolean;
}

const NOMBRES_DIA: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

const CORTOS_DIA: Record<number, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

/** Día ISO (1 = lunes ... 7 = domingo) de una fecha calendario "YYYY-MM-DD". */
export function diaIsoDe(fechaIso: string): number {
  const dia = parsearFecha(fechaIso).getUTCDay();
  return dia === 0 ? 7 : dia;
}

/** "+51912559429" → "+51 912 559 429" (usa el helper existente del panel). */
export function formatearTelefonoVisible(telefono: string | null | undefined): string {
  return formatearTelefono(telefono);
}

/** Enlace wa.me a partir del teléfono del negocio (E.164 o 9 dígitos). */
export function urlWhatsAppNegocio(telefono: string | null | undefined, texto: string): string {
  const digitos = (telefono ?? '').replace(/\D/g, '');
  let numero = digitos;
  if (digitos.length === 9) {
    numero = `51${digitos}`;
  }
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function urlMapa(direccion: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;
}

/** "@brooklynbarberia2.0" a partir de la URL de Instagram (o null si no hay URL). */
export function usuarioInstagram(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const limpia = url.replace(/\/+$/, '');
    const partes = limpia.split('/');
    const usuario = partes[partes.length - 1]?.split('?')[0] ?? '';
    return usuario ? `@${usuario}` : null;
  } catch {
    return null;
  }
}

/** "Jr. Castilla 893, Magdalena del Mar, Lima" → ["Jr. Castilla 893", "Magdalena del Mar, Lima"]. */
export function partirDireccion(direccion: string): { corta: string; resto: string } {
  const texto = (direccion ?? '').trim();
  const coma = texto.indexOf(',');
  if (coma === -1) {
    return { corta: texto, resto: '' };
  }
  return {
    corta: texto.slice(0, coma).trim(),
    resto: texto.slice(coma + 1).trim(),
  };
}

/** "Jr. Castilla 893, Magdalena del Mar, Lima" → "Magdalena del Mar". */
export function localidadDeDireccion(direccion: string): string {
  const { resto } = partirDireccion(direccion);
  return resto.split(',')[0]?.trim() ?? '';
}

/** "Brooklyn Barbería 2.0" → principal "BROOKLYN", secundaria "BARBERÍA 2.0". */
export function partirNombreMarca(nombre: string): { principal: string; secundaria: string } {
  const palabras = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) {
    return { principal: 'Barbería', secundaria: '' };
  }
  if (palabras.length === 1) {
    return { principal: palabras[0].toUpperCase(), secundaria: '' };
  }
  return {
    principal: palabras[0].toUpperCase(),
    secundaria: palabras.slice(1).join(' ').toUpperCase(),
  };
}

function rangosPorDia(tramos: TramoHorarioPublico[]): Map<number, string[]> {
  const mapa = new Map<number, { inicio: string; fin: string }[]>();
  const ordenados = [...(tramos ?? [])].sort((a, b) =>
    a.diaSemana === b.diaSemana
      ? a.horaInicio.localeCompare(b.horaInicio)
      : a.diaSemana - b.diaSemana,
  );
  for (const tramo of ordenados) {
    if (tramo.diaSemana < 1 || tramo.diaSemana > 7) continue;
    const lista = mapa.get(tramo.diaSemana) ?? [];
    lista.push({ inicio: tramo.horaInicio.slice(0, 5), fin: tramo.horaFin.slice(0, 5) });
    mapa.set(tramo.diaSemana, lista);
  }
  const resultado = new Map<number, string[]>();
  for (const [dia, lista] of mapa) {
    resultado.set(
      dia,
      lista.map((r) => `${r.inicio} – ${r.fin}`),
    );
  }
  return resultado;
}

/** Filas de lunes a domingo con los tramos reales del negocio. */
export function horarioSemanalPublico(
  tramos: TramoHorarioPublico[],
  fechaHoy: string,
): FilaHorarioSemanal[] {
  const porDia = rangosPorDia(tramos);
  const hoyIso = diaIsoDe(fechaHoy);
  const filas: FilaHorarioSemanal[] = [];
  for (let dia = 1; dia <= 7; dia++) {
    const rangos = porDia.get(dia) ?? [];
    filas.push({
      dia,
      nombre: NOMBRES_DIA[dia],
      rangos: rangos.length > 0 ? rangos.join(' · ') : 'Cerrado',
      abierto: rangos.length > 0,
      esHoy: dia === hoyIso,
    });
  }
  return filas;
}

/**
 * Resumen compacto del horario agrupando días consecutivos con los mismos tramos:
 * "Lun–Sáb 10:00 – 21:00 · Dom 10:00 – 15:00". Sin tramos → "Horario no publicado".
 */
export function resumenHorarioPublico(tramos: TramoHorarioPublico[]): string {
  const porDia = rangosPorDia(tramos);
  const grupos: { desde: number; hasta: number; texto: string }[] = [];
  for (let dia = 1; dia <= 7; dia++) {
    const texto = (porDia.get(dia) ?? []).join(' · ');
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.texto === texto && ultimo.hasta === dia - 1) {
      ultimo.hasta = dia;
    } else {
      grupos.push({ desde: dia, hasta: dia, texto });
    }
  }
  const partes = grupos
    .filter((g) => g.texto.length > 0)
    .map((g) => {
      const etiqueta =
        g.desde === g.hasta
          ? CORTOS_DIA[g.desde]
          : `${CORTOS_DIA[g.desde]}–${CORTOS_DIA[g.hasta]}`;
      return `${etiqueta} ${g.texto}`;
    });
  return partes.length > 0 ? partes.join(' · ') : 'Horario no publicado';
}

const ICONOS_SERVICIO: IconoServicio[] = ['tijera', 'combo', 'fade', 'navaja', 'nino', 'cejas'];

/** Icono coherente según el nombre del servicio (con respaldo por posición). */
export function iconoServicioPublico(servicio: Pick<ServicioPublico, 'nombre'>, indice: number): IconoServicio {
  const texto = (servicio.nombre ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (texto.includes('barba') && (texto.includes('corte') || texto.includes('+') || texto.includes('combo'))) {
    return 'combo';
  }
  if (texto.includes('barba') || texto.includes('afeit')) return 'navaja';
  if (texto.includes('fade') || texto.includes('degrad')) return 'fade';
  if (texto.includes('nino') || texto.includes('ninos') || texto.includes('kids')) return 'nino';
  if (texto.includes('ceja')) return 'cejas';
  return ICONOS_SERVICIO[indice % ICONOS_SERVICIO.length];
}

const TONOS_BARBERO: TonoBarbero[] = ['lima', 'ambar', 'papel'];

export function tonoBarberoPublico(indice: number): TonoBarbero {
  return TONOS_BARBERO[indice % TONOS_BARBERO.length];
}

export function inicialDeNombre(nombre: string): string {
  return (nombre ?? '').trim().charAt(0).toUpperCase() || 'B';
}

export function dosDigitos(numero: number): string {
  return String(numero).padStart(2, '0');
}

/** Etiqueta accesible de un día de la tira de fechas: "Lunes 21 de diciembre, hoy". */
export function etiquetaDiaAccesible(iso: string, esHoy: boolean): string {
  const texto = `${capitalizar(nombreDia(iso))} ${Number(diaNumero(iso))} de ${nombreMes(iso)}`;
  return esHoy ? `${texto}, hoy` : texto;
}

/** Servicios activos que realiza un barbero según el catálogo público. */
export function serviciosDeBarberoPublico(
  barberoId: number,
  servicios: ServicioPublico[],
): ServicioPublico[] {
  return servicios.filter((s) => s.barberosIds.includes(barberoId));
}

/** Precio mínimo de los servicios activos (para "Desde S/ X"). */
export function precioMinimoPublico(servicios: ServicioPublico[]): number | null {
  if (servicios.length === 0) return null;
  return Math.min(...servicios.map((s) => Number(s.precio)));
}

/** Texto auxiliar para el negocio en la landing. */
export function esAgendaPausada(negocio: Pick<NegocioPublico, 'agendaPublicaActiva'> | null): boolean {
  return !!negocio && !negocio.agendaPublicaActiva;
}
