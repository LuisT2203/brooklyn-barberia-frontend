/** Entidades y tipos del dominio (en español). */

export type EstadoCita =
  | 'PENDIENTE'
  | 'CONFIRMADA'
  | 'EN_ATENCION'
  | 'COMPLETADA'
  | 'NO_ASISTIO'
  | 'CANCELADA'
  | 'EXPIRADA';

export type DiaSemana = 'LUN' | 'MAR' | 'MIE' | 'JUE' | 'VIE' | 'SAB' | 'DOM';

export type IconoServicio = 'tijera' | 'combo' | 'fade' | 'navaja' | 'nino' | 'cejas';

export type TonoBarbero = 'lima' | 'ambar' | 'papel';

export interface RangoHorario {
  desde: string;
  hasta: string;
}

export interface Servicio {
  id: string;
  nombre: string;
  descripcion: string;
  /** Precio en soles (S/). */
  precio: number;
  duracionMin: number;
  activo: boolean;
  icono: IconoServicio;
}

export interface Barbero {
  id: string;
  nombre: string;
  inicial: string;
  rol: string;
  bio: string;
  /** Servicios que realiza (solo estos se pueden reservar con él). */
  serviciosIds: string[];
  activo: boolean;
  tono: TonoBarbero;
  horario: Record<DiaSemana, RangoHorario | null>;
}

export interface Cita {
  id: string;
  codigo: string;
  /** Fecha local de Lima en formato ISO corto (yyyy-mm-dd). */
  fecha: string;
  /** Hora de inicio en formato HH:mm (24 h). */
  hora: string;
  /** Snapshot del servicio al reservar (RN-11). */
  servicioId: string;
  servicioNombre: string;
  duracionMin: number;
  precio: number;
  barberoId: string;
  /** Nombre corto visible: "Juan P." (nunca se muestra el teléfono en TV). */
  clienteNombre: string;
  clienteInicial: string;
  estado: EstadoCita;
  /**
   * "Aún no llega" NO es un estado: es una marca con hora sobre una cita
   * CONFIRMADA. La cita conserva su horario.
   */
  avisoNoLlegaEn: string | null;
  origen: 'PUBLICA' | 'PANEL';
}

export interface Cliente {
  id: string;
  nombre: string;
  inicial: string;
  /** Token aleatorio del link personal (demo). El QR solo codifica esto. */
  tokenTarjeta: string;
  /** Código corto para tipear en el mostrador si falla el escáner. */
  codigoTarjeta: string;
}

export interface TarjetaFidelidad {
  titulo: string;
  sellosRequeridos: number;
  premio: string;
  activa: boolean;
}

export interface ProximaCita {
  id: string;
  codigo: string;
  fecha: string;
  hora: string;
  duracionMin: number;
  precio: number;
  servicioNombre: string;
  barberoId: string;
  estado: 'CONFIRMADA';
}

/** Resultado del cálculo de disponibilidad de una hora. */
export interface SlotHora {
  hora: string;
  disponible: boolean;
  motivo?: 'ocupado' | 'pasado';
}

export interface OpcionDia {
  iso: string;
  diaSemana: DiaSemana;
  diaNumero: string;
  mesCorto: string;
  etiquetaDia: string;
  esHoy: boolean;
}
