import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { mensajeErrorApi } from '../../core/catalogo-admin.service';
import { claseChipEstado, etiquetaEstadoCita, iconoEstadoCita } from '../../core/estados-cita';
import {
  EstadisticasAdminService,
  EstadisticasRespuesta,
} from '../../core/estadisticas-admin.service';
import {
  formatearFechaCorta,
  formatearFechaLarga,
  sumarDias,
} from '../../core/formatos';
import { EstadoCita } from '../../core/modelos';
import { fechaEnLima } from '../../core/tiempo-lima';
import { Icono } from '../../shared/icono';

type Preset = 'hoy' | '7d' | 'mes' | 'mes-anterior';
type DiaResumen = EstadisticasRespuesta['serieDiaria'][number];

const PRESETS: { id: Preset; etiqueta: string }[] = [
  { id: 'hoy', etiqueta: 'Hoy' },
  { id: '7d', etiqueta: '7 días' },
  { id: 'mes', etiqueta: 'Este mes' },
  { id: 'mes-anterior', etiqueta: 'Mes anterior' },
];

function rangoPreset(preset: Preset, hoy: string): { desde: string; hasta: string } {
  switch (preset) {
    case 'hoy':
      return { desde: hoy, hasta: hoy };
    case '7d':
      return { desde: sumarDias(hoy, -6), hasta: hoy };
    case 'mes':
      return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
    case 'mes-anterior': {
      const primerDiaMes = `${hoy.slice(0, 8)}01`;
      const ultimoMesAnterior = sumarDias(primerDiaMes, -1);
      return { desde: `${ultimoMesAnterior.slice(0, 8)}01`, hasta: ultimoMesAnterior };
    }
  }
}

function maximo(valores: number[]): number {
  return valores.reduce((max, valor) => (valor > max ? valor : max), 0);
}

/**
 * Estadísticas del negocio (/admin/estadisticas): ingresos estimados, servicios realizados,
 * desempeño por barbero, estados/origen de citas, demanda por día y hora, clientes y fidelidad.
 * Solo el dueño puede entrar (ruta con adminAuthGuard y endpoint /api/admin/estadisticas).
 */
@Component({
  selector: 'app-admin-estadisticas',
  imports: [Icono],
  templateUrl: './estadisticas.html',
  styleUrl: './estadisticas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEstadisticas {
  private readonly svc = inject(EstadisticasAdminService);
  private readonly fmtMonto = new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  readonly hoy = fechaEnLima();
  readonly presets = PRESETS;

  readonly desde = signal('');
  readonly hasta = signal('');
  readonly presetActivo = signal<Preset | 'personalizado'>('mes');
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly datos = signal<EstadisticasRespuesta | null>(null);

  readonly rangoInvalido = computed(
    () => !this.desde() || !this.hasta() || this.desde() > this.hasta(),
  );

  readonly maxIngresoDia = computed(() =>
    maximo((this.datos()?.serieDiaria ?? []).map((dia) => dia.ingresos)),
  );
  readonly maxIngresoServicio = computed(() =>
    maximo((this.datos()?.porServicio ?? []).map((servicio) => servicio.ingresos)),
  );
  readonly maxIngresoBarbero = computed(() =>
    maximo((this.datos()?.porBarbero ?? []).map((barbero) => barbero.ingresos)),
  );
  readonly maxDiaSemana = computed(() =>
    maximo((this.datos()?.porDiaSemana ?? []).map((dia) => dia.citas)),
  );
  readonly maxHora = computed(() => maximo((this.datos()?.porHora ?? []).map((hora) => hora.citas)));

  readonly esRangoCorto = computed(() => (this.datos()?.serieDiaria.length ?? 0) <= 16);

  readonly mejorDia = computed(() => {
    let mejor: DiaResumen | null = null;
    for (const dia of this.datos()?.serieDiaria ?? []) {
      if (dia.ingresos > 0 && (!mejor || dia.ingresos > mejor.ingresos)) {
        mejor = dia;
      }
    }
    return mejor;
  });

  private solicitudId = 0;

  constructor() {
    this.aplicarPreset('mes');
  }

  aplicarPreset(preset: Preset): void {
    const rango = rangoPreset(preset, this.hoy);
    this.desde.set(rango.desde);
    this.hasta.set(rango.hasta);
    this.presetActivo.set(preset);
    void this.cargar();
  }

  cambiarDesde(event: Event): void {
    this.desde.set((event.target as HTMLInputElement).value);
    this.presetActivo.set('personalizado');
  }

  cambiarHasta(event: Event): void {
    this.hasta.set((event.target as HTMLInputElement).value);
    this.presetActivo.set('personalizado');
  }

  enviarFiltro(event: Event): void {
    event.preventDefault();
    if (!this.rangoInvalido()) {
      void this.cargar();
    }
  }

  reintentar(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    if (this.rangoInvalido()) {
      return;
    }
    const id = ++this.solicitudId;
    const desde = this.desde();
    const hasta = this.hasta();
    this.cargando.set(true);
    this.error.set(null);
    try {
      const respuesta = await this.svc.obtener(desde, hasta);
      if (id !== this.solicitudId) {
        return;
      }
      this.datos.set(respuesta);
    } catch (error) {
      if (id !== this.solicitudId) {
        return;
      }
      this.error.set(mensajeErrorApi(error, 'No se pudieron cargar las estadísticas.'));
    } finally {
      if (id === this.solicitudId) {
        this.cargando.set(false);
      }
    }
  }

  // ------------------------------ Presentación ------------------------------

  formatearMonto(valor: number): string {
    return `S/ ${this.fmtMonto.format(valor ?? 0)}`;
  }

  formatearMontoCorto(valor: number): string {
    return `S/ ${Number.isInteger(valor) ? valor : valor.toFixed(2)}`;
  }

  fechaCorta(fecha: string): string {
    return formatearFechaCorta(fecha);
  }

  porcentaje(parte: number, total: number): number {
    if (!total || total <= 0 || !parte || parte <= 0) {
      return 0;
    }
    return Math.min(100, (parte / total) * 100);
  }

  porcentajeTexto(parte: number, total: number): string {
    if (!total || total <= 0) {
      return '0,0 %';
    }
    return `${((parte / total) * 100).toFixed(1).replace('.', ',')} %`;
  }

  etiquetaEstado(estado: EstadoCita): string {
    return etiquetaEstadoCita(estado);
  }

  claseEstado(estado: EstadoCita): string {
    return claseChipEstado(estado);
  }

  iconoEstado(estado: EstadoCita) {
    return iconoEstadoCita(estado);
  }

  numeroDos(valor: number): string {
    return String(valor).padStart(2, '0');
  }

  alturaIngresoDia(dia: DiaResumen): number | null {
    const max = this.maxIngresoDia();
    if (dia.ingresos <= 0 || max <= 0) {
      return null;
    }
    return Math.max(6, (dia.ingresos / max) * 100);
  }

  tituloDia(dia: DiaResumen): string {
    const completadas = `${dia.completadas} ${dia.completadas === 1 ? 'servicio completado' : 'servicios completados'}`;
    const citas = `${dia.citas} ${dia.citas === 1 ? 'cita' : 'citas'}`;
    return `${formatearFechaLarga(dia.fecha)}: ${this.formatearMonto(dia.ingresos)} · ${completadas} · ${citas} en total`;
  }
}
