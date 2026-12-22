import { aMinutos } from './formatos';
import { TramoHorario } from './horarios-admin.service';

/** Un tramo editable del editor semanal (valores "HH:mm" tal como los devuelve un input time). */
export interface TramoEditable {
  horaInicio: string;
  horaFin: string;
}

/** Un día del editor: abierto con uno o más tramos, o cerrado. */
export interface DiaEditable {
  diaSemana: number;
  abierto: boolean;
  tramos: TramoEditable[];
}

export interface DiaSemanaInfo {
  numero: number;
  nombre: string;
  corto: string;
}

/** Días ISO: 1 = lunes ... 7 = domingo. */
export const DIAS_SEMANA: readonly DiaSemanaInfo[] = [
  { numero: 1, nombre: 'Lunes', corto: 'LUN' },
  { numero: 2, nombre: 'Martes', corto: 'MAR' },
  { numero: 3, nombre: 'Miércoles', corto: 'MIE' },
  { numero: 4, nombre: 'Jueves', corto: 'JUE' },
  { numero: 5, nombre: 'Viernes', corto: 'VIE' },
  { numero: 6, nombre: 'Sábado', corto: 'SAB' },
  { numero: 7, nombre: 'Domingo', corto: 'DOM' },
];

export const TRAMO_POR_DEFECTO: TramoEditable = { horaInicio: '10:00', horaFin: '21:00' };

export function normalizarHora(hora: string): string {
  return (hora ?? '').slice(0, 5);
}

export function infoDia(diaSemana: number): DiaSemanaInfo {
  return DIAS_SEMANA.find((d) => d.numero === diaSemana) ?? { numero: diaSemana, nombre: '', corto: '' };
}

export function clonarDias(dias: DiaEditable[]): DiaEditable[] {
  return dias.map((d) => ({ ...d, tramos: d.tramos.map((t) => ({ ...t })) }));
}

/** Convierte los tramos de la API en los 7 días del editor (sin tramos = día cerrado). */
export function diasDesdeTramos(tramos: TramoHorario[]): DiaEditable[] {
  return DIAS_SEMANA.map((dia) => {
    const delDia = (tramos ?? [])
      .filter((t) => t.diaSemana === dia.numero)
      .map((t) => ({ horaInicio: normalizarHora(t.horaInicio), horaFin: normalizarHora(t.horaFin) }))
      .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio) || a.horaFin.localeCompare(b.horaFin));
    if (delDia.length === 0) {
      return {
        diaSemana: dia.numero,
        abierto: false,
        tramos: [{ ...TRAMO_POR_DEFECTO }],
      };
    }
    return { diaSemana: dia.numero, abierto: true, tramos: delDia };
  });
}

/** Arma el cuerpo para la API: solo los días abiertos, ordenados por día y hora. */
export function tramosDesdeDias(dias: DiaEditable[]): TramoHorario[] {
  return dias
    .filter((d) => d.abierto)
    .flatMap((d) =>
      d.tramos.map((t) => ({
        diaSemana: d.diaSemana,
        horaInicio: normalizarHora(t.horaInicio),
        horaFin: normalizarHora(t.horaFin),
      })),
    )
    .sort(
      (a, b) =>
        a.diaSemana - b.diaSemana ||
        a.horaInicio.localeCompare(b.horaInicio) ||
        a.horaFin.localeCompare(b.horaFin),
    );
}

const HORA_VALIDA = /^\d{2}:\d{2}$/;

/**
 * Valida el editor semanal en cliente: cada día abierto necesita al menos un tramo, con horas
 * completas, inicio < fin y sin superposición en el mismo día (tocarse está permitido).
 * Devuelve un mensaje por día (clave = diaSemana) o un objeto vacío si todo está bien.
 */
export function validarDias(dias: DiaEditable[]): Record<number, string> {
  const errores: Record<number, string> = {};
  for (const dia of dias) {
    if (!dia.abierto) continue;
    if (dia.tramos.length === 0) {
      errores[dia.diaSemana] = 'Agrega al menos un tramo o marca el día como cerrado.';
      continue;
    }
    let error: string | null = null;
    for (const tramo of dia.tramos) {
      const inicio = normalizarHora(tramo.horaInicio);
      const fin = normalizarHora(tramo.horaFin);
      if (!HORA_VALIDA.test(inicio) || !HORA_VALIDA.test(fin)) {
        error = 'Completa la hora de inicio y de fin de cada tramo.';
        break;
      }
      if (aMinutos(inicio) >= aMinutos(fin)) {
        error = 'La hora de inicio debe ser anterior a la hora de fin.';
        break;
      }
    }
    if (!error) {
      const ordenados = dia.tramos
        .map((t) => ({
          inicio: aMinutos(normalizarHora(t.horaInicio)),
          fin: aMinutos(normalizarHora(t.horaFin)),
        }))
        .sort((a, b) => a.inicio - b.inicio);
      for (let i = 1; i < ordenados.length; i++) {
        if (ordenados[i].inicio < ordenados[i - 1].fin) {
          error = 'Los tramos no pueden superponerse (pueden tocarse: 10:00–14:00 y 14:00–21:00).';
          break;
        }
      }
    }
    if (error) {
      errores[dia.diaSemana] = error;
    }
  }
  return errores;
}

/** Id del primer control inválido (para llevar el foco al primer error). */
export function primerErrorId(
  prefijo: string,
  dias: DiaEditable[],
  errores: Record<number, string>,
): string | null {
  const dia = dias.find((d) => errores[d.diaSemana] !== undefined);
  if (!dia) return null;
  if (dia.abierto && dia.tramos.length > 0) {
    return `${prefijo}-d${dia.diaSemana}-t0-inicio`;
  }
  return `${prefijo}-err-${dia.diaSemana}`;
}

export interface FilaResumen {
  diaSemana: number;
  nombre: string;
  corto: string;
  texto: string;
  cerrado: boolean;
}

/** Resumen legible por día para la tarjeta lateral ("10:00–14:00 · 16:00–21:00" o "Cerrado"). */
export function resumenSemana(dias: DiaEditable[]): FilaResumen[] {
  return dias.map((d) => {
    const info = infoDia(d.diaSemana);
    if (!d.abierto) {
      return { diaSemana: d.diaSemana, nombre: info.nombre, corto: info.corto, texto: 'Cerrado', cerrado: true };
    }
    const texto =
      d.tramos.length === 0
        ? 'Sin tramos'
        : d.tramos
            .map((t) => `${normalizarHora(t.horaInicio) || '--:--'}–${normalizarHora(t.horaFin) || '--:--'}`)
            .join(' · ');
    return { diaSemana: d.diaSemana, nombre: info.nombre, corto: info.corto, texto, cerrado: false };
  });
}
