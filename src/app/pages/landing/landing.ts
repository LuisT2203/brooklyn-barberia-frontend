import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatearSoles } from '../../core/formatos';
import {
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
import { fechaEnLima } from '../../core/tiempo-lima';
import { Icono } from '../../shared/icono';
import { Skyline } from '../../shared/skyline';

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
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);

  private solicitud = 0;

  readonly slug = signal('brooklyn');
  readonly catalogo = signal<CatalogoPublico | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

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
  readonly anioActual = new Date().getFullYear();

  readonly formatearSoles = formatearSoles;
  readonly dosDigitos = dosDigitos;
  readonly iconoServicio = iconoServicioPublico;
  readonly tonoBarbero = tonoBarberoPublico;
  readonly inicial = inicialDeNombre;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('slug')?.trim() || 'brooklyn';
      this.slug.set(slug);
      void this.cargar(slug);
    });
  }

  async cargar(slug: string): Promise<void> {
    const solicitud = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const catalogo = await this.api.catalogo(slug);
      if (solicitud !== this.solicitud) return;
      this.catalogo.set(catalogo);
      this.title.setTitle(`${catalogo.negocio.nombre} · Reserva tu cita`);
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
    }
  }

  reintentar(): void {
    void this.cargar(this.slug());
  }

  serviciosDe(barberoId: number): ServicioPublico[] {
    return serviciosDeBarberoPublico(barberoId, this.servicios());
  }
}
