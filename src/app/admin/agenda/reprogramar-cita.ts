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
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  CitaAdmin,
  CitasAdminService,
  ConflictoCruce,
  comoConflictoCruce,
} from '../../core/citas-admin.service';
import { formatearSoles } from '../../core/formatos';
import { fechaDeLocal, fechaEnLima, horaDeLocal } from '../../core/tiempo-lima';
import { Icono } from '../../shared/icono';

/**
 * Diálogo para reprogramar una cita (solo PENDIENTE o CONFIRMADA). Usa la misma disponibilidad
 * real del dueño con el servicio y barbero de la cita; maneja el cruce con aviso "aún no llega"
 * (forzarCruce) y muestra errores 400/409 sin cerrar.
 */
@Component({
  selector: 'app-reprogramar-cita',
  imports: [Icono],
  templateUrl: './reprogramar-cita.html',
  styleUrl: './reprogramar-cita.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReprogramarDialog {
  private readonly citas = inject(CitasAdminService);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly inputFecha = viewChild<ElementRef<HTMLInputElement>>('inputFecha');
  private readonly campoHora = viewChild<ElementRef<HTMLElement>>('campoHora');
  private readonly panelConflicto = viewChild<ElementRef<HTMLElement>>('panelConflicto');

  readonly reprogramada = output<CitaAdmin>();
  /** La cita cambió de estado o ya no existe: la agenda debe recargar. */
  readonly recargar = output<void>();

  readonly cita = signal<CitaAdmin | null>(null);
  readonly fechaHoy = signal(fechaEnLima());
  readonly fecha = signal('');
  readonly hora = signal<string | null>(null);
  readonly horas = signal<string[]>([]);
  readonly cargandoHoras = signal(false);
  readonly errorHoras = signal<string | null>(null);
  readonly intento = signal(false);
  readonly enviando = signal(false);
  readonly errorEnvio = signal<string | null>(null);
  readonly conflicto = signal<ConflictoCruce | null>(null);

  readonly formatearSoles = formatearSoles;
  readonly horaDeLocal = horaDeLocal;

  readonly errorHora = computed(
    () => this.intento() && this.hora() == null && !this.cargandoHoras() && this.errorHoras() == null,
  );
  readonly rangoActual = computed(() => {
    const cita = this.cita();
    return cita ? `${horaDeLocal(cita.inicio)} – ${horaDeLocal(cita.fin)}` : '';
  });

  private solicitudHoras = 0;

  abrir(cita: CitaAdmin): void {
    const hoy = fechaEnLima();
    const fechaCita = fechaDeLocal(cita.inicio);
    this.fechaHoy.set(hoy);
    this.cita.set(cita);
    this.fecha.set(fechaCita >= hoy ? fechaCita : hoy);
    this.hora.set(null);
    this.horas.set([]);
    this.cargandoHoras.set(false);
    this.errorHoras.set(null);
    this.intento.set(false);
    this.enviando.set(false);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.inputFecha()?.nativeElement.focus({ preventScroll: true }), 60);
    void this.cargarHoras();
  }

  cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  alCerrar(): void {
    this.solicitudHoras++;
    this.enviando.set(false);
    this.conflicto.set(null);
    this.errorEnvio.set(null);
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open && !this.enviando()) {
      dialogo.close();
    }
  }

  alCambiarFecha(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const hoy = fechaEnLima();
    this.fechaHoy.set(hoy);
    let valor = input.value;
    if (!valor || valor < hoy) {
      valor = hoy;
      input.value = hoy;
    }
    this.fecha.set(valor);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    void this.cargarHoras();
  }

  seleccionarHora(hora: string): void {
    this.hora.set(hora);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
  }

  async cargarHoras(limpiarSeleccion = true): Promise<void> {
    const cita = this.cita();
    const fecha = this.fecha();
    const token = ++this.solicitudHoras;
    if (limpiarSeleccion) {
      this.hora.set(null);
    }
    if (!cita || !fecha) {
      this.horas.set([]);
      this.cargandoHoras.set(false);
      return;
    }
    this.cargandoHoras.set(true);
    this.errorHoras.set(null);
    try {
      const horas = await this.citas.disponibilidad(fecha, cita.servicioId, cita.barberoId);
      if (token !== this.solicitudHoras) return;
      this.horas.set(horas);
    } catch (error) {
      if (token !== this.solicitudHoras) return;
      this.horas.set([]);
      this.errorHoras.set(mensajeErrorApi(error, 'No se pudieron calcular las horas disponibles.'));
    } finally {
      if (token === this.solicitudHoras) {
        this.cargandoHoras.set(false);
      }
    }
  }

  reintentarHoras(): void {
    void this.cargarHoras(false);
  }

  elegirOtraHora(): void {
    this.conflicto.set(null);
    this.errorEnvio.set(null);
    this.hora.set(null);
    void this.cargarHoras(false);
    setTimeout(() => this.campoHora()?.nativeElement.scrollIntoView({ block: 'center' }), 30);
  }

  async enviar(forzarCruce = false): Promise<void> {
    const cita = this.cita();
    if (!cita || this.enviando()) return;
    this.intento.set(true);
    this.errorEnvio.set(null);
    if (!this.fecha()) {
      this.errorEnvio.set('Elige una fecha para la cita.');
      return;
    }
    if (!this.hora()) {
      this.errorEnvio.set('Elige una hora disponible.');
      setTimeout(() => this.campoHora()?.nativeElement.scrollIntoView({ block: 'center' }), 20);
      return;
    }
    if (!forzarCruce) {
      this.conflicto.set(null);
    }
    this.enviando.set(true);
    try {
      const actualizada = await this.citas.reprogramarCita(cita.id, {
        inicio: `${this.fecha()}T${this.hora()}`,
        forzarCruce,
      });
      this.reprogramada.emit(actualizada);
      this.dialogo().nativeElement.close();
    } catch (error) {
      const cruce = comoConflictoCruce(error);
      if (cruce) {
        this.conflicto.set(cruce);
        this.errorEnvio.set(null);
        if (cruce.codigo === 'CRUCE_NO_PERMITIDO') {
          this.hora.set(null);
          void this.cargarHoras(false);
        }
        setTimeout(
          () => this.panelConflicto()?.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' }),
          60,
        );
      } else {
        this.conflicto.set(null);
        this.errorEnvio.set(mensajeErrorApi(error, 'No se pudo reprogramar la cita.'));
        if (error instanceof HttpErrorResponse && (error.status === 409 || error.status === 404)) {
          this.recargar.emit();
        }
        if (error instanceof HttpErrorResponse && error.status === 400) {
          const horaPrevia = this.hora();
          await this.cargarHoras(false);
          if (horaPrevia && !this.horas().includes(horaPrevia)) {
            this.hora.set(null);
          }
        }
      }
    } finally {
      this.enviando.set(false);
    }
  }
}
