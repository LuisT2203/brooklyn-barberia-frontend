import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type RolUsuario = 'DUENO' | 'BARBERO';

export interface UsuarioSesion {
  id: number;
  correo: string;
  nombre: string;
  rol: RolUsuario | string;
  barberoId: number | null;
  barberoNombre: string | null;
}

export interface NegocioSesion {
  id: number;
  slug: string;
  nombre: string;
}

export interface SesionRespuesta {
  usuario: UsuarioSesion;
  negocio: NegocioSesion;
}

export interface ResultadoInicioSesion {
  ok: boolean;
  mensaje?: string;
}

interface CsrfRespuesta {
  token: string;
  headerName: string;
}

const MENSAJE_401 = 'Credenciales inválidas';
const MENSAJE_429 = 'Demasiados intentos. Espera unos minutos.';
const MENSAJE_GENERICO = 'No se pudo iniciar sesión. Verifica tu conexión e intenta nuevamente.';

/**
 * Sesión real del equipo (dueño y barberos) contra la API (cookie HttpOnly + CSRF).
 * No guarda tokens ni datos de sesión en localStorage: la fuente de verdad es el backend.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly http = inject(HttpClient);

  private readonly _usuario = signal<UsuarioSesion | null>(null);
  private readonly _negocio = signal<NegocioSesion | null>(null);
  private readonly _cargando = signal(true);

  readonly usuario = this._usuario.asReadonly();
  readonly negocio = this._negocio.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly rol = computed(() => this._usuario()?.rol ?? null);
  readonly esDueno = computed(() => this.rol() === 'DUENO');
  readonly esBarbero = computed(() => this.rol() === 'BARBERO');
  readonly barberoId = computed(() => this._usuario()?.barberoId ?? null);
  readonly barberoNombre = computed(() => this._usuario()?.barberoNombre ?? null);
  readonly inicial = computed(() => {
    const nombre = (this._usuario()?.barberoNombre ?? this._usuario()?.nombre)?.trim();
    return nombre ? nombre.charAt(0).toUpperCase() : 'A';
  });

  private sesionConsultada = false;
  private consultaEnCurso: Promise<void> | null = null;

  /**
   * Consulta GET /api/admin/auth/me una sola vez (o hasta el próximo login/logout).
   * Un 401 (o cualquier fallo de red) deja la sesión en null sin lanzar error.
   */
  cargarSesion(): Promise<void> {
    if (this.sesionConsultada) {
      return Promise.resolve();
    }
    if (this.consultaEnCurso) {
      return this.consultaEnCurso;
    }

    this._cargando.set(true);
    this.consultaEnCurso = (async () => {
      try {
        const sesion = await firstValueFrom(
          this.http.get<SesionRespuesta>('/api/admin/auth/me', { withCredentials: true }),
        );
        this.aplicarSesion(sesion);
      } catch {
        this.limpiarSesionLocal();
      } finally {
        this.sesionConsultada = true;
        this._cargando.set(false);
        this.consultaEnCurso = null;
      }
    })();

    return this.consultaEnCurso;
  }

  /**
   * Bootstrap CSRF (GET /auth/csrf) y luego POST /auth/login con la cookie de sesión.
   * El header X-XSRF-TOKEN lo agrega HttpClient a partir de la cookie XSRF-TOKEN.
   */
  async iniciarSesion(correo: string, contrasena: string): Promise<ResultadoInicioSesion> {
    try {
      await firstValueFrom(
        this.http.get<CsrfRespuesta>('/api/admin/auth/csrf', { withCredentials: true }),
      );
      const sesion = await firstValueFrom(
        this.http.post<SesionRespuesta>(
          '/api/admin/auth/login',
          { correo, contrasena },
          { withCredentials: true },
        ),
      );
      this.aplicarSesion(sesion);
      this.sesionConsultada = true;
      this._cargando.set(false);
      return { ok: true };
    } catch (error) {
      const estado = error instanceof HttpErrorResponse ? error.status : 0;
      return { ok: false, mensaje: this.mensajeDeError(estado) };
    }
  }

  /**
   * Refresca el CSRF (por si la cookie ya no está en el navegador), cierra la sesión en el
   * servidor y limpia el estado local aunque la red falle.
   */
  async cerrarSesion(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.get<CsrfRespuesta>('/api/admin/auth/csrf', { withCredentials: true }),
      );
      await firstValueFrom(
        this.http.post<void>('/api/admin/auth/logout', null, { withCredentials: true }),
      );
    } catch {
      // Si el servidor no responde o la sesión ya expiró, igual se limpia el estado local.
    } finally {
      this.limpiarSesionLocal();
      this.sesionConsultada = true;
      this._cargando.set(false);
    }
  }

  private aplicarSesion(sesion: SesionRespuesta): void {
    this._usuario.set(sesion.usuario);
    this._negocio.set(sesion.negocio);
  }

  private limpiarSesionLocal(): void {
    this._usuario.set(null);
    this._negocio.set(null);
  }

  private mensajeDeError(estado: number): string {
    if (estado === 401) {
      return MENSAJE_401;
    }
    if (estado === 429) {
      return MENSAJE_429;
    }
    return MENSAJE_GENERICO;
  }
}
