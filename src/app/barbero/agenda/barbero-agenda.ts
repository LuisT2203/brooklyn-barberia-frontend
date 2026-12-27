import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import { AccionCitaBarbero, AgendaBarberoService } from '../../core/agenda-barbero.service';
import { tiraDeSieteDias } from '../../core/agenda-util';
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import { CitaAdmin } from '../../core/citas-admin.service';
import {
  esEstadoCerrado,
  esTelefonoSinVerificar,
  etiquetaEstadoCita,
  iconoEstadoCita,
} from '../../core/estados-cita';
import {
  formatearFechaCompleta,
  formatearFechaCorta,
  formatearSoles,
  inicialDe,
  sumarDias,
} from '../../core/formatos';
import {
  fechaEnLima,
  horaDeLocal,
  horaEnLima,
} from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { AvisoReservas } from '../../shared/aviso-reservas';
import { BadgeMarca } from '../../shared/badge-marca';
import { Icono, IconoNombre } from '../../shared/icono';
import { ResenaDialog } from '../../shared/resena-dialog';

interface CitaVista {
  cita: CitaAdmin;
  esProxima: boolean;
  esAtencion: boolean;
  etiquetaEstado: string;
  iconoEstado: IconoNombre;
  notaAviso: string | null;
  rango: string;
  inicialCliente: string;
  cerrada: boolean;
  /** Reserva pública PENDIENTE con teléfono sin verificar: Confirmar queda bloqueado. */
  telefonoSinVerificar: boolean;
}

/**
 * Agenda real del barbero (/barbero/agenda). El backend deriva el barbero de la sesión y solo
 * devuelve sus citas; aquí nunca se envía un barberoId. Mantiene el diseño mobile-first y el
 * responsive de la Tajada 3 (390/768/1440) y agrega navegación de fecha, tira de días y las
 * acciones propias: Aún no llega, Atender, Finalizar y No asistió (con confirmación).
 */
@Component({
  selector: 'app-barbero-agenda',
  imports: [Icono, BadgeMarca, RouterLink, ResenaDialog, AvisoReservas],
  templateUrl: './barbero-agenda.html',
  styleUrl: './barbero-agenda.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarberoAgenda {
  private readonly auth = inject(AdminAuthService);
  private readonly agendaSvc = inject(AgendaBarberoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly dialogoNoAsistio = viewChild.required<ElementRef<HTMLDialogElement>>('dlgNoAsistio');
  private readonly btnConfirmarNoAsistio = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmarNoAsistio');
  private readonly resena = viewChild.required(ResenaDialog);

  readonly usuario = this.auth.usuario;
  readonly negocio = this.auth.negocio;
  readonly cerrando = signal(false);

  readonly fechaHoy = signal(fechaEnLima());
  readonly horaAhora = signal(horaEnLima());
  readonly fecha = signal(this.fechaHoy());
  readonly citas = signal<CitaAdmin[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly procesando = signal<{ id: number; accion: AccionCitaBarbero } | null>(null);
  readonly noAsistioPendiente = signal<CitaAdmin | null>(null);

  readonly formatearSoles = formatearSoles;
  readonly horaDeLocal = horaDeLocal;

  readonly nombreBarbero = computed(() => {
    const usuario = this.usuario();
    return usuario?.barberoNombre?.trim() || usuario?.nombre?.trim() || 'compañero';
  });
  readonly esHoy = computed(() => this.fecha() === this.fechaHoy());
  readonly fechaLarga = computed(() => formatearFechaCompleta(this.fecha()));
  readonly fechaCorta = computed(() => formatearFechaCorta(this.fecha()));
  readonly tiraDias = computed(() => tiraDeSieteDias(this.fecha(), this.fechaHoy()));

  readonly total = computed(() => this.citas().length);
  readonly completadas = computed(
    () => this.citas().filter((cita) => cita.estado === 'COMPLETADA').length,
  );
  readonly porcentaje = computed(() =>
    this.total() === 0 ? 0 : Math.round((this.completadas() / this.total()) * 100),
  );

  readonly citaEnAtencion = computed<CitaAdmin | null>(
    () => this.citas().find((cita) => cita.estado === 'EN_ATENCION') ?? null,
  );

  /** Siguiente cita confirmada o por confirmar cuya hora aún no pasa (hora local de Lima). */
  readonly proximaCita = computed<CitaAdmin | null>(() => {
    const ahoraLocal = `${this.fechaHoy()}T${this.horaAhora()}`;
    return (
      this.citas().find(
        (cita) =>
          (cita.estado === 'CONFIRMADA' || cita.estado === 'PENDIENTE') &&
          cita.inicio >= ahoraLocal,
      ) ?? null
    );
  });

  readonly vistas = computed<CitaVista[]>(() => {
    const proximaId = this.proximaCita()?.id ?? null;
    return this.citas().map((cita) => {
      const esAtencion = cita.estado === 'EN_ATENCION';
      const conAviso = cita.estado === 'CONFIRMADA' && cita.avisoNoLlegaEn != null;
      return {
        cita,
        esProxima: cita.id === proximaId,
        esAtencion,
        etiquetaEstado: etiquetaEstadoCita(cita.estado, conAviso),
        iconoEstado: iconoEstadoCita(cita.estado, conAviso),
        notaAviso:
          conAviso && cita.avisoNoLlegaEn
            ? `Aún no llega: aviso registrado a las ${horaDeLocal(cita.avisoNoLlegaEn)}. La cita sigue en su horario.`
            : null,
        rango: `${horaDeLocal(cita.inicio)} – ${horaDeLocal(cita.fin)}`,
        inicialCliente: inicialDe(cita.cliente.nombre),
        cerrada: esEstadoCerrado(cita.estado),
        telefonoSinVerificar: esTelefonoSinVerificar(cita),
      };
    });
  });

  constructor() {
    const temporizador = setInterval(() => {
      this.fechaHoy.set(fechaEnLima());
      this.horaAhora.set(horaEnLima());
    }, 30_000);
    this.destroyRef.onDestroy(() => clearInterval(temporizador));
    const fechaQuery = this.route.snapshot.queryParamMap.get('fecha');
    if (fechaQuery && /^\d{4}-\d{2}-\d{2}$/.test(fechaQuery)) {
      this.fecha.set(fechaQuery);
    }
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const fechaSolicitada = this.fecha();
    this.cargando.set(true);
    this.error.set(null);
    try {
      const respuesta = await this.agendaSvc.cargarAgenda(fechaSolicitada);
      if (fechaSolicitada === this.fecha()) {
        this.citas.set(respuesta.citas ?? []);
      }
    } catch (error) {
      if (fechaSolicitada === this.fecha()) {
        this.citas.set([]);
        this.error.set(mensajeErrorApi(error, 'No se pudo cargar tu agenda.'));
      }
    } finally {
      if (fechaSolicitada === this.fecha()) {
        this.cargando.set(false);
      }
    }
  }

  cambiarFecha(nueva: string): void {
    if (!nueva || nueva === this.fecha()) return;
    this.fecha.set(nueva);
    void this.cargar();
  }

  irAnterior(): void {
    this.cambiarFecha(sumarDias(this.fecha(), -1));
  }

  irSiguiente(): void {
    this.cambiarFecha(sumarDias(this.fecha(), 1));
  }

  irHoy(): void {
    const hoy = fechaEnLima();
    this.fechaHoy.set(hoy);
    this.cambiarFecha(hoy);
  }

  etiquetaDia(iso: string): string {
    return formatearFechaCompleta(iso);
  }

  estaProcesando(cita: CitaAdmin): boolean {
    return this.procesando()?.id === cita.id;
  }

  textoProcesando(cita: CitaAdmin, accion: AccionCitaBarbero, textoNormal: string): string {
    const actual = this.procesando();
    return actual && actual.id === cita.id && actual.accion === accion ? 'Procesando…' : textoNormal;
  }

  async ejecutar(cita: CitaAdmin, accion: AccionCitaBarbero): Promise<void> {
    if (this.procesando()) return;
    this.procesando.set({ id: cita.id, accion });
    try {
      const actualizada = await this.agendaSvc.accion(cita.id, accion);
      this.citas.update((lista) =>
        lista.map((actual) => (actual.id === actualizada.id ? actualizada : actual)),
      );
      if (accion === 'finalizar') {
        await this.manejarFinalizada(actualizada);
      } else {
        this.toast.mostrar(this.mensajeExito(accion, actualizada), 'exito');
      }
    } catch (error) {
      this.toast.mostrar(mensajeErrorApi(error, 'No se pudo completar la acción.'), 'alerta');
      void this.cargar();
    } finally {
      this.procesando.set(null);
    }
  }

  /**
   * Tras finalizar: si el dueño configuró `urlResena`, abre el diálogo con QR + link (sin toast
   * duplicado); si no hay URL o falla la consulta, muestra el toast de siempre. Solo UI.
   */
  private async manejarFinalizada(cita: CitaAdmin): Promise<void> {
    let url: string | null = null;
    try {
      url = (await this.agendaSvc.obtenerResena()).urlResena ?? null;
    } catch {
      url = null;
    }
    if (url) {
      this.resena().abrir(cita.cliente.nombre, url);
    } else {
      this.toast.mostrar(this.mensajeExito('finalizar', cita), 'exito');
    }
  }

  private mensajeExito(accion: AccionCitaBarbero, cita: CitaAdmin): string {
    switch (accion) {
      case 'confirmar':
        return `Cita de ${cita.cliente.nombre} confirmada.`;
      case 'aviso-no-llega':
        return `Aviso “aún no llega” registrado para ${cita.cliente.nombre} (${horaDeLocal(cita.avisoNoLlegaEn ?? cita.inicio)} h). La cita sigue en su horario.`;
      case 'atender':
        return `${cita.cliente.nombre} está en atención.`;
      case 'finalizar':
        return `Cita de ${cita.cliente.nombre} finalizada.`;
      case 'no-asistio':
        return `${cita.cliente.nombre} quedó marcado como no asistió.`;
    }
  }

  abrirConfirmacionNoAsistio(cita: CitaAdmin): void {
    if (this.procesando()) return;
    this.noAsistioPendiente.set(cita);
    const dialogo = this.dialogoNoAsistio().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.btnConfirmarNoAsistio()?.nativeElement.focus({ preventScroll: true }), 50);
  }

  cerrarConfirmacionNoAsistio(): void {
    this.dialogoNoAsistio().nativeElement.close();
  }

  alCerrarConfirmacion(): void {
    this.noAsistioPendiente.set(null);
  }

  cerrarConfirmacionSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  confirmarNoAsistio(): void {
    const cita = this.noAsistioPendiente();
    if (!cita) return;
    this.cerrarConfirmacionNoAsistio();
    void this.ejecutar(cita, 'no-asistio');
  }

  async cerrarSesion(): Promise<void> {
    if (this.cerrando()) return;
    this.cerrando.set(true);
    try {
      await this.auth.cerrarSesion();
    } finally {
      this.cerrando.set(false);
      await this.router.navigateByUrl('/admin/login');
    }
  }
}
