import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { AgendaBarberoRespuesta, CitaAdmin } from './citas-admin.service';

export type AccionCitaBarbero =
  | 'confirmar'
  | 'aviso-no-llega'
  | 'atender'
  | 'finalizar'
  | 'no-asistio';

export interface ResenaRespuesta {
  urlResena: string | null;
}

interface CsrfRespuesta {
  token: string;
  headerName: string;
}

function esErrorCsrf(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 403 &&
    typeof error.error?.mensaje === 'string' &&
    error.error.mensaje.toLowerCase().includes('csrf')
  );
}

/**
 * Agenda y acciones del barbero autenticado (/api/barbero/agenda y /api/barbero/citas/{id}/...).
 * El backend toma el barbero_id de la sesión; aquí nunca se envía un barberoId.
 */
@Injectable({ providedIn: 'root' })
export class AgendaBarberoService {
  private readonly http = inject(HttpClient);

  async cargarAgenda(fecha: string): Promise<AgendaBarberoRespuesta> {
    return await firstValueFrom(
      this.http.get<AgendaBarberoRespuesta>('/api/barbero/agenda', {
        params: { fecha },
        withCredentials: true,
      }),
    );
  }

  async accion(citaId: number, accion: AccionCitaBarbero): Promise<CitaAdmin> {
    return this.ejecutar(() =>
      this.http.post<CitaAdmin>(`/api/barbero/citas/${citaId}/${accion}`, null, {
        withCredentials: true,
      }),
    );
  }

  /** Link de resena configurado por el dueño (solo lectura; puede ser null). */
  async obtenerResena(): Promise<ResenaRespuesta> {
    return firstValueFrom(
      this.http.get<ResenaRespuesta>('/api/barbero/negocio/resena', { withCredentials: true }),
    );
  }

  private async ejecutar<T>(fabrica: () => Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(fabrica());
    } catch (error) {
      if (!esErrorCsrf(error)) {
        throw error;
      }
      await firstValueFrom(
        this.http.get<CsrfRespuesta>('/api/admin/auth/csrf', { withCredentials: true }),
      );
      return await firstValueFrom(fabrica());
    }
  }
}
