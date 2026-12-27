import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { calcularCarriles, resumirCitas, tiraDeSieteDias, type CarrilCita } from '../../core/agenda-util';
import { CatalogoAdminService, mensajeErrorApi } from '../../core/catalogo-admin.service';
import {
  AccionCitaAdmin,
  CitaAdmin,
  CitasAdminService,
} from '../../core/citas-admin.service';
import { FidelidadAdminService } from '../../core/fidelidad-admin.service';
import {
  accionRapidaCita,
  claseChipEstado,
  esEstadoCerrado,
  esTelefonoSinVerificar,
  etiquetaEstadoCita,
  iconoEstadoCita,
  mensajeExitoAccion,
} from '../../core/estados-cita';
import {
  diaNumero,
  formatearFechaCompleta,
  formatearFechaLarga,
  formatearSoles,
  inicialDe,
  nombreDia,
  nombreMes,
  sumarDias,
} from '../../core/formatos';
import { fechaDeLocal, fechaEnLima, horaDeLocal, horaEnLima, minutosDeHora } from '../../core/tiempo-lima';
import { ToastService } from '../../core/toast.service';
import { Icono } from '../../shared/icono';
import { ResenaDialog } from '../../shared/resena-dialog';
import { CitaDetalle } from './cita-detalle';
import { NuevaCitaDialog } from './nueva-cita';
import { ReprogramarDialog } from './reprogramar-cita';

interface CitaConCarril {
  cita: CitaAdmin;
  carril: CarrilCita;
}

interface ColumnaAgenda {
  barbero: { id: number; nombre: string };
  inicial: string;
  cantidad: number;
  tieneAtencion: boolean;
  citas: CitaConCarril[];
}

interface EjeHorario {
  inicioMin: number;
  finMin: number;
  altoTotal: number;
  horas: { label: string; top: number }[];
}

/**
 * Agenda real del dueño (/admin/agenda). Mobile primero: navegación por fecha con tira de 7 días,
 * filtro por barbero, resumen, banner "En atención ahora", lista cronológica de tarjetas táctiles
 * con acción rápida, botón "Nueva cita" en la cabecera y detalle en bottom sheet. En escritorio (≥1024 px):
 * calendario de columnas por barbero con eje coherente al horario del día, bloques posicionados,
 * carriles lado a lado cuando dos citas se cruzan y línea "ahora" solo si la fecha es hoy.
 */
@Component({
  selector: 'app-agenda',
  imports: [RouterLink, Icono, CitaDetalle, NuevaCitaDialog, ReprogramarDialog, ResenaDialog],
  templateUrl: './agenda.html',
  styleUrl: './agenda.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Agenda {
  private readonly citasService = inject(CitasAdminService);
  private readonly catalogo = inject(CatalogoAdminService);
  private readonly fidelidadSvc = inject(FidelidadAdminService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  private readonly calScroll = viewChild<ElementRef<HTMLElement>>('calScroll');
  private readonly detalle = viewChild.required(CitaDetalle);
  private readonly nuevaCita = viewChild.required(NuevaCitaDialog);
  private readonly reprogramar = viewChild.required(ReprogramarDialog);
  private readonly resena = viewChild.required(ResenaDialog);

  /** Alto en píxeles de una hora en la grilla de escritorio. */
  readonly pxHora = 104;

  readonly fechaHoy = signal(fechaEnLima());
  readonly horaAhora = signal(horaEnLima());
  readonly fecha = signal(this.fechaHoy());
  readonly filtroBarbero = signal<number | null>(null);
  readonly ocupadoId = signal<number | null>(null);

  readonly agenda = this.citasService.agenda;
  readonly cargando = this.citasService.cargando;
  readonly error = this.citasService.error;

  readonly formatearSoles = formatearSoles;
  readonly inicialDe = inicialDe;
  readonly horaDeLocal = horaDeLocal;
  readonly etiquetaEstadoCita = etiquetaEstadoCita;
  readonly iconoEstadoCita = iconoEstadoCita;
  readonly claseChipEstado = claseChipEstado;
  readonly accionRapidaCita = accionRapidaCita;
  readonly esEstadoCerrado = esEstadoCerrado;
  readonly esTelefonoSinVerificar = esTelefonoSinVerificar;
  readonly formatearFechaCompleta = formatearFechaCompleta;

  // ---------------------------------------------------------------- Derivados

  readonly agendaVisible = computed(() => {
    const agenda = this.agenda();
    return agenda && agenda.fecha === this.fecha() ? agenda : null;
  });

  readonly esHoy = computed(() => this.fecha() === this.fechaHoy());
  readonly fechaLarga = computed(() => formatearFechaLarga(this.fecha()));
  readonly diaSemana = computed(() => nombreDia(this.fecha()));
  readonly diaNumero = computed(() => diaNumero(this.fecha()));
  readonly mes = computed(() => nombreMes(this.fecha()));
  readonly tiraDias = computed(() => tiraDeSieteDias(this.fecha(), this.fechaHoy()));

  readonly barberos = computed(
    () => this.agendaVisible()?.barberos ?? this.agenda()?.barberos ?? [],
  );

  readonly filtroValido = computed(() => {
    const filtro = this.filtroBarbero();
    if (filtro == null) return null;
    return this.barberos().some((barbero) => barbero.id === filtro) ? filtro : null;
  });

  readonly citasDia = computed(() => this.agendaVisible()?.citas ?? []);

  readonly citasFiltradas = computed(() => {
    const filtro = this.filtroValido();
    const citas = this.citasDia();
    return filtro == null ? citas : citas.filter((cita) => cita.barberoId === filtro);
  });

  readonly totalTodos = computed(() => this.citasDia().length);

  readonly conteoPorBarbero = computed(() => {
    const mapa = new Map<number, number>();
    for (const cita of this.citasDia()) {
      mapa.set(cita.barberoId, (mapa.get(cita.barberoId) ?? 0) + 1);
    }
    return mapa;
  });

  readonly resumen = computed(() => resumirCitas(this.citasFiltradas()));
  readonly enAtencion = computed(() =>
    this.citasFiltradas().filter((cita) => cita.estado === 'EN_ATENCION'),
  );
  readonly etiquetaFiltro = computed(() => {
    const filtro = this.filtroValido();
    return filtro == null
      ? null
      : (this.barberos().find((barbero) => barbero.id === filtro)?.nombre ?? null);
  });
  readonly horarioDia = computed(() => {
    const agenda = this.agendaVisible();
    if (!agenda || !agenda.horaInicio || !agenda.horaFin) return null;
    return `${agenda.horaInicio} – ${agenda.horaFin}`;
  });

  // ---------------------------------------------------------------- Escritorio

  readonly columnas = computed<ColumnaAgenda[]>(() => {
    const filtro = this.filtroValido();
    const barberos = filtro == null
      ? this.barberos()
      : this.barberos().filter((barbero) => barbero.id === filtro);
    const citas = this.citasDia();
    return barberos.map((barbero) => {
      const delBarbero = citas.filter((cita) => cita.barberoId === barbero.id);
      const carriles = calcularCarriles(delBarbero);
      return {
        barbero,
        inicial: inicialDe(barbero.nombre),
        cantidad: delBarbero.length,
        tieneAtencion: delBarbero.some((cita) => cita.estado === 'EN_ATENCION'),
        citas: delBarbero.map((cita) => ({
          cita,
          carril: carriles.get(cita.id) ?? { lane: 0, lanes: 1 },
        })),
      };
    });
  });

  readonly eje = computed<EjeHorario | null>(() => {
    const agenda = this.agendaVisible();
    if (!agenda) return null;
    let inicioMin: number | null = agenda.horaInicio ? minutosDeHora(agenda.horaInicio) : null;
    let finMin: number | null = agenda.horaFin ? minutosDeHora(agenda.horaFin) : null;
    for (const cita of agenda.citas) {
      const inicio = minutosDeHora(horaDeLocal(cita.inicio));
      let fin = minutosDeHora(horaDeLocal(cita.fin));
      if (fin <= inicio) fin += 24 * 60;
      if (inicioMin == null || inicio < inicioMin) inicioMin = inicio;
      if (finMin == null || fin > finMin) finMin = fin;
    }
    if (inicioMin == null || finMin == null || finMin <= inicioMin) return null;
    const inicioHora = Math.floor(inicioMin / 60) * 60;
    const finHora = Math.ceil(finMin / 60) * 60;
    const horas: { label: string; top: number }[] = [];
    for (let minuto = inicioHora; minuto <= finHora; minuto += 60) {
      horas.push({
        label: `${String(Math.floor(minuto / 60)).padStart(2, '0')}:00`,
        top: ((minuto - inicioHora) / 60) * this.pxHora,
      });
    }
    return {
      inicioMin: inicioHora,
      finMin: finHora,
      altoTotal: ((finHora - inicioHora) / 60) * this.pxHora,
      horas,
    };
  });

  readonly posicionAhora = computed<number | null>(() => {
    if (!this.esHoy()) return null;
    const eje = this.eje();
    if (!eje) return null;
    const minuto = minutosDeHora(this.horaAhora());
    if (minuto < eje.inicioMin || minuto > eje.finMin) return null;
    return ((minuto - eje.inicioMin) / 60) * this.pxHora;
  });

  constructor() {
    const temporizador = setInterval(() => {
      this.fechaHoy.set(fechaEnLima());
      this.horaAhora.set(horaEnLima());
    }, 30_000);
    this.destroyRef.onDestroy(() => clearInterval(temporizador));

    // Tras cargar una fecha, ubica el scroll de escritorio cerca de "ahora" o de la primera cita.
    effect(() => {
      const cargando = this.cargando();
      const agenda = this.agenda();
      if (!cargando && agenda && agenda.fecha === this.fecha()) {
        setTimeout(() => this.desplazarCalendario(), 0);
      }
    });

    const fechaQuery = this.route.snapshot.queryParamMap.get('fecha');
    if (fechaQuery && /^\d{4}-\d{2}-\d{2}$/.test(fechaQuery)) {
      this.fecha.set(fechaQuery);
    }
    void this.cargar();
  }

  // ---------------------------------------------------------------- Carga y navegación

  async cargar(): Promise<void> {
    try {
      await this.citasService.cargarAgenda(this.fecha());
      const agenda = this.citasService.agenda();
      const filtro = this.filtroBarbero();
      if (agenda && filtro != null && !agenda.barberos.some((barbero) => barbero.id === filtro)) {
        this.filtroBarbero.set(null);
      }
    } catch {
      // El mensaje de error queda expuesto por el servicio en `error`.
    }
  }

  recargarSilenciosa(): void {
    void this.cargar();
  }

  private async recargarYSincronizarDetalle(): Promise<void> {
    await this.cargar();
    const detalle = this.detalle();
    const citaDetalle = detalle.cita();
    if (!citaDetalle) return;
    const actual = this.citasDia().find((cita) => cita.id === citaDetalle.id);
    if (actual) {
      detalle.actualizarCita(actual);
    } else {
      detalle.cerrar();
    }
  }

  cambiarFecha(nueva: string): void {
    if (!nueva || nueva === this.fecha()) return;
    this.fecha.set(nueva);
    void this.cargar();
  }

  alElegirFecha(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (valor) {
      this.cambiarFecha(valor);
    }
  }

  irAnterior(): void {
    this.cambiarFecha(sumarDias(this.fecha(), -1));
  }

  irSiguiente(): void {
    this.cambiarFecha(sumarDias(this.fecha(), 1));
  }

  irHoy(): void {
    const hoy = fechaEnLima();
    this.fechaHoy.set(hoy);
    this.cambiarFecha(hoy);
  }

  seleccionarBarbero(id: number | null): void {
    this.filtroBarbero.set(id);
  }

  private desplazarCalendario(): void {
    const contenedor = this.calScroll()?.nativeElement;
    if (!contenedor) return;
    if (contenedor.scrollHeight <= contenedor.clientHeight + 8) {
      contenedor.scrollTop = 0;
      return;
    }
    const ahora = this.posicionAhora();
    if (ahora != null) {
      contenedor.scrollTop = Math.max(0, ahora - contenedor.clientHeight * 0.42);
      return;
    }
    const primera = this.columnas().flatMap((columna) => columna.citas)[0]?.cita;
    contenedor.scrollTop = primera ? Math.max(0, this.topCita(primera) - 24) : 0;
  }

  // ---------------------------------------------------------------- Helpers de vista

  tieneAviso(cita: CitaAdmin): boolean {
    return cita.estado === 'CONFIRMADA' && cita.avisoNoLlegaEn != null;
  }

  descripcionCita(cita: CitaAdmin): string {
    const bloqueo = esTelefonoSinVerificar(cita) ? ' Teléfono sin verificar.' : '';
    return `${horaDeLocal(cita.inicio)}, ${cita.cliente.nombre}, ${cita.servicioNombre}, con ${cita.barberoNombre}. ${etiquetaEstadoCita(cita.estado, this.tieneAviso(cita))}.${bloqueo} Abrir detalle de la cita.`;
  }

  topCita(cita: CitaAdmin): number {
    const eje = this.eje();
    if (!eje) return 0;
    const inicio = minutosDeHora(horaDeLocal(cita.inicio));
    return ((inicio - eje.inicioMin) / 60) * this.pxHora;
  }

  altoCita(cita: CitaAdmin): number {
    const inicio = minutosDeHora(horaDeLocal(cita.inicio));
    let fin = minutosDeHora(horaDeLocal(cita.fin));
    if (fin <= inicio) fin += 24 * 60;
    return Math.max(((fin - inicio) / 60) * this.pxHora - 3, 30);
  }

  posicionIzq(carril: CarrilCita): string {
    return `calc(${(carril.lane / carril.lanes) * 100}% + 3px)`;
  }

  anchoCarril(carril: CarrilCita): string {
    return `calc(${100 / carril.lanes}% - 6px)`;
  }

  // ---------------------------------------------------------------- Acciones

  abrirDetalle(cita: CitaAdmin): void {
    this.detalle().abrir(cita);
  }

  abrirNuevaCita(): void {
    const inicial = this.fecha() >= fechaEnLima() ? this.fecha() : fechaEnLima();
    this.nuevaCita().abrir(inicial);
  }

  alCrearCita(cita: CitaAdmin): void {
    const fechaCita = fechaDeLocal(cita.inicio);
    if (this.filtroBarbero() != null && this.filtroBarbero() !== cita.barberoId) {
      this.filtroBarbero.set(null);
    }
    this.fecha.set(fechaCita);
    this.toast.mostrar(
      `Cita creada: ${cita.cliente.nombre} · ${horaDeLocal(cita.inicio)} con ${cita.barberoNombre}.`,
      'exito',
    );
    void this.cargar();
  }

  alCitaCambiada(cita: CitaAdmin): void {
    this.citasService.actualizarCitaLocal(cita);
    void this.cargar();
    if (cita.estado === 'COMPLETADA') {
      void this.manejarFinalizada(cita);
    }
  }

  alPedirRecargarDetalle(): void {
    void this.recargarYSincronizarDetalle();
  }

  alPedirReprogramar(cita: CitaAdmin): void {
    this.reprogramar().abrir(cita);
  }

  alReprogramada(cita: CitaAdmin): void {
    const nuevaFecha = fechaDeLocal(cita.inicio);
    this.toast.mostrar(
      `Cita de ${cita.cliente.nombre} reprogramada: ${cita.inicio.slice(8, 10)}/${cita.inicio.slice(5, 7)} a las ${horaDeLocal(cita.inicio)} h.`,
      'exito',
    );
    const detalle = this.detalle();
    if (nuevaFecha !== this.fecha()) {
      detalle.cerrar();
      this.fecha.set(nuevaFecha);
      void this.cargar();
      return;
    }
    this.citasService.actualizarCitaLocal(cita);
    detalle.actualizarCita(cita);
    void this.cargar();
  }

  alRecargarDesdeReprogramar(): void {
    void this.recargarYSincronizarDetalle();
  }

  async ejecutarAccionRapida(cita: CitaAdmin, accion: AccionCitaAdmin): Promise<void> {
    if (this.ocupadoId() != null) return;
    this.ocupadoId.set(cita.id);
    try {
      const actualizada = await this.citasService.accionCita(cita.id, accion);
      this.citasService.actualizarCitaLocal(actualizada);
      if (accion === 'finalizar') {
        void this.manejarFinalizada(actualizada);
      } else {
        this.toast.mostrar(mensajeExitoAccion(accion, actualizada), 'exito');
      }
      void this.cargar();
    } catch (error) {
      this.toast.mostrar(mensajeErrorApi(error, 'No se pudo completar la acción.'), 'alerta');
      void this.cargar();
    } finally {
      this.ocupadoId.set(null);
    }
  }

  /**
   * Al finalizar una cita: si el negocio tiene `urlResena` configurada se abre el diálogo con
   * QR + link para pedir la reseña (y no se duplica el toast); si no, se mantiene el toast.
   * La consulta es solo UI: no modifica la cita, sellos ni auditoría.
   */
  private async manejarFinalizada(cita: CitaAdmin): Promise<void> {
    let url: string | null = null;
    try {
      url = (await this.fidelidadSvc.obtenerResena()).urlResena ?? null;
    } catch {
      url = null;
    }
    if (url) {
      const detalle = this.detalle();
      if (detalle.cita()?.id === cita.id) {
        detalle.cerrar();
      }
      this.resena().abrir(cita.cliente.nombre, url);
    } else {
      this.toast.mostrar(mensajeExitoAccion('finalizar', cita), 'exito');
    }
  }

  finalizarDesdeBanner(cita: CitaAdmin): void {
    void this.ejecutarAccionRapida(cita, 'finalizar');
  }

  /** Para el atributo aria-label de la tira de días. */
  etiquetaDia(iso: string): string {
    return formatearFechaCompleta(iso);
  }
}
