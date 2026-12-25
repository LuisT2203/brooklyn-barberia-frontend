import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BarberoAdmin,
  BarberoAdminPayload,
  CatalogoAdminService,
  ServicioAdmin,
  ServicioAdminPayload,
  mensajeErrorApi,
} from '../../core/catalogo-admin.service';
import { AccesosAdminService, AccesoReciente } from '../../core/accesos-admin.service';
import { formatearSoles } from '../../core/formatos';
import { NEGOCIO } from '../../core/mock-data';
import { IconoServicio, TonoBarbero } from '../../core/modelos';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';

type TabAdmin = 'servicios' | 'equipo';

function parsearNumero(valor: string): number | null {
  const limpio = valor.replace(',', '.').trim();
  if (limpio === '') return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

function textoOpcional(valor: string): string | null {
  const limpio = valor.trim();
  return limpio === '' ? null : limpio;
}

function precioConDecimalesValidos(valor: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(valor.replace(',', '.').trim());
}

function correoValido(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor.trim());
}

@Component({
  selector: 'app-admin-servicios',
  imports: [Icono, RouterLink],
  templateUrl: './servicios.html',
  styleUrl: './servicios.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminServicios implements OnInit {
  private readonly catalogo = inject(CatalogoAdminService);
  private readonly accesosSrv = inject(AccesosAdminService);
  private readonly toast = inject(ToastService);

  readonly accesos = signal<AccesoReciente[]>([]);
  readonly cargandoAccesos = signal(true);
  readonly errorAccesos = signal<string | null>(null);

  readonly negocio = NEGOCIO;
  readonly formatearSoles = formatearSoles;

  readonly tab = signal<TabAdmin>('servicios');

  readonly servicios = this.catalogo.servicios;
  readonly barberos = this.catalogo.barberos;
  readonly cargando = this.catalogo.cargando;
  readonly cargado = this.catalogo.cargado;
  readonly errorCarga = this.catalogo.errorCarga;

  readonly totalActivos = computed(() => this.servicios().filter((s) => s.activo).length);
  readonly barberosActivos = computed(() => this.barberos().filter((b) => b.activo).length);

  /** Id de la entidad con una mutación en curso (p. ej. "servicio-3"), para deshabilitar controles. */
  readonly ocupadoId = signal<string | null>(null);
  /** Fotos de barbero que fallaron al cargar: se muestra el monograma como respaldo. */
  private readonly fotosRotas = signal<ReadonlySet<number>>(new Set());

  // Referencias de diálogos
  private readonly dlgServicio = viewChild.required<ElementRef<HTMLDialogElement>>('dlgServicio');
  private readonly dlgEliminarServicio =
    viewChild.required<ElementRef<HTMLDialogElement>>('dlgEliminarServicio');
  private readonly dlgBarbero = viewChild.required<ElementRef<HTMLDialogElement>>('dlgBarbero');
  private readonly dlgAcceso = viewChild.required<ElementRef<HTMLDialogElement>>('dlgAcceso');
  private readonly dlgEliminarBarbero =
    viewChild.required<ElementRef<HTMLDialogElement>>('dlgEliminarBarbero');
  private readonly btnCancelarEliminarServicio =
    viewChild<ElementRef<HTMLButtonElement>>('btnCancelarEliminarServicio');
  private readonly btnCancelarEliminarBarbero =
    viewChild<ElementRef<HTMLButtonElement>>('btnCancelarEliminarBarbero');

  // ------------------------------ Formulario de servicio ------------------------------
  readonly editandoServicioId = signal<number | null>(null);
  readonly fNombre = signal('');
  readonly fDescripcion = signal('');
  readonly fPrecio = signal('');
  readonly fDuracion = signal('');
  readonly fCategoria = signal('');
  readonly fImagenUrl = signal('');
  readonly fOrden = signal('1');
  readonly fActivo = signal(true);
  readonly fBarberos = signal<number[]>([]);
  readonly intentoServicio = signal(false);
  readonly errorServicio = signal<string | null>(null);
  readonly guardandoServicio = signal(false);

  readonly servicioAEliminar = signal<ServicioAdmin | null>(null);
  readonly errorEliminarServicio = signal<string | null>(null);
  readonly eliminandoServicio = signal(false);

  readonly precioNum = computed(() => parsearNumero(this.fPrecio()));
  readonly duracionNum = computed(() => parsearNumero(this.fDuracion()));
  readonly ordenNum = computed(() => parsearNumero(this.fOrden()));
  readonly tituloFormServicio = computed(() =>
    this.editandoServicioId() !== null ? 'Editar servicio' : 'Nuevo servicio',
  );

  readonly errorNombre = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    const valor = this.fNombre().trim();
    if (!valor) return 'Escribe un nombre para el servicio.';
    if (valor.length > 120) return 'El nombre no puede superar los 120 caracteres.';
    return null;
  });
  readonly errorDescripcion = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    if (this.fDescripcion().trim().length > 500) {
      return 'La descripción no puede superar los 500 caracteres.';
    }
    return null;
  });
  readonly errorPrecio = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    if (this.fPrecio().trim() === '') return 'Ingresa el precio del servicio.';
    if (!precioConDecimalesValidos(this.fPrecio())) {
      return 'Ingresa un precio válido con hasta 2 decimales.';
    }
    const precio = this.precioNum();
    if (precio === null) return 'Ingresa un precio válido.';
    if (precio < 0) return 'El precio no puede ser negativo.';
    if (precio > 99999999.99) return 'El precio máximo es S/ 99,999,999.99.';
    return null;
  });
  readonly errorDuracion = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    const duracion = this.duracionNum();
    if (duracion === null || !Number.isInteger(duracion) || duracion < 5 || duracion > 240) {
      return 'Ingresa una duración entre 5 y 240 minutos.';
    }
    return null;
  });
  readonly errorCategoria = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    if (this.fCategoria().trim().length > 60) {
      return 'La categoría no puede superar los 60 caracteres.';
    }
    return null;
  });
  readonly errorImagenUrl = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    if (this.fImagenUrl().trim().length > 255) {
      return 'La URL de imagen no puede superar los 255 caracteres.';
    }
    return null;
  });
  readonly errorOrden = computed<string | null>(() => {
    if (!this.intentoServicio()) return null;
    const orden = this.ordenNum();
    if (orden === null || !Number.isInteger(orden) || orden < 0 || orden > 9999) {
      return 'Ingresa un orden entre 0 y 9999.';
    }
    return null;
  });

  // ------------------------------ Formulario de barbero ------------------------------
  readonly editandoBarberoId = signal<number | null>(null);
  readonly bNombre = signal('');
  readonly bFotoUrl = signal('');
  readonly bOrden = signal('1');
  readonly bActivo = signal(true);
  readonly bServicios = signal<number[]>([]);
  readonly intentoBarbero = signal(false);
  readonly errorBarbero = signal<string | null>(null);
  readonly guardandoBarbero = signal(false);
  readonly tituloFormBarbero = computed(() =>
    this.editandoBarberoId() !== null ? 'Editar barbero' : 'Nuevo barbero',
  );
  readonly ordenBarberoNum = computed(() => parsearNumero(this.bOrden()));

  readonly errorNombreBarbero = computed<string | null>(() => {
    if (!this.intentoBarbero()) return null;
    const valor = this.bNombre().trim();
    if (!valor) return 'Escribe el nombre del barbero.';
    if (valor.length > 120) return 'El nombre no puede superar los 120 caracteres.';
    return null;
  });
  readonly errorFotoBarbero = computed<string | null>(() => {
    if (!this.intentoBarbero()) return null;
    if (this.bFotoUrl().trim().length > 255) {
      return 'La URL de la foto no puede superar los 255 caracteres.';
    }
    return null;
  });
  readonly errorOrdenBarbero = computed<string | null>(() => {
    if (!this.intentoBarbero()) return null;
    const orden = this.ordenBarberoNum();
    if (orden === null || !Number.isInteger(orden) || orden < 0 || orden > 9999) {
      return 'Ingresa un orden entre 0 y 9999.';
    }
    return null;
  });

  readonly barberoAEliminar = signal<BarberoAdmin | null>(null);
  readonly errorEliminarBarbero = signal<string | null>(null);
  readonly eliminandoBarbero = signal(false);

  // ------------------------------ Acceso del barbero ------------------------------
  readonly barberoAcceso = signal<BarberoAdmin | null>(null);
  readonly aCorreo = signal('');
  readonly aContrasena = signal('');
  readonly mostrarContrasenaAcceso = signal(false);
  readonly intentoAcceso = signal(false);
  readonly errorAcceso = signal<string | null>(null);
  readonly guardandoAcceso = signal(false);
  readonly tituloAcceso = computed(() =>
    this.barberoAcceso()?.acceso ? 'Actualizar acceso' : 'Crear acceso',
  );

  readonly errorCorreoAcceso = computed<string | null>(() => {
    if (!this.intentoAcceso()) return null;
    const valor = this.aCorreo().trim();
    if (!valor) return 'Ingresa el correo de acceso.';
    if (valor.length > 254) return 'El correo no puede superar los 254 caracteres.';
    if (!correoValido(valor)) return 'Ingresa un correo electrónico válido.';
    return null;
  });
  readonly errorContrasenaAcceso = computed<string | null>(() => {
    if (!this.intentoAcceso()) return null;
    const valor = this.aContrasena();
    if (!valor) return 'Ingresa una contraseña.';
    if (valor.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
    if (valor.length > 200) return 'La contraseña no puede superar los 200 caracteres.';
    return null;
  });

  ngOnInit(): void {
    void this.cargar();
    void this.cargarAccesos();
  }

  async cargar(): Promise<void> {
    try {
      await this.catalogo.cargarTodo();
    } catch {
      // El mensaje queda en errorCarga() y la pantalla muestra el aviso con "Reintentar".
    }
  }

  async cargarAccesos(): Promise<void> {
    this.cargandoAccesos.set(true);
    this.errorAccesos.set(null);
    try {
      this.accesos.set(await this.accesosSrv.recientes());
    } catch (error) {
      this.errorAccesos.set(
        mensajeErrorApi(error, 'No se pudieron cargar los accesos recientes.'),
      );
    } finally {
      this.cargandoAccesos.set(false);
    }
  }

  formatearAcceso(fecha: string): string {
    if (!fecha || fecha.length < 16) return fecha;
    return `${fecha.slice(8, 10)}/${fecha.slice(5, 7)} · ${fecha.slice(11, 16)}`;
  }

  rolAcceso(rol: string | null): string {
    if (rol === 'DUENO') return 'Dueño';
    if (rol === 'BARBERO') return 'Barbero';
    return rol ?? 'Usuario';
  }

  /* -------------------------------- Tabs --------------------------------- */

  cambiarTab(tab: TabAdmin): void {
    this.tab.set(tab);
  }

  alPresionarTab(evento: KeyboardEvent, tab: TabAdmin): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    let destino: TabAdmin;
    if (evento.key === 'Home') destino = 'servicios';
    else if (evento.key === 'End') destino = 'equipo';
    else destino = tab === 'servicios' ? 'equipo' : 'servicios';
    this.tab.set(destino);
    setTimeout(() => document.getElementById('tab-' + destino)?.focus(), 0);
  }

  /* ------------------------------ Presentación ------------------------------ */

  inicialDe(nombre: string): string {
    const limpio = nombre.trim();
    return limpio ? limpio.charAt(0).toUpperCase() : 'B';
  }

  tonoDe(barbero: BarberoAdmin): TonoBarbero {
    const tonos: TonoBarbero[] = ['lima', 'ambar', 'papel'];
    return tonos[(Math.max(1, barbero.id) - 1) % tonos.length];
  }

  mostrarFoto(barbero: BarberoAdmin): boolean {
    return !!barbero.fotoUrl && !this.fotosRotas().has(barbero.id);
  }

  marcarFotoRota(id: number): void {
    this.fotosRotas.update((actuales) => new Set(actuales).add(id));
  }

  iconoDeServicio(servicio: ServicioAdmin): IconoServicio {
    const nombre = servicio.nombre.toLowerCase();
    if (nombre.includes('ceja')) return 'cejas';
    if (nombre.includes('niño') || nombre.includes('nino') || nombre.includes('kids')) return 'nino';
    if (nombre.includes('fade') || nombre.includes('degrad')) return 'fade';
    if (nombre.includes('barba') && nombre.includes('corte')) return 'combo';
    if (nombre.includes('barba') || nombre.includes('afeit')) return 'navaja';
    return 'tijera';
  }

  barberosDe(servicio: ServicioAdmin): BarberoAdmin[] {
    return this.barberos().filter((b) => servicio.barberosIds.includes(b.id));
  }

  serviciosDe(barbero: BarberoAdmin): ServicioAdmin[] {
    return this.servicios().filter((s) => barbero.serviciosIds.includes(s.id));
  }

  private siguienteOrdenServicio(): number {
    return this.servicios().reduce((max, s) => Math.max(max, s.orden), 0) + 1;
  }

  private siguienteOrdenBarbero(): number {
    return this.barberos().reduce((max, b) => Math.max(max, b.orden), 0) + 1;
  }

  /* ------------------------------ Servicios ------------------------------ */

  async alternarActivo(servicio: ServicioAdmin): Promise<void> {
    if (this.ocupadoId() !== null) return;
    const nuevoEstado = !servicio.activo;
    this.ocupadoId.set(`servicio-${servicio.id}`);
    try {
      await this.catalogo.actualizarServicio(servicio.id, this.payloadDeServicio(servicio, nuevoEstado));
      this.toast.mostrar(
        nuevoEstado
          ? `${servicio.nombre} quedó activo y ya se puede reservar en línea.`
          : `${servicio.nombre} quedó inactivo: no aparece en la landing ni en la reserva.`,
        'exito',
      );
    } catch (error) {
      this.toast.mostrar(
        mensajeErrorApi(error, 'No se pudo cambiar el estado del servicio.'),
        'alerta',
      );
    } finally {
      this.ocupadoId.set(null);
    }
  }

  private payloadDeServicio(servicio: ServicioAdmin, activo: boolean): ServicioAdminPayload {
    return {
      nombre: servicio.nombre,
      descripcion: servicio.descripcion,
      precio: servicio.precio,
      duracionMin: servicio.duracionMin,
      categoria: servicio.categoria,
      imagenUrl: servicio.imagenUrl,
      activo,
      orden: servicio.orden,
      barberosIds: [...servicio.barberosIds],
    };
  }

  abrirNuevoServicio(): void {
    this.editandoServicioId.set(null);
    this.fNombre.set('');
    this.fDescripcion.set('');
    this.fPrecio.set('');
    this.fDuracion.set('30');
    this.fCategoria.set('');
    this.fImagenUrl.set('');
    this.fOrden.set(String(this.siguienteOrdenServicio()));
    this.fActivo.set(true);
    this.fBarberos.set([]);
    this.intentoServicio.set(false);
    this.errorServicio.set(null);
    this.dlgServicio().nativeElement.showModal();
  }

  abrirEditarServicio(servicio: ServicioAdmin): void {
    this.editandoServicioId.set(servicio.id);
    this.fNombre.set(servicio.nombre);
    this.fDescripcion.set(servicio.descripcion ?? '');
    this.fPrecio.set(String(servicio.precio));
    this.fDuracion.set(String(servicio.duracionMin));
    this.fCategoria.set(servicio.categoria ?? '');
    this.fImagenUrl.set(servicio.imagenUrl ?? '');
    this.fOrden.set(String(servicio.orden));
    this.fActivo.set(servicio.activo);
    this.fBarberos.set([...servicio.barberosIds]);
    this.intentoServicio.set(false);
    this.errorServicio.set(null);
    this.dlgServicio().nativeElement.showModal();
  }

  cerrarServicio(): void {
    this.dlgServicio().nativeElement.close();
  }

  alCerrarServicio(): void {
    this.intentoServicio.set(false);
    this.errorServicio.set(null);
  }

  alCambiarTexto(campo: 'nombre' | 'descripcion' | 'precio' | 'duracion' | 'categoria' | 'imagen' | 'orden', evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    switch (campo) {
      case 'nombre':
        this.fNombre.set(valor);
        break;
      case 'descripcion':
        this.fDescripcion.set(valor);
        break;
      case 'precio':
        this.fPrecio.set(valor);
        break;
      case 'duracion':
        this.fDuracion.set(valor);
        break;
      case 'categoria':
        this.fCategoria.set(valor);
        break;
      case 'imagen':
        this.fImagenUrl.set(valor);
        break;
      case 'orden':
        this.fOrden.set(valor);
        break;
    }
  }

  alCambiarActivo(evento: Event): void {
    this.fActivo.set((evento.target as HTMLInputElement).checked);
  }

  estaMarcadoBarbero(barberoId: number): boolean {
    return this.fBarberos().includes(barberoId);
  }

  alternarBarberoForm(barberoId: number): void {
    this.fBarberos.update((ids) =>
      ids.includes(barberoId) ? ids.filter((id) => id !== barberoId) : [...ids, barberoId],
    );
  }

  async guardarServicio(): Promise<void> {
    if (this.guardandoServicio()) return;
    this.intentoServicio.set(true);
    this.errorServicio.set(null);
    const errores: Array<[string | null, string]> = [
      [this.errorNombre(), 'sf-nombre'],
      [this.errorDescripcion(), 'sf-descripcion'],
      [this.errorPrecio(), 'sf-precio'],
      [this.errorDuracion(), 'sf-duracion'],
      [this.errorCategoria(), 'sf-categoria'],
      [this.errorImagenUrl(), 'sf-imagen'],
      [this.errorOrden(), 'sf-orden'],
    ];
    const primero = errores.find(([mensaje]) => mensaje !== null);
    if (primero) {
      setTimeout(() => document.getElementById(primero[1])?.focus(), 0);
      return;
    }

    const payload: ServicioAdminPayload = {
      nombre: this.fNombre().trim(),
      descripcion: textoOpcional(this.fDescripcion()),
      precio: Math.round((this.precioNum() ?? 0) * 100) / 100,
      duracionMin: Math.round(this.duracionNum() ?? 0),
      categoria: textoOpcional(this.fCategoria()),
      imagenUrl: textoOpcional(this.fImagenUrl()),
      activo: this.fActivo(),
      orden: Math.round(this.ordenNum() ?? 0),
      barberosIds: [...this.fBarberos()],
    };

    const editandoId = this.editandoServicioId();
    this.guardandoServicio.set(true);
    try {
      if (editandoId !== null) {
        await this.catalogo.actualizarServicio(editandoId, payload);
        this.cerrarServicio();
        this.toast.mostrar(
          `Servicio actualizado: ${payload.nombre}. Los cambios ya se reflejan en el catálogo.`,
          'exito',
        );
      } else {
        await this.catalogo.crearServicio(payload);
        this.cerrarServicio();
        this.toast.mostrar(`Servicio creado: ${payload.nombre}.`, 'exito');
      }
    } catch (error) {
      this.errorServicio.set(mensajeErrorApi(error, 'No se pudo guardar el servicio.'));
    } finally {
      this.guardandoServicio.set(false);
    }
  }

  abrirEliminarServicio(servicio: ServicioAdmin): void {
    this.servicioAEliminar.set(servicio);
    this.errorEliminarServicio.set(null);
    this.dlgEliminarServicio().nativeElement.showModal();
    setTimeout(() => this.btnCancelarEliminarServicio()?.nativeElement.focus(), 60);
  }

  cerrarEliminarServicio(): void {
    this.dlgEliminarServicio().nativeElement.close();
  }

  alCerrarEliminarServicio(): void {
    this.servicioAEliminar.set(null);
    this.errorEliminarServicio.set(null);
  }

  async confirmarEliminarServicio(): Promise<void> {
    const servicio = this.servicioAEliminar();
    if (!servicio || this.eliminandoServicio()) return;
    this.errorEliminarServicio.set(null);
    this.eliminandoServicio.set(true);
    try {
      await this.catalogo.eliminarServicio(servicio.id);
      this.cerrarEliminarServicio();
      this.toast.mostrar(`Servicio eliminado: ${servicio.nombre}.`, 'info');
    } catch (error) {
      this.errorEliminarServicio.set(
        mensajeErrorApi(error, 'No se pudo eliminar el servicio.'),
      );
    } finally {
      this.eliminandoServicio.set(false);
    }
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  /* -------------------------------- Equipo ------------------------------- */

  async alternarBarbero(barbero: BarberoAdmin): Promise<void> {
    if (this.ocupadoId() !== null) return;
    const nuevoEstado = !barbero.activo;
    this.ocupadoId.set(`barbero-${barbero.id}`);
    try {
      await this.catalogo.actualizarBarbero(
        barbero.id,
        this.payloadDeBarbero(barbero, nuevoEstado),
      );
      this.toast.mostrar(
        nuevoEstado
          ? `${barbero.nombre} quedó disponible para recibir reservas en línea.`
          : `${barbero.nombre} quedó inactivo: no aparecerá como opción al reservar.`,
        'exito',
      );
    } catch (error) {
      this.toast.mostrar(
        mensajeErrorApi(error, 'No se pudo cambiar el estado del barbero.'),
        'alerta',
      );
    } finally {
      this.ocupadoId.set(null);
    }
  }

  private payloadDeBarbero(barbero: BarberoAdmin, activo: boolean): BarberoAdminPayload {
    return {
      nombre: barbero.nombre,
      fotoUrl: barbero.fotoUrl,
      activo,
      orden: barbero.orden,
      serviciosIds: [...barbero.serviciosIds],
    };
  }

  abrirNuevoBarbero(): void {
    this.editandoBarberoId.set(null);
    this.bNombre.set('');
    this.bFotoUrl.set('');
    this.bOrden.set(String(this.siguienteOrdenBarbero()));
    this.bActivo.set(true);
    this.bServicios.set([]);
    this.intentoBarbero.set(false);
    this.errorBarbero.set(null);
    this.dlgBarbero().nativeElement.showModal();
  }

  abrirEditarBarbero(barbero: BarberoAdmin): void {
    this.editandoBarberoId.set(barbero.id);
    this.bNombre.set(barbero.nombre);
    this.bFotoUrl.set(barbero.fotoUrl ?? '');
    this.bOrden.set(String(barbero.orden));
    this.bActivo.set(barbero.activo);
    this.bServicios.set([...barbero.serviciosIds]);
    this.intentoBarbero.set(false);
    this.errorBarbero.set(null);
    this.dlgBarbero().nativeElement.showModal();
  }

  cerrarBarbero(): void {
    this.dlgBarbero().nativeElement.close();
  }

  alCerrarBarbero(): void {
    this.intentoBarbero.set(false);
    this.errorBarbero.set(null);
  }

  alCambiarTextoBarbero(campo: 'nombre' | 'foto' | 'orden', evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (campo === 'nombre') this.bNombre.set(valor);
    else if (campo === 'foto') this.bFotoUrl.set(valor);
    else this.bOrden.set(valor);
  }

  alCambiarActivoBarbero(evento: Event): void {
    this.bActivo.set((evento.target as HTMLInputElement).checked);
  }

  estaMarcadoServicio(servicioId: number): boolean {
    return this.bServicios().includes(servicioId);
  }

  alternarServicioForm(servicioId: number): void {
    this.bServicios.update((ids) =>
      ids.includes(servicioId) ? ids.filter((id) => id !== servicioId) : [...ids, servicioId],
    );
  }

  async guardarBarbero(): Promise<void> {
    if (this.guardandoBarbero()) return;
    this.intentoBarbero.set(true);
    this.errorBarbero.set(null);
    const errores: Array<[string | null, string]> = [
      [this.errorNombreBarbero(), 'bf-nombre'],
      [this.errorFotoBarbero(), 'bf-foto'],
      [this.errorOrdenBarbero(), 'bf-orden'],
    ];
    const primero = errores.find(([mensaje]) => mensaje !== null);
    if (primero) {
      setTimeout(() => document.getElementById(primero[1])?.focus(), 0);
      return;
    }

    const payload: BarberoAdminPayload = {
      nombre: this.bNombre().trim(),
      fotoUrl: textoOpcional(this.bFotoUrl()),
      activo: this.bActivo(),
      orden: Math.round(this.ordenBarberoNum() ?? 0),
      serviciosIds: [...this.bServicios()],
    };

    const editandoId = this.editandoBarberoId();
    this.guardandoBarbero.set(true);
    try {
      if (editandoId !== null) {
        await this.catalogo.actualizarBarbero(editandoId, payload);
        this.cerrarBarbero();
        this.toast.mostrar(`Barbero actualizado: ${payload.nombre}.`, 'exito');
      } else {
        await this.catalogo.crearBarbero(payload);
        this.cerrarBarbero();
        this.toast.mostrar(`Barbero creado: ${payload.nombre}.`, 'exito');
      }
    } catch (error) {
      this.errorBarbero.set(mensajeErrorApi(error, 'No se pudo guardar el barbero.'));
    } finally {
      this.guardandoBarbero.set(false);
    }
  }

  abrirEliminarBarbero(barbero: BarberoAdmin): void {
    this.barberoAEliminar.set(barbero);
    this.errorEliminarBarbero.set(null);
    this.dlgEliminarBarbero().nativeElement.showModal();
    setTimeout(() => this.btnCancelarEliminarBarbero()?.nativeElement.focus(), 60);
  }

  cerrarEliminarBarbero(): void {
    this.dlgEliminarBarbero().nativeElement.close();
  }

  alCerrarEliminarBarbero(): void {
    this.barberoAEliminar.set(null);
    this.errorEliminarBarbero.set(null);
  }

  async confirmarEliminarBarbero(): Promise<void> {
    const barbero = this.barberoAEliminar();
    if (!barbero || this.eliminandoBarbero()) return;
    this.errorEliminarBarbero.set(null);
    this.eliminandoBarbero.set(true);
    try {
      await this.catalogo.eliminarBarbero(barbero.id);
      this.cerrarEliminarBarbero();
      this.toast.mostrar(`Barbero eliminado: ${barbero.nombre}.`, 'info');
    } catch (error) {
      this.errorEliminarBarbero.set(
        mensajeErrorApi(error, 'No se pudo eliminar al barbero.'),
      );
    } finally {
      this.eliminandoBarbero.set(false);
    }
  }

  /* -------------------------------- Acceso ------------------------------- */

  abrirAcceso(barbero: BarberoAdmin): void {
    this.barberoAcceso.set(barbero);
    this.aCorreo.set(barbero.acceso?.correo ?? '');
    this.aContrasena.set('');
    this.mostrarContrasenaAcceso.set(false);
    this.intentoAcceso.set(false);
    this.errorAcceso.set(null);
    this.dlgAcceso().nativeElement.showModal();
  }

  cerrarAcceso(): void {
    this.dlgAcceso().nativeElement.close();
  }

  alCerrarAcceso(): void {
    this.intentoAcceso.set(false);
    this.errorAcceso.set(null);
    this.aContrasena.set('');
  }

  alCambiarCorreoAcceso(evento: Event): void {
    this.aCorreo.set((evento.target as HTMLInputElement).value);
  }

  alCambiarContrasenaAcceso(evento: Event): void {
    this.aContrasena.set((evento.target as HTMLInputElement).value);
  }

  alternarMostrarContrasenaAcceso(): void {
    this.mostrarContrasenaAcceso.update((visible) => !visible);
  }

  async guardarAcceso(): Promise<void> {
    const barbero = this.barberoAcceso();
    if (!barbero || this.guardandoAcceso()) return;
    this.intentoAcceso.set(true);
    this.errorAcceso.set(null);
    const errores: Array<[string | null, string]> = [
      [this.errorCorreoAcceso(), 'af-correo'],
      [this.errorContrasenaAcceso(), 'af-contrasena'],
    ];
    const primero = errores.find(([mensaje]) => mensaje !== null);
    if (primero) {
      setTimeout(() => document.getElementById(primero[1])?.focus(), 0);
      return;
    }

    this.guardandoAcceso.set(true);
    try {
      const acceso = await this.catalogo.guardarAcceso(barbero.id, {
        correo: this.aCorreo().trim(),
        contrasena: this.aContrasena(),
      });
      const teniaAcceso = !!barbero.acceso;
      this.cerrarAcceso();
      this.toast.mostrar(
        teniaAcceso
          ? `Acceso actualizado para ${barbero.nombre}: ${acceso.correo}.`
          : `Acceso creado para ${barbero.nombre}: ya puede ingresar con ${acceso.correo}.`,
        'exito',
      );
    } catch (error) {
      this.errorAcceso.set(mensajeErrorApi(error, 'No se pudo guardar el acceso.'));
    } finally {
      this.guardandoAcceso.set(false);
    }
  }
}
