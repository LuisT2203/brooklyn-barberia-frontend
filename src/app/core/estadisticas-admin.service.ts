import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EstadoCita } from './modelos';

export type OrigenCita = 'ADMIN' | 'PUBLICA';

export interface ResumenEstadisticas {
  ingresosTotales: number;
  serviciosCompletados: number;
  ticketPromedio: number;
  citasTotales: number;
  citasCanceladas: number;
  citasNoAsistio: number;
  clientesAtendidos: number;
  clientesNuevos: number;
  clientesRecurrentes: number;
  reservasPublicas: number;
  reservasManuales: number;
}

export interface FidelidadEstadisticas {
  sellosOtorgados: number;
  sellosDescontados: number;
  visitasRegistradas: number;
  premiosCanjeados: number;
}

export interface DiaEstadistica {
  fecha: string;
  citas: number;
  completadas: number;
  ingresos: number;
}

export interface ServicioEstadistica {
  servicio: string;
  completadas: number;
  ingresos: number;
}

export interface BarberoEstadistica {
  barberoId: number;
  barberoNombre: string;
  citasTotales: number;
  completadas: number;
  canceladas: number;
  noAsistio: number;
  ingresos: number;
  ticketPromedio: number;
}

export interface EstadoEstadistica {
  estado: EstadoCita;
  cantidad: number;
}

export interface OrigenEstadistica {
  origen: OrigenCita;
  cantidad: number;
}

export interface DiaSemanaEstadistica {
  dia: string;
  citas: number;
}

export interface HoraEstadistica {
  hora: string;
  citas: number;
}

export interface ClienteTopEstadistica {
  clienteId: number;
  nombre: string;
  completadas: number;
  ingresos: number;
}

/**
 * Respuesta de GET /api/admin/estadisticas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD (solo dueño).
 * Los importes son la facturación bruta estimada con el precio snapshot de las citas COMPLETADA.
 */
export interface EstadisticasRespuesta {
  desde: string;
  hasta: string;
  zonaHoraria: string;
  moneda: string;
  generadoEn: string;
  resumen: ResumenEstadisticas;
  fidelidad: FidelidadEstadisticas;
  serieDiaria: DiaEstadistica[];
  porServicio: ServicioEstadistica[];
  porBarbero: BarberoEstadistica[];
  porEstado: EstadoEstadistica[];
  porOrigen: OrigenEstadistica[];
  porDiaSemana: DiaSemanaEstadistica[];
  porHora: HoraEstadistica[];
  topClientes: ClienteTopEstadistica[];
}

@Injectable({ providedIn: 'root' })
export class EstadisticasAdminService {
  private readonly http = inject(HttpClient);

  async obtener(desde: string, hasta: string): Promise<EstadisticasRespuesta> {
    return firstValueFrom(
      this.http.get<EstadisticasRespuesta>('/api/admin/estadisticas', {
        params: { desde, hasta },
        withCredentials: true,
      }),
    );
  }
}
