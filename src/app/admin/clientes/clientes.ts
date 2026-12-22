import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { formatearTelefono, normalizarCelularPeru, telefonoDigitos } from '../../core/agenda-util';
import { AdminAuthService } from '../../core/admin-auth.service';
import { CatalogoAdminService, mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  ClienteAdmin,
  ClienteDetalle,
  ClientesAdminService,
} from '../../core/clientes-admin.service';
import {
  claseChipEstado,
  etiquetaEstadoCita,
  iconoEstadoCita,
} from '../../core/estados-cita';
import {
  EventoSello,
  FidelidadAdminService,
  RotarTarjetaRespuesta,
  SellosCliente,
  TipoEventoSello,
} from '../../core/fidelidad-admin.service';
import {
  formatearFechaCorta,
  formatearSoles,
  inicialDe,
} from '../../core/formatos';
import { urlWhatsAppNegocio } from '../../core/publico-util';
import {
  nuevaClaveIdempotencia,
  urlTarjeta,
} from '../../core/tarjeta-util';
import { fechaDeLocal, horaDeLocal } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono, IconoNombre } from '../../shared/icono';
import { QrCode } from '../../shared/qr-code';

/**
 * Clientes del dueño (/admin/clientes): búsqueda por nombre o teléfono, alta exprés, ficha con
 * notas editables, historial de citas, bloqueo y la sección completa de Tarjeta de fidelidad:
 * saldo/requisitos, canje, ajuste manual, registro de visita con idempotencia, ver tarjeta,
 * copiar link, WhatsApp, vincular celular (QR real), rotar acceso e historial de sellos con el
 * actor que otorgó cada sello (usuario, rol, fecha/hora) o "Sistema (migración)".
 * Mobile-first: lista de tarjetas a una columna y ficha en hoja inferior; en escritorio grilla de
 * 2 columnas y drawer lateral.
 */
@Component({
  selector: 'app-admin-clientes',
  imports: [Icono, QrCode],
  templateUrl: './clientes.html',
  styleUrl: './clientes.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminClientes {
  private readonly clientesSvc = inject(ClientesAdminService);
  private readonly fidelidadSvc = inject(FidelidadAdminService);
  private readonly catalogoSvc = inject(CatalogoAdminService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly dialogoNuevo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoNuevo');
  private readonly inputNombreNuevo = viewChild<ElementRef<HTMLInputElement>>('inputNombreNuevo');
  private readonly dialogoDetalle = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoDetalle');
  private readonly dialogoVincular = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoVincular');
  private readonly tituloDetalle = viewChild<ElementRef<HTMLElement>>('tituloDetalle');
  private readonly btnConfirmarBloqueo = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmarBloqueo');
  private readonly btnConfirmarCanje = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmarCanje');
  private readonly btnConfirmarRotar = viewChild<ElementRef<HTMLButtonElement>>('btnConfirmarRotar');
  private readonly btnCerrarVincular = viewChild<ElementRef<HTMLButtonElement>>('btnCerrarVincular');

  readonly clientes = this.clientesSvc.clientes;
  readonly buscando = this.clientesSvc.buscando;
  readonly errorLista = this.clientesSvc.error;
  readonly cargado = signal(false);

  readonly busqueda = signal('');
  readonly hayBusqueda = computed(() => this.busqueda().trim().length > 0);

  // Alta
  readonly nuevoNombre = signal('');
  readonly nuevoTelefono = signal('');
  readonly guardandoNuevo = signal(false);
  readonly errorNuevo = signal<string | null>(null);

  // Ficha
  readonly detalle = signal<ClienteDetalle | null>(null);
  readonly cargandoDetalle = signal(false);
  readonly errorDetalle = signal<string | null>(null);
  readonly nombreEdit = signal('');
  readonly notasEdit = signal('');
  readonly guardandoFicha = signal(false);
  readonly mensajeFicha = signal<string | null>(null);
  readonly errorFicha = signal<string | null>(null);
  readonly confirmandoBloqueo = signal(false);
  readonly bloqueando = signal(false);
  readonly errorBloqueo = signal<string | null>(null);

  // Tarjeta de fidelidad
  readonly historial = signal<SellosCliente | null>(null);
  readonly cargandoHistorial = signal(false);
  readonly errorHistorial = signal<string | null>(null);

  readonly confirmandoCanje = signal(false);
  readonly notaCanje = signal('');
  readonly canjeando = signal(false);
  readonly errorCanje = signal<string | null>(null);

  readonly mostrarAjuste = signal(false);
  readonly ajusteSigno = signal<'+' | '-'>('+');
  readonly ajusteCantidad = signal('1');
  readonly ajusteMotivo = signal('');
  readonly ajustando = signal(false);
  readonly errorAjuste = signal<string | null>(null);

  readonly mostrarVisita = signal(false);
  readonly visitaServicioId = signal<number | null>(null);
  readonly visitaBarberoId = signal<number | null>(null);
  readonly registrandoVisita = signal(false);
  readonly errorVisita = signal<string | null>(null);
  private claveVisita: string | null = null;

  readonly confirmandoRotar = signal(false);
  readonly rotando = signal(false);
  readonly errorRotar = signal<string | null>(null);
  readonly ultimoRotado = signal<RotarTarjetaRespuesta | null>(null);

  readonly serviciosActivos = computed(() =>
    this.catalogoSvc.servicios().filter((s) => s.activo),
  );
  readonly barberosActivos = computed(() =>
    this.catalogoSvc.barberos().filter((b) => b.activo),
  );
  readonly slugNegocio = computed(() => this.auth.negocio()?.slug ?? 'brooklyn');
  readonly nombreNegocio = computed(() => this.auth.negocio()?.nombre ?? 'la barbería');

  readonly formatearTelefono = formatearTelefono;
  readonly telefonoDigitos = telefonoDigitos;
  readonly inicialDe = inicialDe;
  readonly formatearSoles = formatearSoles;
  readonly etiquetaEstadoCita = etiquetaEstadoCita;
  readonly iconoEstadoCita = iconoEstadoCita;
  readonly claseChipEstado = claseChipEstado;
  readonly hayCambiosFicha = computed(() => {
    const detalle = this.detalle();
    if (!detalle) return false;
    return (
      this.nombreEdit().trim() !== detalle.nombre ||
      (this.notasEdit().trim() || null) !== (detalle.notas ?? null)
    );
  });
  readonly totalNoShows = computed(() =>
    this.clientes().reduce((total, cliente) => total + (cliente.noShowTotal > 0 ? 1 : 0), 0),
  );

  readonly sellosFicha = computed(() => {
    const d = this.detalle();
    if (!d) return [];
    const requeridos = Math.max(1, d.sellosRequeridos || 0);
    const actuales = Math.max(0, d.sellosActuales || 0);
    return Array.from({ length: requeridos }, (_, i) => i < actuales);
  });
  readonly eventos = computed<EventoSello[]>(() => this.historial()?.eventos ?? []);
  readonly saldoVisible = computed(() => {
    const d = this.detalle();
    const h = this.historial();
    return {
      actuales: h?.sellosActuales ?? d?.sellosActuales ?? 0,
      requeridos: h?.sellosRequeridos ?? d?.sellosRequeridos ?? 0,
      premioListo: h?.premioListo ?? d?.premioListo ?? false,
      programaActivo: h?.programaActivo ?? d?.programaActivo ?? true,
      premio: h?.premio ?? d?.premio ?? '',
    };
  });
  readonly urlTarjetaActual = computed(() => {
    const d = this.detalle();
    const token = d?.tarjetaToken ?? null;
    return token ? urlTarjeta(this.slugNegocio(), token) : null;
  });
  readonly whatsappTarjetaActual = computed(() => {
    const d = this.detalle();
    const url = this.urlTarjetaActual();
    if (!d || !url) return null;
    return urlWhatsAppNegocio(
      d.telefono,
      `Hola ${d.nombre}, te compartimos tu tarjeta de fidelidad de ${this.nombreNegocio()}: ${url}`,
    );
  });

  private debounceBusqueda: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.debounceBusqueda) clearTimeout(this.debounceBusqueda);
    });
    void this.cargar('');
    // Contexto opcional para "Registrar visita" (servicio y barbero activos del negocio).
    void this.catalogoSvc.cargarTodo().catch(() => undefined);
    // Enlace profundo desde /admin/fidelidad: /admin/clientes?cliente=ID abre la ficha.
    afterNextRender(() => {
      const parametro = Number(this.route.snapshot.queryParamMap.get('cliente'));
      if (Number.isInteger(parametro) && parametro > 0) {
        this.abrirDetalle(parametro);
      }
    });
  }

  // ---------------------------------------------------------------- Lista

  async cargar(termino: string): Promise<void> {
    try {
      await this.clientesSvc.buscar(termino);
    } catch {
      // El error queda expuesto en `errorLista`.
    } finally {
      this.cargado.set(true);
    }
  }

  reintentarLista(): void {
    void this.cargar(this.busqueda());
  }

  alBuscar(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.busqueda.set(valor);
    if (this.debounceBusqueda) {
      clearTimeout(this.debounceBusqueda);
    }
    this.debounceBusqueda = setTimeout(() => {
      this.debounceBusqueda = null;
      void this.cargar(this.busqueda());
    }, 280);
  }

  limpiarBusqueda(): void {
    if (this.debounceBusqueda) {
      clearTimeout(this.debounceBusqueda);
      this.debounceBusqueda = null;
    }
    this.busqueda.set('');
    void this.cargar('');
  }

  // ---------------------------------------------------------------- Alta

  abrirNuevo(): void {
    this.nuevoNombre.set('');
    this.nuevoTelefono.set('');
    this.errorNuevo.set(null);
    this.guardandoNuevo.set(false);
    const dialogo = this.dialogoNuevo().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.inputNombreNuevo()?.nativeElement.focus({ preventScroll: true }), 60);
  }

  cerrarNuevo(): void {
    if (this.guardandoNuevo()) return;
    this.dialogoNuevo().nativeElement.close();
  }

  alCerrarNuevo(): void {
    this.errorNuevo.set(null);
    this.guardandoNuevo.set(false);
  }

  cerrarNuevoSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open && !this.guardandoNuevo()) {
      dialogo.close();
    }
  }

  alCambiarNuevoNombre(evento: Event): void {
    this.nuevoNombre.set((evento.target as HTMLInputElement).value);
    this.errorNuevo.set(null);
  }

  alCambiarNuevoTelefono(evento: Event): void {
    this.nuevoTelefono.set((evento.target as HTMLInputElement).value);
    this.errorNuevo.set(null);
  }

  async crearNuevo(): Promise<void> {
    if (this.guardandoNuevo()) return;
    const nombre = this.nuevoNombre().trim();
    const telefono = this.nuevoTelefono().trim();
    if (nombre.length < 2) {
      this.errorNuevo.set('Ingresa el nombre del cliente (mínimo 2 caracteres).');
      this.inputNombreNuevo()?.nativeElement.focus();
      return;
    }
    if (!normalizarCelularPeru(telefono)) {
      this.errorNuevo.set(
        'Ingresa un celular peruano válido de 9 dígitos que empiece con 9 (por ejemplo 912 345 678).',
      );
      return;
    }
    this.guardandoNuevo.set(true);
    this.errorNuevo.set(null);
    try {
      const creado = await this.clientesSvc.crear({ nombre, telefono });
      this.toast.mostrar(`Cliente ${creado.nombre} creado.`, 'exito');
      this.dialogoNuevo().nativeElement.close();
      this.busqueda.set('');
      await this.cargar('');
      this.abrirDetalle(creado.id);
    } catch (error) {
      this.errorNuevo.set(
        mensajeErrorApi(error, 'No se pudo crear el cliente. Revisa los datos e intenta de nuevo.'),
      );
    } finally {
      this.guardandoNuevo.set(false);
    }
  }

  /** Si el teléfono ya existe (409), cierra el alta y busca ese número en la lista. */
  buscarTelefonoNuevo(): void {
    const telefono = this.nuevoTelefono().trim();
    this.dialogoNuevo().nativeElement.close();
    this.busqueda.set(telefono);
    void this.cargar(telefono);
  }

  // ---------------------------------------------------------------- Ficha

  abrirDetalle(id: number): void {
    const dialogo = this.dialogoDetalle().nativeElement;
    this.detalle.set(null);
    this.errorDetalle.set(null);
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
    this.errorBloqueo.set(null);
    this.confirmandoBloqueo.set(false);
    this.reiniciarEstadoTarjeta();
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.tituloDetalle()?.nativeElement.focus({ preventScroll: true }), 60);
    void this.cargarDetalle(id);
  }

  reintentarDetalle(): void {
    const id = this.detalle()?.id;
    if (id != null) {
      void this.cargarDetalle(id);
      return;
    }
    // Si falló la primera carga no tenemos id en `detalle`: se guarda en el último solicitado.
    if (this.ultimoIdSolicitado != null) {
      void this.cargarDetalle(this.ultimoIdSolicitado);
    }
  }

  private ultimoIdSolicitado: number | null = null;

  async cargarDetalle(id: number): Promise<void> {
    this.ultimoIdSolicitado = id;
    this.cargandoDetalle.set(true);
    this.errorDetalle.set(null);
    try {
      const detalle = await this.clientesSvc.detalle(id);
      if (this.ultimoIdSolicitado !== id) return;
      this.detalle.set(detalle);
      this.nombreEdit.set(detalle.nombre);
      this.notasEdit.set(detalle.notas ?? '');
    } catch (error) {
      if (this.ultimoIdSolicitado !== id) return;
      this.errorDetalle.set(mensajeErrorApi(error, 'No se pudo cargar la ficha del cliente.'));
    } finally {
      if (this.ultimoIdSolicitado === id) {
        this.cargandoDetalle.set(false);
      }
    }
    if (this.detalle()?.id === id) {
      void this.cargarHistorial(id);
    }
  }

  async cargarHistorial(id: number): Promise<void> {
    this.cargandoHistorial.set(true);
    this.errorHistorial.set(null);
    try {
      const historial = await this.fidelidadSvc.historial(id);
      if (this.ultimoIdSolicitado === id) {
        this.historial.set(historial);
      }
    } catch (error) {
      if (this.ultimoIdSolicitado === id) {
        this.errorHistorial.set(
          mensajeErrorApi(error, 'No se pudo cargar el historial de sellos.'),
        );
      }
    } finally {
      if (this.ultimoIdSolicitado === id) {
        this.cargandoHistorial.set(false);
      }
    }
  }

  async refrescarTarjeta(id: number): Promise<void> {
    try {
      const [detalle, historial] = await Promise.all([
        this.clientesSvc.detalle(id),
        this.fidelidadSvc.historial(id),
      ]);
      if (this.ultimoIdSolicitado !== id) return;
      this.detalle.set(detalle);
      this.historial.set(historial);
    } catch {
      // La acción ya se guardó; si la recarga falla se puede reintentar cerrando y abriendo la ficha.
    }
  }

  cerrarDetalle(): void {
    const dialogo = this.dialogoDetalle().nativeElement;
    if (dialogo.open) {
      dialogo.close();
    }
  }

  alCerrarDetalle(): void {
    const vincular = this.dialogoVincular().nativeElement;
    if (vincular.open) {
      vincular.close();
    }
    this.detalle.set(null);
    this.errorDetalle.set(null);
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
    this.errorBloqueo.set(null);
    this.confirmandoBloqueo.set(false);
    this.reiniciarEstadoTarjeta();
    // Quita el ?cliente=ID para que recargar no vuelva a abrir la ficha.
    if (this.route.snapshot.queryParamMap.has('cliente')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {},
        replaceUrl: true,
      });
    }
  }

  cerrarDetalleSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (
      evento.target === dialogo &&
      dialogo.open &&
      !this.guardandoFicha() &&
      !this.bloqueando() &&
      !this.hayAccionTarjetaEnCurso()
    ) {
      dialogo.close();
    }
  }

  private hayAccionTarjetaEnCurso(): boolean {
    return (
      this.canjeando() ||
      this.ajustando() ||
      this.registrandoVisita() ||
      this.rotando()
    );
  }

  alCambiarNombreEdit(evento: Event): void {
    this.nombreEdit.set((evento.target as HTMLInputElement).value);
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
  }

  alCambiarNotasEdit(evento: Event): void {
    this.notasEdit.set((evento.target as HTMLTextAreaElement).value);
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
  }

  async guardarFicha(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.guardandoFicha()) return;
    const nombre = this.nombreEdit().trim();
    const notas = this.notasEdit().trim() || null;
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
    if (nombre.length < 2) {
      this.errorFicha.set('El nombre del cliente es obligatorio (mínimo 2 caracteres).');
      return;
    }
    if (notas && notas.length > 2000) {
      this.errorFicha.set('Las notas no pueden superar 2000 caracteres.');
      return;
    }
    this.guardandoFicha.set(true);
    try {
      const actualizado = await this.clientesSvc.actualizar(detalle.id, { nombre, notas });
      this.detalle.set({ ...detalle, ...actualizado });
      this.nombreEdit.set(actualizado.nombre);
      this.notasEdit.set(actualizado.notas ?? '');
      this.clientesSvc.actualizarClienteLocal(actualizado);
      this.mensajeFicha.set('Datos del cliente guardados.');
      this.toast.mostrar(`Ficha de ${actualizado.nombre} actualizada.`, 'exito');
    } catch (error) {
      this.errorFicha.set(mensajeErrorApi(error, 'No se pudieron guardar los cambios.'));
    } finally {
      this.guardandoFicha.set(false);
    }
  }

  pedirConfirmacionBloqueo(): void {
    this.errorBloqueo.set(null);
    this.confirmandoBloqueo.set(true);
    setTimeout(() => this.btnConfirmarBloqueo()?.nativeElement.focus({ preventScroll: true }), 40);
  }

  cancelarConfirmacionBloqueo(): void {
    if (this.bloqueando()) return;
    this.confirmandoBloqueo.set(false);
    this.errorBloqueo.set(null);
  }

  async ejecutarBloqueo(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.bloqueando()) return;
    const ibaABloquear = !detalle.bloqueado;
    this.bloqueando.set(true);
    this.errorBloqueo.set(null);
    this.mensajeFicha.set(null);
    this.errorFicha.set(null);
    try {
      const actualizado = ibaABloquear
        ? await this.clientesSvc.bloquear(detalle.id)
        : await this.clientesSvc.desbloquear(detalle.id);
      this.detalle.set({ ...detalle, ...actualizado });
      this.clientesSvc.actualizarClienteLocal(actualizado);
      this.confirmandoBloqueo.set(false);
      this.toast.mostrar(
        ibaABloquear
          ? `${actualizado.nombre} quedó bloqueado: no se podrá usar en citas nuevas.`
          : `${actualizado.nombre} quedó desbloqueado.`,
        'exito',
      );
    } catch (error) {
      this.errorBloqueo.set(mensajeErrorApi(error, 'No se pudo cambiar el bloqueo del cliente.'));
      this.confirmandoBloqueo.set(false);
    } finally {
      this.bloqueando.set(false);
    }
  }

  // ---------------------------------------------------------------- Tarjeta de fidelidad

  private reiniciarEstadoTarjeta(): void {
    this.historial.set(null);
    this.cargandoHistorial.set(false);
    this.errorHistorial.set(null);
    this.confirmandoCanje.set(false);
    this.notaCanje.set('');
    this.canjeando.set(false);
    this.errorCanje.set(null);
    this.mostrarAjuste.set(false);
    this.ajusteSigno.set('+');
    this.ajusteCantidad.set('1');
    this.ajusteMotivo.set('');
    this.ajustando.set(false);
    this.errorAjuste.set(null);
    this.mostrarVisita.set(false);
    this.visitaServicioId.set(null);
    this.visitaBarberoId.set(null);
    this.registrandoVisita.set(false);
    this.errorVisita.set(null);
    this.claveVisita = null;
    this.confirmandoRotar.set(false);
    this.rotando.set(false);
    this.errorRotar.set(null);
    this.ultimoRotado.set(null);
  }

  // ---- Canje

  pedirConfirmacionCanje(): void {
    if (this.canjeando()) return;
    this.errorCanje.set(null);
    this.notaCanje.set('');
    this.confirmandoCanje.set(true);
    setTimeout(() => this.btnConfirmarCanje()?.nativeElement.focus({ preventScroll: true }), 40);
  }

  cancelarConfirmacionCanje(): void {
    if (this.canjeando()) return;
    this.confirmandoCanje.set(false);
    this.errorCanje.set(null);
  }

  alCambiarNotaCanje(evento: Event): void {
    this.notaCanje.set((evento.target as HTMLInputElement).value);
    this.errorCanje.set(null);
  }

  async ejecutarCanje(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.canjeando()) return;
    this.canjeando.set(true);
    this.errorCanje.set(null);
    try {
      const resultado = await this.fidelidadSvc.canjear(detalle.id, this.notaCanje());
      this.confirmandoCanje.set(false);
      this.notaCanje.set('');
      this.toast.mostrar(
        `Premio canjeado: ${resultado.premio}. Saldo: ${resultado.sellosActuales}/${resultado.sellosRequeridos} sellos.`,
        'exito',
      );
      await this.refrescarTarjeta(detalle.id);
    } catch (error) {
      this.errorCanje.set(mensajeErrorApi(error, 'No se pudo canjear el premio.'));
    } finally {
      this.canjeando.set(false);
    }
  }

  // ---- Ajuste de sellos

  alternarAjuste(): void {
    if (this.ajustando()) return;
    this.mostrarAjuste.update((v) => !v);
    this.errorAjuste.set(null);
    this.ajusteSigno.set('+');
    this.ajusteCantidad.set('1');
    this.ajusteMotivo.set('');
  }

  elegirSignoAjuste(signo: '+' | '-'): void {
    this.ajusteSigno.set(signo);
    this.errorAjuste.set(null);
  }

  alCambiarCantidadAjuste(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 3);
    this.ajusteCantidad.set(limpio);
    this.errorAjuste.set(null);
    if (input.value !== limpio) input.value = limpio;
  }

  alCambiarMotivoAjuste(evento: Event): void {
    this.ajusteMotivo.set((evento.target as HTMLInputElement).value);
    this.errorAjuste.set(null);
  }

  async enviarAjuste(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.ajustando()) return;
    const cantidad = Number(this.ajusteCantidad());
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 100) {
      this.errorAjuste.set('Indica una cantidad entera entre 1 y 100 sellos.');
      return;
    }
    const motivo = this.ajusteMotivo().trim().replace(/\s+/g, ' ');
    if (motivo.length < 3) {
      this.errorAjuste.set('El motivo es obligatorio (mínimo 3 caracteres).');
      return;
    }
    if (motivo.length > 200) {
      this.errorAjuste.set('El motivo no puede superar 200 caracteres.');
      return;
    }
    const delta = this.ajusteSigno() === '+' ? cantidad : -cantidad;
    this.ajustando.set(true);
    this.errorAjuste.set(null);
    try {
      const resultado = await this.fidelidadSvc.ajustarSellos(detalle.id, { delta, motivo });
      this.mostrarAjuste.set(false);
      this.ajusteMotivo.set('');
      this.ajusteCantidad.set('1');
      this.ajusteSigno.set('+');
      this.toast.mostrar(
        `Ajuste aplicado (${delta > 0 ? '+' : ''}${delta}). Saldo: ${resultado.sellosActuales}/${resultado.sellosRequeridos} sellos.`,
        'exito',
      );
      await this.refrescarTarjeta(detalle.id);
    } catch (error) {
      this.errorAjuste.set(mensajeErrorApi(error, 'No se pudo aplicar el ajuste.'));
    } finally {
      this.ajustando.set(false);
    }
  }

  // ---- Registrar visita

  alternarVisita(): void {
    if (this.registrandoVisita()) return;
    this.mostrarVisita.update((v) => !v);
    this.errorVisita.set(null);
    this.visitaServicioId.set(null);
    this.visitaBarberoId.set(null);
    // Una clave por intento: se conserva si el envío falla y se renueva tras éxito o al reabrir.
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

  async enviarVisita(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.registrandoVisita()) return;
    if (!this.claveVisita) {
      this.claveVisita = nuevaClaveIdempotencia();
    }
    this.registrandoVisita.set(true);
    this.errorVisita.set(null);
    try {
      const resultado = await this.fidelidadSvc.registrarVisita(detalle.id, {
        servicioId: this.visitaServicioId(),
        barberoId: this.visitaBarberoId(),
        claveIdempotencia: this.claveVisita,
      });
      this.claveVisita = null;
      this.mostrarVisita.set(false);
      this.visitaServicioId.set(null);
      this.visitaBarberoId.set(null);
      this.toast.mostrar(
        `Visita registrada: +1 sello (${resultado.sellosActuales}/${resultado.sellosRequeridos}).${
          resultado.premioListo ? ' ¡Premio listo!' : ''
        }`,
        'exito',
      );
      await this.refrescarTarjeta(detalle.id);
    } catch (error) {
      this.errorVisita.set(mensajeErrorApi(error, 'No se pudo registrar la visita.'));
    } finally {
      this.registrandoVisita.set(false);
    }
  }

  // ---- Enlace, QR, WhatsApp

  async copiarLink(): Promise<void> {
    const url = this.urlTarjetaActual();
    if (!url) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        this.toast.mostrar('Link de la tarjeta copiado.', 'exito');
        return;
      }
      this.toast.mostrar('Copia el link desde el panel de vincular celular.', 'info');
    } catch {
      this.toast.mostrar('No se pudo copiar el link en este navegador.', 'alerta');
    }
  }

  async copiarLinkRotado(): Promise<void> {
    const token = this.ultimoRotado()?.tarjetaToken;
    if (!token) return;
    const url = urlTarjeta(this.slugNegocio(), token);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        this.toast.mostrar('Link nuevo copiado.', 'exito');
        return;
      }
      this.toast.mostrar('Selecciona y copia el link nuevo manualmente.', 'info');
    } catch {
      this.toast.mostrar('No se pudo copiar el link en este navegador.', 'alerta');
    }
  }

  abrirVincular(): void {
    const detalle = this.detalle();
    if (!detalle || !this.urlTarjetaActual()) return;
    const dialogo = this.dialogoVincular().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.btnCerrarVincular()?.nativeElement.focus({ preventScroll: true }), 50);
  }

  cerrarVincular(): void {
    const dialogo = this.dialogoVincular().nativeElement;
    if (dialogo.open) {
      dialogo.close();
    }
  }

  cerrarVincularSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  urlTarjetaRotada(): string | null {
    const token = this.ultimoRotado()?.tarjetaToken;
    return token ? urlTarjeta(this.slugNegocio(), token) : null;
  }

  // ---- Rotar acceso

  pedirConfirmacionRotar(): void {
    if (this.rotando()) return;
    this.errorRotar.set(null);
    this.confirmandoRotar.set(true);
    setTimeout(() => this.btnConfirmarRotar()?.nativeElement.focus({ preventScroll: true }), 40);
  }

  cancelarConfirmacionRotar(): void {
    if (this.rotando()) return;
    this.confirmandoRotar.set(false);
    this.errorRotar.set(null);
  }

  async ejecutarRotar(): Promise<void> {
    const detalle = this.detalle();
    if (!detalle || this.rotando()) return;
    this.rotando.set(true);
    this.errorRotar.set(null);
    try {
      const resultado = await this.fidelidadSvc.rotarTarjeta(detalle.id);
      this.ultimoRotado.set(resultado);
      this.confirmandoRotar.set(false);
      this.toast.mostrar(
        'Acceso rotado: el link y el código anteriores ya no funcionan.',
        'exito',
      );
      await this.refrescarTarjeta(detalle.id);
    } catch (error) {
      this.errorRotar.set(mensajeErrorApi(error, 'No se pudo rotar el acceso de la tarjeta.'));
    } finally {
      this.rotando.set(false);
    }
  }

  // ---- Historial: textos legibles con actor

  etiquetaTipoEvento(tipo: TipoEventoSello | string): string {
    switch (tipo) {
      case 'SELLO_CITA':
        return 'Sello por cita';
      case 'VISITA_LOCAL':
        return 'Visita en local';
      case 'AJUSTE':
        return 'Ajuste manual';
      case 'CANJE':
        return 'Canje de premio';
      default:
        return tipo;
    }
  }

  iconoEvento(tipo: TipoEventoSello | string): IconoNombre {
    switch (tipo) {
      case 'SELLO_CITA':
        return 'check';
      case 'VISITA_LOCAL':
        return 'tarjeta';
      case 'AJUSTE':
        return 'lapiz';
      case 'CANJE':
        return 'regalo';
      default:
        return 'info';
    }
  }

  deltaEvento(delta: number): string {
    return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
  }

  fechaEvento(fecha: string): string {
    return `${formatearFechaCorta(fechaDeLocal(fecha))} · ${horaDeLocal(fecha)} h`;
  }

  /** Contexto del evento (servicio, barbero y/o cita) o null si no aplica. */
  contextoEvento(evento: EventoSello): string | null {
    const partes: string[] = [];
    if (evento.servicioNombre) partes.push(evento.servicioNombre);
    if (evento.barberoNombre) partes.push(`Barbero: ${evento.barberoNombre}`);
    if (evento.citaId != null) partes.push(`Cita #${evento.citaId}`);
    return partes.length > 0 ? partes.join(' · ') : null;
  }

  /** "Nombre (ROL)" del actor; los eventos de backfill (usuario NULL) son "Sistema (migración)". */
  actorEvento(evento: EventoSello): string {
    const actor = evento.registradoPor;
    if (!actor) {
      return 'Sistema (migración)';
    }
    return `${actor.nombre} (${actor.rol})`;
  }

  fechaCita(isoLocal: string): string {
    return formatearFechaCorta(fechaDeLocal(isoLocal));
  }

  horaCita(isoLocal: string): string {
    return horaDeLocal(isoLocal);
  }
}
