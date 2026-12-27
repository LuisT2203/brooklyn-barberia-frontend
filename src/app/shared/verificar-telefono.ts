import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  CitaPublicaDetalle,
  PublicoApiService,
  codigoErrorPublico,
  estadoHttpError,
  mensajeErrorPublico,
  segundosEsperaPublico,
} from '../core/publico-api.service';
import { Icono } from './icono';

/** Espera visible antes de habilitar "Reenviar código" (coincide con el cooldown del backend). */
const ESPERA_REENVIO_SEG = 60;
/** Espera por defecto si un 429 no trae `Retry-After` utilizable. */
const ESPERA_429_POR_DEFECTO_SEG = 60;
const MENSAJE_CODIGO_INVALIDO = 'Código inválido o vencido. Solicita un nuevo código.';

/** "60 s", "45 s", "3 min", "1 min 30 s" (redondea hacia arriba para no prometer de menos). */
export function formatearEsperaVerificacion(segundos: number): string {
  const total = Math.max(0, Math.ceil(segundos));
  if (total <= 60) {
    return `${total} s`;
  }
  const minutos = Math.floor(total / 60);
  const resto = total % 60;
  return resto === 0 ? `${minutos} min` : `${minutos} min ${resto} s`;
}

/**
 * Bloque reutilizable de verificación de teléfono por WhatsApp (código OTP de 6 dígitos).
 * Se usa tras la reserva pública (cuando el 201 trae `requiereVerificacionTelefono: true`) y en
 * la página de gestión de la cita (cuando el detalle trae `requiereVerificacionTelefono: true`).
 *
 * - Input de 6 dígitos (`inputmode="numeric"`, solo dígitos, `maxlength="6"`), "Verificar" y
 *   "Reenviar código" con cuenta regresiva visible de 60 s.
 * - 400 → mensaje genérico de código inválido/vencido (se muestra el del backend si viene).
 * - 429 → usa `Retry-After` para la espera y bloquea el reenvío/verificación durante ese tiempo.
 * - 404 → "Enlace no válido"; 409 → mensaje del backend y emite `recargar` para resincronizar.
 * - Emite `verificado` con el detalle actualizado (200) y `actualizada` tras un reenvío exitoso.
 * - No registra tokens ni códigos en consola.
 */
@Component({
  selector: 'app-verificar-telefono',
  imports: [Icono],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="verif" [attr.aria-labelledby]="mostrarTitulo() ? 'verif-titulo' : null">
      @if (mostrarTitulo()) {
        <div class="flex items-start gap-3">
          <span class="verif-icono" aria-hidden="true">
            <app-icono nombre="whatsapp" [tamano]="22" />
          </span>
          <div class="min-w-0">
            <p class="etiqueta text-oliva">Verificación por WhatsApp</p>
            <h2
              id="verif-titulo"
              class="mt-0.5 font-display text-[2rem] leading-[0.95] uppercase outline-none"
            >
              Verifica tu número
            </h2>
          </div>
        </div>
      }

      <p class="text-sm leading-relaxed text-oliva" [class.mt-3]="mostrarTitulo()">
        Enviamos un código de 6 dígitos por WhatsApp a tu celular. Ingrésalo aquí para comprobar
        que el número es tuyo.
        <strong class="font-semibold text-tinta"
          >Cuando lo verifiques, el negocio podrá confirmar tu cita.</strong
        >
      </p>

      <form class="mt-4" (submit)="verificar(); $event.preventDefault()" novalidate>
        <div class="campo">
          <label for="verif-codigo" class="campo-label">
            Código de verificación
            <span class="campo-opcional">6 dígitos</span>
          </label>
          <input
            #inputCodigo
            id="verif-codigo"
            name="codigo"
            type="text"
            class="input verif-input"
            inputmode="numeric"
            autocomplete="one-time-code"
            enterkeyhint="done"
            pattern="[0-9]*"
            maxlength="6"
            placeholder="••••••"
            spellcheck="false"
            autocapitalize="off"
            [value]="codigo()"
            [disabled]="enviando()"
            [attr.aria-invalid]="errorCodigo() ? 'true' : null"
            [attr.aria-describedby]="errorCodigo() ? 'verif-codigo-error' : 'verif-codigo-ayuda'"
            (input)="alCambiarCodigo($event)"
          />
          @if (errorCodigo()) {
            <p id="verif-codigo-error" class="mensaje-error" role="alert" aria-live="assertive">
              <app-icono nombre="alerta" [tamano]="15" class="mt-px" />
              <span class="min-w-0">{{ errorCodigo() }}</span>
            </p>
          } @else {
            <p id="verif-codigo-ayuda" class="ayuda">
              Revisa WhatsApp en el celular que usaste para reservar. El código vence en 10 minutos.
            </p>
          }
        </div>

        @if (errorServidor()) {
          <p class="alerta-caja alerta-caja-error mt-3" role="alert" aria-live="assertive">
            <app-icono nombre="alerta" [tamano]="17" class="mt-0.5 shrink-0" />
            <span class="min-w-0">{{ errorServidor() }}</span>
          </p>
        }
        @if (aviso()) {
          <p class="alerta-caja alerta-caja-info mt-3" role="status" aria-live="polite">
            <app-icono nombre="check" [tamano]="17" class="mt-0.5 shrink-0" />
            <span class="min-w-0">{{ aviso() }}</span>
          </p>
        }

        <div class="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="submit"
            class="btn btn-lima verif-btn min-h-12 w-full sm:flex-1"
            [disabled]="enviando() || reenviando() || bloqueoVerificacion() > 0"
          >
            @if (enviando()) {
              <span class="cargando-spinner" aria-hidden="true"></span>
              Verificando…
            } @else {
              <app-icono nombre="check" [tamano]="18" />
              Verificar
            }
          </button>
          <button
            type="button"
            class="btn btn-linea verif-btn min-h-12 w-full sm:flex-1"
            [disabled]="reenviando() || enviando() || esperaReenvio() > 0"
            (click)="reenviar()"
          >
            @if (reenviando()) {
              <span class="cargando-spinner" aria-hidden="true"></span>
              Reenviando…
            } @else {
              <app-icono [nombre]="esperaReenvio() > 0 ? 'reloj' : 'whatsapp'" [tamano]="17" />
              {{ textoBotonReenviar() }}
            }
          </button>
        </div>

        @if (esperaReenvio() > 0) {
          <p class="ayuda mt-2 text-center">
            ¿No te llegó? Podrás pedir un nuevo código cuando termine la cuenta.
          </p>
        }
      </form>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .verif {
      padding: 1rem;
      border: 2px solid var(--color-tinta);
      border-radius: 1.5rem;
      background: #fff;
      color: var(--color-tinta);
    }

    @media (min-width: 640px) {
      .verif {
        padding: 1.25rem;
      }
    }

    .verif-icono {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.9rem;
      height: 2.9rem;
      flex-shrink: 0;
      border: 2px solid var(--color-tinta);
      border-radius: 1rem;
      background: var(--color-lima);
      color: var(--color-tinta);
    }

    .verif-input {
      padding-inline: 1rem 0.55rem;
      font-family: var(--font-mono);
      font-size: 1.45rem;
      font-weight: 700;
      letter-spacing: 0.5em;
      text-align: center;
    }

    .verif-input::placeholder {
      color: #a3a898;
      font-weight: 600;
      letter-spacing: 0.4em;
    }

    .verif-input:disabled {
      opacity: 0.6;
    }

    .verif-btn {
      padding-inline: 1rem;
      white-space: normal;
      line-height: 1.2;
    }
  `,
})
export class VerificarTelefono {
  private readonly api = inject(PublicoApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly inputCodigo = viewChild<ElementRef<HTMLInputElement>>('inputCodigo');

  /** Token de gestión de la cita. */
  readonly token = input.required<string>();
  /**
   * `true` (gestión) muestra el encabezado interno "Verifica tu número"; la reserva lo oculta
   * porque el título va en la cabecera de su tarjeta.
   */
  readonly mostrarTitulo = input(true);

  /** Verificación exitosa (200): detalle público actualizado. */
  readonly verificado = output<CitaPublicaDetalle>();
  /** Reenvío exitoso (200) cuando la cita sigue requiriendo verificación. */
  readonly actualizada = output<CitaPublicaDetalle>();
  /** La cita debe resincronizarse (404, verificación inactiva o estado ya no permitido). */
  readonly recargar = output<void>();

  readonly codigo = signal('');
  readonly enviando = signal(false);
  readonly reenviando = signal(false);
  readonly errorCodigo = signal<string | null>(null);
  readonly errorServidor = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly esperaReenvio = signal(ESPERA_REENVIO_SEG);
  readonly bloqueoVerificacion = signal(0);

  readonly textoBotonReenviar = computed(() => {
    const espera = this.esperaReenvio();
    if (espera <= 0) {
      return 'Reenviar código';
    }
    return espera <= 60
      ? `Reenviar código en ${espera} s`
      : `Reenviar código en ${Math.ceil(espera / 60)} min`;
  });

  private finReenvio = 0;
  private finBloqueo = 0;
  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.iniciarEsperaReenvio(ESPERA_REENVIO_SEG);
    this.destroyRef.onDestroy(() => this.detenerTemporizador());
  }

  alCambiarCodigo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 6);
    this.codigo.set(limpio);
    this.errorCodigo.set(null);
    this.errorServidor.set(null);
    if (input.value !== limpio) {
      input.value = limpio;
    }
  }

  async verificar(): Promise<void> {
    if (this.enviando() || this.reenviando() || this.bloqueoVerificacion() > 0) {
      return;
    }
    const codigo = this.codigo();
    if (codigo.length !== 6) {
      this.errorCodigo.set('Ingresa el código de 6 dígitos que te enviamos por WhatsApp.');
      this.errorServidor.set(null);
      this.aviso.set(null);
      this.inputCodigo()?.nativeElement.focus();
      return;
    }
    this.enviando.set(true);
    this.errorCodigo.set(null);
    this.errorServidor.set(null);
    this.aviso.set(null);
    try {
      const cita = await this.api.verificarTelefono(this.token(), codigo);
      this.codigo.set('');
      this.verificado.emit(cita);
    } catch (error) {
      this.manejarErrorVerificacion(error);
    } finally {
      this.enviando.set(false);
    }
  }

  async reenviar(): Promise<void> {
    if (this.reenviando() || this.enviando() || this.esperaReenvio() > 0) {
      return;
    }
    this.reenviando.set(true);
    this.errorCodigo.set(null);
    this.errorServidor.set(null);
    this.aviso.set(null);
    try {
      const cita = await this.api.reenviarCodigo(this.token());
      if (!cita.requiereVerificacionTelefono) {
        // El teléfono ya estaba verificado (200 idempotente) o la cita ya no requiere el código.
        this.verificado.emit(cita);
        return;
      }
      this.iniciarEsperaReenvio(ESPERA_REENVIO_SEG);
      this.aviso.set('Te enviamos un nuevo código de 6 dígitos por WhatsApp.');
      this.inputCodigo()?.nativeElement.focus();
      this.actualizada.emit(cita);
    } catch (error) {
      this.manejarErrorReenvio(error);
    } finally {
      this.reenviando.set(false);
    }
  }

  private manejarErrorVerificacion(error: unknown): void {
    const estado = estadoHttpError(error);
    const codigo = codigoErrorPublico(error);
    if (estado === 400) {
      this.errorCodigo.set(mensajeErrorPublico(error, MENSAJE_CODIGO_INVALIDO));
      const input = this.inputCodigo()?.nativeElement;
      input?.focus();
      input?.select();
      return;
    }
    if (estado === 429) {
      const espera = segundosEsperaPublico(error) ?? ESPERA_429_POR_DEFECTO_SEG;
      this.bloquearVerificacion(espera);
      this.iniciarEsperaReenvio(espera);
      const mensaje = mensajeErrorPublico(error, '');
      this.errorServidor.set(
        mensaje.trim().length > 0
          ? mensaje
          : `Demasiados intentos. Espera ${formatearEsperaVerificacion(espera)} antes de intentarlo de nuevo.`,
      );
      return;
    }
    if (estado === 404) {
      this.errorServidor.set('Enlace no válido. Vuelve a abrir tu enlace de gestión.');
      this.recargar.emit();
      return;
    }
    if (estado === 409 && codigo === 'VERIFICACION_NO_HABILITADA') {
      this.errorServidor.set(
        mensajeErrorPublico(error, 'La verificación de teléfono por WhatsApp no está habilitada.'),
      );
      this.recargar.emit();
      return;
    }
    this.errorServidor.set(
      mensajeErrorPublico(error, 'No pudimos verificar tu código. Inténtalo de nuevo.'),
    );
  }

  private manejarErrorReenvio(error: unknown): void {
    const estado = estadoHttpError(error);
    const codigo = codigoErrorPublico(error);
    if (estado === 429) {
      const espera = segundosEsperaPublico(error) ?? ESPERA_429_POR_DEFECTO_SEG;
      this.iniciarEsperaReenvio(espera);
      const mensaje = mensajeErrorPublico(error, '');
      this.errorServidor.set(
        mensaje.trim().length > 0
          ? mensaje
          : `Demasiados intentos. Espera ${formatearEsperaVerificacion(espera)} antes de pedir otro código.`,
      );
      return;
    }
    if (estado === 404) {
      this.errorServidor.set('Enlace no válido. Vuelve a abrir tu enlace de gestión.');
      this.recargar.emit();
      return;
    }
    if (estado === 409) {
      this.errorServidor.set(
        codigo === 'ESTADO_NO_PERMITIDO'
          ? 'Esta cita ya no está pendiente de confirmación, así que no hace falta reenviar el código.'
          : mensajeErrorPublico(error, 'No se puede reenviar el código para esta cita.'),
      );
      this.recargar.emit();
      return;
    }
    this.errorServidor.set(
      mensajeErrorPublico(error, 'No pudimos reenviar el código. Inténtalo de nuevo.'),
    );
  }

  private iniciarEsperaReenvio(segundos: number): void {
    const espera = Math.max(0, Math.ceil(segundos));
    this.finReenvio = Date.now() + espera * 1000;
    this.esperaReenvio.set(espera);
    if (espera > 0) {
      this.programarTemporizador();
    }
  }

  private bloquearVerificacion(segundos: number): void {
    const espera = Math.max(0, Math.ceil(segundos));
    this.finBloqueo = Date.now() + espera * 1000;
    this.bloqueoVerificacion.set(espera);
    if (espera > 0) {
      this.programarTemporizador();
    }
  }

  private programarTemporizador(): void {
    if (this.temporizador !== null) {
      return;
    }
    this.temporizador = setInterval(() => {
      const ahora = Date.now();
      const reenvio = Math.max(0, Math.ceil((this.finReenvio - ahora) / 1000));
      const bloqueo = Math.max(0, Math.ceil((this.finBloqueo - ahora) / 1000));
      this.esperaReenvio.set(reenvio);
      this.bloqueoVerificacion.set(bloqueo);
      if (reenvio === 0 && bloqueo === 0) {
        this.detenerTemporizador();
      }
    }, 1000);
  }

  private detenerTemporizador(): void {
    if (this.temporizador !== null) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }
  }
}
