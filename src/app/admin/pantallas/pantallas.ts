import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  PantallaAdminService,
  PantallaConfig,
  PantallaConfigPayload,
} from '../../core/pantalla-admin.service';
import { ToastService } from '../../core/toast.service';
import { urlEmbedPanel, urlPublicaYoutube } from '../../core/youtube-util';
import { Icono } from '../../shared/icono';

/**
 * Configuración de la pantalla TV del dueño (/admin/pantallas): nombre, pantalla activa y URL
 * de YouTube (video o playlist; el backend valida y canonicaliza), con vista previa del embed
 * guardado. Genera o rota el enlace `/tv/{token}`: el enlace completo se muestra una sola vez,
 * con Copiar y Abrir TV; después solo queda "Enlace activo (no se muestra por seguridad)".
 * Mobile-first, formulario accesible y confirmación nativa para rotar.
 */
@Component({
  selector: 'app-admin-pantallas',
  imports: [Icono],
  templateUrl: './pantallas.html',
  styleUrl: './pantallas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPantallas {
  private readonly svc = inject(PantallaAdminService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  private readonly dialogoRotar = viewChild.required<ElementRef<HTMLDialogElement>>('dlgRotar');
  private readonly btnConfirmarRotar = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmarRotar');
  private readonly seccionVincular = viewChild<ElementRef<HTMLElement>>('seccionVincular');

  // Configuración
  readonly cargando = signal(true);
  readonly errorCarga = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly errorGuardar = signal<string | null>(null);
  readonly mensajeGuardar = signal<string | null>(null);
  readonly urlInvalida = signal(false);
  readonly original = signal<PantallaConfig | null>(null);
  readonly nombre = signal('TV local');
  readonly activa = signal(true);
  readonly modoLigero = signal(false);
  readonly youtubeUrl = signal('');
  readonly youtube = signal<PantallaConfig['youtube']>(null);
  readonly tieneEnlace = signal(false);

  // Enlace de TV (el token se muestra una única vez en memoria)
  readonly enlaceReciente = signal<string | null>(null);
  readonly generandoEnlace = signal(false);
  readonly errorEnlace = signal<string | null>(null);
  readonly mensajeEnlace = signal<string | null>(null);
  readonly copiado = signal<'ok' | 'error' | null>(null);

  // Vinculación de la TV por código (el QR del TV abre esta página con ?vincular=123456)
  readonly codigoVincular = signal('');
  readonly vinculando = signal(false);
  readonly errorVincular = signal<string | null>(null);
  readonly mensajeVincular = signal<string | null>(null);

  readonly nombreLimpio = computed(() => this.nombre().trim().replace(/\s+/g, ' '));
  readonly urlLimpia = computed(() => this.youtubeUrl().trim());

  readonly hayCambios = computed(() => {
    const base = this.original();
    if (!base) return false;
    return (
      base.nombre !== this.nombreLimpio() ||
      base.activa !== this.activa() ||
      (base.modoLigero ?? false) !== this.modoLigero() ||
      (base.youtubeUrl ?? '') !== this.urlLimpia()
    );
  });

  readonly urlCompleta = computed(() => {
    const relativa = this.enlaceReciente();
    return relativa ? this.svc.urlTvAbsoluta(relativa) : null;
  });

  readonly previewSrc = computed<SafeResourceUrl | null>(() => {
    const yt = this.youtube();
    if (!yt) return null;
    const raw = urlEmbedPanel(yt.tipo, yt.id);
    return raw ? this.sanitizer.bypassSecurityTrustResourceUrl(raw) : null;
  });

  readonly previewPublica = computed(() => {
    const yt = this.youtube();
    return yt ? urlPublicaYoutube(yt.tipo, yt.id) : null;
  });

  constructor() {
    void this.cargar();
    const codigoQr = this.route.snapshot.queryParamMap.get('vincular');
    if (codigoQr) {
      this.codigoVincular.set(codigoQr.replace(/\D/g, '').slice(0, 6));
      setTimeout(
        () => this.seccionVincular()?.nativeElement.scrollIntoView({ block: 'start', behavior: 'smooth' }),
        80,
      );
    }
  }

  // ---------------------------------------------------------------- Carga / guardado

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    try {
      const config = await this.svc.obtener();
      this.aplicarConfig(config);
    } catch (error) {
      this.errorCarga.set(
        mensajeErrorApi(error, 'No se pudo cargar la configuración de la pantalla TV.'),
      );
    } finally {
      this.cargando.set(false);
    }
  }

  private aplicarConfig(config: PantallaConfig): void {
    this.original.set({ ...config });
    this.nombre.set(config.nombre);
    this.activa.set(config.activa);
    this.modoLigero.set(config.modoLigero ?? false);
    this.youtubeUrl.set(config.youtubeUrl ?? '');
    this.youtube.set(config.youtube);
    this.tieneEnlace.set(config.tieneEnlace);
    this.errorGuardar.set(null);
    this.mensajeGuardar.set(null);
    this.urlInvalida.set(false);
  }

  alCambiarNombre(evento: Event): void {
    this.nombre.set((evento.target as HTMLInputElement).value);
    this.limpiarMensajes();
  }

  alCambiarYoutube(evento: Event): void {
    this.youtubeUrl.set((evento.target as HTMLInputElement).value);
    this.urlInvalida.set(false);
    this.limpiarMensajes();
  }

  alternarActiva(): void {
    if (this.guardando()) return;
    this.activa.update((valor) => !valor);
    this.limpiarMensajes();
  }

  alternarModoLigero(): void {
    if (this.guardando()) return;
    this.modoLigero.update((valor) => !valor);
    this.limpiarMensajes();
  }

  private limpiarMensajes(): void {
    if (this.errorGuardar() !== null) this.errorGuardar.set(null);
    if (this.mensajeGuardar() !== null) this.mensajeGuardar.set(null);
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    this.errorGuardar.set(null);
    this.mensajeGuardar.set(null);
    this.urlInvalida.set(false);

    const url = this.urlLimpia();
    const nombre = this.nombreLimpio();
    if (url && !/^https?:\/\//i.test(url)) {
      this.urlInvalida.set(true);
      this.errorGuardar.set('Pegá un enlace de YouTube que empiece con https:// (o http://).');
      return;
    }
    if (nombre.length > 80) {
      this.errorGuardar.set('El nombre de la pantalla no puede superar 80 caracteres.');
      return;
    }

    const payload: PantallaConfigPayload = {
      youtubeUrl: url || null,
      activa: this.activa(),
      modoLigero: this.modoLigero(),
    };
    if (nombre) {
      payload.nombre = nombre;
    } else if (this.original()?.nombre) {
      payload.nombre = this.original()!.nombre;
    }

    this.guardando.set(true);
    try {
      const config = await this.svc.actualizar(payload);
      this.aplicarConfig(config);
      this.mensajeGuardar.set(
        'Cambios guardados. La TV los toma en el próximo sondeo (hasta 10 segundos).',
      );
      this.toast.mostrar('Pantalla TV actualizada.', 'exito');
    } catch (error) {
      if (url) {
        this.urlInvalida.set(true);
      }
      this.errorGuardar.set(
        mensajeErrorApi(error, 'No se pudo guardar la configuración de la pantalla TV.'),
      );
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------------------------------------------------------------- Vincular TV por código

  alCambiarCodigoVincular(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 6);
    (evento.target as HTMLInputElement).value = valor;
    this.codigoVincular.set(valor);
    this.errorVincular.set(null);
    this.mensajeVincular.set(null);
  }

  async vincularTv(): Promise<void> {
    if (this.vinculando()) return;
    this.errorVincular.set(null);
    this.mensajeVincular.set(null);
    const codigo = this.codigoVincular().trim();
    if (!/^\d{6}$/.test(codigo)) {
      this.errorVincular.set('Ingresá el código de 6 dígitos que muestra la TV.');
      return;
    }
    this.vinculando.set(true);
    try {
      await this.svc.vincular(codigo);
      this.tieneEnlace.set(true);
      this.codigoVincular.set('');
      this.mensajeVincular.set(
        'TV vinculada. En unos segundos la pantalla va a mostrar la agenda con su nuevo acceso.',
      );
      this.toast.mostrar('TV vinculada.', 'exito');
    } catch (error) {
      this.errorVincular.set(mensajeErrorApi(error, 'No se pudo vincular la TV.'));
    } finally {
      this.vinculando.set(false);
    }
  }

  // ---------------------------------------------------------------- Enlace de TV

  pedirRotar(): void {
    if (this.generandoEnlace()) return;
    this.errorEnlace.set(null);
    const dialogo = this.dialogoRotar().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.btnConfirmarRotar()?.nativeElement.focus({ preventScroll: true }), 50);
  }

  cerrarDialogoRotar(): void {
    this.dialogoRotar().nativeElement.close();
  }

  cerrarRotarFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  confirmarRotar(): void {
    this.cerrarDialogoRotar();
    void this.generarEnlace();
  }

  async generarEnlace(): Promise<void> {
    if (this.generandoEnlace()) return;
    this.generandoEnlace.set(true);
    this.errorEnlace.set(null);
    this.mensajeEnlace.set(null);
    this.copiado.set(null);
    try {
      const respuesta = await this.svc.generarEnlace();
      this.enlaceReciente.set(respuesta.urlTv);
      this.tieneEnlace.set(true);
      this.mensajeEnlace.set(
        'Enlace de TV listo. Si había uno anterior, ya no funciona. Copialo o abrilo en la TV ahora.',
      );
      this.toast.mostrar('Enlace de TV generado.', 'exito');
    } catch (error) {
      this.errorEnlace.set(
        mensajeErrorApi(error, 'No se pudo generar el enlace de la pantalla TV.'),
      );
    } finally {
      this.generandoEnlace.set(false);
    }
  }

  async copiarEnlace(): Promise<void> {
    const url = this.urlCompleta();
    if (!url) return;
    this.copiado.set(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        this.copiarConTextarea(url);
      }
      this.copiado.set('ok');
      this.toast.mostrar('Enlace de TV copiado.', 'exito');
    } catch {
      try {
        this.copiarConTextarea(url);
        this.copiado.set('ok');
        this.toast.mostrar('Enlace de TV copiado.', 'exito');
      } catch {
        this.copiado.set('error');
      }
    }
  }

  private copiarConTextarea(texto: string): void {
    if (typeof document === 'undefined') {
      throw new Error('Sin documento para copiar');
    }
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    if (!ok) {
      throw new Error('No se pudo copiar');
    }
  }
}
