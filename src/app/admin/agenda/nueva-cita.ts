import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { formatearTelefono, normalizarCelularPeru } from '../../core/agenda-util';
import { CatalogoAdminService, mensajeErrorApi } from '../../core/catalogo-admin.service';
import { ClienteAdmin, ClientesAdminService } from '../../core/clientes-admin.service';
import {
  CitaAdmin,
  CitasAdminService,
  ConflictoCruce,
  comoConflictoCruce,
} from '../../core/citas-admin.service';
import { formatearSoles } from '../../core/formatos';
import { fechaEnLima, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';

/**
 * Diálogo "Nueva cita" del dueño (CU-12): servicio → barbero habilitado → fecha → horas reales
 * de /api/admin/disponibilidad → cliente existente o nuevo → POST /api/admin/citas.
 * En móvil ocupa toda la pantalla; en escritorio es un diálogo centrado. Maneja el 409 de cruce
 * con aviso "aún no llega" (CRUCE_AUN_NO_LLEGA → botón "Continuar igual" con forzarCruce=true) y
 * CRUCE_NO_PERMITIDO sin permitir forzar.
 */
@Component({
  selector: 'app-nueva-cita',
  imports: [Icono],
  templateUrl: './nueva-cita.html',
  styleUrl: './nueva-cita.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NuevaCitaDialog {
  private readonly citas = inject(CitasAdminService);
  private readonly catalogo = inject(CatalogoAdminService);
  private readonly clientesSvc = inject(ClientesAdminService);
  private readonly toast = inject(ToastService);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly primerCampo = viewChild<ElementRef<HTMLSelectElement>>('primerCampo');
  private readonly campoHora = viewChild<ElementRef<HTMLElement>>('campoHora');
  private readonly panelConflicto = viewChild<ElementRef<HTMLElement>>('panelConflicto');
  private readonly inputBuscarCliente = viewChild<ElementRef<HTMLInputElement>>('inputBuscarCliente');
  private readonly inputNuevoNombre = viewChild<ElementRef<HTMLInputElement>>('inputNuevoNombre');
  private readonly inputNuevoTelefono = viewChild<ElementRef<HTMLInputElement>>('inputNuevoTelefono');

  readonly creada = output<CitaAdmin>();
  readonly cerrado = output<void>();

  readonly abierto = signal(false);
  readonly fechaHoy = signal(fechaEnLima());
  readonly servicioId = signal<number | null>(null);
  readonly barberoId = signal<number | null>(null);
  readonly fecha = signal(fechaEnLima());
  readonly hora = signal<string | null>(null);

  readonly cargandoCatalogo = signal(false);
  readonly errorCatalogo = signal<string | null>(null);

  readonly horas = signal<string[]>([]);
  readonly cargandoHoras = signal(false);
  readonly errorHoras = signal<string | null>(null);

  readonly busquedaCliente = signal('');
  readonly resultadosClientes = signal<ClienteAdmin[]>([]);
  readonly buscandoClientes = signal(false);
  readonly errorClientes = signal<string | null>(null);
  readonly clienteSeleccionado = signal<ClienteAdmin | null>(null);
  readonly modoNuevoCliente = signal(false);
  readonly nuevoNombre = signal('');
  readonly nuevoTelefono = signal('');
  readonly guardandoCliente = signal(false);
  readonly errorNuevoCliente = signal<string | null>(null);

  readonly intento = signal(false);
  readonly enviando = signal(false);
  readonly errorEnvio = signal<string | null>(null);
  readonly conflicto = signal<ConflictoCruce | null>(null);

  readonly formatearSoles = formatearSoles;
  readonly formatearTelefono = formatearTelefono;
  readonly horaDeLocal = horaDeLocal;

  readonly serviciosActivos = computed(() =>
    this.catalogo.servicios().filter((servicio) => servicio.activo),
  );
  readonly barberosDisponibles = computed(() => {
    const servicioId = this.servicioId();
    if (servicioId == null) return [];
    return this.catalogo
      .barberos()
      .filter((barbero) => barbero.activo && barbero.serviciosIds.includes(servicioId));
  });
  readonly servicioSeleccionado = computed(
    () => this.serviciosActivos().find((servicio) => servicio.id === this.servicioId()) ?? null,
  );
  readonly barberoSeleccionado = computed(
    () => this.barberosDisponibles().find((barbero) => barbero.id === this.barberoId()) ?? null,
  );
  readonly sinBarberosParaServicio = computed(
    () => !this.cargandoCatalogo() && !this.errorCatalogo() && this.servicioId() != null && this.barberosDisponibles().length === 0,
  );
  readonly errorHora = computed(
    () => this.intento() && this.hora() == null && !this.cargandoHoras() && this.errorHoras() == null,
  );
  readonly errorCliente = computed(() => this.intento() && this.clienteSeleccionado() == null);

  private debounceCliente: ReturnType<typeof setTimeout> | null = null;
  private solicitudHoras = 0;
  private solicitudClientes = 0;

  abrir(fechaInicial: string): void {
    const hoy = fechaEnLima();
    this.fechaHoy.set(hoy);
    this.fecha.set(fechaInicial && fechaInicial >= hoy ? fechaInicial : hoy);
    this.servicioId.set(null);
    this.barberoId.set(null);
    this.hora.set(null);
    this.horas.set([]);
    this.cargandoHoras.set(false);
    this.errorHoras.set(null);
    this.busquedaCliente.set('');
    this.resultadosClientes.set([]);
    this.buscandoClientes.set(false);
    this.errorClientes.set(null);
    this.clienteSeleccionado.set(null);
    this.modoNuevoCliente.set(false);
    this.nuevoNombre.set('');
    this.nuevoTelefono.set('');
    this.guardandoCliente.set(false);
    this.errorNuevoCliente.set(null);
    this.intento.set(false);
    this.enviando.set(false);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    this.errorCatalogo.set(null);
    this.abierto.set(true);
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.primerCampo()?.nativeElement.focus({ preventScroll: true }), 60);
    void this.inicializar();
  }

  cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  alCerrar(): void {
    this.abierto.set(false);
    this.enviando.set(false);
    this.conflicto.set(null);
    this.errorEnvio.set(null);
    if (this.debounceCliente) {
      clearTimeout(this.debounceCliente);
      this.debounceCliente = null;
    }
    this.solicitudHoras++;
    this.cerrado.emit();
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open && !this.enviando()) {
      dialogo.close();
    }
  }

  async inicializar(): Promise<void> {
    this.cargandoCatalogo.set(true);
    this.errorCatalogo.set(null);
    try {
      await this.catalogo.cargarTodo();
      const primerServicio = this.serviciosActivos()[0] ?? null;
      this.servicioId.set(primerServicio?.id ?? null);
      this.barberoId.set(this.barberosDisponibles()[0]?.id ?? null);
      await Promise.all([this.cargarHoras(), this.buscarClientes()]);
    } catch (error) {
      this.errorCatalogo.set(
        mensajeErrorApi(error, 'No se pudieron cargar los servicios y barberos.'),
      );
    } finally {
      this.cargandoCatalogo.set(false);
    }
  }

  reintentarCatalogo(): void {
    void this.inicializar();
  }

  // ------------------------------------------------------------------ Disponibilidad

  async cargarHoras(limpiarSeleccion = true): Promise<void> {
    const servicioId = this.servicioId();
    const barberoId = this.barberoId();
    const fecha = this.fecha();
    const token = ++this.solicitudHoras;
    if (limpiarSeleccion) {
      this.hora.set(null);
    }
    if (servicioId == null || barberoId == null || !fecha) {
      this.horas.set([]);
      this.cargandoHoras.set(false);
      this.errorHoras.set(null);
      return;
    }
    this.cargandoHoras.set(true);
    this.errorHoras.set(null);
    try {
      const horas = await this.citas.disponibilidad(fecha, servicioId, barberoId);
      if (token !== this.solicitudHoras) return;
      this.horas.set(horas);
      if (limpiarSeleccion) {
        this.hora.set(null);
      }
    } catch (error) {
      if (token !== this.solicitudHoras) return;
      this.horas.set([]);
      this.errorHoras.set(mensajeErrorApi(error, 'No se pudieron calcular las horas disponibles.'));
    } finally {
      if (token === this.solicitudHoras) {
        this.cargandoHoras.set(false);
      }
    }
  }

  reintentarHoras(): void {
    void this.cargarHoras(false);
  }

  alCambiarServicio(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.servicioId.set(Number.isFinite(valor) && valor > 0 ? valor : null);
    const disponibles = this.barberosDisponibles();
    if (!disponibles.some((barbero) => barbero.id === this.barberoId())) {
      this.barberoId.set(disponibles[0]?.id ?? null);
    }
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    void this.cargarHoras();
  }

  alCambiarBarbero(evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    this.barberoId.set(Number.isFinite(valor) && valor > 0 ? valor : null);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    void this.cargarHoras();
  }

  alCambiarFecha(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const hoy = fechaEnLima();
    this.fechaHoy.set(hoy);
    let valor = input.value;
    if (!valor) {
      valor = hoy;
      input.value = hoy;
    }
    if (valor < hoy) {
      valor = hoy;
      input.value = hoy;
    }
    this.fecha.set(valor);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    void this.cargarHoras();
  }

  seleccionarHora(hora: string): void {
    this.hora.set(hora);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
  }

  // ------------------------------------------------------------------ Clientes

  alBuscarCliente(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busquedaCliente.set(valor);
    this.errorClientes.set(null);
    if (this.debounceCliente) {
      clearTimeout(this.debounceCliente);
    }
    this.debounceCliente = setTimeout(() => {
      this.debounceCliente = null;
      void this.buscarClientes();
    }, 280);
  }

  async buscarClientes(): Promise<void> {
    const token = ++this.solicitudClientes;
    this.buscandoClientes.set(true);
    this.errorClientes.set(null);
    try {
      await this.clientesSvc.buscar(this.busquedaCliente());
      if (token !== this.solicitudClientes) return;
      this.resultadosClientes.set(this.clientesSvc.clientes());
    } catch (error) {
      if (token !== this.solicitudClientes) return;
      this.resultadosClientes.set([]);
      this.errorClientes.set(
        this.clientesSvc.error() ?? mensajeErrorApi(error, 'No se pudieron buscar clientes.'),
      );
    } finally {
      if (token === this.solicitudClientes) {
        this.buscandoClientes.set(false);
      }
    }
  }

  seleccionarCliente(cliente: ClienteAdmin): void {
    if (cliente.bloqueado) return;
    this.clienteSeleccionado.set(cliente);
    this.errorEnvio.set(null);
    this.conflicto.set(null);
    this.modoNuevoCliente.set(false);
  }

  cambiarCliente(): void {
    this.clienteSeleccionado.set(null);
    this.errorEnvio.set(null);
    setTimeout(() => this.inputBuscarCliente()?.nativeElement.focus({ preventScroll: true }), 30);
  }

  abrirNuevoCliente(): void {
    this.errorNuevoCliente.set(null);
    const consulta = this.busquedaCliente().trim();
    const pareceTelefono = /\d/.test(consulta);
    this.nuevoNombre.set(!pareceTelefono && consulta.length >= 2 ? consulta : '');
    this.nuevoTelefono.set(pareceTelefono ? consulta : '');
    this.modoNuevoCliente.set(true);
    setTimeout(() => {
      if (pareceTelefono) {
        this.inputNuevoNombre()?.nativeElement.focus({ preventScroll: true });
      } else {
        this.inputNuevoTelefono()?.nativeElement.focus({ preventScroll: true });
      }
    }, 40);
  }

  cerrarNuevoCliente(): void {
    if (this.guardandoCliente()) return;
    this.modoNuevoCliente.set(false);
    this.errorNuevoCliente.set(null);
  }

  alCambiarNuevoNombre(evento: Event): void {
    this.nuevoNombre.set((evento.target as HTMLInputElement).value);
    this.errorNuevoCliente.set(null);
  }

  alCambiarNuevoTelefono(evento: Event): void {
    this.nuevoTelefono.set((evento.target as HTMLInputElement).value);
    this.errorNuevoCliente.set(null);
  }

  async crearCliente(): Promise<void> {
    if (this.guardandoCliente()) return;
    const nombre = this.nuevoNombre().trim();
    const telefono = this.nuevoTelefono().trim();
    if (nombre.length < 2) {
      this.errorNuevoCliente.set('Ingresa el nombre del cliente (mínimo 2 caracteres).');
      this.inputNuevoNombre()?.nativeElement.focus();
      return;
    }
    if (!normalizarCelularPeru(telefono)) {
      this.errorNuevoCliente.set(
        'Ingresa un celular peruano válido de 9 dígitos que empiece con 9 (por ejemplo 912 345 678).',
      );
      this.inputNuevoTelefono()?.nativeElement.focus();
      return;
    }
    this.guardandoCliente.set(true);
    this.errorNuevoCliente.set(null);
    try {
      const creado = await this.clientesSvc.crear({ nombre, telefono });
      this.clienteSeleccionado.set(creado);
      this.modoNuevoCliente.set(false);
      this.nuevoNombre.set('');
      this.nuevoTelefono.set('');
      this.busquedaCliente.set('');
      this.errorEnvio.set(null);
      this.conflicto.set(null);
      this.toast.mostrar(`Cliente ${creado.nombre} creado y seleccionado.`, 'exito');
      void this.buscarClientes();
    } catch (error) {
      this.errorNuevoCliente.set(
        mensajeErrorApi(error, 'No se pudo crear el cliente. Revisa los datos e intenta de nuevo.'),
      );
    } finally {
      this.guardandoCliente.set(false);
    }
  }

  /** Atajo tras un 409 de teléfono duplicado: busca el número escrito para seleccionarlo. */
  buscarTelefonoEscrito(): void {
    const telefono = this.nuevoTelefono().trim() || this.busquedaCliente().trim();
    this.modoNuevoCliente.set(false);
    this.errorNuevoCliente.set(null);
    this.busquedaCliente.set(telefono);
    void this.buscarClientes();
  }

  // ------------------------------------------------------------------ Envío

  elegirOtraHora(): void {
    this.conflicto.set(null);
    this.errorEnvio.set(null);
    this.hora.set(null);
    void this.cargarHoras(false);
    setTimeout(() => this.campoHora()?.nativeElement.scrollIntoView({ block: 'center' }), 30);
  }

  async enviar(forzarCruce = false): Promise<void> {
    if (this.enviando()) return;
    this.intento.set(true);
    this.errorEnvio.set(null);
    const servicioId = this.servicioId();
    const barberoId = this.barberoId();
    if (servicioId == null || barberoId == null) {
      this.errorEnvio.set('Elige un servicio y un barbero.');
      return;
    }
    if (!this.fecha()) {
      this.errorEnvio.set('Elige una fecha para la cita.');
      return;
    }
    if (!this.hora()) {
      this.errorEnvio.set('Elige una hora disponible.');
      setTimeout(() => this.campoHora()?.nativeElement.scrollIntoView({ block: 'center' }), 20);
      return;
    }
    const cliente = this.clienteSeleccionado();
    if (!cliente) {
      this.errorEnvio.set('Busca y selecciona un cliente, o crea uno nuevo.');
      return;
    }
    if (cliente.bloqueado) {
      this.errorEnvio.set(
        'El cliente está bloqueado; elige otro o desbloquéalo desde la pantalla de Clientes.',
      );
      return;
    }
    if (!forzarCruce) {
      this.conflicto.set(null);
    }
    this.enviando.set(true);
    try {
      const cita = await this.citas.crearCita({
        servicioId,
        barberoId,
        clienteId: cliente.id,
        inicio: `${this.fecha()}T${this.hora()}`,
        forzarCruce,
      });
      this.creada.emit(cita);
      this.dialogo().nativeElement.close();
    } catch (error) {
      const cruce = comoConflictoCruce(error);
      if (cruce) {
        this.conflicto.set(cruce);
        this.errorEnvio.set(null);
        if (cruce.codigo === 'CRUCE_NO_PERMITIDO') {
          this.hora.set(null);
          void this.cargarHoras(false);
        }
        setTimeout(
          () => this.panelConflicto()?.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' }),
          60,
        );
      } else {
        this.conflicto.set(null);
        this.errorEnvio.set(mensajeErrorApi(error, 'No se pudo crear la cita.'));
        if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 409)) {
          const horaPrevia = this.hora();
          await this.cargarHoras(false);
          if (horaPrevia && !this.horas().includes(horaPrevia)) {
            this.hora.set(null);
          }
        }
      }
    } finally {
      this.enviando.set(false);
    }
  }
}
