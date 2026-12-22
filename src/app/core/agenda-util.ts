import { CitaAdmin, ResumenAgenda } from './citas-admin.service';
import { aMinutos, sumarDias } from './formatos';
import { horaDeLocal } from './tiempo-lima';

/** Día de la tira móvil de 7 días. */
export interface DiaTira {
  iso: string;
  diaSemanaCorto: string;
  diaNumero: string;
  esHoy: boolean;
}

const DIAS_CORTOS = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];

/** 7 días centrados en `fecha` (-3 a +3) para la tira horizontal de fechas. */
export function tiraDeSieteDias(fecha: string, hoy: string): DiaTira[] {
  const dias: DiaTira[] = [];
  for (let offset = -3; offset <= 3; offset++) {
    const iso = sumarDias(fecha, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const diaSemana = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
    dias.push({
      iso,
      diaSemanaCorto: DIAS_CORTOS[diaSemana] ?? '',
      diaNumero: String(d),
      esHoy: iso === hoy,
    });
  }
  return dias;
}

/** Resumen numérico del día para las mini-stat cards y el filtro por barbero. */
export function resumirCitas(citas: CitaAdmin[]): ResumenAgenda {
  const resumen: ResumenAgenda = {
    total: citas.length,
    enAtencion: 0,
    confirmadas: 0,
    pendientes: 0,
    conAviso: 0,
    completadas: 0,
    noAsistio: 0,
    canceladas: 0,
  };
  for (const cita of citas) {
    switch (cita.estado) {
      case 'EN_ATENCION':
        resumen.enAtencion++;
        break;
      case 'CONFIRMADA':
        resumen.confirmadas++;
        if (cita.avisoNoLlegaEn) {
          resumen.conAviso++;
        }
        break;
      case 'PENDIENTE':
        resumen.pendientes++;
        break;
      case 'COMPLETADA':
        resumen.completadas++;
        break;
      case 'NO_ASISTIO':
        resumen.noAsistio++;
        break;
      case 'CANCELADA':
        resumen.canceladas++;
        break;
      default:
        break;
    }
  }
  return resumen;
}

export interface CarrilCita {
  lane: number;
  lanes: number;
}

/**
 * Asigna carriles a citas que se superponen (mismo barbero) para dibujarlas lado a lado en la
 * columna del calendario. Agrupa por racimos de solape transitivo y reparte en carriles con un
 * algoritmo voraz por hora de inicio; las citas que no se cruzan conservan todo el ancho.
 */
export function calcularCarriles(citas: CitaAdmin[]): Map<number, CarrilCita> {
  const resultado = new Map<number, CarrilCita>();
  if (citas.length === 0) {
    return resultado;
  }
  const ordenadas = [...citas].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id - b.id || a.fin.localeCompare(b.fin));

  const inicioMinutos = (cita: CitaAdmin): number => aMinutos(horaDeLocal(cita.inicio));
  const finMinutos = (valor: CitaAdmin): number => {
    const finDia = valor.fin.slice(0, 10);
    const inicioDia = valor.inicio.slice(0, 10);
    const finHora = aMinutos(horaDeLocal(valor.fin));
    if (finDia !== inicioDia) {
      return finHora + 24 * 60;
    }
    // Citas que cruzan medianoche local (poco usuales): sumar 24h si el fin es menor al inicio.
    return finHora < inicioMinutos(valor) ? finHora + 24 * 60 : finHora;
  };

  let racimo: CitaAdmin[] = [];
  let finRacimo = -1;

  const cerrarRacimo = (grupo: CitaAdmin[]): void => {
    if (grupo.length === 0) return;
    const finesCarriles: number[] = [];
    for (const cita of grupo) {
      const inicio = inicioMinutos(cita);
      const fin = finMinutos(cita);
      let carril = finesCarriles.findIndex((finCarril) => finCarril <= inicio);
      if (carril === -1) {
        carril = finesCarriles.length;
        finesCarriles.push(fin);
      } else {
        finesCarriles[carril] = fin;
      }
      resultado.set(cita.id, { lane: carril, lanes: 0 });
    }
    const total = Math.max(1, finesCarriles.length);
    for (const cita of grupo) {
      const actual = resultado.get(cita.id);
      if (actual) {
        resultado.set(cita.id, { lane: actual.lane, lanes: total });
      }
    }
  };

  for (const cita of ordenadas) {
    const inicio = inicioMinutos(cita);
    if (racimo.length > 0 && inicio >= finRacimo) {
      cerrarRacimo(racimo);
      racimo = [];
      finRacimo = -1;
    }
    racimo.push(cita);
    finRacimo = Math.max(finRacimo, finMinutos(cita));
  }
  cerrarRacimo(racimo);
  return resultado;
}

/** Formatea un E.164 peruano (+51XXXXXXXXX) como "+51 912 345 678". */
export function formatearTelefono(telefono: string | null | undefined): string {
  if (!telefono) return '';
  const digitos = telefono.replace(/\D/g, '');
  const nueve = digitos.length > 9 ? digitos.slice(-9) : digitos;
  if (nueve.length === 9) {
    return `+51 ${nueve.slice(0, 3)} ${nueve.slice(3, 6)} ${nueve.slice(6)}`;
  }
  return telefono;
}

/** Dígitos listos para `tel:` y `wa.me` (sin + ni espacios). */
export function telefonoDigitos(telefono: string | null | undefined): string {
  return (telefono ?? '').replace(/\D/g, '');
}

/** Normaliza texto de búsqueda o captura de teléfono a 9 dígitos si es celular peruano. */
export function normalizarCelularPeru(entrada: string): string | null {
  const limpio = entrada.replace(/[\s\-().]/g, '');
  let numero = limpio;
  if (limpio.startsWith('+51')) {
    numero = limpio.slice(3);
  } else if (limpio.startsWith('51') && limpio.length === 11) {
    numero = limpio.slice(2);
  }
  return /^9\d{8}$/.test(numero) ? `+51${numero}` : null;
}
