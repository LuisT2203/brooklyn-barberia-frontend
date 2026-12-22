import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { partirNombreMarca } from '../core/publico-util';
import { paletaMarca } from '../core/tarjeta-util';
import { Icono } from './icono';
import { QrCode } from './qr-code';

export type ModoTarjeta = 'normal' | 'mostrador' | 'preview';

/**
 * Tarjeta de fidelidad de marca (doc 06), presentacional y reutilizable en "Mi tarjeta",
 * "Mostrar en mostrador" y la previsualización en vivo del panel. Usa el color de marca del
 * negocio con una paleta calculada para contraste AA, logo o monograma, grilla de sellos,
 * contador, premio, QR real (solo con la URL de la tarjeta) y código corto.
 */
@Component({
  selector: 'app-tarjeta-fidelidad',
  imports: [Icono, QrCode],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="tarjeta-fid"
      [class.tarjeta-fid--mostrador]="modo() === 'mostrador'"
      [class.tarjeta-fid--preview]="modo() === 'preview'"
      [class.premio-listo]="lista() && programaActivo()"
      [class.tarjeta-fid--pausa]="!programaActivo()"
      [style]="estilos()"
      role="group"
      [attr.aria-label]="
        tarjetaNombre() + ' de ' + clienteNombre() + ': ' + sellos() + ' de ' + requeridos() + ' sellos'
      "
    >
      <span class="tf-cinta" aria-hidden="true"></span>
      <span class="tf-patron" aria-hidden="true"></span>

      <header class="tf-cabecera">
        <span class="tf-marca-circulo">
          @if (logoUrl()) {
            <img [src]="logoUrl()" [alt]="'Logo de ' + nombreNegocio()" class="tf-logo-img" />
          } @else {
            <span class="tf-marca-inicial" aria-hidden="true">{{ inicialMarca() }}</span>
          }
        </span>
        <div class="min-w-0 flex-1">
          <p class="tf-marca">{{ marca().principal }}</p>
          @if (marca().secundaria) {
            <p class="tf-sub">{{ marca().secundaria }}</p>
          }
        </div>
        <span class="tf-chip">{{
          modo() === 'mostrador' ? 'Mostrador' : modo() === 'preview' ? 'Vista previa' : 'Tarjeta'
        }}</span>
      </header>

      <div class="tf-cliente">
        <p class="tf-titulo">{{ tarjetaNombre() }}</p>
        <p class="tf-nombre">{{ clienteNombre() }}</p>
      </div>

      <div class="tf-sellos-wrap">
        <ul
          class="tf-sellos"
          role="img"
          [attr.aria-label]="sellos() + ' de ' + requeridos() + ' sellos completados'"
        >
          @for (lleno of sellosLista(); track $index) {
            <li
              class="tf-sello"
              [class.tf-sello-lleno]="lleno"
              [class.tf-sello-ultimo]="lleno && animar() && $index === ultimoLleno()"
            >
              @if (lleno) {
                <app-icono nombre="check" [tamano]="modo() === 'mostrador' ? 26 : 17" />
              }
            </li>
          }
        </ul>
        <p class="tf-contador" aria-hidden="true">
          <span class="tf-contador-num">{{ sellos() }}</span>
          <span class="tf-contador-total">/{{ requeridos() }}</span>
          <span class="tf-contador-label">sellos</span>
        </p>
      </div>

      @if (sellos() === 0 && programaActivo()) {
        <p class="tf-estado">{{ modo() === 'mostrador' ? 'Aún sin sellos' : 'Suma tu primer sello' }}</p>
      }

      <div class="tf-premio" [class.tf-premio-listo]="lista() && programaActivo()">
        <span class="tf-premio-icono" aria-hidden="true">
          <app-icono [nombre]="lista() && programaActivo() ? 'destello' : 'regalo'" [tamano]="20" />
        </span>
        @if (lista() && programaActivo()) {
          <span class="tf-premio-texto">Premio listo: <strong>{{ premio() }}</strong></span>
          <span class="tf-premio-nota">Muéstralo en el local</span>
        } @else {
          <span class="tf-premio-texto">Premio: <strong>{{ premio() }}</strong></span>
        }
      </div>

      @if (programaActivo()) {
        @if (urlQr() || codigo()) {
          <div class="tf-qr">
            @if (urlQr()) {
              <div class="tf-qr-caja">
                <app-qr
                  [texto]="urlQr()"
                  [etiqueta]="'Código QR de la tarjeta de fidelidad de ' + clienteNombre()"
                  [resolucion]="modo() === 'mostrador' ? 760 : 360"
                />
              </div>
            }
            @if (codigo()) {
              <p class="tf-codigo">{{ codigo() }}</p>
            }
            <p class="tf-leyenda">
              {{ modo() === 'mostrador' ? 'Muestra este código al barbero' : 'Muestra este código para sumar tu visita' }}
            </p>
          </div>
        }
      } @else {
        <div class="tf-pausa" role="note">
          <app-icono nombre="info" [tamano]="18" />
          <div>
            <p class="tf-pausa-titulo">Programa en pausa</p>
            <p class="tf-pausa-texto">Tus sellos se conservan. No se suman sellos nuevos por ahora.</p>
          </div>
        </div>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .tarjeta-fid {
      --tf-parada1: #d5ff62;
      --tf-parada2: #c8ff3d;
      --tf-parada3: #b1e52a;
      --tf-texto: #0b0c0a;
      --tf-texto-suave: #0b0c0a;
      --tf-patron: rgba(11, 12, 10, 0.08);
      --tf-borde: rgba(11, 12, 10, 0.22);
      position: relative;
      isolation: isolate;
      overflow: hidden;
      width: 100%;
      padding: 1.6rem 1.35rem 1.45rem;
      border: 1.5px solid var(--tf-borde);
      border-radius: 28px;
      background: linear-gradient(145deg, var(--tf-parada1) 0%, var(--tf-parada2) 48%, var(--tf-parada3) 100%);
      color: var(--tf-texto);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.3),
        0 30px 60px -26px rgba(11, 12, 10, 0.55),
        0 12px 24px -14px rgba(11, 12, 10, 0.35);
    }

    .tarjeta-fid::before {
      content: '';
      position: absolute;
      inset: 9px;
      z-index: 0;
      border: 1px solid var(--tf-borde);
      border-radius: 20px;
      pointer-events: none;
    }

    .tarjeta-fid > :not(.tf-cinta):not(.tf-patron) {
      position: relative;
      z-index: 2;
    }

    .tf-cinta {
      position: absolute;
      inset: 0 0 auto 0;
      z-index: 1;
      height: 7px;
      background: repeating-linear-gradient(
        -45deg,
        var(--tf-texto) 0 9px,
        transparent 9px 18px
      );
      opacity: 0.85;
    }

    .tf-patron {
      position: absolute;
      inset: 0;
      z-index: 1;
      background-image: repeating-linear-gradient(
        -45deg,
        var(--tf-patron) 0 2px,
        transparent 2px 16px
      );
      pointer-events: none;
    }

    .tf-cabecera {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }

    .tf-marca-circulo {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 2.9rem;
      height: 2.9rem;
      overflow: hidden;
      border: 2px solid var(--tf-texto);
      border-radius: 999px;
      background: var(--tf-parada2);
      color: var(--tf-texto);
    }

    .tf-marca-inicial {
      font-family: var(--font-display);
      font-size: 1.55rem;
      line-height: 1;
      text-transform: uppercase;
    }

    .tf-logo-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .tf-marca {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1.5rem;
      line-height: 0.9;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }

    .tf-sub {
      margin: 0.18rem 0 0;
      font-family: var(--font-mono);
      font-size: 0.55rem;
      font-weight: 700;
      letter-spacing: 0.2em;
      color: var(--tf-texto-suave);
      text-transform: uppercase;
    }

    .tf-chip {
      flex-shrink: 0;
      padding: 0.28rem 0.6rem;
      border: 1.5px solid var(--tf-texto);
      border-radius: 999px;
      color: var(--tf-texto);
      font-family: var(--font-mono);
      font-size: 0.56rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .tf-cliente {
      margin-top: 1.15rem;
    }

    .tf-titulo {
      margin: 0;
      color: var(--tf-texto-suave);
      font-family: var(--font-mono);
      font-size: 0.62rem;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
    }

    .tf-nombre {
      margin: 0.2rem 0 0;
      color: var(--tf-texto);
      font-family: var(--font-display);
      font-size: clamp(2.2rem, 9vw, 2.7rem);
      line-height: 0.95;
      letter-spacing: 0.01em;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }

    .tf-sellos-wrap {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      margin-top: 0.95rem;
    }

    .tf-sellos {
      display: grid;
      flex: 1;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 0.45rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .tf-sello {
      display: flex;
      align-items: center;
      justify-content: center;
      aspect-ratio: 1;
      width: 100%;
      max-width: 3.05rem;
      border: 1.5px dashed var(--tf-borde);
      border-radius: 999px;
      background: transparent;
      color: transparent;
    }

    .tf-sello-lleno {
      border: 1.5px solid var(--tf-texto);
      background: var(--tf-texto);
      color: var(--tf-parada2);
      box-shadow: inset 0 -2px 0 rgba(255, 255, 255, 0.12);
    }

    .tf-sello-ultimo {
      animation: tf-pop 0.55s cubic-bezier(0.2, 1.5, 0.4, 1) both;
    }

    .tf-contador {
      display: flex;
      flex: 0 0 auto;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: flex-end;
      min-width: 3.5rem;
      margin: 0;
    }

    .tf-contador-num {
      font-family: var(--font-display);
      font-size: 2.15rem;
      line-height: 0.9;
      color: var(--tf-texto);
      font-variant-numeric: tabular-nums;
    }

    .tf-contador-total {
      font-family: var(--font-mono);
      font-size: 0.92rem;
      font-weight: 700;
      color: var(--tf-texto-suave);
    }

    .tf-contador-label {
      flex-basis: 100%;
      text-align: right;
      font-family: var(--font-mono);
      font-size: 0.52rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--tf-texto-suave);
    }

    .tf-estado {
      margin: 0.6rem 0 0;
      font-family: var(--font-mono);
      font-size: 0.6rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--tf-texto-suave);
    }

    .tf-premio {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.95rem;
      padding: 0.58rem 0.7rem;
      border: 1.5px solid var(--color-tinta);
      border-radius: 14px;
      background: var(--color-ambar);
      color: var(--color-tinta);
      font-size: 0.84rem;
      font-weight: 600;
      line-height: 1.2;
    }

    .tf-premio-icono {
      display: inline-flex;
      flex-shrink: 0;
    }

    .tf-premio strong {
      font-weight: 800;
    }

    .tf-premio-nota {
      margin-left: auto;
      padding: 0.22rem 0.45rem;
      border-radius: 999px;
      background: var(--color-tinta);
      color: var(--color-ambar);
      font-family: var(--font-mono);
      font-size: 0.5rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-align: center;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .tarjeta-fid.premio-listo {
      box-shadow:
        0 0 0 2px var(--color-ambar),
        0 0 42px -4px rgba(255, 214, 46, 0.55),
        0 30px 60px -26px rgba(11, 12, 10, 0.55);
    }

    .tf-premio-listo {
      background: linear-gradient(100deg, #ffd62e 0%, #fff2b3 32%, #ffd62e 58%, #ffe36a 100%);
      background-size: 220% 100%;
      animation:
        tf-brillo 2.4s linear infinite,
        tf-pulso 2.4s ease-in-out infinite;
    }

    .tf-qr {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-top: 1.05rem;
    }

    .tf-qr-caja {
      width: 108px;
      padding: 8px;
      border-radius: 14px;
      background: #fff;
      box-shadow: 0 0 0 3px var(--tf-borde);
    }

    .tf-codigo {
      margin: 0.55rem 0 0;
      padding-left: 0.3em;
      color: var(--tf-texto);
      font-family: var(--font-mono);
      font-size: 1.1rem;
      font-weight: 800;
      letter-spacing: 0.3em;
      line-height: 1.2;
    }

    .tf-leyenda {
      margin: 0.22rem 0 0;
      color: var(--tf-texto-suave);
      font-family: var(--font-mono);
      font-size: 0.55rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-align: center;
      text-transform: uppercase;
    }

    .tf-pausa {
      display: flex;
      align-items: flex-start;
      gap: 0.55rem;
      margin-top: 1.05rem;
      padding: 0.7rem 0.8rem;
      border: 1.5px dashed var(--tf-borde);
      border-radius: 16px;
      background: color-mix(in srgb, var(--tf-parada2) 76%, #ffffff);
      color: var(--tf-texto);
    }

    .tf-pausa-titulo {
      margin: 0;
      font-family: var(--font-mono);
      font-size: 0.64rem;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .tf-pausa-texto {
      margin: 0.2rem 0 0;
      font-size: 0.8rem;
      line-height: 1.35;
      font-weight: 550;
    }

    /* ------------------------- Modo mostrador ------------------------- */

    .tarjeta-fid--mostrador {
      padding: 1.7rem 1.3rem 1.5rem;
    }

    .tarjeta-fid--mostrador .tf-marca-circulo {
      width: 3.4rem;
      height: 3.4rem;
    }

    .tarjeta-fid--mostrador .tf-marca {
      font-size: 1.8rem;
    }

    .tarjeta-fid--mostrador .tf-nombre {
      font-size: clamp(2.5rem, 11vw, 3.1rem);
    }

    .tarjeta-fid--mostrador .tf-sello {
      max-width: 3.5rem;
    }

    .tarjeta-fid--mostrador .tf-contador-num {
      font-size: 2.5rem;
    }

    .tarjeta-fid--mostrador .tf-contador-total {
      font-size: 1.05rem;
    }

    .tarjeta-fid--mostrador .tf-premio {
      flex-wrap: wrap;
      gap: 0.4rem 0.55rem;
      padding: 0.7rem 0.8rem;
      font-size: 0.95rem;
    }

    .tarjeta-fid--mostrador .tf-qr {
      margin-top: 1.15rem;
    }

    .tarjeta-fid--mostrador .tf-qr-caja {
      width: min(19rem, calc(100vw - 4.5rem));
      min-width: 280px;
      max-width: 100%;
      padding: 0.75rem;
      border-radius: 20px;
    }

    .tarjeta-fid--mostrador .tf-codigo {
      margin-top: 0.75rem;
      font-size: clamp(2rem, 9.5vw, 2.7rem);
      letter-spacing: 0.24em;
      padding-left: 0.24em;
    }

    .tarjeta-fid--mostrador .tf-leyenda {
      font-size: 0.64rem;
    }

    @keyframes tf-pop {
      0% {
        transform: scale(0.3);
        opacity: 0;
      }
      60% {
        transform: scale(1.18);
        opacity: 1;
      }
      100% {
        transform: scale(1);
        opacity: 1;
      }
    }

    @keyframes tf-brillo {
      0% {
        background-position: -160% 0;
      }
      100% {
        background-position: 260% 0;
      }
    }

    @keyframes tf-pulso {
      0%,
      100% {
        box-shadow:
          0 0 0 0 rgba(255, 214, 46, 0.55),
          0 0 22px 0 rgba(255, 214, 46, 0.35);
      }
      50% {
        box-shadow:
          0 0 0 7px rgba(255, 214, 46, 0),
          0 0 34px 4px rgba(255, 214, 46, 0.55);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .tf-sello-ultimo,
      .tf-premio-listo {
        animation: none !important;
      }
    }
  `,
})
export class TarjetaFidelidad {
  readonly nombreNegocio = input.required<string>();
  readonly logoUrl = input<string | null>(null);
  readonly colorMarca = input<string>('#C8FF3D');
  readonly tarjetaNombre = input.required<string>();
  readonly clienteNombre = input.required<string>();
  readonly sellos = input.required<number>();
  readonly requeridos = input.required<number>();
  readonly premio = input.required<string>();
  readonly programaActivo = input<boolean>(true);
  readonly codigo = input<string>('');
  readonly urlQr = input<string>('');
  readonly modo = input<ModoTarjeta>('normal');
  readonly animar = input<boolean>(false);

  readonly paleta = computed(() => paletaMarca(this.colorMarca()));
  readonly marca = computed(() => partirNombreMarca(this.nombreNegocio() || 'Barbería'));
  readonly inicialMarca = computed(() => this.marca().principal.charAt(0) || 'B');
  readonly lista = computed(() => this.sellos() >= Math.max(1, this.requeridos()));
  readonly sellosLista = computed(() =>
    Array.from({ length: Math.max(1, this.requeridos()) }, (_, i) => i < this.sellos()),
  );
  readonly ultimoLleno = computed(() => Math.min(this.sellos(), Math.max(1, this.requeridos())) - 1);

  readonly estilos = computed<Record<string, string>>(() => {
    const p = this.paleta();
    return {
      '--tf-parada1': p.parada1,
      '--tf-parada2': p.parada2,
      '--tf-parada3': p.parada3,
      '--tf-texto': p.texto,
      '--tf-texto-suave': p.textoSuave,
      '--tf-patron': p.patron,
      '--tf-borde': p.borde,
    };
  });
}
