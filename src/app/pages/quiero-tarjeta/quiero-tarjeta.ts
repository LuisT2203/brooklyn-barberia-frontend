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
  CatalogoPublico,
  NegocioPublico,
  PublicoApiService,
  QuieroMiTarjetaRespuesta,
  codigoErrorPublico,
  estadoHttpError,
  mensajeErrorPublico,
} from '../../core/publico-api.service';
import {
  partirNombreMarca,
  urlWhatsAppNegocio,
} from '../../core/publico-util';
import {
  guardarTokenTarjeta,
  leerTokenTarjeta,
  olvidarTokenTarjeta,
  paletaMarca,
} from '../../core/tarjeta-util';
import { Icono } from '../../shared/icono';
import { TarjetaFidelidad } from '../../shared/tarjeta-fidelidad';

interface FidelidadVista {
  activa: boolean;
  nombre: string;
  sellosRequeridos: number;
  premio: string;
}

const FIDELIDAD_POR_DEFECTO: FidelidadVista = {
  activa: true,
  nombre: 'Tarjeta de fidelidad',
  sellosRequeridos: 10,
  premio: 'Corte gratis',
};

/**
 * "Quiero mi tarjeta" (/b/:slug/tarjeta), CU-04 y RF-PU-08:
 * - Si este navegador recuerda una tarjeta del negocio, la valida contra la API y la abre directo.
 * - Si no, pide nombre + celular + consentimiento (Ley 29733) y crea la tarjeta (201).
 * - Si el teléfono ya existe (o está bloqueado), muestra el mensaje genérico del backend y una
 *   vía de contacto por WhatsApp, sin revelar datos de nadie.
 * - Si el programa está inactivo, informa la pausa y no permite crear tarjetas nuevas.
 */
@Component({
  selector: 'app-quiero-mi-tarjeta',
  imports: [RouterLink, Icono, TarjetaFidelidad],
  templateUrl: './quiero-tarjeta.html',
  styleUrl: './quiero-tarjeta.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuieroMiTarjeta {
  private readonly api = inject(PublicoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly destroyRef = inject(DestroyRef);

  private solicitud = 0;

  private readonly inputNombre = viewChild<ElementRef<HTMLInputElement>>('inputNombre');
  private readonly inputCelular = viewChild<ElementRef<HTMLInputElement>>('inputCelular');
  private readonly inputConsent = viewChild<ElementRef<HTMLInputElement>>('inputConsent');
  private readonly tituloFormulario = viewChild<ElementRef<HTMLElement>>('tituloFormulario');

  readonly slug = signal('brooklyn');
  readonly catalogo = signal<CatalogoPublico | null>(null);
  readonly cargando = signal(true);
  readonly verificandoRecordada = signal(false);
  readonly errorCarga = signal<string | null>(null);
  readonly pausaForzada = signal(false);

  readonly negocio = computed<NegocioPublico | null>(() => this.catalogo()?.negocio ?? null);
  readonly fidelidad = computed<FidelidadVista>(
    () => this.catalogo()?.fidelidad ?? FIDELIDAD_POR_DEFECTO,
  );
  readonly marca = computed(() => partirNombreMarca(this.negocio()?.nombre ?? 'Barbería'));
  readonly paleta = computed(() => paletaMarca(this.negocio()?.colorMarca));
  readonly pausa = computed(() => this.fidelidad().activa === false || this.pausaForzada());
  readonly whatsappAyuda = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, quiero recuperar mi tarjeta de fidelidad de ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });
  readonly whatsappPausa = computed(() => {
    const negocio = this.negocio();
    return urlWhatsAppNegocio(
      negocio?.telefono,
      `Hola, quiero información sobre la tarjeta de fidelidad de ${negocio?.nombre ?? 'la barbería'}.`,
    );
  });

  // Formulario
  readonly nombre = signal('');
  readonly celular = signal('');
  readonly consentimiento = signal(false);
  readonly intento = signal(false);
  readonly enviando = signal(false);
  readonly errorFormulario = signal<string | null>(null);
  readonly respuestaGenerica = signal<QuieroMiTarjetaRespuesta | null>(null);

  readonly nombreValido = computed(() => {
    const limpio = this.nombre().trim().replace(/\s+/g, ' ');
    return limpio.length >= 1 && limpio.length <= 120;
  });
  readonly celularValido = computed(() => /^9\d{8}$/.test(this.celular()));
  readonly errorNombre = computed(() => this.intento() && !this.nombreValido());
  readonly errorCelular = computed(() => this.intento() && !this.celularValido());
  readonly errorConsentimiento = computed(() => this.intento() && !this.consentimiento());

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
    this.errorCarga.set(null);
    this.verificandoRecordada.set(false);
    this.pausaForzada.set(false);
    this.respuestaGenerica.set(null);
    this.errorFormulario.set(null);
    try {
      const catalogo = await this.api.catalogo(slug);
      if (solicitud !== this.solicitud) return;
      this.catalogo.set(catalogo);
      this.title.setTitle(`Quiero mi tarjeta · ${catalogo.negocio.nombre}`);

      const recordado = leerTokenTarjeta(slug);
      if (recordado) {
        this.verificandoRecordada.set(true);
        try {
          await this.api.obtenerTarjeta(recordado);
          if (solicitud !== this.solicitud) return;
          await this.router.navigate(['/b', slug, 'tarjeta', recordado], { replaceUrl: true });
          return;
        } catch (error) {
          if (solicitud !== this.solicitud) return;
          if (estadoHttpError(error) === 404) {
            // Token rotado o inválido: se olvida y se muestra el formulario.
            olvidarTokenTarjeta(slug);
          } else {
            this.errorCarga.set(
              mensajeErrorPublico(error, 'No pudimos comprobar tu tarjeta guardada. Inténtalo de nuevo.'),
            );
            return;
          }
        } finally {
          if (solicitud === this.solicitud) {
            this.verificandoRecordada.set(false);
          }
        }
      }
    } catch (error) {
      if (solicitud !== this.solicitud) return;
      this.catalogo.set(null);
      this.errorCarga.set(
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

  // ---------------------------------------------------------------- Formulario

  alCambiarNombre(evento: Event): void {
    this.nombre.set((evento.target as HTMLInputElement).value);
    this.limpiarErrores();
  }

  alCambiarCelular(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 9);
    this.celular.set(limpio);
    this.limpiarErrores();
    if (input.value !== limpio) {
      input.value = limpio;
    }
  }

  alCambiarConsentimiento(evento: Event): void {
    this.consentimiento.set((evento.target as HTMLInputElement).checked);
    this.limpiarErrores();
  }

  private limpiarErrores(): void {
    if (this.errorFormulario() !== null) {
      this.errorFormulario.set(null);
    }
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

  async crearTarjeta(): Promise<void> {
    if (this.enviando() || this.pausa()) return;
    this.intento.set(true);
    this.errorFormulario.set(null);
    if (!this.nombreValido() || !this.celularValido() || !this.consentimiento()) {
      this.enfocarPrimerError();
      return;
    }
    this.enviando.set(true);
    const slug = this.slug();
    try {
      const respuesta = await this.api.quieroMiTarjeta(slug, {
        nombre: this.nombre().trim().replace(/\s+/g, ' '),
        telefono: this.celular(),
        aceptaDatos: true,
      });
      if (respuesta.tarjetaToken) {
        guardarTokenTarjeta(slug, respuesta.tarjetaToken);
        await this.router.navigate(['/b', slug, 'tarjeta', respuesta.tarjetaToken], {
          replaceUrl: true,
        });
        return;
      }
      // Teléfono existente o bloqueado: mensaje genérico, sin datos de nadie.
      this.respuestaGenerica.set(respuesta);
      setTimeout(() => {
        this.tituloFormulario()?.nativeElement.focus({ preventScroll: true });
        this.tituloFormulario()?.nativeElement.scrollIntoView({ block: 'center' });
      }, 30);
    } catch (error) {
      const codigo = codigoErrorPublico(error);
      if (codigo === 'FIDELIDAD_INACTIVA') {
        this.pausaForzada.set(true);
      }
      this.errorFormulario.set(
        mensajeErrorPublico(error, 'No pudimos crear tu tarjeta. Revisa los datos e inténtalo de nuevo.'),
      );
    } finally {
      this.enviando.set(false);
    }
  }

  /** Vuelve al formulario vacío para probar con otro número. */
  probarOtroNumero(): void {
    this.respuestaGenerica.set(null);
    this.celular.set('');
    this.consentimiento.set(false);
    this.intento.set(false);
    this.errorFormulario.set(null);
    setTimeout(() => this.inputCelular()?.nativeElement.focus({ preventScroll: true }), 30);
  }
}
