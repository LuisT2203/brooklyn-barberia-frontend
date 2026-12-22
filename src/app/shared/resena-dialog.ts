import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  signal,
  viewChild,
} from '@angular/core';
import { Icono } from './icono';
import { QrCode } from './qr-code';

/**
 * Diálogo reutilizable de reseña post-atención (dueño y barbero): se abre al finalizar una
 * cita solo si el negocio tiene `urlResena` configurada. Muestra un QR real de esa URL y el
 * link visible con "Copiar link" y "Cerrar". Es solo UI: no modifica la cita, sellos ni
 * auditoría; el backend ya auditó el finalizar. `<dialog>` nativo (focus trap, Escape,
 * backdrop) con foco inicial en Cerrar.
 */
@Component({
  selector: 'app-resena-dialog',
  imports: [Icono, QrCode],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="modal"
      (close)="alCerrar()"
      (click)="cerrarSiFondo($event)"
      aria-labelledby="resena-titulo"
      aria-describedby="resena-desc"
    >
      <div class="modal-panel">
        <p class="etiqueta text-oliva">Cita finalizada · Reseña</p>
        <h2
          id="resena-titulo"
          class="mt-1 font-display text-[clamp(1.75rem,7vw,2.15rem)] leading-[0.95] break-words uppercase"
        >
          {{ titulo() }}
        </h2>
        <p id="resena-desc" class="mt-2 text-sm leading-relaxed text-oliva">
          Mostrale este QR o pasale el link al cliente para que deje su reseña. Es un paso manual:
          la solicitud automática por WhatsApp llegará en la fase 2.
        </p>

        <div
          class="mx-auto mt-4 w-full max-w-[14.5rem] rounded-[20px] border-2 border-tinta bg-white p-3"
        >
          <app-qr
            [texto]="url()"
            [etiqueta]="'Código QR para dejar una reseña de ' + clienteNombre()"
            [resolucion]="560"
          />
        </div>

        @if (urlSegura(); as href) {
          <a
            [href]="href"
            target="_blank"
            rel="noopener"
            class="mt-3 block rounded-2xl border-2 border-tinta/20 bg-white px-3.5 py-2.5 font-mono text-[0.78rem] leading-snug font-semibold break-all text-tinta underline decoration-tinta/40 underline-offset-4"
            aria-label="Abrir el link de reseña en una pestaña nueva"
          >
            {{ url() }}
          </a>
        } @else {
          <p
            class="mt-3 rounded-2xl border-2 border-tinta/20 bg-white px-3.5 py-2.5 font-mono text-[0.78rem] leading-snug font-semibold break-all text-tinta"
          >
            {{ url() }}
          </p>
        }

        @if (copiado() === 'ok') {
          <p
            class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-tinta"
            role="status"
            aria-live="polite"
          >
            <app-icono nombre="check" [tamano]="16" />
            Link de reseña copiado.
          </p>
        } @else if (copiado() === 'error') {
          <p class="mensaje-error mt-3" role="alert">
            <app-icono nombre="alerta" [tamano]="16" class="mt-0.5 shrink-0" />
            No se pudo copiar automáticamente. Selecciona el link y cópialo manualmente.
          </p>
        }

        <div class="mt-5 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            #btnCerrar
            type="button"
            class="btn btn-tinta min-h-12 w-full sm:flex-1"
            (click)="cerrar()"
          >
            <app-icono nombre="check" [tamano]="17" />
            Cerrar
          </button>
          <button
            type="button"
            class="btn btn-linea min-h-12 w-full sm:flex-1"
            (click)="copiar()"
          >
            <app-icono nombre="enlace" [tamano]="17" />
            {{ copiado() === 'ok' ? 'Link copiado' : 'Copiar link' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class ResenaDialog {
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly btnCerrar = viewChild<ElementRef<HTMLButtonElement>>('btnCerrar');

  readonly clienteNombre = signal('');
  readonly url = signal('');
  readonly copiado = signal<'ok' | 'error' | null>(null);

  readonly titulo = computed(() => {
    const cliente = this.clienteNombre().trim();
    return `Atención finalizada — pedile una reseña a ${cliente || 'tu cliente'}`;
  });
  readonly urlSegura = computed(() => {
    const url = this.url().trim();
    return /^https?:\/\/\S+$/i.test(url) ? url : null;
  });

  abrir(clienteNombre: string, urlResena: string): void {
    if (!urlResena || !urlResena.trim()) return;
    this.clienteNombre.set(clienteNombre);
    this.url.set(urlResena.trim());
    this.copiado.set(null);
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) {
      dialogo.showModal();
    }
    setTimeout(() => this.btnCerrar()?.nativeElement.focus({ preventScroll: true }), 60);
  }

  cerrar(): void {
    const dialogo = this.dialogo().nativeElement;
    if (dialogo.open) {
      dialogo.close();
    }
  }

  alCerrar(): void {
    this.copiado.set(null);
  }

  cerrarSiFondo(evento: MouseEvent): void {
    const dialogo = evento.currentTarget as HTMLDialogElement;
    if (evento.target === dialogo && dialogo.open) {
      dialogo.close();
    }
  }

  async copiar(): Promise<void> {
    const url = this.url().trim();
    if (!url) return;
    this.copiado.set(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        this.copiarConTextarea(url);
      }
      this.copiado.set('ok');
    } catch {
      try {
        this.copiarConTextarea(url);
        this.copiado.set('ok');
      } catch {
        this.copiado.set('error');
      }
    }
  }

  private copiarConTextarea(texto: string): void {
    if (typeof document === 'undefined') {
      throw new Error('Sin documento para copiar');
    }
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    if (!ok) {
      throw new Error('No se pudo copiar');
    }
  }
}
