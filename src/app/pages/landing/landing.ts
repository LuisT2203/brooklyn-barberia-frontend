import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PendingTasks,
  PLATFORM_ID,
  TransferState,
  computed,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatearSoles } from '../../core/formatos';
import {
  AgendaEnVivoPublica,
  BarberoEnVivoPublico,
  CatalogoPublico,
  FidelidadCatalogo,
  NegocioPublico,
  PublicoApiService,
  ServicioPublico,
  estadoHttpError,
  mensajeErrorPublico,
} from '../../core/publico-api.service';
import {
  dosDigitos,
  formatearTelefonoVisible,
  horarioSemanalPublico,
  iconoServicioPublico,
  inicialDeNombre,
  localidadDeDireccion,
  partirDireccion,
  partirNombreMarca,
  precioMinimoPublico,
  resumenHorarioPublico,
  serviciosDeBarberoPublico,
  tonoBarberoPublico,
  urlMapa,
  urlWhatsAppNegocio,
  usuarioInstagram,
} from '../../core/publico-util';
import { SeoService } from '../../core/seo.service';
import { fechaEnLima } from '../../core/tiempo-lima';
import { Icono } from '../../shared/icono';
import { Skyline } from '../../shared/skyline';

interface FaqLanding {
  pregunta: string;
  respuesta: string;
}

/**
 * Landing pública del negocio (/b/:slug) conectada al catálogo real
 * (GET /api/publico/b/{slug}/catalogo). Mantiene el diseño Brooklyn existente:
 * negocio, servicios activos, equipo, horario real, WhatsApp/mapa y tarjeta.
 * Si la agenda pública está pausada muestra el aviso y deshabilita los CTA de reserva.
 */
@Component({
  selector: 'app-landing',
  imports: [RouterLink, Icono, Skyline],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PublicoApiService);
  private readonly seo = inject(SeoService);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly transferState = inject(TransferState);
  private readonly destroyRef = inject(DestroyRef);

  private solicitud = 0;
  private solicitudAgenda = 0;
  private intervaloAgenda: ReturnType<typeof setInterval> | null = null;

  readonly slug = signal('brooklyn');
  readonly catalogo = signal<CatalogoPublico | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly agendaEnVivo = signal<AgendaEnVivoPublica | null>(null);
  readonly cargandoAgendaEnVivo = signal(true);
  readonly errorAgendaEnVivo = signal<string | null>(null);

  readonly negocio = computed<NegocioPublico | null>(() => this.catalogo()?.negocio ?? null);
  readonly servicios = computed<ServicioPublico[]>(() => this.catalogo()?.servicios ?? []);
  readonly barberos = computed(() => this.catalogo()?.barberos ?? []);
  readonly pausada = computed(() => {
    const negocio = this.negocio();
    return !!negocio && !negocio.agendaPublicaActiva;
  });
  readonly fidelidad = computed<FidelidadCatalogo>(
    () =>
      this.catalogo()?.fidelidad ?? {
        activa: true,
        nombre: 'Tarjeta de fidelidad',
        sellosRequeridos: 10,
        premio: 'Corte gratis',
      },
  );

  readonly marca = computed(() =>
    partirNombreMarca(this.negocio()?.nombre ?? 'Barbería'),
  );
  readonly direccion = computed(() => partirDireccion(this.negocio()?.direccion ?? ''));
  readonly telefonoVisible = computed(() =>
    formatearTelefonoVisible(this.negocio()?.telefono),
  );
  readonly whatsappReserva = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, quiero reservar una cita en ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });
  readonly whatsappConsulta = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, tengo una consulta sobre ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });
  readonly telUrl = computed(() => {
    const digitos = (this.negocio()?.telefono ?? '').replace(/\D/g, '');
    return digitos ? `tel:+${digitos}` : null;
  });
  readonly mapsUrl = computed(() => urlMapa(this.negocio()?.direccion ?? ''));
  readonly instagramUsuario = computed(() => usuarioInstagram(this.negocio()?.instagramUrl));
  readonly instagramUrl = computed(() => this.negocio()?.instagramUrl ?? null);

  readonly horarioSemanal = computed(() => {
    const negocio = this.negocio();
    if (!negocio) return [];
    return horarioSemanalPublico(negocio.horario ?? [], fechaEnLima());
  });
  readonly horarioResumen = computed(() =>
    resumenHorarioPublico(this.negocio()?.horario ?? []),
  );
  readonly precioDesde = computed(() => precioMinimoPublico(this.servicios()));
  readonly marquesina = computed(() => {
    const nombres = this.servicios().map((s) => s.nombre);
    if (nombres.length === 0) {
      return ['Corte clásico', 'Corte fade', 'Corte + barba', 'Barba', 'Cejas', 'Bebida de cortesía'];
    }
    return [...nombres, 'Bebida de cortesía'];
  });

  /** Muestra decorativa de la tarjeta con la cantidad real de sellos del programa. */
  readonly sellosMuestra = computed(() => {
    const requeridos = Math.max(1, this.fidelidad().sellosRequeridos);
    const llenos = Math.min(requeridos, Math.max(1, Math.round(requeridos * 0.7)));
    return Array.from({ length: requeridos }, (_, i) => i < llenos);
  });
  readonly anioActual = Number(fechaEnLima().slice(0, 4)) || new Date().getFullYear();
  readonly localidad = computed(() => localidadDeDireccion(this.negocio()?.direccion ?? ''));

  /** Mapa de Google embebido con carga diferida, usando la dirección real del negocio. */
  readonly mapaEmbedUrl = computed<SafeResourceUrl | null>(() => {
    const direccion = this.negocio()?.direccion?.trim();
    if (!direccion) return null;
    const url = `https://maps.google.com/maps?q=${encodeURIComponent(direccion)}&z=16&hl=es&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  /** Preguntas frecuentes construidas solo con datos reales del catálogo. */
  readonly preguntasFrecuentes = computed<FaqLanding[]>(() => {
    const negocio = this.negocio();
    if (!negocio) return [];

    const faqs: FaqLanding[] = [
      {
        pregunta: '¿Cómo reservo mi cita?',
        respuesta:
          'Reserva en línea desde esta página: elige tu servicio, tu barbero, el día y la hora disponibles, y completa tus datos. Si prefieres, escríbenos por WhatsApp y te ayudamos a agendar.',
      },
      {
        pregunta: '¿Necesito crear una cuenta para reservar?',
        respuesta:
          'No. Para reservar solo necesitas tu nombre y tu teléfono. Al terminar te mostramos tu cita y el enlace para gestionarla.',
      },
    ];

    if (negocio.direccion?.trim()) {
      faqs.push({
        pregunta: '¿Dónde están ubicados?',
        respuesta: `Estamos en ${negocio.direccion.trim()}. Toca “Cómo llegar” para abrir la ubicación en Google Maps.`,
      });
    }

    const horario = this.horarioResumen();
    faqs.push({
      pregunta: '¿Cuál es el horario de atención?',
      respuesta:
        horario === 'Horario no publicado'
          ? 'Por ahora no tenemos horario publicado. Escríbenos por WhatsApp para coordinar tu visita.'
          : `Atendemos así: ${horario}.`,
    });

    const servicios = this.servicios();
    if (servicios.length > 0) {
      const duraciones = servicios
        .map((servicio) => servicio.duracionMin)
        .filter((duracion) => Number.isFinite(duracion) && duracion > 0);
      if (duraciones.length > 0) {
        const minima = Math.min(...duraciones);
        const maxima = Math.max(...duraciones);
        faqs.push({
          pregunta: '¿Cuánto dura cada servicio?',
          respuesta:
            minima === maxima
              ? `Cada servicio dura ${minima} minutos.`
              : `Depende del servicio: entre ${minima} y ${maxima} minutos. En la lista de servicios ves la duración de cada uno.`,
        });
      }
      const nombres = servicios.map((servicio) => servicio.nombre).join(', ');
      faqs.push({
        pregunta: '¿Qué servicios ofrecen?',
        respuesta: `${
          servicios.length === 1 ? 'Nuestro servicio es' : 'Estos son nuestros servicios:'
        } ${nombres}. En la sección de servicios ves el detalle, la duración y el precio de cada uno.`,
      });
    }

    const fidelidad = this.fidelidad();
    if (fidelidad.activa) {
      faqs.push({
        pregunta: '¿Cómo funciona la tarjeta de fidelidad?',
        respuesta: `Suma un sello por cada visita completada. Al completar ${fidelidad.sellosRequeridos} sellos, tu premio es ${fidelidad.premio}. Puedes revisar tu tarjeta desde tu celular.`,
      });
    }

    faqs.push({
      pregunta: '¿Puedo reprogramar o cancelar mi cita?',
      respuesta:
        'Sí. Desde el enlace de gestión de tu cita puedes reprogramarla o cancelarla mientras la cita esté dentro de la ventana permitida. Si ya no aparece la opción, escríbenos por WhatsApp y lo vemos contigo.',
    });

    return faqs;
  });

  readonly formatearSoles = formatearSoles;
  readonly dosDigitos = dosDigitos;
  readonly iconoServicio = iconoServicioPublico;
  readonly tonoBarbero = tonoBarberoPublico;
  readonly inicial = inicialDeNombre;

  constructor() {
    this.destroyRef.onDestroy(() => this.detenerAgendaEnVivo());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('slug')?.trim() || 'brooklyn';
      this.slug.set(slug);
      void this.cargar(slug);
    });
  }

  async cargar(slug: string): Promise<void> {
    const claveCatalogo = makeStateKey<CatalogoPublico>(`bk-catalogo-${slug}`);

    // En el navegador reutilizamos el catálogo que vino en el HTML SSR para no pedirlo dos veces.
    if (isPlatformBrowser(this.platformId)) {
      const catalogoTransferido = this.transferState.get(claveCatalogo, null);
      if (catalogoTransferido) {
        this.transferState.remove(claveCatalogo);
        this.catalogo.set(catalogoTransferido);
        this.error.set(null);
        this.cargando.set(false);
        this.seo.aplicarLanding(catalogoTransferido, slug);
        this.iniciarAgendaEnVivo(slug);
        return;
      }
    }

    // En SSR, PendingTasks mantiene la respuesta abierta hasta tener el catálogo real.
    const finalizarTarea = this.pendingTasks.add();
    const solicitud = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const catalogo = await this.api.catalogo(slug);
      if (solicitud !== this.solicitud) return;
      this.catalogo.set(catalogo);
      if (isPlatformServer(this.platformId)) {
        this.transferState.set(claveCatalogo, catalogo);
      }
      this.seo.aplicarLanding(catalogo, slug);
      this.iniciarAgendaEnVivo(slug);
    } catch (error) {
      if (solicitud !== this.solicitud) return;
      this.catalogo.set(null);
      this.error.set(
        estadoHttpError(error) === 404
          ? 'No encontramos esta barbería. Revisa el enlace e inténtalo de nuevo.'
          : mensajeErrorPublico(error, 'No pudimos cargar la página de la barbería.'),
      );
    } finally {
      if (solicitud === this.solicitud) {
        this.cargando.set(false);
      }
      finalizarTarea();
    }
  }

  reintentar(): void {
    void this.cargar(this.slug());
  }

  /* ---------------------------- Agenda en vivo ---------------------------- */

  /** En el navegador, consulta la agenda en vivo y la refresca cada 30 s. */
  private iniciarAgendaEnVivo(slug: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.detenerAgendaEnVivo();
    this.agendaEnVivo.set(null);
    this.errorAgendaEnVivo.set(null);
    this.cargandoAgendaEnVivo.set(true);
    void this.cargarAgendaEnVivo(slug);
    this.intervaloAgenda = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void this.cargarAgendaEnVivo(slug);
    }, 30000);
  }

  private detenerAgendaEnVivo(): void {
    if (this.intervaloAgenda !== null) {
      clearInterval(this.intervaloAgenda);
      this.intervaloAgenda = null;
    }
  }

  private async cargarAgendaEnVivo(slug: string): Promise<void> {
    const solicitud = ++this.solicitudAgenda;
    if (!this.agendaEnVivo()) {
      this.cargandoAgendaEnVivo.set(true);
    }
    try {
      const agenda = await this.api.agendaEnVivo(slug);
      if (solicitud !== this.solicitudAgenda) return;
      this.agendaEnVivo.set(agenda);
      this.errorAgendaEnVivo.set(null);
    } catch (error) {
      if (solicitud !== this.solicitudAgenda) return;
      this.errorAgendaEnVivo.set(
        mensajeErrorPublico(error, 'No pudimos actualizar la agenda en vivo. Inténtalo de nuevo.'),
      );
    } finally {
      if (solicitud === this.solicitudAgenda) {
        this.cargandoAgendaEnVivo.set(false);
      }
    }
  }

  actualizarAgendaEnVivo(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    void this.cargarAgendaEnVivo(this.slug());
  }

  horaCorta(valor: string | null | undefined): string {
    return valor && valor.length >= 16 ? valor.slice(11, 16) : '';
  }

  estadoBarbero(estado: string): string {
    switch (estado) {
      case 'LIBRE':
        return 'Libre';
      case 'EN_ATENCION':
        return 'Atendiendo';
      case 'OCUPADO':
        return 'Ocupado';
      case 'BLOQUEADO':
        return 'En pausa';
      case 'FUERA_DE_HORARIO':
        return 'Fuera de horario';
      default:
        return 'Sin estado';
    }
  }

  tituloEstadoBarbero(barbero: BarberoEnVivoPublico): string {
    switch (barbero.estado) {
      case 'EN_ATENCION':
        return this.estaTerminando(barbero) ? 'Terminando la atención' : 'Atendiendo ahora';
      case 'OCUPADO':
        return this.estaTerminando(barbero) ? 'Terminando la cita' : 'Ocupado ahora';
      case 'BLOQUEADO':
        return 'En pausa';
      case 'FUERA_DE_HORARIO':
        return 'Fuera de horario';
      case 'LIBRE':
        return 'Libre ahora';
      default:
        return 'Estado no disponible';
    }
  }

  detalleEstadoBarbero(barbero: BarberoEnVivoPublico): string {
    const hora = this.horaCorta(barbero.ocupadoHasta);
    const proxima = this.horaCorta(barbero.proximaCita);
    switch (barbero.estado) {
      case 'EN_ATENCION':
        return this.estaTerminando(barbero)
          ? 'Está cerrando la atención actual.'
          : hora
            ? `Libre aprox. ${hora}.`
            : 'Atendiendo en este momento.';
      case 'OCUPADO':
        return this.estaTerminando(barbero)
          ? 'Está terminando la cita en curso.'
          : hora
            ? `Cita en curso · libre aprox. ${hora}.`
            : 'Cita en curso.';
      case 'BLOQUEADO':
        return hora ? `En pausa hasta ${hora}.` : 'En pausa por un momento.';
      case 'FUERA_DE_HORARIO':
        if (!this.agendaEnVivo()?.abierto) {
          return 'La barbería está cerrada en este momento.';
        }
        return proxima ? `Próxima cita hoy ${proxima}.` : 'No está en su horario de atención ahora.';
      case 'LIBRE':
        return proxima
          ? `Puede atenderte ahora · próxima cita ${proxima}.`
          : 'Puede atenderte ahora mismo.';
      default:
        return '';
    }
  }

  private estaTerminando(barbero: BarberoEnVivoPublico): boolean {
    const agenda = this.agendaEnVivo();
    return !!agenda && !!barbero.ocupadoHasta && barbero.ocupadoHasta <= agenda.horaActual;
  }

  serviciosDe(barberoId: number): ServicioPublico[] {
    return serviciosDeBarberoPublico(barberoId, this.servicios());
  }
}
