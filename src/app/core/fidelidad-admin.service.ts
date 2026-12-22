import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

/* ==========================================================================
   Tipos y API del dueño para fidelidad (/api/admin/fidelidad y
   /api/admin/clientes/{id}/sellos|visitas|canjear|tarjeta/rotar,
   /api/admin/tarjetas/buscar). Fechas en hora local del negocio sin offset.
   ========================================================================== */

export type FiltroTarjetas = 'todos' | 'premio_listo' | 'a_un_sello' | 'inactivos';

export interface FidelidadConfig {
  nombre: string;
  sellosRequeridos: number;
  premio: string;
  activa: boolean;
}

export interface NegocioAdmin {
  id: number;
  slug: string;
  nombre: string;
  direccion: string;
  telefono: string;
  emailContacto: string | null;
  instagramUrl: string | null;
  logoUrl: string | null;
  colorMarca: string;
  zonaHoraria: string;
  moneda: string;
  urlResena?: string | null;
}

export interface TarjetaClienteAdmin {
  clienteId: number;
  nombre: string;
  telefono: string;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
  bloqueado: boolean;
  inactivo: boolean;
  tarjetaCodigo: string | null;
}

export interface ContadoresTarjetas {
  todos: number;
  premioListo: number;
  aUnSello: number;
  inactivos: number;
}

export interface TarjetasAdminRespuesta {
  filtro: FiltroTarjetas | string;
  contadores: ContadoresTarjetas;
  tarjetas: TarjetaClienteAdmin[];
}

export interface ActorSello {
  usuarioId: number;
  nombre: string;
  rol: string;
  correo: string;
}

export type TipoEventoSello = 'SELLO_CITA' | 'VISITA_LOCAL' | 'AJUSTE' | 'CANJE';

export interface EventoSello {
  id: number;
  tipo: TipoEventoSello;
  delta: number;
  motivo: string | null;
  fecha: string;
  citaId: number | null;
  servicioId: number | null;
  servicioNombre: string | null;
  barberoId: number | null;
  barberoNombre: string | null;
  /** null = evento del sistema/migración (usuario_id NULL en la base). */
  registradoPor: ActorSello | null;
}

export interface SellosCliente {
  clienteId: number;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
  eventos: EventoSello[];
}

export interface SelloOperacion {
  eventoId: number;
  tipo: TipoEventoSello;
  delta: number;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
  registradoPor: ActorSello | null;
  replay: boolean;
}

export interface TarjetaBuscadaAdmin {
  clienteId: number;
  nombre: string;
  telefono: string;
  bloqueado: boolean;
  tarjetaToken: string;
  tarjetaCodigo: string;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
}

export interface RotarTarjetaRespuesta {
  tarjetaToken: string;
  tarjetaCodigo: string;
}

export interface VisitaAdminPayload {
  servicioId?: number | null;
  barberoId?: number | null;
  claveIdempotencia: string;
}

export interface AjustePayload {
  delta: number;
  motivo: string;
}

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

@Injectable({ providedIn: 'root' })
export class FidelidadAdminService {
  private readonly http = inject(HttpClient);

  async obtenerNegocio(): Promise<NegocioAdmin> {
    return firstValueFrom(
      this.http.get<NegocioAdmin>('/api/admin/negocio', { withCredentials: true }),
    );
  }

  /** Link de resena configurado por el dueño (null si todavia no hay). */
  async obtenerResena(): Promise<ResenaRespuesta> {
    return firstValueFrom(
      this.http.get<ResenaRespuesta>('/api/admin/negocio/resena', { withCredentials: true }),
    );
  }

  /** Guarda el link de resena; null o vacio lo limpia (valida http/https y max. 500). */
  async actualizarResena(urlResena: string | null): Promise<ResenaRespuesta> {
    return this.ejecutar(() =>
      this.http.put<ResenaRespuesta>(
        '/api/admin/negocio/resena',
        { urlResena },
        { withCredentials: true },
      ),
    );
  }

  async obtenerConfig(): Promise<FidelidadConfig> {
    return firstValueFrom(
      this.http.get<FidelidadConfig>('/api/admin/fidelidad', { withCredentials: true }),
    );
  }

  async actualizarConfig(payload: FidelidadConfig): Promise<FidelidadConfig> {
    return this.ejecutar(() =>
      this.http.put<FidelidadConfig>('/api/admin/fidelidad', payload, { withCredentials: true }),
    );
  }

  async listarTarjetas(filtro: FiltroTarjetas): Promise<TarjetasAdminRespuesta> {
    return firstValueFrom(
      this.http.get<TarjetasAdminRespuesta>('/api/admin/fidelidad/tarjetas', {
        params: { filtro },
        withCredentials: true,
      }),
    );
  }

  async historial(clienteId: number): Promise<SellosCliente> {
    return firstValueFrom(
      this.http.get<SellosCliente>(`/api/admin/clientes/${clienteId}/sellos`, {
        withCredentials: true,
      }),
    );
  }

  async registrarVisita(clienteId: number, payload: VisitaAdminPayload): Promise<SelloOperacion> {
    return this.ejecutar(() =>
      this.http.post<SelloOperacion>(`/api/admin/clientes/${clienteId}/visitas`, payload, {
        withCredentials: true,
      }),
    );
  }

  async ajustarSellos(clienteId: number, payload: AjustePayload): Promise<SelloOperacion> {
    return this.ejecutar(() =>
      this.http.post<SelloOperacion>(`/api/admin/clientes/${clienteId}/sellos`, payload, {
        withCredentials: true,
      }),
    );
  }

  async canjear(clienteId: number, motivo?: string): Promise<SelloOperacion> {
    const limpio = motivo?.trim();
    return this.ejecutar(() =>
      this.http.post<SelloOperacion>(
        `/api/admin/clientes/${clienteId}/canjear`,
        limpio ? { motivo: limpio } : {},
        { withCredentials: true },
      ),
    );
  }

  async rotarTarjeta(clienteId: number): Promise<RotarTarjetaRespuesta> {
    return this.ejecutar(() =>
      this.http.post<RotarTarjetaRespuesta>(
        `/api/admin/clientes/${clienteId}/tarjeta/rotar`,
        null,
        { withCredentials: true },
      ),
    );
  }

  async buscarTarjeta(payload: { codigo?: string | null; token?: string | null }): Promise<TarjetaBuscadaAdmin> {
    return this.ejecutar(() =>
      this.http.post<TarjetaBuscadaAdmin>('/api/admin/tarjetas/buscar', payload, {
        withCredentials: true,
      }),
    );
  }

  /** Reintenta una vez si el backend rechaza el CSRF (cookie vencida o ausente). */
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
