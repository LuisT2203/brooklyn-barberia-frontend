import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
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
  mensajeErrorPublico,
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

type ModoTv = 'cargando' | 'vinculando' | 'no-vinculada' | 'datos';
type EstadoVinculacion = 'creando' | 'pendiente' | 'aprobada' | 'expirada' | 'error';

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
const INTERVALO_VINCULACION_MS = 2_500;
const CLAVE_TOKEN_TV = 'barberia.tv.token';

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

  // Vinculación por código de 6 dígitos (TV sin token): la TV pide el código, muestra QR y
  // espera aprobación del dueño desde /admin/pantallas; luego guarda su token en localStorage.
  readonly vinculacionEstado = signal<EstadoVinculacion>('creando');
  readonly vinculacionCodigo = signal('');
  readonly vinculacionError = signal<string | null>(null);
  readonly codigoVinculacion = computed(() => {
    const codigo = this.vinculacionCodigo();
    return codigo.length === 6 ? `${codigo.slice(0, 3)} ${codigo.slice(3)}` : codigo;
  });
  readonly urlVinculacion = computed(() => {
    const codigo = this.vinculacionCodigo();
    return codigo ? urlAbsoluta(`/admin/pantallas?vincular=${codigo}`) : '';
  });

  // YouTube: configuración vigente (solo cambia cuando cambia en el poll).
  readonly ytTipo = signal<TipoYoutube | null>(null);
  readonly ytId = signal<string | null>(null);
  /** Contador de reintentos manuales del video (recrea el iframe sin recargar la agenda). */
  readonly ytReintento = signal(0);
  /** En modo TV ligero el video se carga solo si alguien pulsa "Cargar video". */
  readonly videoManual = signal(false);
  readonly modoLigero = computed(() => this.datos()?.modoLigero === true);
  readonly tieneYoutube = computed(() => this.ytTipo() !== null && this.ytId() !== null);

  // URL del iframe nativo; se recalcula solo si cambian tipo/id o se pide reintentar.
  readonly iframeSrc = computed<SafeResourceUrl | null>(() => {
    const tipo = this.ytTipo();
    const id = this.ytId();
    if (!tipo || !id) return null;
    const base = urlEmbedTv(tipo, id);
    if (!base) return null;
    const url = this.ytReintento() > 0 ? `${base}&reintento=${this.ytReintento()}` : base;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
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

  readonly youtubeVisible = computed(
    () => this.tieneYoutube() && (!this.modoLigero() || this.videoManual()),
  );
  readonly esPlaylist = computed(() => this.ytTipo() === 'PLAYLIST');
  readonly tituloIframe = computed(() =>
    this.esPlaylist() ? 'Reproductor de YouTube — playlist' : 'Reproductor de YouTube — video',
  );

  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private temporizadorVinculacion: ReturnType<typeof setTimeout> | null = null;
  private relojTimer: ReturnType<typeof setTimeout> | null = null;
  private generacion = 0;
  private enVuelo = false;
  private generacionVinculacion = 0;
  private enVueloVinculacion = false;
  private solicitudVinculacion: string | null = null;
  private tokenActual: string | null = null;
  private usandoTokenGuardado = false;

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const token = (params.get('token') ?? '').trim();
      if (!token) {
        this.iniciarSinTokenDeRuta();
        return;
      }
      this.usandoTokenGuardado = false;
      this.iniciar(token);
    });

    effect(() => {
      // En modo TV ligero el reloj solo se actualiza al cambiar de minuto.
      this.modoLigero();
      this.programarReloj();
    });
    this.programarReloj();
    this.destroyRef.onDestroy(() => {
      this.limpiarReloj();
      this.detenerPolling();
      this.detenerVinculacion();
      this.limpiarYoutube();
    });
  }

  private iniciarSinTokenDeRuta(): void {
    this.detenerPolling();
    this.detenerVinculacion();
    const guardado = this.leerTokenGuardado();
    if (guardado) {
      this.usandoTokenGuardado = true;
      this.iniciar(guardado);
      return;
    }
    this.usandoTokenGuardado = false;
    void this.iniciarVinculacion();
  }

  // ------------------------------------------------------------------ Vinculación TV

  /** Pide un código nuevo a la API y arranca el polling de estado (aprobación del dueño). */
  async iniciarVinculacion(): Promise<void> {
    this.detenerPolling();
    this.detenerVinculacion();
    this.datos.set(null);
    this.reconectando.set(false);
    this.limpiarYoutube();
    this.solicitudVinculacion = null;
    this.vinculacionCodigo.set('');
    this.vinculacionError.set(null);
    this.vinculacionEstado.set('creando');
    this.modo.set('vinculando');
    const gen = this.generacionVinculacion;
    try {
      const creada = await this.publico.crearVinculacionTv();
      if (gen !== this.generacionVinculacion) return;
      this.vinculacionCodigo.set(creada.codigo);
      this.solicitudVinculacion = creada.solicitudToken;
      this.vinculacionEstado.set('pendiente');
      this.programarVinculacion(gen);
    } catch (error) {
      if (gen !== this.generacionVinculacion) return;
      this.vinculacionEstado.set('error');
      this.vinculacionError.set(
        mensajeErrorPublico(error, 'No se pudo generar el código de vinculación.'),
      );
    }
  }

  /** Reintenta la vinculación desde cero (código nuevo). */
  reintentarVinculacion(): void {
    this.olvidarTokenGuardado();
    this.usandoTokenGuardado = false;
    void this.iniciarVinculacion();
  }

  private programarVinculacion(gen: number): void {
    this.limpiarTimerVinculacion();
    this.temporizadorVinculacion = setTimeout(() => {
      this.temporizadorVinculacion = null;
      void this.consultarVinculacion(gen);
    }, INTERVALO_VINCULACION_MS);
  }

  private async consultarVinculacion(gen: number): Promise<void> {
    if (gen !== this.generacionVinculacion || this.enVueloVinculacion) return;
    const solicitud = this.solicitudVinculacion;
    if (!solicitud) return;
    this.enVueloVinculacion = true;
    try {
      const respuesta = await this.publico.consultarVinculacionTv(solicitud);
      if (gen !== this.generacionVinculacion) return;
      this.vinculacionError.set(null);
      if (respuesta.estado === 'APROBADA') {
        this.vinculacionEstado.set('aprobada');
        this.usandoTokenGuardado = true;
        this.iniciar(solicitud);
        return;
      }
      if (respuesta.estado === 'EXPIRADA') {
        this.vinculacionEstado.set('expirada');
        return;
      }
      this.programarVinculacion(gen);
    } catch (error) {
      if (gen !== this.generacionVinculacion) return;
      if (estadoHttpError(error) === 404) {
        this.vinculacionEstado.set('expirada');
        return;
      }
      this.vinculacionError.set(
        mensajeErrorPublico(error, 'Sin conexión. Reintentando vincular la pantalla.'),
      );
      this.programarVinculacion(gen);
    } finally {
      if (gen === this.generacionVinculacion) {
        this.enVueloVinculacion = false;
      }
    }
  }

  private detenerVinculacion(): void {
    this.generacionVinculacion++;
    this.enVueloVinculacion = false;
    this.limpiarTimerVinculacion();
  }

  private limpiarTimerVinculacion(): void {
    if (this.temporizadorVinculacion !== null) {
      clearTimeout(this.temporizadorVinculacion);
      this.temporizadorVinculacion = null;
    }
  }

  private leerTokenGuardado(): string | null {
    try {
      const token = typeof localStorage === 'undefined' ? null : localStorage.getItem(CLAVE_TOKEN_TV);
      return token && token.trim().length === 43 ? token.trim() : null;
    } catch {
      return null;
    }
  }

  private guardarTokenGuardado(token: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CLAVE_TOKEN_TV, token);
      }
    } catch {
      // Sin persistencia: la TV vuelve a pedir vinculación si se recarga.
    }
  }

  private olvidarTokenGuardado(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(CLAVE_TOKEN_TV);
      }
    } catch {
      // Sin persistencia.
    }
  }

  // ------------------------------------------------------------------ Polling

  private iniciar(token: string): void {
    this.detenerVinculacion();
    this.tokenActual = token;
    this.solicitudVinculacion = null;
    this.vinculacionCodigo.set('');
    this.vinculacionError.set(null);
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
      this.guardarTokenGuardado(token);
      this.aplicar(respuesta);
      this.reconectando.set(false);
      this.modo.set('datos');
    } catch (error) {
      if (gen !== this.generacion) return;
      if (estadoHttpError(error) === 404) {
        // Token inválido, pantalla inactiva o enlace rotado.
        this.datos.set(null);
        this.limpiarYoutube();
        this.reconectando.set(false);
        if (this.usandoTokenGuardado) {
          // El enlace guardado en esta TV ya no sirve: pedir vinculación nueva.
          this.olvidarTokenGuardado();
          this.usandoTokenGuardado = false;
          void this.iniciarVinculacion();
          return;
        }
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
    const eraLigero = this.modoLigero();
    this.datos.set(respuesta);
    const esLigero = this.modoLigero();
    if (esLigero && !eraLigero) {
      this.videoManual.set(false);
    }
    const youtube = this.youtubeValido(respuesta.youtube);
    const tipo = youtube ? (youtube.tipo as TipoYoutube) : null;
    const id = youtube ? youtube.id : null;
    if (tipo !== this.ytTipo() || id !== this.ytId()) {
      this.ytTipo.set(tipo);
      this.ytId.set(id);
      this.ytReintento.set(0);
      this.videoManual.set(false);
    }
  }

  /** Reintenta el video recreando el iframe (misma URL + parámetro de reintento). */
  reintentarVideo(): void {
    if (this.ytTipo() === null || this.ytId() === null) return;
    this.ytReintento.update((n) => n + 1);
  }

  /** En modo TV ligero carga el video solo cuando alguien lo pide. */
  cargarVideoManual(): void {
    if (!this.tieneYoutube()) return;
    this.videoManual.set(true);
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
    this.ytReintento.set(0);
    this.videoManual.set(false);
  }

  private programarReloj(): void {
    this.limpiarReloj();
    const ahora = new Date();
    const espera = this.modoLigero()
      ? Math.max(1_000, 60_000 - ahora.getSeconds() * 1000 - ahora.getMilliseconds() + 50)
      : 1_000;
    this.relojTimer = setTimeout(() => {
      this.relojTimer = null;
      this.ahora.set(new Date());
      this.programarReloj();
    }, espera);
  }

  private limpiarReloj(): void {
    if (this.relojTimer !== null) {
      clearTimeout(this.relojTimer);
      this.relojTimer = null;
    }
  }

  private detenerPolling(): void {
    this.generacion++;
    this.enVuelo = false;
    this.limpiarTimer();
  }
}
