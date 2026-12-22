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
import { CatalogoAdminService, mensajeErrorApi } from '../../core/catalogo-admin.service';
import { formatearFechaCorta } from '../../core/formatos';
import {
  DiaEditable,
  FilaResumen,
  clonarDias,
  diasDesdeTramos,
  primerErrorId,
  resumenSemana,
  tramosDesdeDias,
  validarDias,
} from '../../core/horario-editor';
import {
  AgendaConfiguracion,
  BloqueoAdmin,
  BloqueoPayload,
  HorariosAdminService,
} from '../../core/horarios-admin.service';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';
import { EditorSemanal } from './editor-semanal';

type TabHorarios = 'negocio' | 'equipo' | 'bloqueos' | 'reglas';

type CampoNumeroRegla =
  | 'retencion'
  | 'antelacion'
  | 'horizonte'
  | 'ventana'
  | 'maxCitas'
  | 'umbral'
  | 'cooldown';

interface PestanaHorarios {
  id: TabHorarios;
  label: string;
}

function validarEntero(valor: string, min: number, max: number): string | null {
  const limpio = valor.trim();
  if (limpio === '') return 'Ingresa un valor.';
  if (!/^\d+$/.test(limpio)) return 'Ingresa un número entero.';
  const numero = Number(limpio);
  if (!Number.isInteger(numero) || numero < min || numero > max) {
    return `Ingresa un valor entre ${min} y ${max}.`;
  }
  return null;
}

/**
 * Pantalla /admin/horarios (solo DUENO): horario semanal del negocio, horario por barbero,
 * bloqueos y reglas de agenda contra la API real. Mobile-first: secciones por pestañas que
 * apilan el contenido a 390 px y usan dos columnas en escritorio.
 */
@Component({
  selector: 'app-admin-horarios',
  imports: [Icono, RouterLink, EditorSemanal],
  templateUrl: './horarios.html',
  styleUrl: './horarios.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminHorarios implements OnInit {
  private readonly horarios = inject(HorariosAdminService);
  private readonly catalogo = inject(CatalogoAdminService);
  private readonly toast = inject(ToastService);

  readonly tabs: readonly PestanaHorarios[] = [
    { id: 'negocio', label: 'Negocio' },
    { id: 'equipo', label: 'Equipo' },
    { id: 'bloqueos', label: 'Bloqueos' },
    { id: 'reglas', label: 'Reglas' },
  ];

  readonly tab = signal<TabHorarios>('negocio');

  readonly barberos = this.catalogo.barberos;
  readonly bloqueos = this.horarios.bloqueos;

  // ------------------------------ Carga inicial ------------------------------
  readonly cargandoInicial = signal(true);
  readonly cargado = signal(false);
  readonly errorInicial = signal<string | null>(null);

  // --------------------------- Horario del negocio ---------------------------
  readonly diasNegocio = signal<DiaEditable[]>(diasDesdeTramos([]));
  readonly intentoGuardarNegocio = signal(false);
  readonly erroresNegocio = computed<Record<number, string>>(() =>
    this.intentoGuardarNegocio() ? validarDias(this.diasNegocio()) : {},
  );
  readonly guardandoNegocio = signal(false);
  readonly errorGuardarNegocio = signal<string | null>(null);
  readonly negocioGuardado = signal(false);
  readonly negocioSucio = signal(false);
  readonly resumenNegocio = computed<FilaResumen[]>(() => resumenSemana(this.diasNegocio()));

  // ---------------------------- Horario del equipo ---------------------------
  readonly barberoSeleccionadoId = signal<number | null>(null);
  readonly barberoSeleccionado = computed(
    () => this.barberos().find((b) => b.id === this.barberoSeleccionadoId()) ?? null,
  );
  readonly diasBarbero = signal<DiaEditable[]>(diasDesdeTramos([]));
  readonly barberoCargado = signal(false);
  readonly cargandoHorarioBarbero = signal(false);
  readonly errorCargarBarbero = signal<string | null>(null);
  readonly barberoSinHorarioGuardado = signal(false);
  readonly intentoGuardarBarbero = signal(false);
  readonly erroresBarbero = computed<Record<number, string>>(() =>
    this.intentoGuardarBarbero() ? validarDias(this.diasBarbero()) : {},
  );
  readonly guardandoBarbero = signal(false);
  readonly errorGuardarBarbero = signal<string | null>(null);
  readonly barberoGuardado = signal(false);
  readonly barberoSucio = signal(false);
  readonly resumenBarbero = computed<FilaResumen[]>(() => resumenSemana(this.diasBarbero()));
  private solicitudBarbero = 0;

  // --------------------------- Reglas de agenda -----------------------------
  readonly fAgendaPublica = signal(true);
  readonly fGranularidad = signal('30');
  readonly fRetencion = signal('15');
  readonly fAntelacion = signal('60');
  readonly fHorizonte = signal('30');
  readonly fVentanaCancelacion = signal('120');
  readonly fMaxCitas = signal('1');
  readonly fUmbralNoShows = signal('2');
  readonly fCooldownResena = signal('60');

  readonly intentoGuardarReglas = signal(false);
  readonly guardandoReglas = signal(false);
  readonly errorGuardarReglas = signal<string | null>(null);
  readonly reglasGuardado = signal(false);
  readonly reglasSucio = signal(false);

  readonly errorGranularidad = computed<string | null>(() => {
    if (!this.intentoGuardarReglas()) return null;
    return ['15', '30', '60'].includes(this.fGranularidad())
      ? null
      : 'Elige 15, 30 o 60 minutos.';
  });
  readonly errorRetencion = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fRetencion(), 1, 120) : null,
  );
  readonly errorAntelacion = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fAntelacion(), 0, 1440) : null,
  );
  readonly errorHorizonte = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fHorizonte(), 1, 365) : null,
  );
  readonly errorVentana = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fVentanaCancelacion(), 0, 10080) : null,
  );
  readonly errorMaxCitas = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fMaxCitas(), 1, 10) : null,
  );
  readonly errorUmbral = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fUmbralNoShows(), 1, 20) : null,
  );
  readonly errorCooldown = computed<string | null>(() =>
    this.intentoGuardarReglas() ? validarEntero(this.fCooldownResena(), 0, 365) : null,
  );

  // -------------------------------- Bloqueos --------------------------------
  readonly bAlcance = signal('');
  readonly bInicio = signal('');
  readonly bFin = signal('');
  readonly bMotivo = signal('');
  readonly intentoCrearBloqueo = signal(false);
  readonly guardandoBloqueo = signal(false);
  readonly errorCrearBloqueo = signal<string | null>(null);
  readonly bloqueoCreado = signal(false);

  readonly erroresCrearBloqueo = computed<{
    alcance: string | null;
    inicio: string | null;
    fin: string | null;
    motivo: string | null;
  }>(() => {
    const resultado = { alcance: null as string | null, inicio: null as string | null, fin: null as string | null, motivo: null as string | null };
    if (!this.intentoCrearBloqueo()) return resultado;

    const alcance = this.bAlcance();
    if (alcance !== '' && !this.barberos().some((b) => b.id === Number(alcance))) {
      resultado.alcance = 'Elige un barbero válido o todo el negocio.';
    }
    const inicio = this.bInicio();
    const fin = this.bFin();
    if (!inicio) {
      resultado.inicio = 'Elige la fecha y hora de inicio.';
    }
    if (!fin) {
      resultado.fin = 'Elige la fecha y hora de fin.';
    }
    if (inicio && fin && new Date(inicio).getTime() >= new Date(fin).getTime()) {
      resultado.fin = 'La fecha y hora de fin debe ser posterior a la de inicio.';
    }
    const motivo = this.bMotivo().trim();
    if (!motivo) {
      resultado.motivo = 'Escribe el motivo del bloqueo.';
    } else if (motivo.length > 200) {
      resultado.motivo = 'El motivo no puede superar los 200 caracteres.';
    }
    return resultado;
  });
  readonly errorAlcance = computed(() => this.erroresCrearBloqueo().alcance);
  readonly errorInicio = computed(() => this.erroresCrearBloqueo().inicio);
  readonly errorFin = computed(() => this.erroresCrearBloqueo().fin);
  readonly errorMotivo = computed(() => this.erroresCrearBloqueo().motivo);

  readonly bloqueoAEliminar = signal<BloqueoAdmin | null>(null);
  readonly errorEliminarBloqueo = signal<string | null>(null);
  readonly eliminandoBloqueo = signal(false);

  private readonly dlgEliminarBloqueo =
    viewChild.required<ElementRef<HTMLDialogElement>>('dlgEliminarBloqueo');
  private readonly btnCancelarEliminarBloqueo =
    viewChild<ElementRef<HTMLButtonElement>>('btnCancelarEliminarBloqueo');

  ngOnInit(): void {
    void this.cargar();
  }

  // ------------------------------------------------------------------ Carga

  async cargar(): Promise<void> {
    this.cargandoInicial.set(true);
    this.errorInicial.set(null);
    try {
      await Promise.all([this.horarios.cargarTodo(), this.catalogo.cargarTodo()]);
      this.inicializarFormularios();
      this.cargado.set(true);
    } catch (error) {
      this.errorInicial.set(
        mensajeErrorApi(error, 'No se pudieron cargar los horarios. Revisa tu conexión e intenta nuevamente.'),
      );
    } finally {
      this.cargandoInicial.set(false);
    }
  }

  private inicializarFormularios(): void {
    this.diasNegocio.set(diasDesdeTramos(this.horarios.horarioNegocio()));
    this.intentoGuardarNegocio.set(false);
    this.negocioSucio.set(false);
    this.negocioGuardado.set(false);
    this.errorGuardarNegocio.set(null);
    this.inicializarReglas(this.horarios.configuracion());

    this.bAlcance.set('');
    this.bInicio.set('');
    this.bFin.set('');
    this.bMotivo.set('');
    this.intentoCrearBloqueo.set(false);
    this.errorCrearBloqueo.set(null);
    this.bloqueoCreado.set(false);

    const seleccionado = this.barberoSeleccionadoId();
    if (seleccionado !== null) {
      void this.cargarHorarioBarbero(seleccionado);
    } else if (this.tab() === 'equipo') {
      this.asegurarBarberoSeleccionado();
    }
  }

  // ------------------------------------------------------------------ Tabs

  cambiarTab(tab: TabHorarios): void {
    this.tab.set(tab);
    if (tab === 'equipo') {
      this.asegurarBarberoSeleccionado();
    }
  }

  alPresionarTab(evento: KeyboardEvent, tab: TabHorarios): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    let destino: TabHorarios;
    if (evento.key === 'Home') {
      destino = this.tabs[0].id;
    } else if (evento.key === 'End') {
      destino = this.tabs[this.tabs.length - 1].id;
    } else {
      const indice = this.tabs.findIndex((t) => t.id === tab);
      const paso = evento.key === 'ArrowRight' ? 1 : -1;
      destino = this.tabs[(indice + paso + this.tabs.length) % this.tabs.length].id;
    }
    this.cambiarTab(destino);
    setTimeout(() => document.getElementById('hor-tab-' + destino)?.focus(), 0);
  }

  // -------------------------------------------------------- Horario negocio

  alCambiarDiasNegocio(dias: DiaEditable[]): void {
    this.diasNegocio.set(dias);
    this.negocioSucio.set(true);
    this.negocioGuardado.set(false);
    this.errorGuardarNegocio.set(null);
  }

  async guardarNegocio(): Promise<void> {
    if (this.guardandoNegocio()) return;
    this.errorGuardarNegocio.set(null);
    this.intentoGuardarNegocio.set(true);
    const errores = validarDias(this.diasNegocio());
    if (Object.keys(errores).length > 0) {
      const id = primerErrorId('negocio', this.diasNegocio(), errores);
      if (id) setTimeout(() => document.getElementById(id)?.focus(), 0);
      return;
    }
    this.guardandoNegocio.set(true);
    try {
      const guardados = await this.horarios.guardarHorarioNegocio(tramosDesdeDias(this.diasNegocio()));
      this.diasNegocio.set(diasDesdeTramos(guardados));
      this.intentoGuardarNegocio.set(false);
      this.negocioSucio.set(false);
      this.negocioGuardado.set(true);
      this.toast.mostrar('Horario del negocio guardado.', 'exito');
    } catch (error) {
      this.errorGuardarNegocio.set(
        mensajeErrorApi(error, 'No se pudo guardar el horario del negocio.'),
      );
    } finally {
      this.guardandoNegocio.set(false);
    }
  }

  // --------------------------------------------------------- Horario equipo

  private asegurarBarberoSeleccionado(): void {
    if (this.barberoSeleccionadoId() !== null) return;
    const primero = this.barberos()[0];
    if (primero) {
      void this.seleccionarBarbero(primero.id);
    }
  }

  inicialDe(nombre: string): string {
    const limpio = nombre.trim();
    return limpio ? limpio.charAt(0).toUpperCase() : 'B';
  }

  async seleccionarBarbero(barberoId: number): Promise<void> {
    if (this.barberoSeleccionadoId() === barberoId && this.barberoCargado()) return;
    this.barberoSeleccionadoId.set(barberoId);
    await this.cargarHorarioBarbero(barberoId);
  }

  private async cargarHorarioBarbero(barberoId: number): Promise<void> {
    const token = ++this.solicitudBarbero;
    this.barberoCargado.set(false);
    this.cargandoHorarioBarbero.set(true);
    this.errorCargarBarbero.set(null);
    this.errorGuardarBarbero.set(null);
    this.intentoGuardarBarbero.set(false);
    this.barberoSucio.set(false);
    this.barberoGuardado.set(false);
    this.barberoSinHorarioGuardado.set(false);
    try {
      const tramos = await this.horarios.obtenerHorarioBarbero(barberoId);
      if (token !== this.solicitudBarbero) return;
      this.diasBarbero.set(diasDesdeTramos(tramos));
      this.barberoSinHorarioGuardado.set(tramos.length === 0);
      this.barberoCargado.set(true);
    } catch (error) {
      if (token !== this.solicitudBarbero) return;
      this.errorCargarBarbero.set(
        mensajeErrorApi(error, 'No se pudo cargar el horario del barbero.'),
      );
    } finally {
      if (token === this.solicitudBarbero) {
        this.cargandoHorarioBarbero.set(false);
      }
    }
  }

  reintentarHorarioBarbero(): void {
    const id = this.barberoSeleccionadoId();
    if (id !== null) void this.cargarHorarioBarbero(id);
  }

  alCambiarDiasBarbero(dias: DiaEditable[]): void {
    this.diasBarbero.set(dias);
    this.barberoSucio.set(true);
    this.barberoGuardado.set(false);
    this.errorGuardarBarbero.set(null);
  }

  copiarDelNegocio(): void {
    const barbero = this.barberoSeleccionado();
    if (!barbero || this.guardandoBarbero() || !this.barberoCargado()) return;
    this.diasBarbero.set(clonarDias(diasDesdeTramos(this.horarios.horarioNegocio())));
    this.intentoGuardarBarbero.set(false);
    this.errorGuardarBarbero.set(null);
    this.barberoGuardado.set(false);
    this.barberoSucio.set(true);
    const cantidad = this.horarios.horarioNegocio().length;
    this.toast.mostrar(
      cantidad === 0
        ? 'El negocio no tiene horario guardado: se copió con todos los días cerrados.'
        : `Se copió el horario guardado del negocio. Guarda para aplicarlo a ${barbero.nombre}.`,
      'info',
    );
  }

  async guardarBarbero(): Promise<void> {
    const barbero = this.barberoSeleccionado();
    if (!barbero || this.guardandoBarbero()) return;
    this.errorGuardarBarbero.set(null);
    this.intentoGuardarBarbero.set(true);
    const errores = validarDias(this.diasBarbero());
    if (Object.keys(errores).length > 0) {
      const id = primerErrorId(`barbero-${barbero.id}`, this.diasBarbero(), errores);
      if (id) setTimeout(() => document.getElementById(id)?.focus(), 0);
      return;
    }
    this.guardandoBarbero.set(true);
    try {
      const guardados = await this.horarios.guardarHorarioBarbero(
        barbero.id,
        tramosDesdeDias(this.diasBarbero()),
      );
      if (this.barberoSeleccionadoId() !== barbero.id) return;
      this.diasBarbero.set(diasDesdeTramos(guardados));
      this.barberoSinHorarioGuardado.set(guardados.length === 0);
      this.intentoGuardarBarbero.set(false);
      this.barberoSucio.set(false);
      this.barberoGuardado.set(true);
      this.toast.mostrar(`Horario de ${barbero.nombre} guardado.`, 'exito');
    } catch (error) {
      if (this.barberoSeleccionadoId() === barbero.id) {
        this.errorGuardarBarbero.set(
          mensajeErrorApi(error, `No se pudo guardar el horario de ${barbero.nombre}.`),
        );
      }
    } finally {
      this.guardandoBarbero.set(false);
    }
  }

  // ---------------------------------------------------------------- Reglas

  private inicializarReglas(config: AgendaConfiguracion | null): void {
    if (!config) return;
    this.fAgendaPublica.set(config.agendaPublicaActiva);
    this.fGranularidad.set(String(config.granularidadMin));
    this.fRetencion.set(String(config.retencionMin));
    this.fAntelacion.set(String(config.antelacionMinimaMin));
    this.fHorizonte.set(String(config.horizonteDias));
    this.fVentanaCancelacion.set(String(config.ventanaCancelacionMin));
    this.fMaxCitas.set(String(config.maxCitasActivasTelefono));
    this.fUmbralNoShows.set(String(config.umbralNoShows));
    this.fCooldownResena.set(String(config.resenaCooldownDias));
    this.intentoGuardarReglas.set(false);
    this.errorGuardarReglas.set(null);
    this.reglasSucio.set(false);
    this.reglasGuardado.set(false);
  }

  private marcarReglasSucias(): void {
    this.reglasSucio.set(true);
    this.reglasGuardado.set(false);
    this.errorGuardarReglas.set(null);
  }

  alternarAgendaPublica(): void {
    this.fAgendaPublica.update((valor) => !valor);
    this.marcarReglasSucias();
  }

  alCambiarGranularidad(evento: Event): void {
    this.fGranularidad.set((evento.target as HTMLSelectElement).value);
    this.marcarReglasSucias();
  }

  alCambiarNumero(campo: CampoNumeroRegla, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    switch (campo) {
      case 'retencion':
        this.fRetencion.set(valor);
        break;
      case 'antelacion':
        this.fAntelacion.set(valor);
        break;
      case 'horizonte':
        this.fHorizonte.set(valor);
        break;
      case 'ventana':
        this.fVentanaCancelacion.set(valor);
        break;
      case 'maxCitas':
        this.fMaxCitas.set(valor);
        break;
      case 'umbral':
        this.fUmbralNoShows.set(valor);
        break;
      case 'cooldown':
        this.fCooldownResena.set(valor);
        break;
    }
    this.marcarReglasSucias();
  }

  async guardarReglas(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.guardandoReglas()) return;
    this.errorGuardarReglas.set(null);
    this.intentoGuardarReglas.set(true);
    const errores: Array<[string | null, string]> = [
      [this.errorGranularidad(), 'rg-granularidad'],
      [this.errorRetencion(), 'rg-retencion'],
      [this.errorAntelacion(), 'rg-antelacion'],
      [this.errorHorizonte(), 'rg-horizonte'],
      [this.errorVentana(), 'rg-ventana'],
      [this.errorMaxCitas(), 'rg-max-citas'],
      [this.errorUmbral(), 'rg-umbral'],
      [this.errorCooldown(), 'rg-cooldown'],
    ];
    const primero = errores.find(([mensaje]) => mensaje !== null);
    if (primero) {
      setTimeout(() => document.getElementById(primero[1])?.focus(), 0);
      return;
    }

    const payload: AgendaConfiguracion = {
      agendaPublicaActiva: this.fAgendaPublica(),
      retencionMin: Number(this.fRetencion()),
      granularidadMin: Number(this.fGranularidad()),
      antelacionMinimaMin: Number(this.fAntelacion()),
      horizonteDias: Number(this.fHorizonte()),
      ventanaCancelacionMin: Number(this.fVentanaCancelacion()),
      maxCitasActivasTelefono: Number(this.fMaxCitas()),
      umbralNoShows: Number(this.fUmbralNoShows()),
      resenaCooldownDias: Number(this.fCooldownResena()),
    };

    this.guardandoReglas.set(true);
    try {
      const guardada = await this.horarios.guardarConfiguracion(payload);
      this.inicializarReglas(guardada);
      this.reglasGuardado.set(true);
      this.toast.mostrar('Reglas de agenda guardadas.', 'exito');
    } catch (error) {
      this.errorGuardarReglas.set(
        mensajeErrorApi(error, 'No se pudieron guardar las reglas de agenda.'),
      );
    } finally {
      this.guardandoReglas.set(false);
    }
  }

  // -------------------------------------------------------------- Bloqueos

  fechaCorta(isoLocal: string): string {
    return formatearFechaCorta(isoLocal.slice(0, 10));
  }

  horaDe(isoLocal: string): string {
    return isoLocal.slice(11, 16);
  }

  mismoDia(bloqueo: BloqueoAdmin): boolean {
    return bloqueo.inicio.slice(0, 10) === bloqueo.fin.slice(0, 10);
  }

  alCambiarAlcance(evento: Event): void {
    this.bAlcance.set((evento.target as HTMLSelectElement).value);
    this.bloqueoCreado.set(false);
    this.errorCrearBloqueo.set(null);
  }

  alCambiarInicio(evento: Event): void {
    this.bInicio.set((evento.target as HTMLInputElement).value);
    this.bloqueoCreado.set(false);
    this.errorCrearBloqueo.set(null);
  }

  alCambiarFin(evento: Event): void {
    this.bFin.set((evento.target as HTMLInputElement).value);
    this.bloqueoCreado.set(false);
    this.errorCrearBloqueo.set(null);
  }

  alCambiarMotivo(evento: Event): void {
    this.bMotivo.set((evento.target as HTMLInputElement).value);
    this.bloqueoCreado.set(false);
    this.errorCrearBloqueo.set(null);
  }

  async crearBloqueo(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.guardandoBloqueo()) return;
    this.errorCrearBloqueo.set(null);
    this.bloqueoCreado.set(false);
    this.intentoCrearBloqueo.set(true);
    const errores = this.erroresCrearBloqueo();
    if (errores.alcance || errores.inicio || errores.fin || errores.motivo) {
      const primero = errores.alcance
        ? 'bl-alcance'
        : errores.inicio
          ? 'bl-inicio'
          : errores.fin
            ? 'bl-fin'
            : 'bl-motivo';
      setTimeout(() => document.getElementById(primero)?.focus(), 0);
      return;
    }

    const payload: BloqueoPayload = {
      barberoId: this.bAlcance() === '' ? null : Number(this.bAlcance()),
      inicio: this.bInicio().slice(0, 16),
      fin: this.bFin().slice(0, 16),
      motivo: this.bMotivo().trim(),
    };

    this.guardandoBloqueo.set(true);
    try {
      await this.horarios.crearBloqueo(payload);
      this.bAlcance.set('');
      this.bInicio.set('');
      this.bFin.set('');
      this.bMotivo.set('');
      this.intentoCrearBloqueo.set(false);
      this.bloqueoCreado.set(true);
      this.toast.mostrar('Bloqueo creado.', 'exito');
    } catch (error) {
      this.errorCrearBloqueo.set(mensajeErrorApi(error, 'No se pudo crear el bloqueo.'));
    } finally {
      this.guardandoBloqueo.set(false);
    }
  }

  abrirEliminarBloqueo(bloqueo: BloqueoAdmin): void {
    this.bloqueoAEliminar.set(bloqueo);
    this.errorEliminarBloqueo.set(null);
    this.dlgEliminarBloqueo().nativeElement.showModal();
    setTimeout(() => this.btnCancelarEliminarBloqueo()?.nativeElement.focus(), 60);
  }

  cerrarEliminarBloqueo(): void {
    this.dlgEliminarBloqueo().nativeElement.close();
  }

  alCerrarEliminarBloqueo(): void {
    this.bloqueoAEliminar.set(null);
    this.errorEliminarBloqueo.set(null);
  }

  async confirmarEliminarBloqueo(): Promise<void> {
    const bloqueo = this.bloqueoAEliminar();
    if (!bloqueo || this.eliminandoBloqueo()) return;
    this.errorEliminarBloqueo.set(null);
    this.eliminandoBloqueo.set(true);
    try {
      await this.horarios.eliminarBloqueo(bloqueo.id);
      this.cerrarEliminarBloqueo();
      this.toast.mostrar('Bloqueo eliminado.', 'info');
    } catch (error) {
      this.errorEliminarBloqueo.set(mensajeErrorApi(error, 'No se pudo eliminar el bloqueo.'));
    } finally {
      this.eliminandoBloqueo.set(false);
    }
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }
}
