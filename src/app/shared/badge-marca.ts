import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Sello circular de marca: luna + skyline + texto alrededor.
 * Es decorativo (el logo es el wordmark BROOKLYN).
 */
@Component({
  selector: 'app-badge-marca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg
      [attr.width]="tamano()"
      [attr.height]="tamano()"
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      class="block"
    >
      <defs>
        <path [attr.id]="'arco-sup-' + sufijo" d="M 15,60 A 45,45 0 0 1 105,60" fill="none" />
        <path [attr.id]="'arco-inf-' + sufijo" d="M 15,61 A 45,45 0 0 0 105,61" fill="none" />
        <clipPath [attr.id]="'centro-' + sufijo">
          <circle cx="60" cy="60" r="36" />
        </clipPath>
      </defs>

      <circle cx="60" cy="60" r="57.5" fill="#0B0C0A" stroke="#C8FF3D" stroke-width="2.5" />

      <text
        fill="#C8FF3D"
        font-family="'JetBrains Mono Variable', ui-monospace, monospace"
        font-size="8.4"
        font-weight="700"
        letter-spacing="0.3"
      >
        <textPath [attr.href]="'#arco-sup-' + sufijo" startOffset="50%" text-anchor="middle"
          >BROOKLYN · BARBERÍA 2.0</textPath
        >
      </text>
      <text
        fill="#F3EFE3"
        font-family="'JetBrains Mono Variable', ui-monospace, monospace"
        font-size="7.4"
        font-weight="600"
        letter-spacing="0.4"
      >
        <textPath [attr.href]="'#arco-inf-' + sufijo" startOffset="50%" text-anchor="middle"
          >MAGDALENA DEL MAR · LIMA</textPath
        >
      </text>

      <circle cx="15" cy="60" r="2.3" fill="#FFD62E" />
      <circle cx="105" cy="60" r="2.3" fill="#FFD62E" />

      <circle cx="60" cy="60" r="36" fill="#14160F" />
      <g [attr.clip-path]="'url(#centro-' + sufijo + ')'">
        <!-- luna -->
        <circle cx="69" cy="46" r="11.5" fill="#FFD62E" />
        <circle cx="65" cy="42.5" r="2.6" fill="#E9BE1E" />
        <circle cx="73.5" cy="50" r="1.8" fill="#E9BE1E" />
        <!-- estrellas -->
        <circle cx="41" cy="40" r="1.1" fill="#F3EFE3" />
        <circle cx="48" cy="34" r="0.8" fill="#F3EFE3" />
        <circle cx="35" cy="49" r="0.8" fill="#C8FF3D" />
        <!-- skyline -->
        <rect x="22" y="70" width="9" height="34" fill="#C8FF3D" />
        <rect x="32" y="62" width="8" height="42" fill="#C8FF3D" />
        <rect x="41" y="68" width="9" height="36" fill="#C8FF3D" />
        <rect x="51" y="56" width="9" height="48" fill="#C8FF3D" />
        <rect x="61" y="67" width="8" height="37" fill="#C8FF3D" />
        <rect x="70" y="61" width="9" height="43" fill="#C8FF3D" />
        <rect x="80" y="69" width="8" height="35" fill="#C8FF3D" />
        <rect x="89" y="73" width="10" height="31" fill="#C8FF3D" />
        <!-- ventanitas -->
        <rect x="53.5" y="61" width="2" height="3" fill="#14160F" />
        <rect x="55" y="68" width="2" height="3" fill="#14160F" />
        <rect x="34" y="67" width="2" height="3" fill="#14160F" />
        <rect x="72.5" y="66" width="2" height="3" fill="#14160F" />
        <rect x="43.5" y="73" width="2" height="3" fill="#14160F" />
        <rect x="24" y="76" width="2" height="3" fill="#14160F" />
        <!-- antena -->
        <path d="M55.5 56V47" stroke="#C8FF3D" stroke-width="1.6" stroke-linecap="round" />
      </g>
      <circle cx="60" cy="60" r="36" fill="none" stroke="#C8FF3D" stroke-width="1.2" opacity="0.55" />
    </svg>
  `,
})
export class BadgeMarca {
  private static secuencia = 0;
  readonly sufijo = ++BadgeMarca.secuencia;
  readonly tamano = input<number>(64);
}
