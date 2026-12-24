import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  ContadoresTarjetas,
  FidelidadAdminService,
  FidelidadConfig,
  FiltroTarjetas,
  NegocioAdmin,
  TarjetaClienteAdmin,
  TarjetasAdminRespuesta,
} from '../../core/fidelidad-admin.service';
import { inicialDe } from '../../core/formatos';
import { formatearTelefono } from '../../core/agenda-util';
import { urlQuieroMiTarjeta } from '../../core/tarjeta-util';
import { ToastService } from '../../core/toast.service';
import { Icono, IconoNombre } from '../../shared/icono';
import { QrCode } from '../../shared/qr-code';
import { TarjetaFidelidad } from '../../shared/tarjeta-fidelidad';

interface FiltroVista {
  id: FiltroTarjetas;
  etiqueta: string;
  icono: IconoNombre;
}

const SELLOS_MIN = 2;
const SELLOS_MAX = 20;
const RESENA_MAX = 500;

function esUrlResenaValida(valor: string): boolean {
  return valor.length <= RESENA_MAX && /^https?:\/\/\S+$/i.test(valor);
}

/**
 * Fidelidad del dueño (/admin/fidelidad): configuración de la tarjeta con vista previa en vivo
 * (marca actual, sin editor de marca en esta tajada), listas "Premio listo", "A un sello",
 * "Inactivos" y "Todos" con contadores, y acceso a la ficha del cliente para operar sellos.
 */
@Component({
  selector: 'app-admin-fidelidad',
  imports: [RouterLink, Icono, TarjetaFidelidad, QrCode],
  templateUrl: './fidelidad.html',
  styleUrl: './fidelidad.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminFidelidad {
  private readonly svc = inject(FidelidadAdminService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);

  readonly filtros: FiltroVista[] = [
    { id: 'premio_listo', etiqueta: 'Premio listo', icono: 'destello' },
    { id: 'a_un_sello', etiqueta: 'A un sello', icono: 'regalo' },
    { id: 'inactivos', etiqueta: 'Inactivos', icono: 'reloj' },
    { id: 'todos', etiqueta: 'Todos', icono: 'usuarios' },
  ];

  // Configuración
  readonly cargandoConfig = signal(true);
  readonly errorConfig = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly errorGuardar = signal<string | null>(null);
  readonly mensajeGuardar = signal<string | null>(null);
  readonly original = signal<FidelidadConfig | null>(null);
  readonly nombre = signal('');
  readonly sellosTexto = signal('10');
  readonly premio = signal('');
  readonly activa = signal(true);
  readonly negocio = signal<NegocioAdmin | null>(null);

  // Reseña post-atención (link manual con QR al finalizar)
  readonly cargandoResena = signal(true);
  readonly guardandoResena = signal(false);
  readonly errorResena = signal<string | null>(null);
  readonly mensajeResena = signal<string | null>(null);
  readonly resenaOriginal = signal<string | null>(null);
  readonly resenaTexto = signal('');
  readonly resenaPreviewUrl = computed(() => {
    const valor = this.resenaTexto().trim();
    return esUrlResenaValida(valor) ? valor : null;
  });
  readonly resenaCambios = computed(
    () => (this.resenaOriginal() ?? '') !== this.resenaTexto().trim(),
  );
  readonly resenaHayGuardada = computed(() => !!this.resenaOriginal());

  // Listas
  readonly filtro = signal<FiltroTarjetas>('todos');
  readonly contadores = signal<ContadoresTarjetas>({
    todos: 0,
    premioListo: 0,
    aUnSello: 0,
    inactivos: 0,
  });
  readonly tarjetas = signal<TarjetaClienteAdmin[]>([]);
  readonly cargandoLista = signal(true);
  readonly errorLista = signal<string | null>(null);
  readonly cargadoLista = signal(false);
  private solicitudLista = 0;

  readonly formatearTelefono = formatearTelefono;
  readonly inicialDe = inicialDe;

  // Validación / preview
  readonly sellosNumero = computed(() => {
    const texto = this.sellosTexto().trim();
    if (!/^\d+$/.test(texto)) return Number.NaN;
    return Number(texto);
  });
  readonly sellosValido = computed(() => {
    const n = this.sellosNumero();
    return Number.isInteger(n) && n >= SELLOS_MIN && n <= SELLOS_MAX;
  });
  readonly nombreLimpio = computed(() => this.nombre().trim().replace(/\s+/g, ' '));
  readonly premioLimpio = computed(() => this.premio().trim().replace(/\s+/g, ' '));
  readonly hayCambios = computed(() => {
    const base = this.original();
    if (!base) return false;
    return (
      this.nombreLimpio() !== base.nombre ||
      this.premioLimpio() !== base.premio ||
      this.sellosNumero() !== base.sellosRequeridos ||
      this.activa() !== base.activa
    );
  });

  readonly sellosPreview = computed(() => (this.sellosValido() ? this.sellosNumero() : 10));
  readonly sellosPreviewMuestra = computed(() =>
    Math.min(this.sellosPreview(), Math.max(1, Math.round(this.sellosPreview() * 0.7))),
  );
  readonly nombrePreview = computed(() => this.nombreLimpio() || 'Tarjeta de fidelidad');
  readonly premioPreview = computed(() => this.premioLimpio() || 'Corte gratis');
  readonly slugActual = computed(
    () => this.negocio()?.slug ?? this.auth.negocio()?.slug ?? 'brooklyn',
  );
  readonly nombreNegocioPreview = computed(
    () => this.negocio()?.nombre ?? this.auth.negocio()?.nombre ?? 'Barbería',
  );
  readonly logoNegocio = computed(() => this.negocio()?.logoUrl ?? null);
  readonly colorMarca = computed(() => this.negocio()?.colorMarca ?? '#C8FF3D');
  readonly urlPreview = computed(() => urlQuieroMiTarjeta(this.slugActual()));

  constructor() {
    void this.cargarConfig();
    void this.cargarLista('todos');
    void this.cargarResena();
  }

  // ---------------------------------------------------------------- Reseña post-atención

  async cargarResena(): Promise<void> {
    this.cargandoResena.set(true);
    this.errorResena.set(null);
    try {
      const respuesta = await this.svc.obtenerResena();
      this.aplicarResena(respuesta.urlResena);
    } catch (error) {
      this.errorResena.set(mensajeErrorApi(error, 'No se pudo cargar el link de reseña.'));
    } finally {
      this.cargandoResena.set(false);
    }
  }

  private aplicarResena(url: string | null): void {
    this.resenaOriginal.set(url);
    this.resenaTexto.set(url ?? '');
    this.errorResena.set(null);
    this.mensajeResena.set(null);
  }

  alCambiarResena(evento: Event): void {
    this.resenaTexto.set((evento.target as HTMLInputElement).value);
    if (this.errorResena() !== null) this.errorResena.set(null);
    if (this.mensajeResena() !== null) this.mensajeResena.set(null);
  }

  async guardarResena(): Promise<void> {
    if (this.guardandoResena()) return;
    this.errorResena.set(null);
    this.mensajeResena.set(null);
    const valor = this.resenaTexto().trim();
    if (valor && !esUrlResenaValida(valor)) {
      this.errorResena.set(
        'Ingresa un enlace http:// o https:// válido de hasta 500 caracteres (por ejemplo, tu ficha de Google Maps).',
      );
      return;
    }
    this.guardandoResena.set(true);
    try {
      const respuesta = await this.svc.actualizarResena(valor || null);
      this.aplicarResena(respuesta.urlResena);
      const mensaje = respuesta.urlResena
        ? 'Link de reseña guardado. Ya se muestra con QR al finalizar una cita.'
        : 'Link de reseña eliminado.';
      this.mensajeResena.set(mensaje);
      this.toast.mostrar(mensaje, 'exito');
    } catch (error) {
      this.errorResena.set(
        mensajeErrorApi(
          error,
          'No se pudo guardar el link de reseña. Revisa la URL e inténtalo de nuevo.',
        ),
      );
    } finally {
      this.guardandoResena.set(false);
    }
  }

  async limpiarResena(): Promise<void> {
    if (this.guardandoResena()) return;
    this.errorResena.set(null);
    this.mensajeResena.set(null);
    this.guardandoResena.set(true);
    try {
      const respuesta = await this.svc.actualizarResena(null);
      this.aplicarResena(respuesta.urlResena);
      this.mensajeResena.set(
        'Link de reseña eliminado. Al finalizar una cita solo se mostrará el aviso normal.',
      );
      this.toast.mostrar('Link de reseña eliminado.', 'exito');
    } catch (error) {
      this.errorResena.set(mensajeErrorApi(error, 'No se pudo quitar el link de reseña.'));
    } finally {
      this.guardandoResena.set(false);
    }
  }

  // ---------------------------------------------------------------- Configuración

  async cargarConfig(): Promise<void> {
    this.cargandoConfig.set(true);
    this.errorConfig.set(null);
    try {
      const [config, negocio] = await Promise.all([
        this.svc.obtenerConfig(),
        this.svc.obtenerNegocio().catch(() => null),
      ]);
      this.aplicarConfig(config);
      this.negocio.set(negocio);
    } catch (error) {
      this.errorConfig.set(
        mensajeErrorApi(error, 'No se pudo cargar la configuración de fidelidad.'),
      );
    } finally {
      this.cargandoConfig.set(false);
    }
  }

  private aplicarConfig(config: FidelidadConfig): void {
    this.original.set({ ...config });
    this.nombre.set(config.nombre);
    this.sellosTexto.set(String(config.sellosRequeridos));
    this.premio.set(config.premio);
    this.activa.set(config.activa);
    this.errorGuardar.set(null);
    this.mensajeGuardar.set(null);
  }

  alCambiarNombre(evento: Event): void {
    this.nombre.set((evento.target as HTMLInputElement).value);
    this.limpiarMensajes();
  }

  alCambiarSellos(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.sellosTexto.set(valor);
    this.limpiarMensajes();
  }

  alCambiarPremio(evento: Event): void {
    this.premio.set((evento.target as HTMLInputElement).value);
    this.limpiarMensajes();
  }

  alternarActiva(): void {
    if (this.guardando()) return;
    this.activa.update((v) => !v);
    this.limpiarMensajes();
  }

  private limpiarMensajes(): void {
    if (this.errorGuardar() !== null) this.errorGuardar.set(null);
    if (this.mensajeGuardar() !== null) this.mensajeGuardar.set(null);
  }

  descartarCambios(): void {
    const base = this.original();
    if (base) {
      this.aplicarConfig(base);
    }
  }

  async guardarConfig(): Promise<void> {
    if (this.guardando()) return;
    this.errorGuardar.set(null);
    this.mensajeGuardar.set(null);
    const nombre = this.nombreLimpio();
    const premio = this.premioLimpio();
    if (nombre.length < 1 || nombre.length > 120) {
      this.errorGuardar.set('El nombre de la tarjeta es obligatorio y no puede superar 120 caracteres.');
      return;
    }
    if (premio.length < 1 || premio.length > 160) {
      this.errorGuardar.set('El premio es obligatorio y no puede superar 160 caracteres.');
      return;
    }
    if (!this.sellosValido()) {
      this.errorGuardar.set('Los sellos requeridos deben ser un número entero entre 2 y 20.');
      return;
    }
    this.guardando.set(true);
    try {
      const actualizado = await this.svc.actualizarConfig({
        nombre,
        sellosRequeridos: this.sellosNumero(),
        premio,
        activa: this.activa(),
      });
      this.aplicarConfig(actualizado);
      this.mensajeGuardar.set('Configuración guardada. Las tarjetas ya usan estos valores.');
      this.toast.mostrar('Configuración de fidelidad guardada.', 'exito');
      // El umbral y el estado afectan las listas (premio listo / a un sello).
      await this.cargarLista(this.filtro());
    } catch (error) {
      this.errorGuardar.set(
        mensajeErrorApi(error, 'No se pudo guardar la configuración. Revisa los datos e inténtalo de nuevo.'),
      );
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------------------------------------------------------------- Listas

  async cargarLista(filtro: FiltroTarjetas): Promise<void> {
    const solicitud = ++this.solicitudLista;
    this.cargandoLista.set(true);
    this.errorLista.set(null);
    try {
      const respuesta: TarjetasAdminRespuesta = await this.svc.listarTarjetas(filtro);
      if (solicitud !== this.solicitudLista) return;
      this.contadores.set(respuesta.contadores);
      this.tarjetas.set(respuesta.tarjetas ?? []);
      this.cargadoLista.set(true);
    } catch (error) {
      if (solicitud !== this.solicitudLista) return;
      this.errorLista.set(mensajeErrorApi(error, 'No se pudieron cargar las tarjetas de clientes.'));
    } finally {
      if (solicitud === this.solicitudLista) {
        this.cargandoLista.set(false);
      }
    }
  }

  seleccionarFiltro(filtro: FiltroTarjetas): void {
    if (this.filtro() === filtro && !this.errorLista()) return;
    this.filtro.set(filtro);
    void this.cargarLista(filtro);
  }

  contadorDe(filtro: FiltroTarjetas): number {
    const c = this.contadores();
    switch (filtro) {
      case 'premio_listo':
        return c.premioListo;
      case 'a_un_sello':
        return c.aUnSello;
      case 'inactivos':
        return c.inactivos;
      default:
        return c.todos;
    }
  }

  etiquetaVacio(filtro: FiltroTarjetas): string {
    switch (filtro) {
      case 'premio_listo':
        return 'Todavía no hay clientes con el premio listo.';
      case 'a_un_sello':
        return 'Ningún cliente está a un sello de su premio ahora mismo.';
      case 'inactivos':
        return 'No hay clientes inactivos en los últimos 60 días.';
      default:
        return 'Aún no hay clientes con tarjeta de fidelidad.';
    }
  }

  pistaVacio(filtro: FiltroTarjetas): string {
    switch (filtro) {
      case 'premio_listo':
        return 'Cuando un cliente alcance los sellos requeridos aparecerá aquí para canjear su premio.';
      case 'a_un_sello':
        return 'Aquí verás a los clientes a un solo sello de completar su tarjeta.';
      case 'inactivos':
        return 'Se considera inactivo al cliente sin citas ni sellos en los últimos 60 días desde su alta o última actividad.';
      default:
        return 'Crea clientes desde Clientes o Escanear tarjeta y registra su primera visita.';
    }
  }
}
