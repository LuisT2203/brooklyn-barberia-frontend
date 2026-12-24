import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { TipoYoutube } from './youtube-util';

/* ==========================================================================
   Configuración de la pantalla TV del dueño (/api/admin/pantalla).
   Nunca incluye el token ni su hash: solo `tieneEnlace`; el token se muestra
   una única vez en la respuesta de POST /api/admin/pantalla/enlace (urlTv).
   ========================================================================== */

export interface YoutubePantalla {
  tipo: TipoYoutube;
  id: string;
}

export interface PantallaConfig {
  id?: number;
  nombre: string;
  activa: boolean;
  modoLigero: boolean;
  youtubeUrl: string | null;
  youtube: YoutubePantalla | null;
  tieneEnlace: boolean;
}

export interface PantallaConfigPayload {
  youtubeUrl: string | null;
  activa: boolean;
  nombre?: string;
  modoLigero: boolean;
}

export interface PantallaEnlaceRespuesta {
  urlTv: string;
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
export class PantallaAdminService {
  private readonly http = inject(HttpClient);

  async obtener(): Promise<PantallaConfig> {
    return firstValueFrom(
      this.http.get<PantallaConfig>('/api/admin/pantalla', { withCredentials: true }),
    );
  }

  async actualizar(payload: PantallaConfigPayload): Promise<PantallaConfig> {
    return this.ejecutar(() =>
      this.http.put<PantallaConfig>('/api/admin/pantalla', payload, { withCredentials: true }),
    );
  }

  /** Genera o rota el enlace de TV; el backend devuelve `/tv/{token}` una única vez. */
  async generarEnlace(): Promise<PantallaEnlaceRespuesta> {
    return this.ejecutar(() =>
      this.http.post<PantallaEnlaceRespuesta>('/api/admin/pantalla/enlace', null, {
        withCredentials: true,
      }),
    );
  }

  /** Aprueba el código de 6 dígitos que muestra la TV; reemplaza el enlace activo. */
  async vincular(codigo: string): Promise<PantallaConfig> {
    return this.ejecutar(() =>
      this.http.post<PantallaConfig>(
        '/api/admin/pantalla/vincular',
        { codigo },
        { withCredentials: true },
      ),
    );
  }

  /** URL absoluta para copiar/abrir la TV en este origen. */
  urlTvAbsoluta(urlTv: string): string {
    const origen = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origen}${urlTv.startsWith('/') ? urlTv : `/${urlTv}`}`;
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
