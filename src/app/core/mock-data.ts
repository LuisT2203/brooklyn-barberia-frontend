import {
  Barbero,
  Cita,
  Cliente,
  DiaSemana,
  EstadoCita,
  IconoServicio,
  ProximaCita,
  RangoHorario,
  Servicio,
  TarjetaFidelidad,
  TonoBarbero,
} from './modelos';
import { aMinutos, sumarMinutos } from './formatos';

/* ==========================================================================
   Negocio real (datos de marca)
   ========================================================================== */

export const NEGOCIO = {
  slug: 'brooklyn',
  nombre: 'Brooklyn',
  nombreCompleto: 'Brooklyn Barbería 2.0',
  direccion: 'Jr. Castilla 893',
  distrito: 'Magdalena del Mar',
  ciudad: 'Lima',
  pais: 'Perú',
  direccionCompleta: 'Jr. Castilla 893, Magdalena del Mar, Lima',
  telefonoVisible: '912 559 429',
  whatsappNumero: '51912559429',
  whatsappUrl: 'https://wa.me/51912559429',
  instagramUsuario: 'brooklynbarberia2.0',
  instagramUrl: 'https://www.instagram.com/brooklynbarberia2.0/',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Jr.+Castilla+893%2C+Magdalena+del+Mar%2C+Lima',
  beneficio: 'Bebida de cortesía en tu visita',
  beneficioCorto: 'Bebida de cortesía',
  horarioResumen: 'Lun–Sáb 10:00–21:00 · Dom 10:00–15:00',
} as const;

export function urlWhatsApp(texto = 'Hola, quiero reservar una cita en Brooklyn Barbería 2.0.'): string {
  return `${NEGOCIO.whatsappUrl}?text=${encodeURIComponent(texto)}`;
}

/* ==========================================================================
   Reloj y reglas del demo (fecha fija: sábado 19 de diciembre de 2026)
   ========================================================================== */

export const FECHA_HOY = '2026-12-19';
export const HORA_AHORA_DEMO = '14:35';
export const HORA_APERTURA = 10;
export const HORA_CIERRE = 21;
export const GRANULARIDAD_MIN = 30;
export const ANTELACION_MIN = 30;
export const HORIZONTE_DIAS = 7;

export const HORARIO_LOCAL: { dia: DiaSemana; nombre: string; desde: string; hasta: string }[] = [
  { dia: 'LUN', nombre: 'Lunes', desde: '10:00', hasta: '21:00' },
  { dia: 'MAR', nombre: 'Martes', desde: '10:00', hasta: '21:00' },
  { dia: 'MIE', nombre: 'Miércoles', desde: '10:00', hasta: '21:00' },
  { dia: 'JUE', nombre: 'Jueves', desde: '10:00', hasta: '21:00' },
  { dia: 'VIE', nombre: 'Viernes', desde: '10:00', hasta: '21:00' },
  { dia: 'SAB', nombre: 'Sábado', desde: '10:00', hasta: '21:00' },
  { dia: 'DOM', nombre: 'Domingo', desde: '10:00', hasta: '15:00' },
];

/** Hora de cierre (en minutos) según el día. Lun–Sáb 21:00 · Dom 15:00. */
export function cierreDelDia(dia: DiaSemana): number {
  return dia === 'DOM' ? 15 * 60 : HORA_CIERRE * 60;
}

export function crearHorarioBase(): Record<DiaSemana, RangoHorario | null> {
  return {
    LUN: { desde: '10:00', hasta: '21:00' },
    MAR: { desde: '10:00', hasta: '21:00' },
    MIE: { desde: '10:00', hasta: '21:00' },
    JUE: { desde: '10:00', hasta: '21:00' },
    VIE: { desde: '10:00', hasta: '21:00' },
    SAB: { desde: '10:00', hasta: '21:00' },
    DOM: { desde: '10:00', hasta: '15:00' },
  };
}

/* ==========================================================================
   Servicios
   ========================================================================== */

interface SemillaServicio {
  id: string;
  nombre: string;
  precio: number;
  duracionMin: number;
  descripcion: string;
  icono: IconoServicio;
}

const SEMILLA_SERVICIOS: SemillaServicio[] = [
  {
    id: 'corte-clasico',
    nombre: 'Corte clásico',
    precio: 25,
    duracionMin: 30,
    descripcion: 'Tijera y máquina, lavado y peinado con acabado limpio.',
    icono: 'tijera',
  },
  {
    id: 'corte-barba',
    nombre: 'Corte + barba',
    precio: 40,
    duracionMin: 50,
    descripcion: 'Corte a tu medida y perfilado de barba con toalla caliente.',
    icono: 'combo',
  },
  {
    id: 'corte-fade',
    nombre: 'Corte fade',
    precio: 30,
    duracionMin: 40,
    descripcion: 'Degradado limpio y definido, con líneas a navaja.',
    icono: 'fade',
  },
  {
    id: 'barba',
    nombre: 'Barba',
    precio: 20,
    duracionMin: 25,
    descripcion: 'Perfilado, afeitado y cuidado de barba con toalla caliente.',
    icono: 'navaja',
  },
  {
    id: 'corte-nino',
    nombre: 'Corte niño',
    precio: 20,
    duracionMin: 30,
    descripcion: 'Corte con paciencia para los más chicos de la casa (hasta 12 años).',
    icono: 'nino',
  },
  {
    id: 'cejas',
    nombre: 'Cejas',
    precio: 10,
    duracionMin: 15,
    descripcion: 'Diseño y perfilado de cejas con navaja y pinza.',
    icono: 'cejas',
  },
];

export function crearServiciosIniciales(): Servicio[] {
  return SEMILLA_SERVICIOS.map((s) => ({ ...s, activo: true }));
}

/* ==========================================================================
   Barberos (equipo)
   ========================================================================== */

interface SemillaBarbero {
  id: string;
  nombre: string;
  inicial: string;
  rol: string;
  bio: string;
  serviciosIds: string[];
  tono: TonoBarbero;
}

const SEMILLA_BARBEROS: SemillaBarbero[] = [
  {
    id: 'leo',
    nombre: 'Leo',
    inicial: 'L',
    rol: 'Clásicos & navaja',
    bio: 'El más veterano de la silla. Tijera fina, fade a navaja y una barba que queda impecable.',
    serviciosIds: ['corte-clasico', 'corte-barba', 'corte-fade', 'barba', 'cejas'],
    tono: 'lima',
  },
  {
    id: 'dani',
    nombre: 'Dani',
    inicial: 'D',
    rol: 'Fades de precisión',
    bio: 'Degradados milimétricos y paciencia de sobra para el primer corte de los chicos.',
    serviciosIds: ['corte-clasico', 'corte-fade', 'corte-nino'],
    tono: 'ambar',
  },
  {
    id: 'santi',
    nombre: 'Santi',
    inicial: 'S',
    rol: 'Barbas & fade',
    bio: 'Toalla caliente, perfilado clásico y fades con actitud. Le encanta el detalle.',
    serviciosIds: ['corte-barba', 'barba', 'corte-fade'],
    tono: 'papel',
  },
];

export function crearBarberosIniciales(): Barbero[] {
  return SEMILLA_BARBEROS.map((b) => ({
    ...b,
    serviciosIds: [...b.serviciosIds],
    activo: true,
    horario: crearHorarioBase(),
  }));
}

/* ==========================================================================
   Agenda de hoy (sábado 19 de diciembre de 2026 · ahora 14:35)
   13 citas repartidas entre Leo, Dani y Santi.
   ========================================================================== */

interface SemillaCita {
  id: string;
  codigo: string;
  barberoId: string;
  servicioId: string;
  hora: string;
  clienteNombre: string;
  estado: EstadoCita;
  avisoNoLlegaEn?: string;
}

const SEMILLA_CITAS: SemillaCita[] = [
  // Leo
  { id: 'cita-leo-01', codigo: 'BK-4L2A', barberoId: 'leo', servicioId: 'corte-clasico', hora: '10:00', clienteNombre: 'Juan P.', estado: 'COMPLETADA' },
  { id: 'cita-leo-02', codigo: 'BK-7M3C', barberoId: 'leo', servicioId: 'corte-barba', hora: '11:30', clienteNombre: 'Mario S.', estado: 'COMPLETADA' },
  { id: 'cita-leo-03', codigo: 'BK-9D5E', barberoId: 'leo', servicioId: 'corte-clasico', hora: '14:30', clienteNombre: 'Diego M.', estado: 'CONFIRMADA', avisoNoLlegaEn: '14:25' },
  { id: 'cita-leo-04', codigo: 'BK-2K8F', barberoId: 'leo', servicioId: 'corte-fade', hora: '16:00', clienteNombre: 'Bruno C.', estado: 'CONFIRMADA' },
  { id: 'cita-leo-05', codigo: 'BK-6P1G', barberoId: 'leo', servicioId: 'corte-barba', hora: '17:30', clienteNombre: 'Esteban R.', estado: 'CONFIRMADA' },

  // Dani
  { id: 'cita-dani-01', codigo: 'BK-3T7H', barberoId: 'dani', servicioId: 'corte-clasico', hora: '10:30', clienteNombre: 'Luis T.', estado: 'COMPLETADA' },
  { id: 'cita-dani-02', codigo: 'BK-8W4J', barberoId: 'dani', servicioId: 'corte-fade', hora: '14:30', clienteNombre: 'Carlos V.', estado: 'EN_ATENCION' },
  { id: 'cita-dani-03', codigo: 'BK-5R9K', barberoId: 'dani', servicioId: 'corte-clasico', hora: '16:30', clienteNombre: 'Sofía L.', estado: 'CONFIRMADA' },
  { id: 'cita-dani-04', codigo: 'BK-1N6L', barberoId: 'dani', servicioId: 'corte-nino', hora: '18:00', clienteNombre: 'Nicolás H.', estado: 'CONFIRMADA' },

  // Santi
  { id: 'cita-santi-01', codigo: 'BK-4X2M', barberoId: 'santi', servicioId: 'corte-barba', hora: '11:00', clienteNombre: 'Andrés Q.', estado: 'COMPLETADA' },
  { id: 'cita-santi-02', codigo: 'BK-7B5N', barberoId: 'santi', servicioId: 'corte-fade', hora: '15:30', clienteNombre: 'Gabriel M.', estado: 'CONFIRMADA' },
  { id: 'cita-santi-03', codigo: 'BK-9V3P', barberoId: 'santi', servicioId: 'corte-barba', hora: '17:00', clienteNombre: 'Renato S.', estado: 'CONFIRMADA' },
  { id: 'cita-santi-04', codigo: 'BK-2H8Q', barberoId: 'santi', servicioId: 'barba', hora: '19:00', clienteNombre: 'Víctor P.', estado: 'CONFIRMADA' },
];

function construirCita(semilla: SemillaCita): Cita {
  const servicio = SEMILLA_SERVICIOS.find((s) => s.id === semilla.servicioId);
  if (!servicio) {
    throw new Error(`Servicio desconocido en mock: ${semilla.servicioId}`);
  }
  return {
    id: semilla.id,
    codigo: semilla.codigo,
    fecha: FECHA_HOY,
    hora: semilla.hora,
    servicioId: servicio.id,
    servicioNombre: servicio.nombre,
    duracionMin: servicio.duracionMin,
    precio: servicio.precio,
    barberoId: semilla.barberoId,
    clienteNombre: semilla.clienteNombre,
    clienteInicial: semilla.clienteNombre.charAt(0).toUpperCase(),
    estado: semilla.estado,
    avisoNoLlegaEn: semilla.avisoNoLlegaEn ?? null,
    origen: 'PUBLICA',
  };
}

export function crearCitasIniciales(): Cita[] {
  return SEMILLA_CITAS.map(construirCita);
}

/* ==========================================================================
   Fidelidad (clienta demo: María G., 7/10 sellos)
   ========================================================================== */

export const TARJETA_INICIAL: TarjetaFidelidad = {
  titulo: 'Tarjeta de fidelidad',
  sellosRequeridos: 10,
  premio: 'Corte gratis',
  activa: true,
};

export const CLIENTE_INICIAL: Cliente = {
  id: 'cliente-maria-g',
  nombre: 'María G.',
  inicial: 'M',
  tokenTarjeta: 'tk_9f3a7c2e8b1d4f60a5c9e2d7b3f8a1c4',
  codigoTarjeta: '7K3P9Q',
};

export const SELLOS_INICIALES = 7;

export const PROXIMA_CITA_INICIAL: ProximaCita = {
  id: 'cita-maria-01',
  codigo: 'BK-6F4R',
  fecha: '2026-12-26',
  hora: '11:30',
  duracionMin: 40,
  precio: 30,
  servicioNombre: 'Corte fade',
  barberoId: 'leo',
  estado: 'CONFIRMADA',
};

/** Horas del eje vertical de la agenda (10:00 a 21:00). */
export const HORAS_EJE: number[] = Array.from(
  { length: HORA_CIERRE - HORA_APERTURA + 1 },
  (_, i) => HORA_APERTURA + i,
);

/** ¿La cita [hora, hora+duración) ocupa espacio en la agenda del barbero? */
export function citaOcupaHorario(cita: Cita): boolean {
  return cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA' || cita.estado === 'EN_ATENCION';
}

export function hayCruce(
  horaA: string,
  duracionA: number,
  horaB: string,
  duracionB: number,
): boolean {
  const inicioA = aMinutos(horaA);
  const finA = inicioA + duracionA;
  const inicioB = aMinutos(horaB);
  const finB = inicioB + duracionB;
  return inicioA < finB && inicioB < finA;
}

/** Hora de fin legible para una cita. */
export function horaFinCita(cita: Cita): string {
  return sumarMinutos(cita.hora, cita.duracionMin);
}
