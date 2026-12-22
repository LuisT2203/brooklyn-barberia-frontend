import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import type { SelloOperacion } from './fidelidad-admin.service';

/** Ficha acotada que recibe el barbero al escanear: sin teléfono, token, código ni historial. */
export interface TarjetaBarbero {
  clienteId: number;
  nombre: string;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
}

export interface VisitaBarberoPayload {
  servicioId?: number | null;
  claveIdempotencia: string;
}

export interface ServicioBarbero {
  id: number;
  nombre: string;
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
 * Escaneo y registro de visitas del barbero (/api/barbero/tarjetas/buscar y
 * /api/barbero/clientes/{id}/visitas). El backend fuerza el barbero desde la sesión.
 */
@Injectable({ providedIn: 'root' })
export class BarberoFidelidadService {
  private readonly http = inject(HttpClient);

  async buscar(payload: { codigo?: string | null; token?: string | null }): Promise<TarjetaBarbero> {
    return this.ejecutar(() =>
      this.http.post<TarjetaBarbero>('/api/barbero/tarjetas/buscar', payload, {
        withCredentials: true,
      }),
    );
  }

  /** Servicios activos del barbero de la sesión (solo id y nombre, sin datos del negocio). */
  async servicios(): Promise<ServicioBarbero[]> {
    const lista = await firstValueFrom(
      this.http.get<ServicioBarbero[]>('/api/barbero/servicios', { withCredentials: true }),
    );
    return lista ?? [];
  }

  async registrarVisita(clienteId: number, payload: VisitaBarberoPayload): Promise<SelloOperacion> {
    return this.ejecutar(() =>
      this.http.post<SelloOperacion>(`/api/barbero/clientes/${clienteId}/visitas`, payload, {
        withCredentials: true,
      }),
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
