import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

export interface ServicioAdmin {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracionMin: number;
  categoria: string | null;
  imagenUrl: string | null;
  activo: boolean;
  orden: number;
  barberosIds: number[];
}

export interface AccesoBarbero {
  correo: string;
}

export interface BarberoAdmin {
  id: number;
  nombre: string;
  fotoUrl: string | null;
  activo: boolean;
  orden: number;
  serviciosIds: number[];
  acceso: AccesoBarbero | null;
}

export interface ServicioAdminPayload {
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracionMin: number;
  categoria: string | null;
  imagenUrl: string | null;
  activo: boolean;
  orden: number;
  barberosIds: number[];
}

export interface BarberoAdminPayload {
  nombre: string;
  fotoUrl: string | null;
  activo: boolean;
  orden: number;
  serviciosIds: number[];
}

export interface AccesoBarberoPayload {
  correo: string;
  contrasena: string;
}

interface CsrfRespuesta {
  token: string;
  headerName: string;
}

/** Extrae el mensaje en español que devuelve la API (campo `mensaje` o primer error de campo). */
export function mensajeErrorApi(error: unknown, porDefecto: string): string {
  if (error instanceof HttpErrorResponse) {
    const cuerpo: unknown = error.error;
    if (cuerpo && typeof cuerpo === 'object') {
      const conErrores = cuerpo as { mensaje?: unknown; errores?: Record<string, unknown> };
      if (conErrores.errores && typeof conErrores.errores === 'object') {
        const primero = Object.values(conErrores.errores).find(
          (valor): valor is string => typeof valor === 'string' && valor.trim().length > 0,
        );
        if (primero) {
          return primero;
        }
      }
      if (typeof conErrores.mensaje === 'string' && conErrores.mensaje.trim()) {
        return conErrores.mensaje;
      }
    }
    if (error.status === 401) {
      return 'Tu sesión expiró. Vuelve a iniciar sesión.';
    }
    if (error.status === 403) {
      return 'No tienes permiso para realizar esta acción.';
    }
    if (error.status === 0) {
      return 'No se pudo conectar con el servidor. Verifica que el backend esté encendido.';
    }
    if (error.status >= 500) {
      return 'El servidor tuvo un problema. Intenta nuevamente en unos segundos.';
    }
  }
  return porDefecto;
}

/** Código HTTP de un error de la API (0 si no fue respuesta HTTP). */
export function estadoHttpError(error: unknown): number {
  return error instanceof HttpErrorResponse ? error.status : 0;
}

/** Código de negocio opcional que acompaña a un error (p. ej. FIDELIDAD_INACTIVA). */
export function codigoErrorApi(error: unknown): string | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const cuerpo = error.error as { codigo?: unknown };
    if (typeof cuerpo.codigo === 'string') {
      return cuerpo.codigo;
    }
  }
  return null;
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
 * Datos reales de servicios y barberos del panel del dueño (/api/admin/servicios y
 * /api/admin/barberos). Mantiene las listas en signals y las recarga después de cada cambio.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoAdminService {
  private readonly http = inject(HttpClient);

  private readonly _servicios = signal<ServicioAdmin[]>([]);
  private readonly _barberos = signal<BarberoAdmin[]>([]);
  private readonly _cargando = signal(false);
  private readonly _cargado = signal(false);
  private readonly _errorCarga = signal<string | null>(null);

  readonly servicios = this._servicios.asReadonly();
  readonly barberos = this._barberos.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly cargado = this._cargado.asReadonly();
  readonly errorCarga = this._errorCarga.asReadonly();
  readonly totalServicios = computed(() => this._servicios().length);
  readonly totalBarberos = computed(() => this._barberos().length);

  /** Carga (o recarga) servicios y barberos. Propaga el error para que la pantalla lo muestre. */
  async cargarTodo(): Promise<void> {
    this._cargando.set(true);
    this._errorCarga.set(null);
    try {
      const [servicios, barberos] = await Promise.all([
        firstValueFrom(
          this.http.get<ServicioAdmin[]>('/api/admin/servicios', { withCredentials: true }),
        ),
        firstValueFrom(
          this.http.get<BarberoAdmin[]>('/api/admin/barberos', { withCredentials: true }),
        ),
      ]);
      this._servicios.set(servicios);
      this._barberos.set(barberos);
      this._cargado.set(true);
    } catch (error) {
      this._errorCarga.set(
        mensajeErrorApi(error, 'No se pudieron cargar los servicios y barberos.'),
      );
      throw error;
    } finally {
      this._cargando.set(false);
    }
  }

  async crearServicio(payload: ServicioAdminPayload): Promise<ServicioAdmin> {
    const creado = await this.ejecutar(() =>
      this.http.post<ServicioAdmin>('/api/admin/servicios', payload, { withCredentials: true }),
    );
    await this.refrescarTrasCambio();
    return creado;
  }

  async actualizarServicio(id: number, payload: ServicioAdminPayload): Promise<ServicioAdmin> {
    const actualizado = await this.ejecutar(() =>
      this.http.put<ServicioAdmin>(`/api/admin/servicios/${id}`, payload, {
        withCredentials: true,
      }),
    );
    await this.refrescarTrasCambio();
    return actualizado;
  }

  async eliminarServicio(id: number): Promise<void> {
    await this.ejecutar(() =>
      this.http.delete<void>(`/api/admin/servicios/${id}`, { withCredentials: true }),
    );
    await this.refrescarTrasCambio();
  }

  async crearBarbero(payload: BarberoAdminPayload): Promise<BarberoAdmin> {
    const creado = await this.ejecutar(() =>
      this.http.post<BarberoAdmin>('/api/admin/barberos', payload, { withCredentials: true }),
    );
    await this.refrescarTrasCambio();
    return creado;
  }

  async actualizarBarbero(id: number, payload: BarberoAdminPayload): Promise<BarberoAdmin> {
    const actualizado = await this.ejecutar(() =>
      this.http.put<BarberoAdmin>(`/api/admin/barberos/${id}`, payload, {
        withCredentials: true,
      }),
    );
    await this.refrescarTrasCambio();
    return actualizado;
  }

  async eliminarBarbero(id: number): Promise<void> {
    await this.ejecutar(() =>
      this.http.delete<void>(`/api/admin/barberos/${id}`, { withCredentials: true }),
    );
    await this.refrescarTrasCambio();
  }

  async guardarAcceso(barberoId: number, payload: AccesoBarberoPayload): Promise<AccesoBarbero> {
    const acceso = await this.ejecutar(() =>
      this.http.put<AccesoBarbero>(`/api/admin/barberos/${barberoId}/acceso`, payload, {
        withCredentials: true,
      }),
    );
    await this.refrescarTrasCambio();
    return acceso;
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

  private async refrescarTrasCambio(): Promise<void> {
    try {
      await this.cargarTodo();
    } catch {
      // El cambio ya se guardó en el servidor; si la recarga falla, la lista se reintenta al recargar la página.
    }
  }
}
