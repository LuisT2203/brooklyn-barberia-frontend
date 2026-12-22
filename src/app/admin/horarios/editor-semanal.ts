import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  DIAS_SEMANA,
  DiaEditable,
  TRAMO_POR_DEFECTO,
  infoDia,
  normalizarHora,
} from '../../core/horario-editor';
import { aMinutos } from '../../core/formatos';
import { Icono } from '../../shared/icono';

/**
 * Editor semanal reutilizable (horario del negocio y de cada barbero): 7 días con switch
 * abierto/cerrado y uno o más tramos por día. Es presentacional: recibe los días y los errores
 * por día, y emite el nuevo arreglo cuando el usuario cambia algo.
 */
@Component({
  selector: 'app-editor-semanal',
  imports: [Icono],
  templateUrl: './editor-semanal.html',
  styleUrl: './editor-semanal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorSemanal {
  readonly dias = input.required<DiaEditable[]>();
  readonly errores = input<Record<number, string>>({});
  /** Prefijo único para ids de inputs y errores (p. ej. "negocio" o "barbero-3"). */
  readonly prefijo = input.required<string>();
  readonly deshabilitado = input(false);

  readonly diasCambiar = output<DiaEditable[]>();

  readonly infoDias = DIAS_SEMANA;

  nombreDia(diaSemana: number): string {
    return infoDia(diaSemana).nombre;
  }

  cortoDia(diaSemana: number): string {
    return infoDia(diaSemana).corto;
  }

  textoCantidad(dia: DiaEditable): string {
    if (!dia.abierto) return 'Cerrado';
    if (dia.tramos.length === 1) return '1 tramo';
    return `${dia.tramos.length} tramos`;
  }

  alternarDia(diaSemana: number): void {
    if (this.deshabilitado()) return;
    this.emitir(
      this.dias().map((d) =>
        d.diaSemana === diaSemana
          ? {
              ...d,
              abierto: !d.abierto,
              tramos: d.tramos.length > 0 ? d.tramos : [{ ...TRAMO_POR_DEFECTO }],
            }
          : d,
      ),
    );
  }

  agregarTramo(diaSemana: number): void {
    if (this.deshabilitado()) return;
    this.emitir(
      this.dias().map((d) => {
        if (d.diaSemana !== diaSemana) return d;
        const ultimo = d.tramos[d.tramos.length - 1];
        let inicio = ultimo ? normalizarHora(ultimo.horaFin) : '10:00';
        if (!/^\d{2}:\d{2}$/.test(inicio) || aMinutos(inicio) >= aMinutos('21:00')) {
          inicio = '16:00';
        }
        return { ...d, tramos: [...d.tramos, { horaInicio: inicio, horaFin: '21:00' }] };
      }),
    );
  }

  quitarTramo(diaSemana: number, indice: number): void {
    if (this.deshabilitado()) return;
    this.emitir(
      this.dias().map((d) =>
        d.diaSemana === diaSemana
          ? { ...d, tramos: d.tramos.filter((_, i) => i !== indice) }
          : d,
      ),
    );
  }

  cambiarHora(
    diaSemana: number,
    indice: number,
    campo: 'horaInicio' | 'horaFin',
    evento: Event,
  ): void {
    if (this.deshabilitado()) return;
    const valor = (evento.target as HTMLInputElement).value;
    this.emitir(
      this.dias().map((d) =>
        d.diaSemana === diaSemana
          ? {
              ...d,
              tramos: d.tramos.map((t, i) => (i === indice ? { ...t, [campo]: valor } : t)),
            }
          : d,
      ),
    );
  }

  inputId(diaSemana: number, indice: number, campo: 'inicio' | 'fin'): string {
    return `${this.prefijo()}-d${diaSemana}-t${indice}-${campo}`;
  }

  errorId(diaSemana: number): string {
    return `${this.prefijo()}-err-${diaSemana}`;
  }

  tituloId(diaSemana: number): string {
    return `${this.prefijo()}-dia-${diaSemana}`;
  }

  private emitir(dias: DiaEditable[]): void {
    this.diasCambiar.emit(dias);
  }
}
