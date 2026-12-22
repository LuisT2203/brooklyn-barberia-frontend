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
import { RouterLink } from '@angular/router';
import { normalizarCelularPeru, formatearTelefono } from '../../core/agenda-util';
import { AdminAuthService } from '../../core/admin-auth.service';
import { CatalogoAdminService, codigoErrorApi, estadoHttpError, mensajeErrorApi } from '../../core/catalogo-admin.service';
import { ClientesAdminService } from '../../core/clientes-admin.service';
import {
  EscanerQrSesion,
  iniciarEscanerQr,
  mensajeErrorCamara,
} from '../../core/escaner-qr';
import {
  FidelidadAdminService,
  TarjetaBuscadaAdmin,
} from '../../core/fidelidad-admin.service';
import {
  extraerTokenDeQr,
  nuevaClaveIdempotencia,
  urlTarjeta,
} from '../../core/tarjeta-util';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';

/**
 * "Escanear tarjeta" del dueño (/admin/escanear), CU-18 y RF-AD-12:
 * - Lee el QR de la tarjeta del cliente con la cámara (@zxing/browser) y extrae el token;
 *   el campo de código corto está SIEMPRE disponible como alternativa si la cámara falla.
 * - Busca la tarjeta en el negocio (POST con body, sin tokens en la URL), muestra la ficha
 *   resumida y permite Registrar visita (+1 sello) con clave de idempotencia por intento.
 * - Si no existe tarjeta, ofrece "Cliente nuevo exprés" (nombre + celular + consentimiento),
 *   crea el cliente con su tarjeta y luego permite registrar la visita.
 */
@Component({
  selector: 'app-admin-escanear',
  imports: [RouterLink, Icono],
  templateUrl: './escanear.html',
  styleUrl: './escanear.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEscanear {
  private readonly svc = inject(FidelidadAdminService);
  private readonly clientesSvc = inject(ClientesAdminService);
  private readonly catalogoSvc = inject(CatalogoAdminService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly videoCamara = viewChild.required<ElementRef<HTMLVideoElement>>('videoCamara');
  private readonly inputCodigo = viewChild.required<ElementRef<HTMLInputElement>>('inputCodigo');
  private readonly inputNuevoNombre = viewChild<ElementRef<HTMLInputElement>>('inputNuevoNombre');
  private readonly inputNuevoTelefono = viewChild<ElementRef<HTMLInputElement>>('inputNuevoTelefono');
  private readonly inputNuevoConsent = viewChild<ElementRef<HTMLInputElement>>('inputNuevoConsent');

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
  readonly tarjeta = signal<TarjetaBuscadaAdmin | null>(null);

  // Cliente nuevo exprés
  readonly nuevoNombre = signal('');
  readonly nuevoTelefono = signal('');
  readonly nuevoConsentimiento = signal(false);
  readonly creandoNuevo = signal(false);
  readonly errorNuevo = signal<string | null>(null);

  // Visita
  readonly serviciosActivos = computed(() =>
    this.catalogoSvc.servicios().filter((s) => s.activo),
  );
  readonly barberosActivos = computed(() =>
    this.catalogoSvc.barberos().filter((b) => b.activo),
  );
  readonly visitaServicioId = signal<number | null>(null);
  readonly visitaBarberoId = signal<number | null>(null);
  readonly registrandoVisita = signal(false);
  readonly errorVisita = signal<string | null>(null);
  readonly mensajeVisita = signal<string | null>(null);
  private claveVisita: string | null = null;

  readonly formatearTelefono = formatearTelefono;
  readonly mostrarCamara = computed(() => this.camaraActiva() || this.iniciandoCamara());
  readonly urlTarjetaCliente = computed(() => {
    const t = this.tarjeta();
    if (!t || !t.tarjetaToken) return null;
    const slug = this.auth.negocio()?.slug ?? 'brooklyn';
    return urlTarjeta(slug, t.tarjetaToken);
  });

  constructor() {
    void this.catalogoSvc.cargarTodo().catch(() => undefined);
    this.destroyRef.onDestroy(() => this.detenerCamara());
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
    if (input.value !== limpio) {
      input.value = limpio;
    }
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
    this.resetNuevoExpres();
    try {
      const tarjeta = await this.svc.buscarTarjeta(payload);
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
    this.resetNuevoExpres();
    this.resetVisita();
    this.mensajeVisita.set(null);
    this.errorVisita.set(null);
    setTimeout(() => {
      this.inputCodigo().nativeElement.value = '';
      this.inputCodigo().nativeElement.focus({ preventScroll: true });
    }, 30);
  }

  // ---------------------------------------------------------------- Cliente nuevo exprés

  private resetNuevoExpres(): void {
    this.nuevoNombre.set('');
    this.nuevoTelefono.set('');
    this.nuevoConsentimiento.set(false);
    this.errorNuevo.set(null);
  }

  alCambiarNuevoNombre(evento: Event): void {
    this.nuevoNombre.set((evento.target as HTMLInputElement).value);
    this.errorNuevo.set(null);
  }

  alCambiarNuevoTelefono(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 9);
    this.nuevoTelefono.set(limpio);
    this.errorNuevo.set(null);
    if (input.value !== limpio) input.value = limpio;
  }

  alCambiarNuevoConsentimiento(evento: Event): void {
    this.nuevoConsentimiento.set((evento.target as HTMLInputElement).checked);
    this.errorNuevo.set(null);
  }

  async crearClienteExpres(): Promise<void> {
    if (this.creandoNuevo()) return;
    this.errorNuevo.set(null);
    const nombre = this.nuevoNombre().trim().replace(/\s+/g, ' ');
    const telefono = this.nuevoTelefono().trim();
    if (nombre.length < 2) {
      this.errorNuevo.set('Ingresa el nombre del cliente (mínimo 2 caracteres).');
      this.inputNuevoNombre()?.nativeElement.focus();
      return;
    }
    if (!normalizarCelularPeru(telefono)) {
      this.errorNuevo.set(
        'Ingresa un celular peruano válido de 9 dígitos que empiece con 9 (por ejemplo 912 345 678).',
      );
      this.inputNuevoTelefono()?.nativeElement.focus();
      return;
    }
    if (!this.nuevoConsentimiento()) {
      this.errorNuevo.set('Marca el consentimiento del cliente para tratar sus datos personales.');
      this.inputNuevoConsent()?.nativeElement.focus();
      return;
    }
    this.creandoNuevo.set(true);
    try {
      const creado = await this.clientesSvc.crear({ nombre, telefono, aceptaDatos: true });
      const detalle = await this.clientesSvc.detalle(creado.id);
      const tarjeta: TarjetaBuscadaAdmin = {
        clienteId: detalle.id,
        nombre: detalle.nombre,
        telefono: detalle.telefono,
        bloqueado: detalle.bloqueado,
        tarjetaToken: detalle.tarjetaToken ?? '',
        tarjetaCodigo: detalle.tarjetaCodigo ?? '',
        sellosActuales: detalle.sellosActuales,
        sellosRequeridos: detalle.sellosRequeridos,
        premio: detalle.premio,
        premioListo: detalle.premioListo,
        programaActivo: detalle.programaActivo,
      };
      this.noEncontrada.set(false);
      this.tarjeta.set(tarjeta);
      this.resetNuevoExpres();
      this.resetVisita();
      this.mensajeVisita.set(null);
      this.errorVisita.set(null);
      this.toast.mostrar(
        `Cliente ${detalle.nombre} creado con su tarjeta (${detalle.sellosActuales}/${detalle.sellosRequeridos} sellos).`,
        'exito',
      );
      // Deja el foco en la ficha recién creada para continuar con "Registrar visita".
      setTimeout(() => this.inputCodigo()?.nativeElement.blur(), 0);
    } catch (error) {
      const codigo = codigoErrorApi(error);
      this.errorNuevo.set(
        codigo === 'FIDELIDAD_INACTIVA'
          ? 'El programa de fidelidad está en pausa: no se pueden crear tarjetas nuevas por ahora.'
          : mensajeErrorApi(error, 'No se pudo crear el cliente. Revisa los datos e inténtalo de nuevo.'),
      );
    } finally {
      this.creandoNuevo.set(false);
    }
  }

  // ---------------------------------------------------------------- Registrar visita

  private resetVisita(): void {
    this.visitaServicioId.set(null);
    this.visitaBarberoId.set(null);
    this.claveVisita = null;
  }

  alCambiarVisitaServicio(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.visitaServicioId.set(valor ? Number(valor) : null);
    this.errorVisita.set(null);
  }

  alCambiarVisitaBarbero(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.visitaBarberoId.set(valor ? Number(valor) : null);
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
        barberoId: this.visitaBarberoId(),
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
      this.mensajeVisita.set(
        `Visita registrada para ${tarjeta.nombre}: +1 sello (${resultado.sellosActuales}/${resultado.sellosRequeridos}).${
          resultado.premioListo ? ' ¡Premio listo!' : ''
        }`,
      );
      this.visitaServicioId.set(null);
      this.visitaBarberoId.set(null);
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
}
