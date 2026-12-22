import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import {
  PublicoApiService,
  TvCita,
  TvPublica,
  TvYoutube,
  estadoHttpError,
} from '../../core/publico-api.service';
import { formatearFechaCompleta, inicialDe, urlAbsoluta } from '../../core/formatos';
import { fechaEnLima, horaEnLima } from '../../core/tiempo-lima';
import {
  TipoYoutube,
  esIdYoutubeValido,
  esTipoYoutube,
  urlEmbedTv,
} from '../../core/youtube-util';
import { Icono } from '../../shared/icono';
import { QrCode } from '../../shared/qr-code';

type ModoTv = 'sin-token' | 'cargando' | 'no-vinculada' | 'datos';

interface ColumnaTv {
  barbero: { id: number; nombre: string };
  inicial: string;
  citas: TvCita[];
  tieneAtencion: boolean;
  tono: number;
}

/** Texto legible (tinta o hueso) sobre el color de marca recibido. */
function textoSobreColor(hex: string): string {
  const limpio = (hex ?? '').trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(limpio);
  if (!m) return '#0b0c0a';
  const n = Number.parseInt(m[1], 16);
  const canal = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminancia =
    0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
  return luminancia > 0.42 ? '#0b0c0a' : '#faf7ee';
}

const INTERVALO_POLL_MS = 10_000;

/**
 * Pantalla TV real (`/tv/:token`) y página sin token (`/tv`), solo lectura.
 * - `/tv/:token` hace polling a `GET /api/publico/tv/{token}` cada 10 s (inmediato al cargar,
 *   sin requests solapados, limpiando el timer al destruir). 404 (token inválido, pantalla
 *   inactiva o enlace rotado) → "Pantalla no vinculada o enlace vencido" sin datos; error de
 *   red tras cargar → mantiene la última agenda y muestra "Reconectando…".
 * - `/tv` sin token muestra la instrucción de pedir el enlace al dueño. Sin mock ni store.
 * - Layout Opción A: con YouTube configurado el reproductor es protagonista a la izquierda
 *   (~⅔ del ancho) y la agenda es un riel compacto de una columna por barbero a la derecha;
 *   sin YouTube la agenda ocupa todo el ancho en columnas por barbero, como antes.
 * - YouTube se reproduce con un `<iframe>` embebido nativo (`youtube-nocookie`, `controls=1`)
 *   con los controles oficiales de YouTube (play/pausa, volumen, pantalla completa y
 *   anterior/siguiente en playlists) y autoplay silenciado. No se usa la IFrame Player API ni
 *   hay botones propios: si YouTube muestra un mensaje de no disponible, queda dentro del
 *   marco y la agenda sigue visible. El iframe no se recrea en cada poll: solo cambia su `src`
 *   si cambian `tipo`/`id`; al quitar YouTube, recibir 404 o salir de la ruta se quita.
 *   La versión anterior con IFrame API + controles propios quedó archivada en
 *   `archivo/tv-controles-propios-2026-12-21/`.
 * - Sin teléfonos ni IDs de cliente (el backend no los envía).
 */
@Component({
  selector: 'app-tv',
  imports: [Icono, QrCode],
  templateUrl: './tv.html',
  styleUrl: './tv.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tv {
  private readonly route = inject(ActivatedRoute);
  private readonly publico = inject(PublicoApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly modo = signal<ModoTv>('cargando');
  readonly datos = signal<TvPublica | null>(null);
  readonly reconectando = signal(false);
  readonly ahora = signal(new Date());

  // YouTube: configuración vigente (solo cambia cuando cambia en el poll).
  readonly ytTipo = signal<TipoYoutube | null>(null);
  readonly ytId = signal<string | null>(null);

  // URL del iframe nativo; se recalcula solo si cambian tipo/id, así el poll no lo recarga.
  readonly iframeSrc = computed<SafeResourceUrl | null>(() => {
    const tipo = this.ytTipo();
    const id = this.ytId();
    if (!tipo || !id) return null;
    const url = urlEmbedTv(tipo, id);
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  readonly fechaCabecera = computed(() =>
    formatearFechaCompleta(this.datos()?.fecha ?? fechaEnLima(this.ahora())),
  );
  readonly reloj = computed(() => horaEnLima(this.ahora()));

  readonly colorMarca = computed(() => this.datos()?.negocio.colorMarca || '#c8ff3d');
  readonly estiloMarca = computed<Record<string, string>>(() => ({
    '--tv-marca': this.colorMarca(),
    '--tv-marca-texto': textoSobreColor(this.colorMarca()),
  }));
  readonly inicialMarca = computed(() => inicialDe(this.datos()?.negocio.nombre ?? 'Barbería'));

  readonly citas = computed(() => this.datos()?.citas ?? []);
  readonly hayCitas = computed(() => this.citas().length > 0);
  readonly totalCitasEtiqueta = computed(() => {
    const total = this.citas().length;
    return `${total} ${total === 1 ? 'cita' : 'citas'}`;
  });

  readonly columnas = computed<ColumnaTv[]>(() => {
    const datos = this.datos();
    if (!datos) return [];
    return datos.barberos.map((barbero, indice) => {
      const citas = datos.citas
        .filter((cita) => cita.barberoId === barbero.id)
        .slice()
        .sort((a, b) => {
          const prioridadA = a.estado === 'EN_ATENCION' ? 0 : 1;
          const prioridadB = b.estado === 'EN_ATENCION' ? 0 : 1;
          return prioridadA - prioridadB || a.inicio.localeCompare(b.inicio);
        });
      return {
        barbero,
        inicial: inicialDe(barbero.nombre),
        citas,
        tieneAtencion: citas.some((cita) => cita.estado === 'EN_ATENCION'),
        tono: indice % 3,
      };
    });
  });

  readonly urlReserva = computed(() => {
    const slug = this.datos()?.negocio.slug;
    return slug ? urlAbsoluta(`/b/${slug}/reservar`) : '';
  });
  readonly textoLinkReserva = computed(() => {
    const slug = this.datos()?.negocio.slug;
    if (!slug) return '';
    const host = typeof window !== 'undefined' ? window.location.host : 'brooklynbarberia.pe';
    return `${host}/b/${slug}/reservar`;
  });

  readonly youtubeVisible = computed(() => this.ytTipo() !== null && this.ytId() !== null);
  readonly esPlaylist = computed(() => this.ytTipo() === 'PLAYLIST');
  readonly tituloIframe = computed(() =>
    this.esPlaylist() ? 'Reproductor de YouTube — playlist' : 'Reproductor de YouTube — video',
  );

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private generacion = 0;
  private enVuelo = false;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const token = (params.get('token') ?? '').trim();
      if (!token) {
        this.detenerPolling();
        this.datos.set(null);
        this.reconectando.set(false);
        this.limpiarYoutube();
        this.modo.set('sin-token');
        return;
      }
      this.iniciar(token);
    });

    const reloj = setInterval(() => this.ahora.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => {
      clearInterval(reloj);
      this.detenerPolling();
      this.limpiarYoutube();
    });
  }

  // ------------------------------------------------------------------ Polling

  private iniciar(token: string): void {
    const gen = ++this.generacion;
    this.limpiarTimer();
    this.enVuelo = false;
    this.datos.set(null);
    this.reconectando.set(false);
    this.limpiarYoutube();
    this.modo.set('cargando');
    void this.consultar(token, gen);
  }

  private async consultar(token: string, gen: number): Promise<void> {
    if (gen !== this.generacion || this.enVuelo) return;
    this.enVuelo = true;
    try {
      const respuesta = await this.publico.obtenerTv(token);
      if (gen !== this.generacion) return;
      this.aplicar(respuesta);
      this.reconectando.set(false);
      this.modo.set('datos');
    } catch (error) {
      if (gen !== this.generacion) return;
      if (estadoHttpError(error) === 404) {
        // Token inválido, pantalla inactiva o enlace rotado: sin datos de agenda.
        this.datos.set(null);
        this.limpiarYoutube();
        this.reconectando.set(false);
        this.modo.set('no-vinculada');
      } else if (this.datos()) {
        // Error de red/servidor con agenda ya cargada: mantener la última y avisar.
        this.reconectando.set(true);
      } else {
        // Error antes de la primera carga: seguir mostrando "Reconectando…" y reintentar.
        this.reconectando.set(true);
        this.modo.set('cargando');
      }
    } finally {
      if (gen === this.generacion) {
        this.enVuelo = false;
        this.programar(token, gen);
      }
    }
  }

  private aplicar(respuesta: TvPublica): void {
    this.datos.set(respuesta);
    const youtube = this.youtubeValido(respuesta.youtube);
    const tipo = youtube ? (youtube.tipo as TipoYoutube) : null;
    const id = youtube ? youtube.id : null;
    if (tipo !== this.ytTipo() || id !== this.ytId()) {
      this.ytTipo.set(tipo);
      this.ytId.set(id);
    }
  }

  private youtubeValido(yt: TvYoutube | null): TvYoutube | null {
    if (!yt || !esTipoYoutube(yt.tipo) || !esIdYoutubeValido(yt.id)) return null;
    return yt;
  }

  private programar(token: string, gen: number): void {
    this.limpiarTimer();
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.consultar(token, gen);
    }, INTERVALO_POLL_MS);
  }

  private limpiarTimer(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }

  private limpiarYoutube(): void {
    this.ytTipo.set(null);
    this.ytId.set(null);
  }

  private detenerPolling(): void {
    this.generacion++;
    this.enVuelo = false;
    this.limpiarTimer();
  }
}
