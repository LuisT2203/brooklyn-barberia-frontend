import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { mensajeErrorApi } from '../core/catalogo-admin.service';
import {
  ReservaPendiente,
  ReservaPendienteApiService,
  RolAvisoReserva,
} from '../core/reserva-pendiente.service';
import { ToastService } from '../core/toast.service';
import { Icono } from './icono';

const INTERVALO_MS = 15_000;

/**
 * Avisos internos de reservas públicas PENDIENTE para el dueño o el barbero.
 * Hace polling liviano del endpoint de pendientes mientras el panel/agenda está abierto,
 * compara ids y avisa solo cuando aparece una reserva nueva (toast + sonido + notificación
 * del navegador si está permitida). El botón flotante muestra el total de pendientes y abre
 * un panel para revisar y CONFIRMAR directamente o abrir la agenda en la fecha de la cita.
 * No es push: requiere la pestaña abierta; WhatsApp/auto-confirmación son fase 2.
 */
@Component({
  selector: 'app-aviso-reservas',
  imports: [Icono],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pendientes().length > 0) {
      <div class="aviso-reservas">
        @if (!panelAbierto()) {
          <button
            type="button"
            class="aviso-fab"
            (click)="abrirPanel()"
            [attr.aria-label]="
              pendientes().length === 1
                ? '1 reserva pendiente de confirmar'
                : pendientes().length + ' reservas pendientes de confirmar'
            "
            [attr.aria-expanded]="false"
            aria-controls="aviso-reservas-panel"
          >
            <span class="aviso-fab-icono" aria-hidden="true">
              <app-icono nombre="alerta" [tamano]="17" />
            </span>
            <span class="aviso-fab-texto">
              {{ pendientes().length }}
              {{ pendientes().length === 1 ? 'reserva por confirmar' : 'reservas por confirmar' }}
            </span>
          </button>
        } @else {
          <section
            id="aviso-reservas-panel"
            class="aviso-panel"
            role="region"
            aria-label="Reservas pendientes de confirmar"
          >
            <header class="aviso-cabecera">
              <div>
                <p class="aviso-eyebrow">Nueva reserva pública</p>
                <h2 class="aviso-titulo">
                  Por confirmar
                  <span class="aviso-contador">{{ pendientes().length }}</span>
                </h2>
              </div>
              <button
                type="button"
                class="aviso-cerrar"
                (click)="cerrarPanel()"
                aria-label="Cerrar avisos de reservas pendientes"
              >
                <app-icono nombre="cerrar" [tamano]="18" />
              </button>
            </header>

            @if (error()) {
              <p class="aviso-error" role="alert">
                <app-icono nombre="alerta" [tamano]="16" />
                <span>{{ error() }}</span>
              </p>
            }

            <ul class="aviso-lista">
              @for (p of pendientes(); track p.id) {
                <li class="aviso-item">
                  <p class="aviso-item-cliente">{{ p.clienteNombre }}</p>
                  <p class="aviso-item-servicio">{{ p.servicioNombre }}</p>
                  <p class="aviso-item-meta">
                    <app-icono nombre="calendario" [tamano]="13" />
                    <span>{{ fechaHora(p.inicio) }}</span>
                    @if (p.barberoNombre) {
                      <span class="aviso-separador" aria-hidden="true">·</span>
                      <span>{{ p.barberoNombre }}</span>
                    }
                  </p>
                  @if (p.retencionHasta) {
                    <p class="aviso-item-vence">Retención hasta {{ hora(p.retencionHasta) }} h</p>
                  }
                  <div class="aviso-item-acciones">
                    <button
                      type="button"
                      class="aviso-btn aviso-btn-primario"
                      (click)="confirmar(p)"
                      [disabled]="ocupadoId() === p.id || !puedeConfirmar()"
                    >
                      <app-icono nombre="check" [tamano]="15" />
                      {{ ocupadoId() === p.id ? 'Confirmando…' : 'Confirmar' }}
                    </button>
                    <button
                      type="button"
                      class="aviso-btn aviso-btn-secundario"
                      (click)="verEnAgenda(p)"
                      [disabled]="ocupadoId() === p.id"
                    >
                      Ver agenda
                    </button>
                  </div>
                </li>
              }
            </ul>

            <footer class="aviso-pie">
              @if (permisoNotif() === 'default') {
                <button
                  type="button"
                  class="aviso-btn aviso-btn-enlace"
                  (click)="activarNotificaciones()"
                >
                  Activar avisos del navegador
                </button>
              }
              <p class="aviso-pie-nota">Se actualiza cada 15 s mientras el panel está abierto.</p>
            </footer>
          </section>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .aviso-reservas {
      position: fixed;
      right: max(0.85rem, env(safe-area-inset-right));
      bottom: max(0.85rem, env(safe-area-inset-bottom));
      z-index: 70;
      display: flex;
      justify-content: flex-end;
      width: min(24rem, calc(100vw - 1.7rem));
      pointer-events: none;
    }

    .aviso-fab,
    .aviso-panel {
      pointer-events: auto;
    }

    .aviso-fab {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      min-height: 2.75rem;
      padding: 0.55rem 0.95rem 0.55rem 0.6rem;
      border: 2px solid var(--color-tinta);
      border-radius: 999px;
      background: var(--color-lima);
      color: var(--color-tinta);
      box-shadow: 0 0.65rem 1.8rem -0.55rem rgba(11, 12, 10, 0.65);
      cursor: pointer;
      font-family: var(--font-mono);
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .aviso-fab:hover {
      filter: brightness(1.04);
    }

    .aviso-fab:focus-visible,
    .aviso-btn:focus-visible,
    .aviso-cerrar:focus-visible {
      outline: 3px solid var(--color-tinta);
      outline-offset: 2px;
    }

    .aviso-fab-icono {
      display: inline-flex;
      width: 1.85rem;
      height: 1.85rem;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      background: var(--color-tinta);
      color: var(--color-lima);
    }

    .aviso-panel {
      width: 100%;
      max-height: min(78dvh, 34rem);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 2px solid var(--color-tinta);
      border-radius: 1.25rem;
      background: var(--color-papel);
      color: var(--color-tinta);
      box-shadow: 0 1.25rem 3rem -0.75rem rgba(11, 12, 10, 0.7);
    }

    .aviso-cabecera {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.9rem 0.95rem 0.75rem;
      border-bottom: 2px solid rgba(11, 12, 10, 0.12);
    }

    .aviso-eyebrow {
      margin: 0;
      font-family: var(--font-mono);
      font-size: 0.58rem;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--color-oliva);
    }

    .aviso-titulo {
      margin: 0.15rem 0 0;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      font-family: var(--font-display);
      font-size: 1.65rem;
      line-height: 0.95;
      text-transform: uppercase;
    }

    .aviso-contador {
      display: inline-flex;
      min-width: 1.55rem;
      height: 1.55rem;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      background: var(--color-tinta);
      color: var(--color-lima);
      font-family: var(--font-mono);
      font-size: 0.72rem;
      font-weight: 800;
    }

    .aviso-cerrar {
      display: inline-flex;
      width: 2.75rem;
      height: 2.75rem;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      border: 1.5px solid rgba(11, 12, 10, 0.25);
      border-radius: 999px;
      background: transparent;
      color: var(--color-tinta);
      cursor: pointer;
    }

    .aviso-error {
      display: flex;
      gap: 0.45rem;
      align-items: flex-start;
      margin: 0.7rem 0.9rem 0;
      padding: 0.55rem 0.65rem;
      border: 1.5px solid rgba(180, 70, 30, 0.35);
      border-radius: 0.75rem;
      background: rgba(180, 70, 30, 0.09);
      color: #7a2c11;
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.35;
    }

    .aviso-lista {
      margin: 0;
      padding: 0.7rem 0.75rem;
      list-style: none;
      display: grid;
      gap: 0.55rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .aviso-item {
      padding: 0.65rem 0.7rem 0.6rem;
      border: 1.5px solid rgba(11, 12, 10, 0.16);
      border-radius: 0.95rem;
      background: #fff;
    }

    .aviso-item-cliente {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1.2rem;
      line-height: 0.95;
      text-transform: uppercase;
    }

    .aviso-item-servicio {
      margin: 0.2rem 0 0;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--color-oliva);
    }

    .aviso-item-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem;
      margin: 0.35rem 0 0;
      font-family: var(--font-mono);
      font-size: 0.62rem;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: var(--color-tinta);
    }

    .aviso-separador {
      opacity: 0.5;
    }

    .aviso-item-vence {
      margin: 0.3rem 0 0;
      font-size: 0.7rem;
      font-weight: 600;
      color: var(--color-oliva);
    }

    .aviso-item-acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-top: 0.55rem;
    }

    .aviso-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      min-height: 2.75rem;
      padding: 0.4rem 0.8rem;
      border-radius: 999px;
      border: 1.5px solid var(--color-tinta);
      font-family: var(--font-mono);
      font-size: 0.66rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      cursor: pointer;
    }

    .aviso-btn:disabled {
      opacity: 0.55;
      cursor: default;
    }

    .aviso-btn-primario {
      background: var(--color-tinta);
      color: var(--color-papel);
    }

    .aviso-btn-secundario {
      background: transparent;
      color: var(--color-tinta);
    }

    .aviso-btn-enlace {
      min-height: 2.5rem;
      padding: 0.25rem 0.5rem;
      border-color: transparent;
      background: transparent;
      color: var(--color-tinta);
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .aviso-pie {
      padding: 0.55rem 0.9rem 0.75rem;
      border-top: 2px solid rgba(11, 12, 10, 0.1);
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }

    .aviso-pie-nota {
      margin: 0;
      font-size: 0.66rem;
      line-height: 1.35;
      color: var(--color-oliva);
    }

    @media (max-width: 420px) {
      .aviso-reservas {
        left: 0.75rem;
        right: 0.75rem;
        width: auto;
      }

      .aviso-fab {
        margin-left: auto;
      }
    }
  `,
})
export class AvisoReservas implements OnInit, OnDestroy {
  readonly rol = input.required<RolAvisoReserva>();

  private readonly api = inject(ReservaPendienteApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly pendientes = signal<ReservaPendiente[]>([]);
  readonly panelAbierto = signal(false);
  readonly ocupadoId = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly permisoNotif = signal<NotificationPermission | 'unsupported'>(this.permisoInicial());

  private idsConocidos = new Set<number>();
  private inicializado = false;
  private cargando = false;
  private destruido = false;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private audioCtx: AudioContext | null = null;
  private readonly desbloquearAudio = (): void => {
    try {
      const ctx = this.obtenerAudio();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // El navegador puede bloquear audio hasta una interacción; no afecta los avisos visuales.
    }
  };

  ngOnInit(): void {
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this.desbloquearAudio, {
        once: true,
        passive: true,
      });
    }
    void this.cargar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', this.desbloquearAudio);
    }
    try {
      void this.audioCtx?.close();
    } catch {
      // ignorar
    }
  }

  puedeConfirmar(): boolean {
    return true;
  }

  abrirPanel(): void {
    this.panelAbierto.set(true);
  }

  cerrarPanel(): void {
    this.panelAbierto.set(false);
  }

  async confirmar(p: ReservaPendiente): Promise<void> {
    if (this.ocupadoId() !== null) return;
    this.ocupadoId.set(p.id);
    this.error.set(null);
    try {
      await this.api.confirmar(this.rol(), p.id);
      this.idsConocidos.delete(p.id);
      this.pendientes.update((lista) => lista.filter((item) => item.id !== p.id));
      this.toast.mostrar(`Reserva de ${p.clienteNombre} confirmada.`, 'exito');
      if (this.pendientes().length === 0) {
        this.panelAbierto.set(false);
      }
    } catch (error) {
      const mensaje = mensajeErrorApi(error, 'No se pudo confirmar la reserva.');
      this.error.set(mensaje);
      this.toast.mostrar(mensaje, 'alerta');
      void this.cargar();
    } finally {
      this.ocupadoId.set(null);
    }
  }

  verEnAgenda(p: ReservaPendiente): void {
    this.panelAbierto.set(false);
    const ruta = this.rol() === 'admin' ? '/admin/agenda' : '/barbero/agenda';
    const fecha = p.inicio.slice(0, 10);
    void this.router.navigate([ruta], { queryParams: { fecha } });
  }

  async activarNotificaciones(): Promise<void> {
    if (typeof Notification === 'undefined') return;
    try {
      const permiso = await Notification.requestPermission();
      this.permisoNotif.set(permiso);
    } catch {
      // si el navegador no permite pedir permiso, quedan toast + sonido + panel
    }
  }

  fechaHora(isoLocal: string): string {
    const [fecha, hora = ''] = isoLocal.split('T');
    const [y, m, d] = fecha.split('-');
    if (!y || !m || !d) return isoLocal;
    return `${d}/${m} · ${hora.slice(0, 5)} h`;
  }

  hora(isoLocal: string): string {
    return isoLocal.slice(11, 16);
  }

  private permisoInicial(): NotificationPermission | 'unsupported' {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  }

  private async cargar(): Promise<void> {
    if (this.cargando || this.destruido) return;
    this.cargando = true;
    try {
      const lista = await this.api.listar(this.rol());
      if (this.destruido) return;
      const primera = !this.inicializado;
      const nuevos = primera
        ? []
        : lista.filter((reserva) => !this.idsConocidos.has(reserva.id));
      this.idsConocidos = new Set(lista.map((reserva) => reserva.id));
      this.inicializado = true;
      this.pendientes.set(lista);
      if (nuevos.length > 0) {
        this.avisarNuevas(nuevos);
        this.panelAbierto.set(true);
      }
      this.error.set(null);
    } catch {
      // Un fallo de red o de sesión no debe molestar en cada poll; se reintenta en el próximo.
    } finally {
      this.cargando = false;
      if (!this.destruido) {
        this.programar();
      }
    }
  }

  private programar(): void {
    if (this.temporizador !== null) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.cargar();
    }, INTERVALO_MS);
  }

  private avisarNuevas(nuevas: ReservaPendiente[]): void {
    const primera = nuevas[0];
    const texto =
      nuevas.length === 1
        ? `Nueva reserva pendiente: ${primera.clienteNombre} · ${this.fechaHora(primera.inicio)} · ${primera.servicioNombre}`
        : `${nuevas.length} nuevas reservas pendientes de confirmar`;
    this.toast.mostrar(texto, 'info', 9000);
    this.sonar();
    this.notificarNavegador(nuevas);
  }

  private sonar(): void {
    try {
      const ctx = this.obtenerAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const ahora = ctx.currentTime;
      for (const [desfase, frecuencia] of [
        [0, 880],
        [0.2, 1174.66],
      ] as const) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = frecuencia;
        gain.gain.setValueAtTime(0.0001, ahora + desfase);
        gain.gain.exponentialRampToValueAtTime(0.16, ahora + desfase + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ahora + desfase + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ahora + desfase);
        osc.stop(ahora + desfase + 0.18);
      }
    } catch {
      // Sin audio disponible: quedan toast, panel y notificación del navegador.
    }
  }

  private obtenerAudio(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    const nav = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Ctor = window.AudioContext ?? nav.webkitAudioContext;
    if (!Ctor) return null;
    this.audioCtx = new Ctor();
    return this.audioCtx;
  }

  private notificarNavegador(nuevas: ReservaPendiente[]): void {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      const primera = nuevas[0];
      const body =
        nuevas.length === 1
          ? `${primera.clienteNombre} · ${this.fechaHora(primera.inicio)} · ${primera.servicioNombre}`
          : `${nuevas.length} reservas esperan confirmación en la agenda.`;
      new Notification('Nueva reserva pendiente', { body, tag: `reserva-${primera.id}` });
    } catch {
      // Algunos navegadores móviles no permiten Notification directa; el panel sigue visible.
    }
  }
}
