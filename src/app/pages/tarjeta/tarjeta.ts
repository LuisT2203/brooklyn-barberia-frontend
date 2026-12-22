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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  PublicoApiService,
  TarjetaPublica,
  TarjetaPublicaNegocio,
  TarjetaPublicaProximaCita,
  estadoHttpError,
  mensajeErrorPublico,
} from '../../core/publico-api.service';
import {
  formatearFechaLarga,
  formatearSoles,
  mesCorto,
  diaNumero,
} from '../../core/formatos';
import { partirNombreMarca, urlWhatsAppNegocio } from '../../core/publico-util';
import {
  guardarTokenTarjeta,
  leerTokenTarjeta,
  olvidarTokenTarjeta,
  paletaMarca,
  urlTarjeta,
} from '../../core/tarjeta-util';
import { fechaDeLocal, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';
import { TarjetaFidelidad } from '../../shared/tarjeta-fidelidad';

interface SolicitudWakeLock {
  release?: () => Promise<void>;
}

type NavigatorConWakeLock = Navigator & {
  wakeLock?: { request(tipo: 'screen'): Promise<SolicitudWakeLock> };
};

/**
 * "Mi tarjeta" (/b/:slug/tarjeta/:token), CU-03 y RF-PU-06/07:
 * - Carga la tarjeta pública por token y la recuerda en este navegador (localStorage por slug).
 * - Token inválido o rotado → "Enlace no válido" con "¿Perdiste tu tarjeta?" (Quiero mi tarjeta
 *   y WhatsApp), limpiando el token recordado si coincide.
 * - Próxima cita con "Gestionar cita"; acciones Mostrar en mostrador (QR ≥ 280 px + código,
 *   Wake Lock opcional), Compartir (navigator.share o copiar link), Reservar otra cita y
 *   Olvidar este dispositivo. Nunca muestra teléfono ni datos de otros clientes.
 */
@Component({
  selector: 'app-tarjeta',
  imports: [RouterLink, Icono, TarjetaFidelidad],
  templateUrl: './tarjeta.html',
  styleUrl: './tarjeta.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tarjeta {
  private readonly api = inject(PublicoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly dlgMostrador = viewChild.required<ElementRef<HTMLDialogElement>>('dlgMostrador');
  private readonly btnSalirMostrador = viewChild<ElementRef<HTMLButtonElement>>('btnSalirMostrador');

  private solicitud = 0;
  private wakeLock: SolicitudWakeLock | null = null;

  readonly slug = signal('brooklyn');
  readonly token = signal('');
  readonly tarjeta = signal<TarjetaPublica | null>(null);
  readonly cargando = signal(true);
  readonly noEncontrado = signal(false);
  readonly errorCarga = signal<string | null>(null);
  readonly negocioFallback = signal<TarjetaPublicaNegocio | null>(null);
  readonly animar = signal(false);
  readonly mostradorAbierto = signal(false);

  readonly formatearSoles = formatearSoles;

  readonly negocio = computed<TarjetaPublicaNegocio | null>(
    () => this.tarjeta()?.negocio ?? this.negocioFallback(),
  );
  readonly paleta = computed(() => paletaMarca(this.negocio()?.colorMarca));
  readonly marca = computed(() => partirNombreMarca(this.negocio()?.nombre ?? 'Barbería'));
  readonly urlPersonal = computed(() =>
    this.tarjeta() ? urlTarjeta(this.slug(), this.token()) : '',
  );
  readonly urlQr = computed(() => this.urlPersonal());
  readonly whatsappPerdida = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, perdí el enlace de mi tarjeta de fidelidad de ${negocio?.nombre ?? 'la barbería'}. ¿Me la pueden compartir?`,
    );
  });
  readonly whatsappNegocio = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, tengo una consulta sobre mi tarjeta de fidelidad de ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });

  readonly proximaCita = computed<TarjetaPublicaProximaCita | null>(
    () => this.tarjeta()?.proximaCita ?? null,
  );
  readonly diaProxima = computed(() => {
    const cita = this.proximaCita();
    return cita ? diaNumero(fechaDeLocal(cita.inicio)) : '';
  });
  readonly mesProxima = computed(() => {
    const cita = this.proximaCita();
    return cita ? mesCorto(fechaDeLocal(cita.inicio)) : '';
  });
  readonly fechaProxima = computed(() => {
    const cita = this.proximaCita();
    return cita ? formatearFechaLarga(fechaDeLocal(cita.inicio)) : '';
  });
  readonly horaProxima = computed(() => {
    const cita = this.proximaCita();
    return cita ? horaDeLocal(cita.inicio) : '';
  });
  readonly finProxima = computed(() => {
    const cita = this.proximaCita();
    return cita ? horaDeLocal(cita.fin) : '';
  });
  readonly etiquetaEstadoProxima = computed(() => {
    const cita = this.proximaCita();
    if (!cita) return '';
    return cita.estado === 'PENDIENTE' ? 'Pendiente de confirmación' : 'Confirmada';
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      void this.soltarWakeLock();
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const slug = params.get('slug')?.trim() || 'brooklyn';
      const token = params.get('token')?.trim() || '';
      this.slug.set(slug);
      this.token.set(token);
      void this.cargar(slug, token);
    });
  }

  async cargar(slug: string, token: string): Promise<void> {
    const solicitud = ++this.solicitud;
    this.cargando.set(true);
    this.noEncontrado.set(false);
    this.errorCarga.set(null);
    this.tarjeta.set(null);
    this.animar.set(false);
    this.negocioFallback.set(null);
    try {
      const tarjeta = await this.api.obtenerTarjeta(token);
      if (solicitud !== this.solicitud) return;
      this.tarjeta.set(tarjeta);
      guardarTokenTarjeta(slug, token);
      this.animar.set(tarjeta.sellosActuales > 0);
      this.title.setTitle(`Mi tarjeta · ${tarjeta.negocio.nombre}`);
    } catch (error) {
      if (solicitud !== this.solicitud) return;
      if (estadoHttpError(error) === 404) {
        this.noEncontrado.set(true);
        this.title.setTitle('Enlace no válido · Tarjeta de fidelidad');
        if (leerTokenTarjeta(slug) === token) {
          olvidarTokenTarjeta(slug);
        }
        // Marca de referencia para el mensaje de "¿Perdiste tu tarjeta?" (sin datos del cliente).
        try {
          const catalogo = await this.api.catalogo(slug);
          if (solicitud === this.solicitud) {
            this.negocioFallback.set({
              slug: catalogo.negocio.slug,
              nombre: catalogo.negocio.nombre,
              logoUrl: catalogo.negocio.logoUrl,
              colorMarca: catalogo.negocio.colorMarca,
              telefono: catalogo.negocio.telefono,
            });
          }
        } catch {
          // Sin catálogo: el estado de enlace inválido sigue funcionando con enlaces genéricos.
        }
      } else {
        this.errorCarga.set(
          mensajeErrorPublico(error, 'No pudimos cargar tu tarjeta. Revisa tu conexión e inténtalo de nuevo.'),
        );
      }
    } finally {
      if (solicitud === this.solicitud) {
        this.cargando.set(false);
      }
    }
  }

  reintentar(): void {
    void this.cargar(this.slug(), this.token());
  }

  // ---------------------------------------------------------------- Mostrador

  async abrirMostrador(): Promise<void> {
    const tarjeta = this.tarjeta();
    if (!tarjeta) return;
    const dialogo = this.dlgMostrador().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    this.mostradorAbierto.set(true);
    void this.pedirWakeLock();
    setTimeout(() => this.btnSalirMostrador()?.nativeElement.focus({ preventScroll: true }), 40);
  }

  cerrarMostrador(): void {
    const dialogo = this.dlgMostrador().nativeElement;
    if (dialogo.open) {
      dialogo.close();
    }
  }

  alCerrarMostrador(): void {
    this.mostradorAbierto.set(false);
    void this.soltarWakeLock();
  }

  cerrarMostradorSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  private async pedirWakeLock(): Promise<void> {
    try {
      const nav = navigator as NavigatorConWakeLock;
      if (nav.wakeLock?.request && typeof document !== 'undefined' && document.visibilityState === 'visible') {
        this.wakeLock = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake Lock es opcional: si el navegador lo niega, la pantalla sigue funcionando.
      this.wakeLock = null;
    }
  }

  private async soltarWakeLock(): Promise<void> {
    const actual = this.wakeLock;
    this.wakeLock = null;
    try {
      await actual?.release?.();
    } catch {
      // Ya liberado o no soportado.
    }
  }

  // ---------------------------------------------------------------- Próxima cita

  urlGestion(cita: TarjetaPublicaProximaCita): string[] {
    return ['/b', this.slug(), 'cita', cita.gestionToken];
  }

  // ---------------------------------------------------------------- Acciones

  async compartir(): Promise<void> {
    const url = this.urlPersonal();
    const tarjeta = this.tarjeta();
    if (!url || !tarjeta) return;
    const nav = navigator as Navigator & {
      share?: (datos: { title?: string; text?: string; url?: string }) => Promise<void>;
    };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({
          title: `Mi tarjeta de fidelidad · ${tarjeta.negocio.nombre}`,
          text: 'Esta es mi tarjeta de fidelidad. Es un enlace personal.',
          url,
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        // Si compartir falla (p. ej. sin apps compatibles), se intenta copiar el enlace.
      }
    }
    await this.copiarEnlace(url);
  }

  private async copiarEnlace(url: string): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        this.toast.mostrar(
          'Enlace copiado. Es personal: cualquiera que lo abra verá tu tarjeta.',
          'info',
        );
        return;
      }
      this.toast.mostrar('Copia el enlace desde la barra del navegador. Es personal.', 'info');
    } catch {
      this.toast.mostrar('No se pudo copiar el enlace en este navegador.', 'alerta');
    }
  }

  async olvidarDispositivo(): Promise<void> {
    const slug = this.slug();
    olvidarTokenTarjeta(slug);
    this.toast.mostrar(
      'Listo: olvidamos este dispositivo. Puedes volver a abrir tu tarjeta con el enlace del negocio.',
      'info',
    );
    await this.router.navigate(['/b', slug, 'tarjeta']);
  }
}
