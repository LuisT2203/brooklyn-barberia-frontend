import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { mensajeErrorApi } from './catalogo-admin.service';

export const GRANULARIDADES = [15, 30, 60] as const;
export type Granularidad = (typeof GRANULARIDADES)[number];

export interface AgendaConfiguracion {
  agendaPublicaActiva: boolean;
  retencionMin: number;
  granularidadMin: number;
  antelacionMinimaMin: number;
  horizonteDias: number;
  ventanaCancelacionMin: number;
  maxCitasActivasTelefono: number;
  umbralNoShows: number;
  resenaCooldownDias: number;
}

export interface TramoHorario {
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
}

export interface HorariosRespuesta {
  tramos: TramoHorario[];
}

export interface BloqueoAdmin {
  id: number;
  barberoId: number | null;
  barberoNombre: string | null;
  /** Fecha-hora local del negocio sin offset, p. ej. "2026-12-24T10:00". */
  inicio: string;
  /** Fecha-hora local del negocio sin offset, p. ej. "2026-12-24T21:00". */
  fin: string;
  motivo: string;
}

export interface BloqueoPayload {
  barberoId: number | null;
  inicio: string;
  fin: string;
  motivo: string;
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
 * Datos reales de agenda del panel del dueño: configuración (9 reglas), horario semanal del
 * negocio y de cada barbero, y bloqueos. Mantiene los signals y recarga tras cada cambio.
 * La API trabaja en hora local del negocio (sin offset); la base guarda UTC.
 */
@Injectable({ providedIn: 'root' })
export class HorariosAdminService {
  private readonly http = inject(HttpClient);

  private readonly _configuracion = signal<AgendaConfiguracion | null>(null);
  private readonly _horarioNegocio = signal<TramoHorario[]>([]);
  private readonly _bloqueos = signal<BloqueoAdmin[]>([]);
  private readonly _cargando = signal(false);
  private readonly _cargado = signal(false);
  private readonly _errorCarga = signal<string | null>(null);

  readonly configuracion = this._configuracion.asReadonly();
  readonly horarioNegocio = this._horarioNegocio.asReadonly();
  readonly bloqueos = this._bloqueos.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly cargado = this._cargado.asReadonly();
  readonly errorCarga = this._errorCarga.asReadonly();

  /** Carga configuración, horario del negocio y bloqueos. Propaga el error para mostrarlo. */
  async cargarTodo(): Promise<void> {
    this._cargando.set(true);
    this._errorCarga.set(null);
    try {
      const [configuracion, horarioNegocio, bloqueos] = await Promise.all([
        firstValueFrom(
          this.http.get<AgendaConfiguracion>('/api/admin/agenda/configuracion', {
            withCredentials: true,
          }),
        ),
        firstValueFrom(
          this.http.get<HorariosRespuesta>('/api/admin/horarios/negocio', { withCredentials: true }),
        ),
        firstValueFrom(this.http.get<BloqueoAdmin[]>('/api/admin/bloqueos', { withCredentials: true })),
      ]);
      this._configuracion.set(configuracion);
      this._horarioNegocio.set(horarioNegocio.tramos ?? []);
      this._bloqueos.set(bloqueos ?? []);
      this._cargado.set(true);
    } catch (error) {
      this._errorCarga.set(
        mensajeErrorApi(error, 'No se pudieron cargar los horarios y la configuración de agenda.'),
      );
      throw error;
    } finally {
      this._cargando.set(false);
    }
  }

  async guardarConfiguracion(payload: AgendaConfiguracion): Promise<AgendaConfiguracion> {
    const guardada = await this.ejecutar(() =>
      this.http.put<AgendaConfiguracion>('/api/admin/agenda/configuracion', payload, {
        withCredentials: true,
      }),
    );
    this._configuracion.set(guardada);
    return guardada;
  }

  async guardarHorarioNegocio(tramos: TramoHorario[]): Promise<TramoHorario[]> {
    const respuesta = await this.ejecutar(() =>
      this.http.put<HorariosRespuesta>(
        '/api/admin/horarios/negocio',
        { tramos },
        { withCredentials: true },
      ),
    );
    const guardados = respuesta.tramos ?? [];
    this._horarioNegocio.set(guardados);
    return guardados;
  }

  async obtenerHorarioBarbero(barberoId: number): Promise<TramoHorario[]> {
    const respuesta = await firstValueFrom(
      this.http.get<HorariosRespuesta>(`/api/admin/barberos/${barberoId}/horarios`, {
        withCredentials: true,
      }),
    );
    return respuesta.tramos ?? [];
  }

  async guardarHorarioBarbero(barberoId: number, tramos: TramoHorario[]): Promise<TramoHorario[]> {
    const respuesta = await this.ejecutar(() =>
      this.http.put<HorariosRespuesta>(
        `/api/admin/barberos/${barberoId}/horarios`,
        { tramos },
        { withCredentials: true },
      ),
    );
    return respuesta.tramos ?? [];
  }

  async crearBloqueo(payload: BloqueoPayload): Promise<BloqueoAdmin> {
    const creado = await this.ejecutar(() =>
      this.http.post<BloqueoAdmin>('/api/admin/bloqueos', payload, { withCredentials: true }),
    );
    await this.recargarBloqueosTrasCambio(() => this.ordenarCon(creado));
    return creado;
  }

  async eliminarBloqueo(id: number): Promise<void> {
    await this.ejecutar(() =>
      this.http.delete<void>(`/api/admin/bloqueos/${id}`, { withCredentials: true }),
    );
    await this.recargarBloqueosTrasCambio(() =>
      this._bloqueos.update((actuales) => actuales.filter((b) => b.id !== id)),
    );
  }

  /** Recarga la lista desde el servidor; si falla, aplica el cambio local ya confirmado. */
  private async recargarBloqueosTrasCambio(respaldo: () => void): Promise<void> {
    try {
      const bloqueos = await firstValueFrom(
        this.http.get<BloqueoAdmin[]>('/api/admin/bloqueos', { withCredentials: true }),
      );
      this._bloqueos.set(bloqueos ?? []);
    } catch {
      respaldo();
    }
  }

  private ordenarCon(nuevo: BloqueoAdmin): void {
    this._bloqueos.update((actuales) =>
      [...actuales.filter((b) => b.id !== nuevo.id), nuevo].sort(
        (a, b) => a.inicio.localeCompare(b.inicio) || a.id - b.id,
      ),
    );
  }

  /**
   * Ejecuta una petición mutante. Si el backend rechaza el CSRF (cookie vencida o ausente),
   * renueva el token con GET /api/admin/auth/csrf y reintenta una sola vez.
   */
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
