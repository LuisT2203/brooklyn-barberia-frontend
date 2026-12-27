import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EstadoCita } from './modelos';

/* ==========================================================================
   Tipos de la API pública (/api/publico/**)
   Fechas-hora en hora local del negocio sin offset ("2026-12-21T16:00")
   y fechas como "YYYY-MM-DD". El backend guarda UTC.
   ========================================================================== */

export interface TramoHorarioPublico {
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
}

export interface NegocioPublico {
  slug: string;
  nombre: string;
  direccion: string;
  telefono: string;
  emailContacto: string | null;
  instagramUrl: string | null;
  logoUrl: string | null;
  colorMarca: string;
  moneda: string;
  zonaHoraria: string;
  agendaPublicaActiva: boolean;
  antelacionMinimaMin: number;
  horizonteDias: number;
  granularidadMin: number;
  horario: TramoHorarioPublico[];
}

export interface ServicioPublico {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number;
  duracionMin: number;
  categoria: string | null;
  imagenUrl: string | null;
  orden: number;
  barberosIds: number[];
}

export interface BarberoPublico {
  id: number;
  nombre: string;
  fotoUrl: string | null;
  orden: number;
  serviciosIds: number[];
}

export interface FidelidadCatalogo {
  activa: boolean;
  nombre: string;
  sellosRequeridos: number;
  premio: string;
}

export interface CatalogoPublico {
  negocio: NegocioPublico;
  servicios: ServicioPublico[];
  barberos: BarberoPublico[];
  fidelidad?: FidelidadCatalogo;
}

export type EstadoBarberoEnVivo =
  | 'LIBRE'
  | 'EN_ATENCION'
  | 'OCUPADO'
  | 'BLOQUEADO'
  | 'FUERA_DE_HORARIO'
  | string;

export interface BarberoEnVivoPublico {
  id: number;
  nombre: string;
  estado: EstadoBarberoEnVivo;
  disponibleAhora: boolean;
  /** Fecha-hora local del negocio sin offset si está ocupado o en pausa. */
  ocupadoHasta: string | null;
  /** Próxima cita confirmada de hoy, si existe. */
  proximaCita: string | null;
  /** Avance 0–100 de la cita actual, o null si no aplica. */
  progreso: number | null;
}

export interface AgendaEnVivoPublica {
  fecha: string;
  horaActual: string;
  abierto: boolean;
  agendaPublicaActiva: boolean;
  barberos: BarberoEnVivoPublico[];
}

export interface NegocioResumenPublico {
  slug: string;
  nombre: string;
  direccion: string;
  telefono: string;
}

export interface CitaPublicaCreada {
  gestionToken: string;
  estado: EstadoCita;
  retencionHasta: string | null;
  inicio: string;
  fin: string;
  servicioNombre: string;
  barberoNombre: string;
  precio: number;
  duracionMin: number;
  clienteNombre: string;
  negocio: NegocioResumenPublico;
  /** Solo viaja en el 201 cuando el cliente fue creado en esa misma reserva. */
  tarjetaToken?: string | null;
  /**
   * `true` si el teléfono del cliente aún no está verificado y la verificación por WhatsApp está
   * activa: la UI debe pedir el código de 6 dígitos antes de mostrar la reserva como creada.
   */
  requiereVerificacionTelefono: boolean;
}

export interface CitaPublicaDetalle {
  negocio: NegocioResumenPublico;
  clienteNombre: string;
  servicioNombre: string;
  barberoNombre: string;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  precio: number;
  duracionMin: number;
  retencionHasta?: string | null;
  puedeReprogramar: boolean;
  puedeCancelar: boolean;
  /** `true` si el cliente ya verificó su teléfono por WhatsApp. */
  telefonoVerificado: boolean;
  /** `true` solo si la cita está PENDIENTE, el teléfono no está verificado y la verificación está activa. */
  requiereVerificacionTelefono: boolean;
}

export interface DisponibilidadPublica {
  fecha: string;
  horas: string[];
}

export interface CrearReservaPublicaPayload {
  servicioId: number;
  barberoId: number;
  /** Hora local del negocio sin offset: "YYYY-MM-DDTHH:mm". */
  inicio: string;
  nombre: string;
  telefono: string;
  aceptaDatos: boolean;
  /** Token de Cloudflare Turnstile cuando la verificación humana está activa en la reserva. */
  turnstileToken?: string;
}

/* ---------------------------- Tarjeta pública ---------------------------- */

export interface TarjetaPublicaNegocio {
  slug: string;
  nombre: string;
  logoUrl: string | null;
  colorMarca: string;
  telefono: string;
}

export interface TarjetaPublicaProximaCita {
  inicio: string;
  fin: string;
  servicioNombre: string;
  barberoNombre: string;
  gestionToken: string;
  estado: EstadoCita;
}

export interface TarjetaPublica {
  negocio: TarjetaPublicaNegocio;
  tarjetaNombre: string;
  clienteNombre: string;
  tarjetaCodigo: string;
  sellosActuales: number;
  sellosRequeridos: number;
  premio: string;
  premioListo: boolean;
  programaActivo: boolean;
  proximaCita: TarjetaPublicaProximaCita | null;
}

export interface QuieroMiTarjetaPayload {
  nombre: string;
  telefono: string;
  aceptaDatos: boolean;
}

export interface QuieroMiTarjetaRespuesta {
  /** Token nuevo solo si la tarjeta se creó en esta solicitud; null si el teléfono ya existía. */
  tarjetaToken: string | null;
  mensaje: string;
}

/* ------------------------- Pantalla TV pública ------------------------- */

export interface TvNegocio {
  slug: string;
  nombre: string;
  logoUrl: string | null;
  colorMarca: string;
}

export interface TvBarbero {
  id: number;
  nombre: string;
}

export type EstadoCitaTv = 'CONFIRMADA' | 'EN_ATENCION';

export interface TvCita {
  /** Hora local del negocio "HH:mm". */
  inicio: string;
  fin: string;
  servicioNombre: string;
  /** Nombre corto del cliente (nunca teléfono ni ID de cliente). */
  clienteNombre: string;
  barberoId: number;
  barberoNombre: string;
  estado: EstadoCitaTv | string;
}

export interface TvYoutube {
  tipo: 'VIDEO' | 'PLAYLIST' | string;
  id: string;
}

export interface TvPublica {
  negocio: TvNegocio;
  /** Fecha local del negocio "YYYY-MM-DD". */
  fecha: string;
  barberos: TvBarbero[];
  citas: TvCita[];
  youtube: TvYoutube | null;
  /** Modo TV ligero: sin video automático ni efectos pesados. */
  modoLigero?: boolean;
}

export interface TvVinculacionCreada {
  codigo: string;
  solicitudToken: string;
  expiraEn: string;
}

export interface TvVinculacionEstadoRespuesta {
  estado: 'PENDIENTE' | 'APROBADA' | 'EXPIRADA' | string;
}

/* ==========================================================================
   Errores de la API pública: siempre se prioriza el `mensaje` del backend.
   Nunca se registran tokens ni cuerpos de error en consola.
   ========================================================================== */

export function mensajeErrorPublico(error: unknown, porDefecto: string): string {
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
    if (error.status === 0) {
      return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    }
    if (error.status === 404) {
      return 'Enlace no válido.';
    }
    if (error.status === 429) {
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    }
    if (error.status >= 500) {
      return 'El servidor tuvo un problema. Intenta nuevamente en unos segundos.';
    }
  }
  return porDefecto;
}

/** Código de negocio opcional que acompaña a algunos errores (409/429). */
export function codigoErrorPublico(error: unknown): string | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const cuerpo = error.error as { codigo?: unknown };
    if (typeof cuerpo.codigo === 'string') {
      return cuerpo.codigo;
    }
  }
  return null;
}

export function estadoHttpError(error: unknown): number {
  return error instanceof HttpErrorResponse ? error.status : 0;
}

/**
 * Segundos de espera que indica el backend en el header `Retry-After` (respuestas 429 de
 * verificación/reenvío), o `null` si no viene o no es un número positivo.
 */
export function segundosEsperaPublico(error: unknown): number | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const valor = error.headers?.get('Retry-After');
  if (!valor) {
    return null;
  }
  const segundos = Number.parseInt(valor.trim(), 10);
  return Number.isFinite(segundos) && segundos > 0 ? segundos : null;
}

/* ==========================================================================
   Servicio HTTP de la reserva pública y gestión por token
   ========================================================================== */

@Injectable({ providedIn: 'root' })
export class PublicoApiService {
  private readonly http = inject(HttpClient);

  async catalogo(slug: string): Promise<CatalogoPublico> {
    return firstValueFrom(
      this.http.get<CatalogoPublico>(`/api/publico/b/${encodeURIComponent(slug)}/catalogo`),
    );
  }

  /** Estado público en vivo de los barberos (sin datos de clientes; se actualiza con polling). */
  async agendaEnVivo(slug: string): Promise<AgendaEnVivoPublica> {
    return firstValueFrom(
      this.http.get<AgendaEnVivoPublica>(
        `/api/publico/b/${encodeURIComponent(slug)}/agenda-en-vivo`,
      ),
    );
  }

  async disponibilidad(
    slug: string,
    fecha: string,
    servicioId: number,
    barberoId: number,
  ): Promise<string[]> {
    const respuesta = await firstValueFrom(
      this.http.get<DisponibilidadPublica>(
        `/api/publico/b/${encodeURIComponent(slug)}/disponibilidad`,
        {
          params: {
            fecha,
            servicioId: String(servicioId),
            barberoId: String(barberoId),
          },
        },
      ),
    );
    return respuesta.horas ?? [];
  }

  async crearReserva(slug: string, payload: CrearReservaPublicaPayload): Promise<CitaPublicaCreada> {
    return firstValueFrom(
      this.http.post<CitaPublicaCreada>(`/api/publico/b/${encodeURIComponent(slug)}/citas`, payload),
    );
  }

  async obtenerCita(token: string): Promise<CitaPublicaDetalle> {
    return firstValueFrom(
      this.http.get<CitaPublicaDetalle>(`/api/publico/citas/${encodeURIComponent(token)}`),
    );
  }

  async disponibilidadGestion(token: string, fecha: string): Promise<string[]> {
    const respuesta = await firstValueFrom(
      this.http.get<DisponibilidadPublica>(
        `/api/publico/citas/${encodeURIComponent(token)}/disponibilidad`,
        { params: { fecha } },
      ),
    );
    return respuesta.horas ?? [];
  }

  async reprogramar(token: string, inicio: string): Promise<CitaPublicaDetalle> {
    return firstValueFrom(
      this.http.post<CitaPublicaDetalle>(
        `/api/publico/citas/${encodeURIComponent(token)}/reprogramar`,
        { inicio },
      ),
    );
  }

  async cancelar(token: string, motivo?: string): Promise<CitaPublicaDetalle> {
    const limpio = motivo?.trim();
    return firstValueFrom(
      this.http.post<CitaPublicaDetalle>(
        `/api/publico/citas/${encodeURIComponent(token)}/cancelar`,
        limpio ? { motivo: limpio } : {},
      ),
    );
  }

  /**
   * Verifica el teléfono de la cita con el código OTP de 6 dígitos enviado por WhatsApp.
   * 200 → detalle actualizado (`telefonoVerificado: true`); 400 código inválido/vencido;
   * 429 con `Retry-After`; 404 enlace no válido; 409 verificación no habilitada.
   */
  async verificarTelefono(token: string, codigo: string): Promise<CitaPublicaDetalle> {
    return firstValueFrom(
      this.http.post<CitaPublicaDetalle>(
        `/api/publico/citas/${encodeURIComponent(token)}/verificar-telefono`,
        { codigo },
      ),
    );
  }

  /**
   * Reenvía un código OTP nuevo para la cita (cooldown de 60 s y cupo por hora en backend).
   * 200 → detalle actualizado (idempotente si el teléfono ya estaba verificado); 429 con
   * `Retry-After`; 409 si la cita ya no está PENDIENTE o la verificación está inactiva.
   */
  async reenviarCodigo(token: string): Promise<CitaPublicaDetalle> {
    return firstValueFrom(
      this.http.post<CitaPublicaDetalle>(
        `/api/publico/citas/${encodeURIComponent(token)}/reenviar-codigo`,
        null,
      ),
    );
  }

  /** URL relativa de descarga del .ics (misma origen; el backend envía Content-Disposition). */
  urlCalendario(token: string): string {
    return `/api/publico/citas/${encodeURIComponent(token)}/calendario.ics`;
  }

  /** "Mi tarjeta" pública por token (sin sesión). Token inválido/rotado → 404. */
  async obtenerTarjeta(token: string): Promise<TarjetaPublica> {
    return firstValueFrom(
      this.http.get<TarjetaPublica>(`/api/publico/tarjetas/${encodeURIComponent(token)}`),
    );
  }

  /** "Quiero mi tarjeta": 201 con tarjetaToken si el teléfono es nuevo; 200 genérico si existe. */
  async quieroMiTarjeta(slug: string, payload: QuieroMiTarjetaPayload): Promise<QuieroMiTarjetaRespuesta> {
    return firstValueFrom(
      this.http.post<QuieroMiTarjetaRespuesta>(
        `/api/publico/b/${encodeURIComponent(slug)}/tarjeta`,
        payload,
      ),
    );
  }

  /** Pantalla TV por token (sin sesión ni cookies). Token inválido/inactivo/rotado → 404. */
  async obtenerTv(token: string): Promise<TvPublica> {
    return firstValueFrom(
      this.http.get<TvPublica>(`/api/publico/tv/${encodeURIComponent(token)}`),
    );
  }

  /** Vinculación de TV: la pantalla sin token pide un código de 6 dígitos (vence en 10 min). */
  async crearVinculacionTv(): Promise<TvVinculacionCreada> {
    return firstValueFrom(
      this.http.post<TvVinculacionCreada>('/api/publico/tv/vinculaciones', null),
    );
  }

  /** La TV consulta su solicitud: PENDIENTE, APROBADA (ya puede usar su token) o EXPIRADA. */
  async consultarVinculacionTv(solicitudToken: string): Promise<TvVinculacionEstadoRespuesta> {
    return firstValueFrom(
      this.http.get<TvVinculacionEstadoRespuesta>(
        `/api/publico/tv/vinculaciones/${encodeURIComponent(solicitudToken)}`,
      ),
    );
  }
}
