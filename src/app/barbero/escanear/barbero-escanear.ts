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
import { Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import {
  BarberoFidelidadService,
  ServicioBarbero,
  TarjetaBarbero,
} from '../../core/barbero-fidelidad.service';
import { codigoErrorApi, estadoHttpError, mensajeErrorApi } from '../../core/catalogo-admin.service';
import { EscanerQrSesion, iniciarEscanerQr, mensajeErrorCamara } from '../../core/escaner-qr';
import { extraerTokenDeQr, nuevaClaveIdempotencia } from '../../core/tarjeta-util';
import { ToastService } from '../../core/toast.service';
import { AvisoReservas } from '../../shared/aviso-reservas';
import { BadgeMarca } from '../../shared/badge-marca';
import { Icono } from '../../shared/icono';

/**
 * "Escanear tarjeta" del barbero (/barbero/escanear): mismo flujo acotado que el dueño pero
 * con la API del barbero: búsqueda por token del QR o código corto, ficha SIN teléfono ni
 * token/código, servicio opcional de sus servicios y "Registrar visita (+1 sello)" forzando su
 * barbero de sesión. No lista clientes, no crea tarjetas, no ajusta, no canjea ni rota.
 * Si la tarjeta no existe, indica pedir al dueño que cree al cliente o que el cliente escanee
 * el QR del local ("Quiero mi tarjeta").
 */
@Component({
  selector: 'app-barbero-escanear',
  imports: [RouterLink, Icono, BadgeMarca, AvisoReservas],
  templateUrl: './barbero-escanear.html',
  styleUrl: './barbero-escanear.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarberoEscanear {
  private readonly svc = inject(BarberoFidelidadService);
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly videoCamara = viewChild.required<ElementRef<HTMLVideoElement>>('videoCamara');
  private readonly inputCodigo = viewChild.required<ElementRef<HTMLInputElement>>('inputCodigo');

  readonly usuario = this.auth.usuario;
  readonly cerrando = signal(false);

  // Cámara
  readonly camaraActiva = signal(false);
  readonly iniciandoCamara = signal(false);
  readonly errorCamara = signal<string | null>(null);
  private sesionCamara: EscanerQrSesion | null = null;
  private generacionCamara = 0;

  // Búsqueda
  readonly codigo = signal('');
  readonly errorCodigo = signal<string | null>(null);
  readonly buscando = signal(false);
  readonly errorBusqueda = signal<string | null>(null);
  readonly noEncontrada = signal(false);
  readonly tarjeta = signal<TarjetaBarbero | null>(null);

  // Visita
  readonly servicios = signal<ServicioBarbero[]>([]);
  readonly visitaServicioId = signal<number | null>(null);
  readonly registrandoVisita = signal(false);
  readonly errorVisita = signal<string | null>(null);
  readonly mensajeVisita = signal<string | null>(null);
  private claveVisita: string | null = null;

  readonly mostrarCamara = computed(() => this.camaraActiva() || this.iniciandoCamara());
  readonly nombreBarbero = computed(() => {
    const u = this.usuario();
    return u?.barberoNombre?.trim() || u?.nombre?.trim() || 'compañero';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.detenerCamara());
    void this.svc
      .servicios()
      .then((lista) => this.servicios.set(lista))
      .catch(() => undefined);
  }

  // ---------------------------------------------------------------- Cámara

  async activarCamara(): Promise<void> {
    if (this.camaraActiva() || this.iniciandoCamara()) return;
    this.errorCamara.set(null);
    this.errorBusqueda.set(null);
    this.iniciandoCamara.set(true);
    const generacion = ++this.generacionCamara;
    try {
      const video = this.videoCamara().nativeElement;
      const sesion = await iniciarEscanerQr(video, (texto) => {
        if (generacion !== this.generacionCamara) return;
        this.camaraActiva.set(false);
        this.sesionCamara = null;
        this.procesarTextoQr(texto);
      });
      if (generacion !== this.generacionCamara) {
        sesion.detener();
        return;
      }
      this.sesionCamara = sesion;
      this.camaraActiva.set(true);
    } catch (error) {
      if (generacion === this.generacionCamara) {
        this.camaraActiva.set(false);
        this.sesionCamara = null;
        this.errorCamara.set(mensajeErrorCamara(error));
      }
    } finally {
      if (generacion === this.generacionCamara) {
        this.iniciandoCamara.set(false);
      }
    }
  }

  detenerCamara(): void {
    this.generacionCamara++;
    this.sesionCamara?.detener();
    this.sesionCamara = null;
    this.camaraActiva.set(false);
    this.iniciandoCamara.set(false);
  }

  private procesarTextoQr(texto: string): void {
    const token = extraerTokenDeQr(texto);
    if (!token) {
      this.errorBusqueda.set(
        'El QR leído no corresponde a una tarjeta válida. Inténtalo de nuevo o escribe el código corto.',
      );
      return;
    }
    this.errorBusqueda.set(null);
    void this.buscar({ token });
  }

  // ---------------------------------------------------------------- Código corto

  alCambiarCodigo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    this.codigo.set(limpio);
    this.errorCodigo.set(null);
    if (input.value !== limpio) input.value = limpio;
  }

  buscarPorCodigo(): void {
    const codigo = this.codigo().trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(codigo)) {
      this.errorCodigo.set('Escribe el código corto de 6 caracteres que aparece bajo el QR de la tarjeta.');
      this.inputCodigo().nativeElement.focus();
      return;
    }
    this.errorCodigo.set(null);
    void this.buscar({ codigo });
  }

  // ---------------------------------------------------------------- Búsqueda

  async buscar(payload: { codigo?: string; token?: string }): Promise<void> {
    if (this.buscando()) return;
    this.detenerCamara();
    this.buscando.set(true);
    this.errorBusqueda.set(null);
    this.noEncontrada.set(false);
    this.tarjeta.set(null);
    this.mensajeVisita.set(null);
    this.errorVisita.set(null);
    this.resetVisita();
    try {
      const tarjeta = await this.svc.buscar(payload);
      this.tarjeta.set(tarjeta);
    } catch (error) {
      if (estadoHttpError(error) === 404) {
        this.noEncontrada.set(true);
      } else {
        this.errorBusqueda.set(mensajeErrorApi(error, 'No se pudo buscar la tarjeta. Inténtalo de nuevo.'));
      }
    } finally {
      this.buscando.set(false);
    }
  }

  limpiar(): void {
    this.detenerCamara();
    this.codigo.set('');
    this.errorCodigo.set(null);
    this.errorCamara.set(null);
    this.errorBusqueda.set(null);
    this.noEncontrada.set(false);
    this.tarjeta.set(null);
    this.buscando.set(false);
    this.resetVisita();
    this.mensajeVisita.set(null);
    this.errorVisita.set(null);
    setTimeout(() => {
      this.inputCodigo().nativeElement.value = '';
      this.inputCodigo().nativeElement.focus({ preventScroll: true });
    }, 30);
  }

  // ---------------------------------------------------------------- Registrar visita

  private resetVisita(): void {
    this.visitaServicioId.set(null);
    this.claveVisita = null;
  }

  alCambiarServicio(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.visitaServicioId.set(valor ? Number(valor) : null);
    this.errorVisita.set(null);
  }

  async registrarVisita(): Promise<void> {
    const tarjeta = this.tarjeta();
    if (!tarjeta || this.registrandoVisita() || !tarjeta.programaActivo) return;
    this.errorVisita.set(null);
    this.mensajeVisita.set(null);
    // Misma clave si se reintenta este intento; se renueva tras éxito.
    if (!this.claveVisita) {
      this.claveVisita = nuevaClaveIdempotencia();
    }
    this.registrandoVisita.set(true);
    try {
      const resultado = await this.svc.registrarVisita(tarjeta.clienteId, {
        servicioId: this.visitaServicioId(),
        claveIdempotencia: this.claveVisita,
      });
      this.claveVisita = null;
      this.tarjeta.set({
        ...tarjeta,
        sellosActuales: resultado.sellosActuales,
        sellosRequeridos: resultado.sellosRequeridos,
        premio: resultado.premio,
        premioListo: resultado.premioListo,
        programaActivo: resultado.programaActivo,
      });
      const listo = resultado.premioListo ? ' ¡Premio listo!' : '';
      this.mensajeVisita.set(
        `Visita registrada para ${tarjeta.nombre}: +1 sello (${resultado.sellosActuales}/${resultado.sellosRequeridos}).${listo}`,
      );
      this.visitaServicioId.set(null);
      this.toast.mostrar(
        `Visita registrada: ${resultado.sellosActuales}/${resultado.sellosRequeridos} sellos.`,
        'exito',
      );
    } catch (error) {
      const codigo = codigoErrorApi(error);
      this.errorVisita.set(
        codigo === 'FIDELIDAD_INACTIVA'
          ? 'El programa de fidelidad está en pausa: no se pueden registrar visitas nuevas.'
          : mensajeErrorApi(error, 'No se pudo registrar la visita. Inténtalo de nuevo.'),
      );
    } finally {
      this.registrandoVisita.set(false);
    }
  }

  async cerrarSesion(): Promise<void> {
    if (this.cerrando()) return;
    this.cerrando.set(true);
    try {
      await this.auth.cerrarSesion();
    } finally {
      this.cerrando.set(false);
      await this.router.navigateByUrl('/admin/login');
    }
  }
}
