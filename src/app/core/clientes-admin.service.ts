import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { mensajeErrorApi } from './catalogo-admin.service';
import { CitaAdmin } from './citas-admin.service';

export interface ClienteAdmin {
  id: number;
  nombre: string;
  /** E.164 peruano, p. ej. "+51912345678". */
  telefono: string;
  notas: string | null;
  bloqueado: boolean;
  bloqueadoEn: string | null;
  noShowTotal: number;
  ultimoNoShowEn: string | null;
  citasCount: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ClienteDetalle extends ClienteAdmin {
  citas: CitaAdmin[];
  tarjetaToken: string | null;
  tarjetaCodigo: string | null;
  tarjetaNombre: string;
  premio: string;
  sellosActuales: number;
  sellosRequeridos: number;
  premioListo: boolean;
  programaActivo: boolean;
}

export interface ClientePayload {
  nombre: string;
  telefono: string;
  /** Consentimiento (Ley 29733) para el alta exprés del escáner. Opcional para el alta normal. */
  aceptaDatos?: boolean;
}

export interface ClienteEditarPayload {
  nombre: string;
  notas: string | null;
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
 * Clientes reales del panel del dueño (/api/admin/clientes): búsqueda por nombre o teléfono,
 * alta, ficha con historial, edición de nombre/notas y bloquear/desbloquear. Mantiene la lista
 * en signals e ignora respuestas viejas si se encadenan búsquedas.
 */
@Injectable({ providedIn: 'root' })
export class ClientesAdminService {
  private readonly http = inject(HttpClient);

  private readonly _clientes = signal<ClienteAdmin[]>([]);
  private readonly _buscando = signal(false);
  private readonly _error = signal<string | null>(null);
  private solicitudActual = 0;

  readonly clientes = this._clientes.asReadonly();
  readonly buscando = this._buscando.asReadonly();
  readonly error = this._error.asReadonly();

  async buscar(buscar = ''): Promise<void> {
    const solicitud = ++this.solicitudActual;
    this._buscando.set(true);
    this._error.set(null);
    try {
      const termino = buscar.trim();
      const clientes = await firstValueFrom(
        this.http.get<ClienteAdmin[]>('/api/admin/clientes', {
          params: termino ? { buscar: termino } : {},
          withCredentials: true,
        }),
      );
      if (solicitud === this.solicitudActual) {
        this._clientes.set(clientes ?? []);
      }
    } catch (error) {
      if (solicitud === this.solicitudActual) {
        this._error.set(mensajeErrorApi(error, 'No se pudieron cargar los clientes.'));
        throw error;
      }
    } finally {
      if (solicitud === this.solicitudActual) {
        this._buscando.set(false);
      }
    }
  }

  async crear(payload: ClientePayload): Promise<ClienteAdmin> {
    return this.ejecutar(() =>
      this.http.post<ClienteAdmin>('/api/admin/clientes', payload, { withCredentials: true }),
    );
  }

  async detalle(id: number): Promise<ClienteDetalle> {
    return await firstValueFrom(
      this.http.get<ClienteDetalle>(`/api/admin/clientes/${id}`, { withCredentials: true }),
    );
  }

  async actualizar(id: number, payload: ClienteEditarPayload): Promise<ClienteAdmin> {
    return this.ejecutar(() =>
      this.http.put<ClienteAdmin>(`/api/admin/clientes/${id}`, payload, { withCredentials: true }),
    );
  }

  async bloquear(id: number): Promise<ClienteAdmin> {
    return this.ejecutar(() =>
      this.http.post<ClienteAdmin>(`/api/admin/clientes/${id}/bloquear`, null, {
        withCredentials: true,
      }),
    );
  }

  async desbloquear(id: number): Promise<ClienteAdmin> {
    return this.ejecutar(() =>
      this.http.post<ClienteAdmin>(`/api/admin/clientes/${id}/desbloquear`, null, {
        withCredentials: true,
      }),
    );
  }

  /** Reemplaza un cliente en la lista local (p. ej. tras editar o bloquear desde la ficha). */
  actualizarClienteLocal(cliente: ClienteAdmin): void {
    this._clientes.update((actuales) =>
      actuales.map((actual) => (actual.id === cliente.id ? { ...actual, ...cliente } : actual)),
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
