import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type RolAvisoReserva = 'admin' | 'barbero';

/** Reserva pública PENDIENTE vigente, tal como la expone el backend para avisos internos. */
export interface ReservaPendiente {
  id: number;
  inicio: string;
  fin: string;
  retencionHasta: string | null;
  clienteNombre: string;
  servicioNombre: string;
  barberoNombre: string | null;
}

/** Cliente HTTP de los avisos de reservas pendientes (dueño y barbero). */
@Injectable({ providedIn: 'root' })
export class ReservaPendienteApiService {
  private readonly http = inject(HttpClient);

  private base(rol: RolAvisoReserva): string {
    return rol === 'admin' ? '/api/admin' : '/api/barbero';
  }

  listar(rol: RolAvisoReserva): Promise<ReservaPendiente[]> {
    return firstValueFrom(this.http.get<ReservaPendiente[]>(`${this.base(rol)}/citas/pendientes`));
  }

  confirmar(rol: RolAvisoReserva, citaId: number): Promise<unknown> {
    return firstValueFrom(this.http.post(`${this.base(rol)}/citas/${citaId}/confirmar`, {}));
  }
}
