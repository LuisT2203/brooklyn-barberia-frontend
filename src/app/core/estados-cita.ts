import { IconoNombre } from '../shared/icono';
import { AccionCitaAdmin, CitaAdmin } from './citas-admin.service';
import { EstadoCita } from './modelos';

export interface AccionRapida {
  accion: AccionCitaAdmin;
  label: string;
  icono: IconoNombre;
  /** La acción "Atender" y "Confirmar" van en lima; "Finalizar" en tinta. */
  estilo: 'lima' | 'tinta';
}

export function etiquetaEstadoCita(
  estado: EstadoCita,
  conAviso: boolean = false,
): string {
  switch (estado) {
    case 'EN_ATENCION':
      return 'En atención';
    case 'COMPLETADA':
      return 'Completada';
    case 'PENDIENTE':
      return 'Por confirmar';
    case 'CONFIRMADA':
      return conAviso ? 'Aún no llega' : 'Confirmada';
    case 'NO_ASISTIO':
      return 'No asistió';
    case 'CANCELADA':
      return 'Cancelada';
    default:
      return 'Expirada';
  }
}

export function iconoEstadoCita(estado: EstadoCita, conAviso: boolean = false): IconoNombre {
  switch (estado) {
    case 'EN_ATENCION':
      return 'rayo';
    case 'COMPLETADA':
      return 'check';
    case 'PENDIENTE':
      return 'reloj';
    case 'CONFIRMADA':
      return conAviso ? 'reloj' : 'calendario';
    case 'NO_ASISTIO':
      return 'alerta';
    default:
      return 'cerrar';
  }
}

/** Clases del chip de estado (reutiliza .chip global + colores). */
export function claseChipEstado(estado: EstadoCita, conAviso: boolean = false): string {
  switch (estado) {
    case 'EN_ATENCION':
      return 'estado-chip estado-chip-atencion';
    case 'CONFIRMADA':
      return conAviso ? 'estado-chip estado-chip-aviso' : 'estado-chip estado-chip-confirmada';
    case 'PENDIENTE':
      return 'estado-chip estado-chip-pendiente';
    case 'COMPLETADA':
      return 'estado-chip estado-chip-cerrada';
    case 'NO_ASISTIO':
      return 'estado-chip estado-chip-no-asistio';
    case 'CANCELADA':
    case 'EXPIRADA':
      return 'estado-chip estado-chip-cerrada';
    default:
      return 'estado-chip';
  }
}

export function esEstadoCerrado(estado: EstadoCita): boolean {
  return (
    estado === 'COMPLETADA' ||
    estado === 'NO_ASISTIO' ||
    estado === 'CANCELADA' ||
    estado === 'EXPIRADA'
  );
}

/**
 * Cita pública PENDIENTE con teléfono sin verificar por WhatsApp: se usa para mostrar el aviso
 * "Teléfono sin verificar" en el panel. No bloquea la confirmación: el backend permite confirmar
 * si el cliente está en opt-out y, si no lo está, responde 409 TELEFONO_NO_VERIFICADO.
 */
export function esTelefonoSinVerificar(
  cita: Pick<CitaAdmin, 'estado' | 'origen' | 'telefonoVerificado'>,
): boolean {
  return (
    cita.estado === 'PENDIENTE' &&
    cita.origen === 'PUBLICA' &&
    cita.telefonoVerificado === false
  );
}

/** Acción rápida contextual para la lista móvil del dueño. */
export function accionRapidaCita(estado: EstadoCita): AccionRapida | null {
  switch (estado) {
    case 'PENDIENTE':
      return { accion: 'confirmar', label: 'Confirmar', icono: 'check', estilo: 'lima' };
    case 'CONFIRMADA':
      return { accion: 'atender', label: 'Atender', icono: 'play', estilo: 'lima' };
    case 'EN_ATENCION':
      return { accion: 'finalizar', label: 'Finalizar', icono: 'check', estilo: 'tinta' };
    default:
      return null;
  }
}

export function textoAccion(accion: AccionCitaAdmin): string {
  switch (accion) {
    case 'confirmar':
      return 'confirmó';
    case 'aviso-no-llega':
      return 'registró el aviso "aún no llega" en';
    case 'atender':
      return 'pasó a atención';
    case 'finalizar':
      return 'finalizó';
    case 'no-asistio':
      return 'marcó como no asistió';
    case 'cancelar':
      return 'canceló';
    case 'volver-a-espera':
      return 'devolvió a espera';
  }
}

export function mensajeExitoAccion(accion: AccionCitaAdmin, cita: CitaAdmin): string {
  switch (accion) {
    case 'confirmar':
      return `Cita de ${cita.cliente.nombre} confirmada.`;
    case 'aviso-no-llega':
      return `Aviso "aún no llega" registrado para ${cita.cliente.nombre}. La cita sigue en su horario.`;
    case 'atender':
      return `${cita.cliente.nombre} está en atención con ${cita.barberoNombre}.`;
    case 'finalizar':
      return `Cita de ${cita.cliente.nombre} finalizada.`;
    case 'no-asistio':
      return `${cita.cliente.nombre} quedó marcado como no asistió.`;
    case 'cancelar':
      return `Cita de ${cita.cliente.nombre} cancelada.`;
    case 'volver-a-espera':
      return `Cita de ${cita.cliente.nombre} volvió a confirmada.`;
  }
}
