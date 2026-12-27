import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { mensajeErrorApi } from './catalogo-admin.service';
import { EstadoCita } from './modelos';

export type OrigenCita = 'ADMIN' | 'PUBLICA';

export interface ClienteCita {
  id: number;
  nombre: string;
  /** Solo viene en las respuestas del dueño; en la agenda del barbero se omite. */
  telefono?: string | null;
}

export interface CitaAdmin {
  id: number;
  cliente: ClienteCita;
  barberoId: number;
  barberoNombre: string;
  servicioId: number;
  servicioNombre: string;
  /** Fecha-hora local del negocio sin offset, p. ej. "2026-12-21T16:00". */
  inicio: string;
  fin: string;
  estado: EstadoCita;
  origen: OrigenCita;
  precio: number;
  duracionMin: number;
  avisoNoLlegaEn: string | null;
  inicioAtencionEn: string | null;
  completadoEn: string | null;
  noShowEn: string | null;
  canceladaEn: string | null;
  motivoCancelacion: string | null;
  /** Retención de una reserva pública PENDIENTE (hora local sin offset); null si no aplica. */
  retencionHasta?: string | null;
  creadoEn: string;
  /** `true` si el cliente ya verificó su teléfono por WhatsApp (las citas manuales no lo exigen). */
  telefonoVerificado: boolean;
}

export interface BarberoAgenda {
  id: number;
  nombre: string;
}

export interface AgendaAdminRespuesta {
  fecha: string;
  horaInicio: string | null;
  horaFin: string | null;
  barberos: BarberoAgenda[];
  citas: CitaAdmin[];
}

export interface AgendaBarberoRespuesta {
  fecha: string;
  horaInicio: string | null;
  horaFin: string | null;
  citas: CitaAdmin[];
}

export interface DisponibilidadRespuesta {
  fecha: string;
  horas: string[];
}

export interface CruceCita {
  citaId: number;
  clienteNombre: string;
  inicio: string;
  fin: string;
}

/** 409 de solape con código legible: CRUCE_AUN_NO_LLEGA (se puede forzar) o CRUCE_NO_PERMITIDO. */
export interface ConflictoCruce {
  mensaje: string;
  codigo: 'CRUCE_AUN_NO_LLEGA' | 'CRUCE_NO_PERMITIDO' | string;
  cruces: CruceCita[];
}

export interface CrearCitaPayload {
  servicioId: number;
  barberoId: number;
  clienteId: number;
  inicio: string;
  forzarCruce?: boolean;
}

export interface ReprogramarPayload {
  inicio: string;
  forzarCruce?: boolean;
}

export type AccionCitaAdmin =
  | 'confirmar'
  | 'aviso-no-llega'
  | 'atender'
  | 'finalizar'
  | 'no-asistio'
  | 'cancelar'
  | 'volver-a-espera';

export interface ResumenAgenda {
  total: number;
  enAtencion: number;
  confirmadas: number;
  pendientes: number;
  conAviso: number;
  completadas: number;
  noAsistio: number;
  canceladas: number;
}

/** Reconoce el 409 de cruce de citas que devuelve el backend (codigo + cruces). */
export function comoConflictoCruce(error: unknown): ConflictoCruce | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
    return null;
  }
  const cuerpo = error.error as Partial<ConflictoCruce> | null;
  if (
    cuerpo &&
    typeof cuerpo === 'object' &&
    typeof cuerpo.codigo === 'string' &&
    cuerpo.codigo.startsWith('CRUCE_') &&
    Array.isArray(cuerpo.cruces)
  ) {
    return {
      mensaje: typeof cuerpo.mensaje === 'string' ? cuerpo.mensaje : 'La cita se cruza con otra cita.',
      codigo: cuerpo.codigo,
      cruces: cuerpo.cruces,
    };
  }
  return null;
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
 * Agenda, disponibilidad y citas reales del dueño (/api/admin/agenda, /api/admin/disponibilidad y
 * /api/admin/citas). Mantiene la agenda del día en signals; las fechas viajan como YYYY-MM-DD y las
 * fechas-hora como hora local del negocio sin offset. Reintenta una vez si venció el CSRF.
 */
@Injectable({ providedIn: 'root' })
export class CitasAdminService {
  private readonly http = inject(HttpClient);

  private readonly _agenda = signal<AgendaAdminRespuesta | null>(null);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly agenda = this._agenda.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();

  async cargarAgenda(fecha: string, barberoId?: number | null): Promise<AgendaAdminRespuesta> {
    this._cargando.set(true);
    this._error.set(null);
    try {
      const params: Record<string, string> = { fecha };
      if (barberoId != null) {
        params['barberoId'] = String(barberoId);
      }
      const agenda = await firstValueFrom(
        this.http.get<AgendaAdminRespuesta>('/api/admin/agenda', {
          params,
          withCredentials: true,
        }),
      );
      this._agenda.set(agenda);
      return agenda;
    } catch (error) {
      this._error.set(mensajeErrorApi(error, 'No se pudo cargar la agenda del día.'));
      throw error;
    } finally {
      this._cargando.set(false);
    }
  }

  async disponibilidad(fecha: string, servicioId: number, barberoId: number): Promise<string[]> {
    const respuesta = await firstValueFrom(
      this.http.get<DisponibilidadRespuesta>('/api/admin/disponibilidad', {
        params: {
          fecha,
          servicioId: String(servicioId),
          barberoId: String(barberoId),
        },
        withCredentials: true,
      }),
    );
    return respuesta.horas ?? [];
  }

  async crearCita(payload: CrearCitaPayload): Promise<CitaAdmin> {
    return this.ejecutar(() =>
      this.http.post<CitaAdmin>('/api/admin/citas', payload, { withCredentials: true }),
    );
  }

  async reprogramarCita(id: number, payload: ReprogramarPayload): Promise<CitaAdmin> {
    return this.ejecutar(() =>
      this.http.post<CitaAdmin>(`/api/admin/citas/${id}/reprogramar`, payload, {
        withCredentials: true,
      }),
    );
  }

  async accionCita(
    id: number,
    accion: AccionCitaAdmin,
    body?: { motivo?: string } | null,
  ): Promise<CitaAdmin> {
    return this.ejecutar(() =>
      this.http.post<CitaAdmin>(
        `/api/admin/citas/${id}/${accion}`,
        body ?? {},
        { withCredentials: true },
      ),
    );
  }

  /** Reemplaza una cita en la agenda en memoria (mismo id) tras una acción o reprogramación. */
  actualizarCitaLocal(cita: CitaAdmin): void {
    this._agenda.update((agenda) => {
      if (!agenda) return agenda;
      return {
        ...agenda,
        citas: agenda.citas
          .map((actual) => (actual.id === cita.id ? cita : actual))
          .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id - b.id),
      };
    });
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
