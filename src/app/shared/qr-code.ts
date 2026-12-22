import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import * as QRCode from 'qrcode';

/**
 * QR real (PNG en data URL) generado en el navegador con la librería `qrcode`.
 * El tamaño visible lo define el contenedor; se genera a `resolucion()` px
 * para que se vea nítido en pantallas de alta densidad.
 */
@Component({
  selector: 'app-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  template: `
    <span class="qr-caja block aspect-square w-full overflow-hidden rounded-[inherit] bg-white">
      @if (dataUrl()) {
        <img
          [src]="dataUrl()"
          [alt]="etiqueta()"
          [attr.width]="resolucion()"
          [attr.height]="resolucion()"
          class="block h-full w-full"
          decoding="async"
        />
      }
    </span>
  `,
  styles: `
    img {
      image-rendering: pixelated;
    }
  `,
})
export class QrCode {
  readonly texto = input.required<string>();
  readonly etiqueta = input<string>('Código QR');
  readonly resolucion = input<number>(360);

  readonly dataUrl = signal<string>('');
  private solicitud = 0;

  constructor() {
    effect(() => {
      const texto = this.texto();
      const px = Math.max(240, Math.min(1024, this.resolucion()));
      const id = ++this.solicitud;
      QRCode.toDataURL(texto, {
        width: px,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B0C0AFF', light: '#FFFFFFFF' },
      })
        .then((url) => {
          if (id === this.solicitud) {
            this.dataUrl.set(url);
          }
        })
        .catch(() => {
          if (id === this.solicitud) {
            this.dataUrl.set('');
          }
        });
    });
  }
}
