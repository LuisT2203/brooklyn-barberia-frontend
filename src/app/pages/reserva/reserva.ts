import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { compartirEnlace, copiarAlPortapapeles } from '../../core/compartir';
import { etiquetaEstadoCita, iconoEstadoCita } from '../../core/estados-cita';
import {
  formatearFechaCompleta,
  formatearFechaLarga,
  formatearSoles,
  proximosDias,
} from '../../core/formatos';
import { EstadoCita, OpcionDia } from '../../core/modelos';
import {
  CatalogoPublico,
  CitaPublicaCreada,
  CitaPublicaDetalle,
  NegocioPublico,
  PublicoApiService,
  ServicioPublico,
  codigoErrorPublico,
  estadoHttpError,
  mensajeErrorPublico,
} from '../../core/publico-api.service';
import {
  dosDigitos,
  etiquetaDiaAccesible,
  formatearTelefonoVisible,
  iconoServicioPublico,
  inicialDeNombre,
  partirNombreMarca,
  tonoBarberoPublico,
  urlWhatsAppNegocio,
} from '../../core/publico-util';
import { guardarTokenTarjeta } from '../../core/tarjeta-util';
import { fechaDeLocal, fechaEnLima, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import {
  TurnstileApi,
  TurnstileWidgetId,
  cargarTurnstile,
  leerSiteKeyTurnstile,
} from '../../core/turnstile';
import { Icono, IconoNombre } from '../../shared/icono';
import { VerificarTelefono } from '../../shared/verificar-telefono';

interface PasoWizard {
  n: number;
  etiqueta: string;
}

const TEXTOS_EXITO: Record<EstadoCita, { titulo: string; enfasis: string; resto: string }> = {
  PENDIENTE: { titulo: 'Reserva recibida', enfasis: 'El negocio debe confirmar tu cita.', resto: 'Guarda tu enlace de gestión para reprogramar o cancelar dentro de la ventana permitida.' },
  CONFIRMADA: { titulo: 'Cita confirmada', enfasis: 'El negocio confirmó tu cita.', resto: 'Te esperamos en el local; guarda tu enlace de gestión para reprogramar o cancelar dentro de la ventana permitida.' },
  EN_ATENCION: { titulo: 'Te están atendiendo', enfasis: 'Tu cita está en atención.', resto: 'El barbero ya empezó a atenderte. ¡Que disfrutes tu visita!' },
  COMPLETADA: { titulo: '¡Hasta pronto!', enfasis: 'Esta cita ya fue completada.', resto: '¡Gracias por tu visita! Puedes reservar otra cita cuando quieras.' },
  NO_ASISTIO: { titulo: 'Cita no asistida', enfasis: 'Esta cita quedó registrada como no asistió.', resto: 'Puedes reservar otra cita cuando quieras.' },
  CANCELADA: { titulo: 'Cita cancelada', enfasis: 'Esta cita fue cancelada y tu horario quedó libre.', resto: 'Puedes reservar otra cita cuando quieras.' },
  EXPIRADA: { titulo: 'Reserva expirada', enfasis: 'El tiempo para confirmar tu reserva venció y la hora quedó liberada.', resto: 'Puedes reservar otra cita cuando quieras.' },
};

const BADGE_EXITO: Record<EstadoCita, string> = {
  PENDIENTE: 'bg-ambar',
  CONFIRMADA: 'bg-lima',
  EN_ATENCION: 'bg-lima',
  COMPLETADA: 'bg-papel',
  NO_ASISTIO: 'bg-naranja',
  CANCELADA: 'bg-papel',
  EXPIRADA: 'bg-papel',
};

const MENSAJE_TURNSTILE_PENDIENTE = 'Completa la verificación para continuar.';
const MENSAJE_TURNSTILE_CARGA =
  'No pudimos cargar la verificación. Revisa tu conexión e inténtalo de nuevo.';
const MENSAJE_TURNSTILE_ERROR = 'No pudimos completar la verificación. Inténtalo de nuevo.';

/**
 * Wizard de reserva pública (/b/:slug/reservar): servicio → barbero habilitado → fecha y hora
 * reales → datos + consentimiento → resumen y confirmación (POST /api/publico/b/{slug}/citas).
 * Si la respuesta 201 trae `requiereVerificacionTelefono: true`, antes del éxito se muestra el
 * paso "Verifica tu número" (código de 6 dígitos por WhatsApp). La reserva queda PENDIENTE; el
 * negocio la confirma desde el panel. En éxito muestra el link de gestión
 * (/b/{slug}/cita/{token}) y la descarga .ics.
 */
@Component({
  selector: 'app-reserva',
  imports: [RouterLink, Icono, VerificarTelefono],
  templateUrl: './reserva.html',
  styleUrl: './reserva.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Reserva {
  private readonly api = inject(PublicoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  private solicitudCatalogo = 0;
  private solicitudHoras = 0;
  private servicioParamAplicado = false;
  private barberoParamPendiente: number | null = null;
  private turnstileWidgetId: TurnstileWidgetId | null = null;
  private turnstileMontaje = 0;

  readonly slug = signal('brooklyn');
  readonly catalogo = signal<CatalogoPublico | null>(null);
  readonly cargandoCatalogo = signal(true);
  readonly errorCatalogo = signal<string | null>(null);

  readonly negocio = computed<NegocioPublico | null>(() => this.catalogo()?.negocio ?? null);
  readonly servicios = computed<ServicioPublico[]>(() => this.catalogo()?.servicios ?? []);
  readonly barberos = computed(() => this.catalogo()?.barberos ?? []);
  readonly pausada = computed(() => {
    const negocio = this.negocio();
    return !!negocio && !negocio.agendaPublicaActiva;
  });
  readonly marca = computed(() => partirNombreMarca(this.negocio()?.nombre ?? 'Barbería'));
  readonly telefonoVisible = computed(() => formatearTelefonoVisible(this.negocio()?.telefono));
  readonly whatsappAyuda = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, tengo una duda para reservar una cita en ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });

  readonly totalPasos = 5;
  readonly pasos: PasoWizard[] = [
    { n: 1, etiqueta: 'Servicio' },
    { n: 2, etiqueta: 'Barbero' },
    { n: 3, etiqueta: 'Fecha y hora' },
    { n: 4, etiqueta: 'Tus datos' },
    { n: 5, etiqueta: 'Confirmar' },
  ];

  readonly titulosPaso = [
    '',
    '¿Qué te vas a hacer?',
    'Elige tu barbero',
    'Elige fecha y hora',
    'Tus datos',
    'Revisa tu reserva',
  ];

  readonly subtitulosPaso = [
    '',
    'Elige el servicio que quieres. Te mostramos el precio y cuánto dura.',
    'Solo aparecen los barberos habilitados para el servicio que elegiste.',
    'Elige el día y la hora que te acomoden. Solo mostramos horas realmente disponibles.',
    'Solo necesitamos tu nombre y un celular para gestionar tu reserva.',
    'Revisa que todo esté bien. Al confirmar, tu reserva queda pendiente de confirmación del negocio.',
  ];

  readonly formatearSoles = formatearSoles;
  readonly dosDigitos = dosDigitos;
  readonly iconoServicio = iconoServicioPublico;
  readonly tonoBarbero = tonoBarberoPublico;
  readonly inicial = inicialDeNombre;

  readonly fechaHoy = signal(fechaEnLima());
  readonly dias = computed<OpcionDia[]>(() => {
    const negocio = this.negocio();
    const cantidad = Math.min(366, Math.max(1, (negocio?.horizonteDias ?? 30) + 1));
    return proximosDias(this.fechaHoy(), cantidad);
  });

  // Estado del wizard (signals)
  readonly paso = signal(1);
  readonly servicioId = signal<number | null>(null);
  readonly barberoId = signal<number | null>(null);
  readonly fecha = signal<string>(fechaEnLima());
  readonly hora = signal<string | null>(null);
  readonly nombre = signal('');
  readonly celular = signal('');
  readonly consentimiento = signal(false);
  readonly intentoDatos = signal(false);
  readonly citaCreada = signal<CitaPublicaCreada | null>(null);
  /** Tras el 201 con `requiereVerificacionTelefono: true` se muestra el paso de verificación. */
  readonly verificacionPendiente = signal(false);
  /** `true` cuando el usuario acaba de verificar su número en esta reserva. */
  readonly verificacionCompletada = signal(false);

  // Horas disponibles
  readonly horas = signal<string[]>([]);
  readonly cargandoHoras = signal(false);
  readonly errorHoras = signal<string | null>(null);

  // Confirmación
  readonly enviando = signal(false);
  readonly errorReserva = signal<string | null>(null);
  readonly codigoErrorReserva = signal<string | null>(null);

  // Verificación humana (Cloudflare Turnstile): solo activa si hay site key pública.
  readonly siteKeyTurnstile = signal('');
  readonly turnstileActivo = computed(() => this.siteKeyTurnstile().length > 0);
  readonly turnstileToken = signal<string | null>(null);
  readonly turnstileEstado = signal<'inactivo' | 'cargando' | 'listo' | 'expirado' | 'error'>(
    'inactivo',
  );
  readonly turnstileError = signal<string | null>(null);

  // Referencias del DOM
  private readonly contenedorWizard = viewChild<ElementRef<HTMLElement>>('wizard');
  private readonly tituloPaso = viewChild<ElementRef<HTMLElement>>('tituloPaso');
  private readonly tituloExito = viewChild<ElementRef<HTMLElement>>('tituloExito');
  private readonly tituloVerificacion = viewChild<ElementRef<HTMLElement>>('tituloVerificacion');
  private readonly alertaReserva = viewChild<ElementRef<HTMLElement>>('alertaReserva');
  private readonly inputNombre = viewChild<ElementRef<HTMLInputElement>>('inputNombre');
  private readonly inputCelular = viewChild<ElementRef<HTMLInputElement>>('inputCelular');
  private readonly inputConsent = viewChild<ElementRef<HTMLInputElement>>('inputConsent');
  private readonly contenedorTurnstile = viewChild<ElementRef<HTMLElement>>('turnstileWidget');

  readonly pasoInfo = computed(() => this.pasos[this.paso() - 1]);

  readonly servicioSeleccionado = computed<ServicioPublico | null>(() => {
    const id = this.servicioId();
    return id != null ? (this.servicios().find((s) => s.id === id) ?? null) : null;
  });

  readonly barberoSeleccionado = computed(() => {
    const id = this.barberoId();
    return id != null ? (this.barberos().find((b) => b.id === id) ?? null) : null;
  });

  /** Solo barberos activos habilitados para el servicio elegido. */
  readonly barberosDisponibles = computed(() => {
    const servicio = this.servicioSeleccionado();
    if (!servicio) return [];
    return this.barberos().filter((b) => servicio.barberosIds.includes(b.id));
  });

  readonly diaSeleccionado = computed<OpcionDia>(() => {
    const dias = this.dias();
    return dias.find((d) => d.iso === this.fecha()) ?? dias[0];
  });

  readonly fechaLarga = computed(() => formatearFechaLarga(this.fecha()));
  readonly fechaCompleta = computed(() => formatearFechaCompleta(this.fecha()));

  readonly nombreValido = computed(() => {
    const limpio = this.nombre().trim().replace(/\s+/g, ' ');
    return limpio.length >= 2 && limpio.length <= 120;
  });
  readonly celularValido = computed(() => /^9\d{8}$/.test(this.celular()));

  readonly errorNombre = computed(() => this.intentoDatos() && !this.nombreValido());
  readonly errorCelular = computed(() => this.intentoDatos() && !this.celularValido());
  readonly errorConsentimiento = computed(() => this.intentoDatos() && !this.consentimiento());

  readonly puedeContinuar = computed(() => {
    switch (this.paso()) {
      case 1:
        return this.servicioSeleccionado() !== null;
      case 2:
        return (
          this.barberoSeleccionado() !== null &&
          this.barberosDisponibles().some((b) => b.id === this.barberoId())
        );
      case 3:
        return (
          !this.cargandoHoras() &&
          this.hora() !== null &&
          this.horas().includes(this.hora() as string)
        );
      case 4:
        return true;
      default:
        return true;
    }
  });

  readonly textoContinuar = computed(() => {
    switch (this.paso()) {
      case 1:
        return 'Elegir barbero';
      case 2:
        return 'Elegir fecha y hora';
      case 3:
        return 'Continuar';
      case 4:
        return 'Revisar mi reserva';
      default:
        return 'Continuar';
    }
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('slug')?.trim() || 'brooklyn';
      const cambioSlug = slug !== this.slug();
      this.slug.set(slug);
      if (cambioSlug) {
        this.reiniciarEstadoWizard();
        this.servicioParamAplicado = false;
        this.barberoParamPendiente = null;
      }
      void this.cargarCatalogo(slug);
    });

    if (typeof window !== 'undefined') {
      this.siteKeyTurnstile.set(leerSiteKeyTurnstile());
    }
    effect((onCleanup) => {
      const siteKey = this.siteKeyTurnstile();
      const contenedor = this.contenedorTurnstile()?.nativeElement;
      if (!siteKey || !contenedor) {
        return;
      }
      const montaje = ++this.turnstileMontaje;
      void this.montarWidgetTurnstile(contenedor, siteKey, montaje);
      onCleanup(() => {
        if (this.turnstileMontaje === montaje) {
          this.turnstileMontaje++;
        }
        this.destruirWidgetTurnstile();
      });
    });
  }

  async cargarCatalogo(slug: string, mostrarCargando = true): Promise<void> {
    const solicitud = ++this.solicitudCatalogo;
    if (mostrarCargando) {
      this.cargandoCatalogo.set(true);
    }
    this.errorCatalogo.set(null);
    try {
      const catalogo = await this.api.catalogo(slug);
      if (solicitud !== this.solicitudCatalogo) return;
      this.catalogo.set(catalogo);
      this.title.setTitle(`Reservar cita · ${catalogo.negocio.nombre}`);
      if (!this.servicioParamAplicado) {
        this.servicioParamAplicado = true;
        const servicioParam = Number(this.route.snapshot.queryParamMap.get('servicio'));
        if (Number.isInteger(servicioParam)) {
          const servicio = catalogo.servicios.find((s) => s.id === servicioParam);
          if (servicio) {
            this.servicioId.set(servicio.id);
          }
        }
        const barberoParam = Number(this.route.snapshot.queryParamMap.get('barbero'));
        if (Number.isInteger(barberoParam)) {
          const barbero = catalogo.barberos.find((b) => b.id === barberoParam);
          if (barbero) {
            this.barberoParamPendiente = barbero.id;
            if (this.servicioSeleccionado()?.barberosIds.includes(barbero.id)) {
              this.barberoId.set(barbero.id);
            }
          }
        }
      }
      // Si el catálogo ya no tiene el servicio/barbero elegido, se limpia la selección.
      if (this.servicioId() !== null && !catalogo.servicios.some((s) => s.id === this.servicioId())) {
        this.servicioId.set(null);
        this.barberoId.set(null);
        this.hora.set(null);
      }
      if (
        this.barberoId() !== null &&
        !catalogo.barberos.some((b) => b.id === this.barberoId())
      ) {
        this.barberoId.set(null);
        this.hora.set(null);
      }
    } catch (error) {
      if (solicitud !== this.solicitudCatalogo) return;
      this.catalogo.set(null);
      this.errorCatalogo.set(
        estadoHttpError(error) === 404
          ? 'No encontramos esta barbería. Revisa el enlace e inténtalo de nuevo.'
          : mensajeErrorPublico(error, 'No pudimos cargar los servicios y horarios.'),
      );
    } finally {
      if (solicitud === this.solicitudCatalogo) {
        this.cargandoCatalogo.set(false);
      }
    }
  }

  reintentarCatalogo(): void {
    void this.cargarCatalogo(this.slug());
  }

  /* ----------------------------- Selecciones ----------------------------- */

  seleccionarServicio(id: number): void {
    if (this.servicioId() === id) return;
    this.servicioId.set(id);
    const barberoActual = this.barberoId();
    if (barberoActual !== null && !this.barberosDisponibles().some((b) => b.id === barberoActual)) {
      this.barberoId.set(null);
    }
    const barberoPreferido = this.barberoParamPendiente;
    if (barberoPreferido !== null) {
      this.barberoParamPendiente = null;
      if (this.servicioSeleccionado()?.barberosIds.includes(barberoPreferido)) {
        this.barberoId.set(barberoPreferido);
      }
    }
    this.limpiarHoras();
    this.limpiarErrorReserva();
  }

  seleccionarBarbero(id: number): void {
    if (this.barberoId() === id) return;
    this.barberoId.set(id);
    this.limpiarHoras();
    this.limpiarErrorReserva();
  }

  seleccionarFecha(iso: string): void {
    if (this.fecha() === iso) return;
    this.fecha.set(iso);
    this.hora.set(null);
    this.limpiarErrorReserva();
    if (this.paso() === 3) {
      void this.cargarHoras();
    }
  }

  seleccionarHora(hora: string): void {
    this.hora.set(hora);
    this.limpiarErrorReserva();
  }

  etiquetaDia(dia: OpcionDia): string {
    return etiquetaDiaAccesible(dia.iso, dia.esHoy);
  }

  /* ----------------------------- Disponibilidad -------------------------- */

  private limpiarHoras(): void {
    this.solicitudHoras++;
    this.horas.set([]);
    this.hora.set(null);
    this.cargandoHoras.set(false);
    this.errorHoras.set(null);
  }

  async cargarHoras(): Promise<void> {
    const slug = this.slug();
    const servicio = this.servicioSeleccionado();
    const barbero = this.barberoSeleccionado();
    const fecha = this.fecha();
    if (!servicio || !barbero || !fecha) {
      this.horas.set([]);
      return;
    }
    const solicitud = ++this.solicitudHoras;
    this.cargandoHoras.set(true);
    this.errorHoras.set(null);
    try {
      const horas = await this.api.disponibilidad(slug, fecha, servicio.id, barbero.id);
      if (solicitud !== this.solicitudHoras) return;
      this.horas.set(horas);
      if (this.hora() !== null && !horas.includes(this.hora() as string)) {
        this.hora.set(null);
      }
    } catch (error) {
      if (solicitud !== this.solicitudHoras) return;
      this.horas.set([]);
      this.hora.set(null);
      const mensaje = mensajeErrorPublico(error, 'No pudimos cargar las horas disponibles.');
      if (codigoErrorPublico(error) === 'AGENDA_INACTIVA') {
        this.errorReserva.set(mensaje);
        await this.cargarCatalogo(slug, false);
      } else {
        this.errorHoras.set(mensaje);
      }
    } finally {
      if (solicitud === this.solicitudHoras) {
        this.cargandoHoras.set(false);
      }
    }
  }

  reintentarHoras(): void {
    void this.cargarHoras();
  }

  /* ----------------------------- Navegación ------------------------------ */

  avanzar(): void {
    if (this.paso() === 4) {
      this.intentoDatos.set(true);
      if (!this.nombreValido() || !this.celularValido() || !this.consentimiento()) {
        this.enfocarPrimerError();
        return;
      }
    }
    if (!this.puedeContinuar()) return;
    this.irAPaso(this.paso() + 1);
  }

  retroceder(): void {
    if (this.paso() > 1 && !this.enviando()) {
      this.irAPaso(this.paso() - 1);
    }
  }

  irAPaso(paso: number): void {
    const destino = Math.min(5, Math.max(1, paso));
    const anterior = this.paso();
    this.paso.set(destino);
    if (destino < 5) {
      this.limpiarErrorReserva();
    }
    if (destino === 3 && anterior !== 3) {
      void this.cargarHoras();
    }
    setTimeout(() => {
      this.tituloPaso()?.nativeElement.focus({ preventScroll: true });
      this.desplazarAlWizard();
    }, 30);
  }

  private desplazarAlWizard(): void {
    const reducido =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.contenedorWizard()?.nativeElement.scrollIntoView({
      behavior: reducido ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  /* ------------------------------- Formulario ---------------------------- */

  alCambiarNombre(evento: Event): void {
    this.nombre.set((evento.target as HTMLInputElement).value);
    this.limpiarErrorReserva();
  }

  alCambiarCelular(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 9);
    this.celular.set(limpio);
    this.limpiarErrorReserva();
    if (input.value !== limpio) {
      input.value = limpio;
    }
  }

  alCambiarConsentimiento(evento: Event): void {
    this.consentimiento.set((evento.target as HTMLInputElement).checked);
    this.limpiarErrorReserva();
  }

  private enfocarPrimerError(): void {
    setTimeout(() => {
      if (!this.nombreValido()) {
        this.inputNombre()?.nativeElement.focus();
      } else if (!this.celularValido()) {
        this.inputCelular()?.nativeElement.focus();
      } else if (!this.consentimiento()) {
        this.inputConsent()?.nativeElement.focus();
      }
    }, 0);
  }

  private limpiarErrorReserva(): void {
    if (this.errorReserva() !== null || this.codigoErrorReserva() !== null) {
      this.errorReserva.set(null);
      this.codigoErrorReserva.set(null);
    }
  }

  /* -------------------------------- Confirmar ---------------------------- */

  async confirmarReserva(): Promise<void> {
    if (this.enviando()) return;
    const servicio = this.servicioSeleccionado();
    const barbero = this.barberoSeleccionado();
    const hora = this.hora();
    const negocio = this.negocio();
    if (
      !servicio ||
      !barbero ||
      !hora ||
      !negocio ||
      !this.nombreValido() ||
      !this.celularValido() ||
      !this.consentimiento()
    ) {
      return;
    }
    if (this.turnstileActivo() && !this.turnstileToken()) {
      this.errorReserva.set(MENSAJE_TURNSTILE_PENDIENTE);
      this.codigoErrorReserva.set(null);
      setTimeout(() => this.alertaReserva()?.nativeElement.focus(), 30);
      return;
    }
    this.enviando.set(true);
    this.limpiarErrorReserva();
    const inicio = `${this.fecha()}T${hora}`;
    const turnstileToken = this.turnstileToken() ?? undefined;
    try {
      const cita = await this.api.crearReserva(this.slug(), {
        servicioId: servicio.id,
        barberoId: barbero.id,
        inicio,
        nombre: this.nombre().trim().replace(/\s+/g, ' '),
        telefono: this.celular(),
        aceptaDatos: true,
        ...(turnstileToken ? { turnstileToken } : {}),
      });
      this.citaCreada.set(cita);
      if (cita.tarjetaToken) {
        // El cliente se creó en esta reserva: su tarjeta queda recordada en este dispositivo.
        guardarTokenTarjeta(this.slug(), cita.tarjetaToken);
      }
      this.verificacionCompletada.set(false);
      const requiereVerificacion = cita.requiereVerificacionTelefono === true;
      this.verificacionPendiente.set(requiereVerificacion);
      setTimeout(() => {
        if (requiereVerificacion) {
          this.tituloVerificacion()?.nativeElement.focus({ preventScroll: true });
        } else {
          this.tituloExito()?.nativeElement.focus({ preventScroll: true });
        }
        this.desplazarAlWizard();
      }, 30);
    } catch (error) {
      // El token de Turnstile es de un solo uso: cualquier intento fallido reinicia el widget.
      this.reiniciarTurnstile();
      const mensaje = mensajeErrorPublico(error, 'No pudimos completar tu reserva. Inténtalo de nuevo.');
      const codigo = codigoErrorPublico(error);
      this.errorReserva.set(mensaje);
      this.codigoErrorReserva.set(codigo);
      if (codigo === 'AGENDA_INACTIVA') {
        await this.cargarCatalogo(this.slug(), false);
      } else if (codigo === 'HORARIO_NO_DISPONIBLE') {
        // El horario se ocupó mientras completabas tus datos: refrescamos las horas del día.
        await this.refrescarHorasSilencioso();
      }
      setTimeout(() => {
        this.alertaReserva()?.nativeElement.focus({ preventScroll: true });
      }, 30);
    } finally {
      this.enviando.set(false);
    }
  }

  private async refrescarHorasSilencioso(): Promise<void> {
    const servicio = this.servicioSeleccionado();
    const barbero = this.barberoSeleccionado();
    if (!servicio || !barbero) return;
    try {
      const horas = await this.api.disponibilidad(
        this.slug(),
        this.fecha(),
        servicio.id,
        barbero.id,
      );
      this.horas.set(horas);
      if (this.hora() !== null && !horas.includes(this.hora() as string)) {
        this.hora.set(null);
      }
    } catch {
      // Se conserva el mensaje principal del error de reserva.
    }
  }

  elegirOtraHora(): void {
    this.limpiarErrorReserva();
    this.irAPaso(3);
  }

  /* ---------------------- Verificación de teléfono (OTP) ----------------- */

  /** Verificación exitosa (200): se actualiza la cita y se muestra el estado real de la reserva. */
  alVerificarTelefonoReserva(detalle: CitaPublicaDetalle): void {
    this.sincronizarDetalleReserva(detalle);
    this.verificacionPendiente.set(false);
    this.verificacionCompletada.set(
      detalle.estado === 'PENDIENTE' && detalle.telefonoVerificado !== false,
    );
    this.enfocarExito();
  }

  /** Respuesta de un reenvío exitoso: mantiene la cita sincronizada sin salir de la verificación. */
  alActualizarReserva(detalle: CitaPublicaDetalle): void {
    this.sincronizarDetalleReserva(detalle);
    if (!detalle.requiereVerificacionTelefono) {
      // La verificación ya no es necesaria (p. ej. se verificó en otra pestaña o se desactivó).
      this.verificacionPendiente.set(false);
      this.verificacionCompletada.set(
        detalle.estado === 'PENDIENTE' && detalle.telefonoVerificado === true,
      );
      this.enfocarExito();
    }
  }

  /** El bloque de verificación pidió resincronizar (404, verificación inactiva o estado cambiado). */
  async recargarTrasVerificacionReserva(): Promise<void> {
    const actual = this.citaCreada();
    if (!actual) return;
    try {
      const detalle = await this.api.obtenerCita(actual.gestionToken);
      if (!detalle.requiereVerificacionTelefono) {
        this.alActualizarReserva(detalle);
      }
    } catch {
      // El bloque de verificación conserva su propio mensaje de error.
    }
  }

  private sincronizarDetalleReserva(detalle: CitaPublicaDetalle): void {
    const actual = this.citaCreada();
    if (!actual) return;
    if (detalle.estado !== 'PENDIENTE') {
      // Si la cita venció o se canceló durante la verificación, ya no está "verificada y pendiente".
      this.verificacionCompletada.set(false);
    }
    this.citaCreada.set({
      ...actual,
      estado: detalle.estado,
      retencionHasta: detalle.retencionHasta ?? null,
    });
  }

  /**
   * Pantalla de éxito consciente del estado real de la cita: solo PENDIENTE muestra retención y
   * texto de "pendiente de confirmación"; los estados cerrados explican que la hora quedó libre
   * y el .ics solo se ofrece si la cita sigue siendo válida (PENDIENTE, CONFIRMADA o EN_ATENCION).
   */
  resumenExito(cita: CitaPublicaCreada) {
    const estado = cita.estado;
    const texto = TEXTOS_EXITO[estado];
    const ics = estado === 'PENDIENTE' || estado === 'CONFIRMADA' || estado === 'EN_ATENCION';
    const cerrada = estado === 'EXPIRADA' || estado === 'CANCELADA' || estado === 'NO_ASISTIO';
    const icono: IconoNombre = estado === 'PENDIENTE' ? 'check' : iconoEstadoCita(estado);
    const nota =
      estado === 'PENDIENTE' || estado === 'CONFIRMADA'
        ? 'Guarda o comparte tu link de gestión (es personal): te sirve para reprogramar o cancelar antes de la cita.'
        : 'Guarda o comparte tu link de gestión (es personal): te permite consultar el estado de tu cita.';
    return {
      titulo: texto.titulo,
      etiqueta: estado === 'PENDIENTE' ? 'Pendiente de confirmación' : etiquetaEstadoCita(estado),
      icono,
      circulo: cerrada ? 'bg-ambar' : 'bg-lima',
      badge: BADGE_EXITO[estado],
      enfasis: texto.enfasis,
      resto: texto.resto,
      nota: ics ? `${nota} El archivo .ics solo agrega la cita a tu calendario.` : nota,
      retencion: estado === 'PENDIENTE',
      ics,
    };
  }

  private enfocarExito(): void {
    setTimeout(() => {
      this.tituloExito()?.nativeElement.focus({ preventScroll: true });
      this.desplazarAlWizard();
    }, 30);
  }

  /* --------------------- Verificación humana (Turnstile) ----------------- */

  private async montarWidgetTurnstile(
    contenedor: HTMLElement,
    siteKey: string,
    montaje: number,
  ): Promise<void> {
    this.turnstileEstado.set('cargando');
    this.turnstileError.set(null);
    this.turnstileToken.set(null);
    try {
      const api: TurnstileApi = await cargarTurnstile();
      if (montaje !== this.turnstileMontaje || !contenedor.isConnected) {
        return;
      }
      contenedor.innerHTML = '';
      const id = api.render(contenedor, {
        sitekey: siteKey,
        size: 'flexible',
        theme: 'light',
        language: 'es',
        callback: (token) => {
          if (montaje !== this.turnstileMontaje) return;
          this.turnstileToken.set(token);
          this.turnstileError.set(null);
          this.turnstileEstado.set('listo');
          if (this.errorReserva() === MENSAJE_TURNSTILE_PENDIENTE) {
            this.limpiarErrorReserva();
          }
        },
        'expired-callback': () => {
          if (montaje !== this.turnstileMontaje) return;
          this.turnstileToken.set(null);
          this.turnstileEstado.set('expirado');
        },
        'error-callback': () => {
          if (montaje !== this.turnstileMontaje) return;
          this.turnstileToken.set(null);
          this.turnstileError.set(MENSAJE_TURNSTILE_ERROR);
          this.turnstileEstado.set('error');
        },
      });
      if (montaje !== this.turnstileMontaje || !contenedor.isConnected) {
        try {
          api.remove(id);
        } catch {
          // El contenedor ya fue retirado.
        }
        return;
      }
      this.turnstileWidgetId = id;
      this.turnstileEstado.set('listo');
    } catch {
      if (montaje !== this.turnstileMontaje) return;
      this.turnstileEstado.set('error');
      this.turnstileError.set(MENSAJE_TURNSTILE_CARGA);
    }
  }

  /** Reintenta cargar/renderizar el widget si falló la carga, hubo error o expiró. */
  reintentarTurnstile(): void {
    const contenedor = this.contenedorTurnstile()?.nativeElement;
    const siteKey = this.siteKeyTurnstile();
    if (!contenedor || !siteKey) return;
    this.eliminarWidgetTurnstile();
    this.turnstileToken.set(null);
    this.turnstileError.set(null);
    const montaje = ++this.turnstileMontaje;
    void this.montarWidgetTurnstile(contenedor, siteKey, montaje);
  }

  /** Reinicia el widget (token de un solo uso) tras un intento fallido o al reservar otra cita. */
  private reiniciarTurnstile(): void {
    if (!this.turnstileActivo()) return;
    this.turnstileToken.set(null);
    const id = this.turnstileWidgetId;
    if (id === null) return;
    try {
      if (typeof window !== 'undefined') {
        window.turnstile?.reset(id);
      }
    } catch {
      this.reintentarTurnstile();
    }
  }

  private destruirWidgetTurnstile(): void {
    this.eliminarWidgetTurnstile();
    this.turnstileToken.set(null);
    this.turnstileError.set(null);
    this.turnstileEstado.set('inactivo');
  }

  private eliminarWidgetTurnstile(): void {
    const id = this.turnstileWidgetId;
    this.turnstileWidgetId = null;
    if (id === null) return;
    try {
      if (typeof window !== 'undefined') {
        window.turnstile?.remove(id);
      }
    } catch {
      // El widget pudo haber sido retirado junto con su contenedor.
    }
  }

  /** Vuelve al paso 1 tras una reserva exitosa (para reservar otra cita). */
  reservarOtra(): void {
    this.reiniciarTurnstile();
    this.citaCreada.set(null);
    this.verificacionPendiente.set(false);
    this.verificacionCompletada.set(false);
    this.reiniciarEstadoWizard();
    this.intentoDatos.set(false);
    setTimeout(() => {
      this.tituloPaso()?.nativeElement.focus({ preventScroll: true });
      this.desplazarAlWizard();
    }, 30);
  }

  private reiniciarEstadoWizard(): void {
    this.paso.set(1);
    this.servicioId.set(null);
    this.barberoId.set(null);
    this.fecha.set(fechaEnLima());
    this.hora.set(null);
    this.nombre.set('');
    this.celular.set('');
    this.consentimiento.set(false);
    this.limpiarHoras();
    this.limpiarErrorReserva();
  }

  /* -------------------------------- Utilidades --------------------------- */

  urlCalendario(token: string): string {
    return this.api.urlCalendario(token);
  }

  urlGestionCita(cita: CitaPublicaCreada): string {
    return `${window.location.origin}/b/${cita.negocio.slug}/cita/${cita.gestionToken}`;
  }

  async copiarLinkCita(cita: CitaPublicaCreada): Promise<void> {
    const ok = await copiarAlPortapapeles(this.urlGestionCita(cita));
    if (ok) {
      this.toast.mostrar('Link de gestión copiado. Es personal: permite reprogramar o cancelar la cita.', 'exito');
    } else {
      this.toast.mostrar('No se pudo copiar automáticamente. Copia el enlace desde la página de gestión.', 'alerta');
    }
  }

  async compartirCita(cita: CitaPublicaCreada): Promise<void> {
    const url = this.urlGestionCita(cita);
    const resultado = await compartirEnlace({
      title: `Mi cita en ${cita.negocio.nombre}`,
      text: `Mi cita de ${cita.servicioNombre} el ${this.fechaHoraCita(cita)}. Puedo gestionarla aquí:`,
      url,
    });
    if (resultado === 'copiado') {
      this.toast.mostrar('Link de gestión copiado. Es personal: permite reprogramar o cancelar la cita.', 'exito');
    } else if (resultado === 'error') {
      this.toast.mostrar('No se pudo compartir ni copiar el enlace. Cópialo desde la página de gestión.', 'alerta');
    }
  }

  textoRetencion(cita: CitaPublicaCreada): string {
    if (!cita.retencionHasta) return '';
    return `${formatearFechaLarga(fechaDeLocal(cita.retencionHasta))} · ${horaDeLocal(cita.retencionHasta)} h`;
  }

  fechaHoraCita(cita: CitaPublicaCreada): string {
    return `${formatearFechaCompleta(fechaDeLocal(cita.inicio))} · ${horaDeLocal(cita.inicio)} h`;
  }
}
