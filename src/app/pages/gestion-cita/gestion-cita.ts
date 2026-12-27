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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { compartirEnlace, copiarAlPortapapeles } from '../../core/compartir';
import {
  formatearFechaCompleta,
  formatearFechaLarga,
  formatearSoles,
  sumarDias,
} from '../../core/formatos';
import { EstadoCita } from '../../core/modelos';
import {
  CitaPublicaDetalle,
  PublicoApiService,
  codigoErrorPublico,
  estadoHttpError,
  mensajeErrorPublico,
} from '../../core/publico-api.service';
import {
  formatearTelefonoVisible,
  partirNombreMarca,
  urlMapa,
  urlWhatsAppNegocio,
} from '../../core/publico-util';
import { fechaDeLocal, fechaEnLima, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';
import { VerificarTelefono } from '../../shared/verificar-telefono';

type AccionError = 'reprogramar' | 'cancelar' | null;

/**
 * Gestión pública de una cita por token (/b/:slug/cita/:token, CU-02): detalle sin login,
 * verificación de teléfono pendiente (código OTP por WhatsApp), reprogramar con horas reales
 * (excluyendo la propia cita), cancelar con motivo opcional, descarga .ics y contacto por
 * WhatsApp. Si el token no existe muestra "Enlace no válido".
 */
@Component({
  selector: 'app-gestion-cita',
  imports: [RouterLink, Icono, VerificarTelefono],
  templateUrl: './gestion-cita.html',
  styleUrl: './gestion-cita.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestionCita {
  private readonly api = inject(PublicoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  private solicitudCita = 0;
  private solicitudHoras = 0;

  readonly slug = signal('brooklyn');
  readonly token = signal('');

  readonly cita = signal<CitaPublicaDetalle | null>(null);
  readonly cargando = signal(true);
  readonly noEncontrado = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  // Reprogramar (diálogo)
  readonly fechaReprog = signal(fechaEnLima());
  readonly horasReprog = signal<string[]>([]);
  readonly cargandoHoras = signal(false);
  readonly errorHoras = signal<string | null>(null);
  readonly horaReprog = signal<string | null>(null);
  readonly enviandoReprog = signal(false);
  readonly errorReprog = signal<string | null>(null);
  readonly hoyLima = signal(fechaEnLima());
  readonly maxFecha = computed(() => sumarDias(this.hoyLima(), 365));

  // Cancelar (diálogo)
  readonly motivo = signal('');
  readonly enviandoCancel = signal(false);
  readonly errorCancel = signal<string | null>(null);

  // Referencias del DOM
  private readonly tituloPrincipal = viewChild<ElementRef<HTMLElement>>('tituloPrincipal');
  private readonly dlgReprog = viewChild<ElementRef<HTMLDialogElement>>('dlgReprog');
  private readonly dlgCancel = viewChild<ElementRef<HTMLDialogElement>>('dlgCancel');
  private readonly tituloReprog = viewChild<ElementRef<HTMLElement>>('tituloReprog');
  private readonly tituloCancel = viewChild<ElementRef<HTMLElement>>('tituloCancel');

  readonly marca = computed(() => {
    const cita = this.cita();
    return partirNombreMarca(cita?.negocio.nombre ?? 'Barbería');
  });

  readonly citaActiva = computed(() => {
    const cita = this.cita();
    return !!cita && (cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA');
  });

  readonly sinAccionesEnLinea = computed(() => {
    const cita = this.cita();
    return !!cita && this.citaActiva() && !cita.puedeReprogramar && !cita.puedeCancelar;
  });

  readonly whatsappNegocio = computed(() => {
    const cita = this.cita();
    if (!cita) return '#';
    const fecha = formatearFechaLarga(fechaDeLocal(cita.inicio));
    return urlWhatsAppNegocio(
      cita.negocio.telefono,
      `Hola, escribo por mi cita de ${cita.servicioNombre} del ${fecha} a las ${horaDeLocal(cita.inicio)} h en ${cita.negocio.nombre}.`,
    );
  });

  readonly telefonoVisible = computed(() =>
    formatearTelefonoVisible(this.cita()?.negocio.telefono),
  );

  readonly formatearSoles = formatearSoles;
  readonly formatearTelefonoVisible = formatearTelefonoVisible;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('slug')?.trim() || 'brooklyn';
      const token = params.get('token') ?? '';
      const cambio = slug !== this.slug() || token !== this.token();
      this.slug.set(slug);
      this.token.set(token);
      if (cambio) {
        this.aviso.set(null);
        void this.cargar(true);
      }
    });
  }

  async cargar(mostrarCargando = true): Promise<void> {
    const token = this.token();
    const solicitud = ++this.solicitudCita;
    if (mostrarCargando) {
      this.cargando.set(true);
    }
    this.error.set(null);
    this.noEncontrado.set(false);
    try {
      const cita = await this.api.obtenerCita(token);
      if (solicitud !== this.solicitudCita) return;
      this.cita.set(cita);
      this.title.setTitle(`Mi cita · ${cita.negocio.nombre}`);
    } catch (errorCarga) {
      if (solicitud !== this.solicitudCita) return;
      if (estadoHttpError(errorCarga) === 404) {
        this.cita.set(null);
        this.noEncontrado.set(true);
        this.title.setTitle('Enlace no válido · Barbería');
      } else if (!this.cita()) {
        this.cita.set(null);
        this.error.set(
          mensajeErrorPublico(errorCarga, 'No pudimos cargar tu cita. Inténtalo de nuevo.'),
        );
      } else {
        // Si ya había una cita en pantalla, se conserva y se avisa del problema de red.
        this.aviso.set(mensajeErrorPublico(errorCarga, 'No pudimos actualizar tu cita.'));
      }
    } finally {
      if (solicitud === this.solicitudCita) {
        this.cargando.set(false);
      }
    }
  }

  reintentar(): void {
    void this.cargar(true);
  }

  /* ------------------------------ Presentación --------------------------- */

  etiquetaEstado(estado: EstadoCita): string {
    switch (estado) {
      case 'PENDIENTE':
        return 'Pendiente de confirmación';
      case 'CONFIRMADA':
        return 'Cita confirmada';
      case 'EN_ATENCION':
        return 'En atención';
      case 'COMPLETADA':
        return 'Completada';
      case 'NO_ASISTIO':
        return 'No asistió';
      case 'CANCELADA':
        return 'Cancelada';
      default:
        return 'Expirada';
    }
  }

  iconoEstado(estado: EstadoCita): 'reloj' | 'calendario' | 'rayo' | 'check' | 'alerta' | 'cerrar' {
    switch (estado) {
      case 'PENDIENTE':
        return 'reloj';
      case 'CONFIRMADA':
        return 'calendario';
      case 'EN_ATENCION':
        return 'rayo';
      case 'COMPLETADA':
        return 'check';
      case 'NO_ASISTIO':
        return 'alerta';
      default:
        return 'cerrar';
    }
  }

  claseEstado(estado: EstadoCita): string {
    switch (estado) {
      case 'EN_ATENCION':
        return 'gestion-pill gestion-pill-atencion';
      case 'CONFIRMADA':
        return 'gestion-pill gestion-pill-confirmada';
      case 'PENDIENTE':
        return 'gestion-pill gestion-pill-pendiente';
      default:
        return 'gestion-pill gestion-pill-cerrada';
    }
  }

  tituloHero(cita: CitaPublicaDetalle): string {
    switch (cita.estado) {
      case 'PENDIENTE':
        return 'Reserva recibida';
      case 'CONFIRMADA':
        return '¡Cita confirmada!';
      case 'EN_ATENCION':
        return 'Te están atendiendo';
      case 'COMPLETADA':
        return '¡Hasta pronto!';
      case 'NO_ASISTIO':
        return 'Cita no asistida';
      case 'CANCELADA':
        return 'Cita cancelada';
      default:
        return 'Reserva expirada';
    }
  }

  subtextoHero(cita: CitaPublicaDetalle): string {
    switch (cita.estado) {
      case 'PENDIENTE':
        return cita.requiereVerificacionTelefono
          ? 'Falta verificar tu número por WhatsApp. Cuando lo verifiques, el negocio podrá confirmar tu cita.'
          : 'El negocio debe confirmar tu cita. Guarda este enlace para gestionarla cuando quieras.';
      case 'CONFIRMADA':
        return 'Te esperamos en el local. Puedes reprogramar o cancelar mientras estés dentro de la ventana permitida.';
      case 'EN_ATENCION':
        return 'El barbero ya empezó a atenderte. ¡Que disfrutes tu visita!';
      case 'COMPLETADA':
        return 'Servicio completado. Gracias por visitarnos; te esperamos en la próxima.';
      case 'NO_ASISTIO':
        return 'Esta cita quedó registrada como no asistida. Puedes reservar una nueva cuando quieras.';
      case 'CANCELADA':
        return 'Esta cita fue cancelada y tu horario quedó libre. Puedes reservar una nueva cuando quieras.';
      default:
        return 'La retención venció sin confirmación y tu horario quedó libre. Puedes reservar de nuevo.';
    }
  }

  fechaCita(cita: CitaPublicaDetalle): string {
    return formatearFechaCompleta(fechaDeLocal(cita.inicio));
  }

  rangoCita(cita: CitaPublicaDetalle): string {
    return `${horaDeLocal(cita.inicio)} – ${horaDeLocal(cita.fin)} h`;
  }

  fechaRetencion(cita: CitaPublicaDetalle): string {
    if (!cita.retencionHasta) return '';
    return `${formatearFechaLarga(fechaDeLocal(cita.retencionHasta))} · ${horaDeLocal(cita.retencionHasta)} h`;
  }

  urlMapaCita(cita: CitaPublicaDetalle): string {
    return urlMapa(cita.negocio.direccion);
  }

  urlCalendario(token: string): string {
    return this.api.urlCalendario(token);
  }

  urlGestionCita(): string {
    return `${window.location.origin}/b/${this.slug()}/cita/${this.token()}`;
  }

  async copiarLink(): Promise<void> {
    const ok = await copiarAlPortapapeles(this.urlGestionCita());
    if (ok) {
      this.toast.mostrar('Link de gestión copiado. Es personal: quien lo tenga puede gestionar la cita.', 'exito');
    } else {
      this.toast.mostrar('No se pudo copiar automáticamente. Copia el enlace desde la barra del navegador.', 'alerta');
    }
  }

  async compartir(): Promise<void> {
    const cita = this.cita();
    const url = this.urlGestionCita();
    const resultado = await compartirEnlace({
      title: cita ? `Mi cita en ${cita.negocio.nombre}` : 'Mi cita',
      text: cita
        ? `Mi cita de ${cita.servicioNombre} el ${this.fechaCita(cita)} (${this.rangoCita(cita)}). Puedo gestionarla aquí:`
        : 'Gestiona tu cita aquí:',
      url,
    });
    if (resultado === 'copiado') {
      this.toast.mostrar('Link de gestión copiado. Es personal: quien lo tenga puede gestionar la cita.', 'exito');
    } else if (resultado === 'error') {
      this.toast.mostrar('No se pudo compartir ni copiar el enlace. Cópialo desde la barra del navegador.', 'alerta');
    }
  }

  /* ------------------------ Verificación de teléfono --------------------- */

  /** Verificación exitosa (200): actualiza el detalle y avisa que el negocio ya puede confirmar. */
  alVerificarTelefono(detalle: CitaPublicaDetalle): void {
    this.cita.set(detalle);
    this.aviso.set(
      detalle.estado === 'PENDIENTE'
        ? 'Número verificado. El negocio ya puede confirmar tu cita.'
        : 'Número verificado.',
    );
    setTimeout(() => {
      this.tituloPrincipal()?.nativeElement.focus({ preventScroll: true });
      this.desplazarArriba();
    }, 40);
  }

  /** Respuesta de un reenvío exitoso: mantiene el detalle sincronizado sin salir del bloque. */
  alActualizarCita(detalle: CitaPublicaDetalle): void {
    this.cita.set(detalle);
  }

  /** El bloque de verificación pidió resincronizar (404, verificación inactiva o estado cambiado). */
  recargarTrasVerificacion(): void {
    void this.cargar(false);
  }

  /* ----------------------------- Reprogramar ----------------------------- */

  abrirReprogramar(): void {
    const cita = this.cita();
    if (!cita || !cita.puedeReprogramar) return;
    this.errorReprog.set(null);
    this.errorHoras.set(null);
    this.horaReprog.set(null);
    this.horasReprog.set([]);
    const hoy = fechaEnLima();
    this.hoyLima.set(hoy);
    const fechaCita = fechaDeLocal(cita.inicio);
    this.fechaReprog.set(fechaCita >= hoy ? fechaCita : hoy);
    const dialogo = this.dlgReprog()?.nativeElement;
    if (dialogo && !dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.tituloReprog()?.nativeElement.focus({ preventScroll: true }), 50);
    void this.cargarHorasReprogramar();
  }

  cerrarReprogramar(): void {
    const dialogo = this.dlgReprog()?.nativeElement;
    if (dialogo?.open) {
      dialogo.close();
    }
  }

  cerrarReprogramarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && !this.enviandoReprog()) {
      dialogo.close();
    }
  }

  alCerrarReprogramar(): void {
    this.errorReprog.set(null);
    this.errorHoras.set(null);
  }

  alCambiarFechaReprogramar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.fechaReprog.set(valor);
    this.horaReprog.set(null);
    this.errorReprog.set(null);
    void this.cargarHorasReprogramar();
  }

  async cargarHorasReprogramar(): Promise<void> {
    const token = this.token();
    const fecha = this.fechaReprog();
    const hoy = this.hoyLima();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < hoy) {
      this.solicitudHoras++;
      this.horasReprog.set([]);
      this.horaReprog.set(null);
      this.cargandoHoras.set(false);
      this.errorHoras.set('Elige una fecha válida desde hoy.');
      return;
    }
    const solicitud = ++this.solicitudHoras;
    this.cargandoHoras.set(true);
    this.errorHoras.set(null);
    try {
      const horas = await this.api.disponibilidadGestion(token, fecha);
      if (solicitud !== this.solicitudHoras) return;
      this.horasReprog.set(horas);
      if (this.horaReprog() !== null && !horas.includes(this.horaReprog() as string)) {
        this.horaReprog.set(null);
      }
    } catch (errorCarga) {
      if (solicitud !== this.solicitudHoras) return;
      this.horasReprog.set([]);
      this.horaReprog.set(null);
      const mensaje = mensajeErrorPublico(
        errorCarga,
        'No pudimos cargar las horas disponibles. Inténtalo de nuevo.',
      );
      const codigo = codigoErrorPublico(errorCarga);
      if (estadoHttpError(errorCarga) === 404) {
        this.cerrarReprogramar();
        void this.cargar(true);
        return;
      }
      this.errorHoras.set(mensaje);
      if (codigo === 'FUERA_DE_VENTANA' || codigo === 'ESTADO_NO_PERMITIDO' || codigo === 'AGENDA_INACTIVA') {
        this.errorReprog.set(mensaje);
        void this.cargar(false);
      }
    } finally {
      if (solicitud === this.solicitudHoras) {
        this.cargandoHoras.set(false);
      }
    }
  }

  seleccionarHoraReprogramar(hora: string): void {
    this.horaReprog.set(hora);
    this.errorReprog.set(null);
  }

  async confirmarReprogramar(): Promise<void> {
    const cita = this.cita();
    const hora = this.horaReprog();
    const fecha = this.fechaReprog();
    if (!cita || !hora || !fecha || this.enviandoReprog() || !cita.puedeReprogramar) return;
    this.enviandoReprog.set(true);
    this.errorReprog.set(null);
    try {
      const actualizada = await this.api.reprogramar(this.token(), `${fecha}T${hora}`);
      this.cerrarReprogramar();
      this.cita.set(actualizada);
      this.aviso.set('Cita reprogramada. Tu nueva hora quedó guardada.');
      setTimeout(() => {
        this.tituloPrincipal()?.nativeElement.focus({ preventScroll: true });
        this.desplazarArriba();
      }, 40);
    } catch (errorAccion) {
      const mensaje = mensajeErrorPublico(errorAccion, 'No pudimos reprogramar tu cita. Inténtalo de nuevo.');
      const codigo = codigoErrorPublico(errorAccion);
      this.errorReprog.set(mensaje);
      if (estadoHttpError(errorAccion) === 404) {
        this.cerrarReprogramar();
        void this.cargar(true);
      } else if (codigo === 'HORARIO_NO_DISPONIBLE') {
        this.horaReprog.set(null);
        await this.cargarHorasReprogramar();
      } else if (
        codigo === 'FUERA_DE_VENTANA' ||
        codigo === 'ESTADO_NO_PERMITIDO' ||
        codigo === 'AGENDA_INACTIVA'
      ) {
        void this.cargar(false);
      }
    } finally {
      this.enviandoReprog.set(false);
    }
  }

  /* ------------------------------- Cancelar ------------------------------ */

  abrirCancelar(): void {
    const cita = this.cita();
    if (!cita || !cita.puedeCancelar) return;
    this.motivo.set('');
    this.errorCancel.set(null);
    const dialogo = this.dlgCancel()?.nativeElement;
    if (dialogo && !dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.tituloCancel()?.nativeElement.focus({ preventScroll: true }), 50);
  }

  cerrarCancelar(): void {
    const dialogo = this.dlgCancel()?.nativeElement;
    if (dialogo?.open) {
      dialogo.close();
    }
  }

  cerrarCancelarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && !this.enviandoCancel()) {
      dialogo.close();
    }
  }

  alCerrarCancelar(): void {
    this.errorCancel.set(null);
  }

  alCambiarMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
    this.errorCancel.set(null);
  }

  async confirmarCancelar(): Promise<void> {
    const cita = this.cita();
    if (!cita || this.enviandoCancel() || !cita.puedeCancelar) return;
    this.enviandoCancel.set(true);
    this.errorCancel.set(null);
    try {
      const actualizada = await this.api.cancelar(this.token(), this.motivo());
      this.cerrarCancelar();
      this.cita.set(actualizada);
      this.aviso.set('Cita cancelada. Tu horario quedó libre; puedes reservar otra cita cuando quieras.');
      setTimeout(() => {
        this.tituloPrincipal()?.nativeElement.focus({ preventScroll: true });
        this.desplazarArriba();
      }, 40);
    } catch (errorAccion) {
      const mensaje = mensajeErrorPublico(errorAccion, 'No pudimos cancelar tu cita. Inténtalo de nuevo.');
      const codigo = codigoErrorPublico(errorAccion);
      this.errorCancel.set(mensaje);
      if (estadoHttpError(errorAccion) === 404) {
        this.cerrarCancelar();
        void this.cargar(true);
      } else if (codigo === 'FUERA_DE_VENTANA' || codigo === 'ESTADO_NO_PERMITIDO') {
        void this.cargar(false);
      }
    } finally {
      this.enviandoCancel.set(false);
    }
  }

  private desplazarArriba(): void {
    if (typeof window === 'undefined') return;
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
  }
}
