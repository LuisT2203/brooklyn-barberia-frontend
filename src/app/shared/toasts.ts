import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, TipoToast } from '../core/toast.service';
import { Icono, IconoNombre } from './icono';

@Component({
  selector: 'app-toasts',
  imports: [Icono],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts zona-oscura" aria-live="polite" aria-atomic="false" aria-label="Avisos">
      @for (toast of servicio.toasts(); track toast.id) {
        <div class="toast" role="status">
          <span class="toast-icono" [attr.data-tipo]="toast.tipo">
            <app-icono [nombre]="iconoDe(toast.tipo)" [tamano]="18" />
          </span>
          <p class="min-w-0 flex-1 text-sm font-medium leading-snug">{{ toast.texto }}</p>
          <button
            type="button"
            class="toast-cerrar"
            (click)="servicio.cerrar(toast.id)"
            aria-label="Cerrar aviso"
          >
            <app-icono nombre="cerrar" [tamano]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toast-icono {
      display: inline-flex;
      margin-top: 0.1rem;
      color: var(--color-ambar);
    }
    .toast-icono[data-tipo='exito'] {
      color: var(--color-lima);
    }
    .toast-icono[data-tipo='alerta'] {
      color: var(--color-naranja);
    }
    .toast-cerrar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      margin: -0.45rem -0.4rem -0.45rem 0;
      flex-shrink: 0;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--color-salvia);
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .toast-cerrar:hover {
      background: rgba(243, 239, 227, 0.12);
      color: var(--color-papel);
    }
  `,
})
export class Toasts {
  readonly servicio = inject(ToastService);

  iconoDe(tipo: TipoToast): IconoNombre {
    if (tipo === 'exito') return 'check';
    if (tipo === 'alerta') return 'reloj';
    return 'info';
  }
}
