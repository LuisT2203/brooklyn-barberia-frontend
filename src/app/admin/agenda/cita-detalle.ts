import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { formatearTelefono, telefonoDigitos } from '../../core/agenda-util';
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  AccionCitaAdmin,
  CitaAdmin,
  CitasAdminService,
} from '../../core/citas-admin.service';
import {
  claseChipEstado,
  esTelefonoSinVerificar,
  etiquetaEstadoCita,
  iconoEstadoCita,
  mensajeExitoAccion,
} from '../../core/estados-cita';
import { formatearFechaCompleta, formatearSoles, inicialDe } from '../../core/formatos';
import { fechaDeLocal, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';

type TipoConfirmacion = 'cancelar' | 'no-asistio' | 'volver-a-espera';

/**
 * Detalle de una cita del dueño: bottom sheet en móvil y drawer lateral en escritorio.
 * Muestra los datos del cliente (con teléfono/WhatsApp), servicio, barbero, precio, origen,
 * marcas de tiempo y las acciones disponibles según el estado. Las acciones destructivas piden
 * confirmación dentro del mismo panel y las transiciones inválidas nunca se ofrecen.
 */
@Component({
  selector: 'app-cita-detalle',
  imports: [Icono],
  templateUrl: './cita-detalle.html',
  styleUrl: './cita-detalle.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CitaDetalle {
  private readonly citas = inject(CitasAdminService);
  private readonly toast = inject(ToastService);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('tituloDetalle');
  private readonly btnConfirmar = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmar');

  readonly cita = signal<CitaAdmin | null>(null);
  readonly ocupado = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly confirmacion = signal<TipoConfirmacion | null>(null);
  readonly motivo = signal('');

  /** Acción completada con éxito (la agenda actualiza la cita en memoria). */
  readonly cambio = output<CitaAdmin>();
  /** La acción falló por estado desactualizado u otro conflicto: recargar agenda. */
  readonly recargar = output<void>();
  readonly reprogramar = output<CitaAdmin>();

  readonly etiquetaEstado = etiquetaEstadoCita;
  readonly iconoEstado = iconoEstadoCita;
  readonly claseChip = claseChipEstado;
  readonly formatearSoles = formatearSoles;
  readonly formatearTelefono = formatearTelefono;
  readonly inicialDe = inicialDe;

  readonly conAviso = computed(() => {
    const cita = this.cita();
    return !!cita && cita.estado === 'CONFIRMADA' && !!cita.avisoNoLlegaEn;
  });
  readonly telefono = computed(() => this.cita()?.cliente.telefono ?? null);
  readonly digitosTelefono = computed(() => telefonoDigitos(this.telefono()));
  readonly enProceso = computed(() => this.ocupado() !== null);
  /** Reserva pública PENDIENTE con teléfono sin verificar (aviso informativo; no bloquea Confirmar). */
  readonly telefonoSinVerificar = computed(() => {
    const cita = this.cita();
    return !!cita && esTelefonoSinVerificar(cita);
  });

  abrir(cita: CitaAdmin): void {
    this.cita.set(cita);
    this.error.set(null);
    this.confirmacion.set(null);
    this.motivo.set('');
    this.ocupado.set(null);
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.titulo()?.nativeElement.focus({ preventScroll: true }), 60);
  }

  actualizarCita(cita: CitaAdmin): void {
    if (this.cita()?.id === cita.id) {
      this.cita.set(cita);
      this.confirmacion.set(null);
      this.motivo.set('');
    }
  }

  cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  alCerrar(): void {
    this.error.set(null);
    this.confirmacion.set(null);
    this.motivo.set('');
    this.ocupado.set(null);
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  horaLocal(valor: string | null): string {
    return valor ? horaDeLocal(valor) : '';
  }

  fechaCita(cita: CitaAdmin): string {
    return formatearFechaCompleta(fechaDeLocal(cita.inicio));
  }

  rangoCita(cita: CitaAdmin): string {
    return `${horaDeLocal(cita.inicio)} – ${horaDeLocal(cita.fin)}`;
  }

  origenTexto(cita: CitaAdmin): string {
    return cita.origen === 'PUBLICA' ? 'Reserva en línea' : 'Cita manual del panel';
  }

  pedirReprogramar(): void {
    const cita = this.cita();
    if (!cita || this.enProceso()) return;
    this.confirmacion.set(null);
    this.error.set(null);
    this.reprogramar.emit(cita);
  }

  pedirConfirmacion(tipo: TipoConfirmacion): void {
    if (this.enProceso()) return;
    this.error.set(null);
    this.confirmacion.set(tipo);
    if (tipo !== 'cancelar') {
      this.motivo.set('');
    }
    setTimeout(() => this.btnConfirmar()?.nativeElement.focus({ preventScroll: true }), 40);
  }

  cancelarConfirmacion(): void {
    if (this.enProceso()) return;
    this.confirmacion.set(null);
    this.error.set(null);
  }

  alCambiarMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  confirmarAccion(tipo: TipoConfirmacion): void {
    if (tipo === 'cancelar') {
      void this.ejecutar('cancelar', { motivo: this.motivo().trim() || undefined });
    } else {
      void this.ejecutar(tipo);
    }
  }

  async ejecutar(accion: AccionCitaAdmin, body?: { motivo?: string } | null): Promise<void> {
    const cita = this.cita();
    if (!cita || this.enProceso()) return;
    this.ocupado.set(accion);
    this.error.set(null);
    try {
      const actualizada = await this.citas.accionCita(cita.id, accion, body ?? null);
      this.cita.set(actualizada);
      this.confirmacion.set(null);
      this.motivo.set('');
      // Al finalizar, la agenda (dueño) decide entre el diálogo de reseña y el toast para no
      // duplicar el aviso; el resto de acciones mantiene su toast acá.
      if (accion !== 'finalizar') {
        this.toast.mostrar(mensajeExitoAccion(accion, actualizada), 'exito');
      }
      this.cambio.emit(actualizada);
      setTimeout(() => this.titulo()?.nativeElement.focus({ preventScroll: true }), 30);
      if (accion === 'aviso-no-llega') {
        // El aviso refresca la hora: el foco vuelve al título para no perder contexto.
      }
    } catch (error) {
      this.error.set(mensajeErrorApi(error, 'No se pudo completar la acción.'));
      this.confirmacion.set(null);
      if (error instanceof HttpErrorResponse && (error.status === 409 || error.status === 404)) {
        this.recargar.emit();
      }
      setTimeout(() => this.titulo()?.nativeElement.focus({ preventScroll: true }), 30);
    } finally {
      this.ocupado.set(null);
    }
  }
}
