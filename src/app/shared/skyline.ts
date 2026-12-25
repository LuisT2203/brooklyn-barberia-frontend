import { ChangeDetectionStrategy, Component } from '@angular/core';

type Techo = 'plano' | 'agua' | 'antena' | 'escalon';

interface GrupoVentanas {
  fill: string;
  /** Todas las ventanas del mismo color en un solo `path` para reducir el DOM del SVG. */
  d: string;
}

interface EdificioRender {
  clave: string;
  x: number;
  ancho: number;
  alto: number;
  top: number;
  cx: number;
  techo: Techo;
  capa: 'fondo' | 'frente';
  color: string;
  borde: string;
  colorAntena: string;
  ventanas: GrupoVentanas[];
}

interface SpecEdificio {
  x: number;
  ancho: number;
  alto: number;
  techo: Techo;
}

const BASE = 240;
const ANCHO = 1440;

const FONDO: SpecEdificio[] = [
  { x: -24, ancho: 112, alto: 138, techo: 'escalon' },
  { x: 104, ancho: 68, alto: 182, techo: 'antena' },
  { x: 236, ancho: 92, alto: 152, techo: 'plano' },
  { x: 392, ancho: 70, alto: 198, techo: 'escalon' },
  { x: 512, ancho: 108, alto: 142, techo: 'agua' },
  { x: 676, ancho: 82, alto: 188, techo: 'antena' },
  { x: 832, ancho: 96, alto: 146, techo: 'plano' },
  { x: 952, ancho: 74, alto: 204, techo: 'escalon' },
  { x: 1104, ancho: 102, alto: 158, techo: 'agua' },
  { x: 1252, ancho: 76, alto: 186, techo: 'antena' },
  { x: 1364, ancho: 100, alto: 140, techo: 'plano' },
];

const FRENTE: SpecEdificio[] = [
  { x: 18, ancho: 76, alto: 92, techo: 'plano' },
  { x: 128, ancho: 62, alto: 122, techo: 'agua' },
  { x: 196, ancho: 86, alto: 84, techo: 'escalon' },
  { x: 298, ancho: 60, alto: 132, techo: 'antena' },
  { x: 364, ancho: 94, alto: 102, techo: 'plano' },
  { x: 472, ancho: 64, alto: 118, techo: 'agua' },
  { x: 548, ancho: 84, alto: 88, techo: 'plano' },
  { x: 646, ancho: 70, alto: 126, techo: 'escalon' },
  { x: 730, ancho: 92, alto: 96, techo: 'antena' },
  { x: 836, ancho: 58, alto: 134, techo: 'plano' },
  { x: 902, ancho: 98, alto: 90, techo: 'agua' },
  { x: 1014, ancho: 64, alto: 120, techo: 'plano' },
  { x: 1090, ancho: 86, alto: 100, techo: 'escalon' },
  { x: 1186, ancho: 62, alto: 128, techo: 'antena' },
  { x: 1262, ancho: 90, alto: 92, techo: 'agua' },
  { x: 1362, ancho: 90, alto: 112, techo: 'plano' },
];

function construirEdificios(): EdificioRender[] {
  const resultado: EdificioRender[] = [];
  const capas: Array<{ capa: 'fondo' | 'frente'; specs: SpecEdificio[] }> = [
    { capa: 'fondo', specs: FONDO },
    { capa: 'frente', specs: FRENTE },
  ];

  for (const { capa, specs } of capas) {
    specs.forEach((spec, indice) => {
      const top = BASE - spec.alto;
      const esFondo = capa === 'fondo';
      const color = esFondo ? '#1C2216' : '#080A07';
      const borde = esFondo ? '#2A3221' : '#3D472A';
      const colorAntena = esFondo ? '#5B6742' : '#FFD62E';

      const margenX = 10;
      const margenTop = 14;
      const pasoX = 15;
      const pasoY = 17;
      const cols = Math.max(1, Math.floor((spec.ancho - margenX * 2 + 5) / pasoX));
      const filas = Math.max(1, Math.floor((spec.alto - margenTop - 8) / pasoY));
      const anchoUtil = cols * pasoX - 5;
      const offsetX = (spec.ancho - anchoUtil) / 2;
      const ventanasPorColor = new Map<string, string[]>();

      for (let f = 0; f < filas; f++) {
        for (let c = 0; c < cols; c++) {
          const hash = esFondo
            ? indice * 5 + f * 3 + c * 7 + 2
            : indice * 11 + f * 7 + c * 5 + 3;
          let fill: string;
          if (esFondo) {
            fill = hash % 6 === 0 ? '#5F6B45' : '#131810';
          } else {
            const r = hash % 11;
            if (r <= 4) fill = '#C8FF3D';
            else if (r <= 6) fill = '#FFD62E';
            else if (r === 7) fill = '#F3EFE3';
            else fill = '#1A1E14';
          }
          const x = spec.x + offsetX + c * pasoX;
          const y = top + margenTop + f * pasoY;
          const puntos = ventanasPorColor.get(fill) ?? [];
          puntos.push(`M${x} ${y}h8v9.5h-8z`);
          ventanasPorColor.set(fill, puntos);
        }
      }

      resultado.push({
        clave: `${capa}-${indice}`,
        ...spec,
        top,
        cx: spec.x + spec.ancho / 2,
        capa,
        color,
        borde,
        colorAntena,
        ventanas: [...ventanasPorColor.entries()].map(([fill, puntos]) => ({
          fill,
          d: puntos.join(''),
        })),
      });
    });
  }
  return resultado;
}

const EDIFICIOS = construirEdificios();
const HORIZONTE = `M 0,${BASE} H ${ANCHO}`;

/**
 * Skyline decorativo de barrio (la luna va aparte en la landing).
 * SVG propio, sin imágenes externas. Decorativo: aria-hidden.
 */
@Component({
  selector: 'app-skyline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'block' },
  template: `
    <svg
      viewBox="0 0 1440 240"
      preserveAspectRatio="xMidYMax slice"
      class="block h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="brk-cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#C8FF3D" stop-opacity="0" />
          <stop offset="55%" stop-color="#C8FF3D" stop-opacity="0.07" />
          <stop offset="100%" stop-color="#FFD62E" stop-opacity="0.2" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="1440" height="240" fill="url(#brk-cielo)" />

      @for (e of edificios; track e.clave) {
        <g>
          @switch (e.techo) {
            @case ('escalon') {
              <rect
                [attr.x]="e.x + e.ancho * 0.16"
                [attr.y]="e.top - 12"
                [attr.width]="e.ancho * 0.68"
                height="13"
                [attr.fill]="e.color"
                [attr.stroke]="e.borde"
                stroke-width="1.2"
              />
              <rect
                [attr.x]="e.x + e.ancho * 0.32"
                [attr.y]="e.top - 24"
                [attr.width]="e.ancho * 0.36"
                height="13"
                [attr.fill]="e.color"
                [attr.stroke]="e.borde"
                stroke-width="1.2"
              />
            }
            @case ('agua') {
              <path
                [attr.d]="'M ' + (e.cx - 8) + ',' + e.top + ' L ' + (e.cx - 6) + ',' + (e.top - 12) + ' M ' + (e.cx + 8) + ',' + e.top + ' L ' + (e.cx + 6) + ',' + (e.top - 12)"
                [attr.stroke]="e.borde"
                stroke-width="2.4"
                fill="none"
              />
              <rect
                [attr.x]="e.cx - 11"
                [attr.y]="e.top - 30"
                width="22"
                height="18"
                rx="2"
                [attr.fill]="e.color"
                [attr.stroke]="e.borde"
                stroke-width="1.2"
              />
              <path
                [attr.d]="'M ' + (e.cx - 14) + ',' + (e.top - 30) + ' L ' + e.cx + ',' + (e.top - 41) + ' L ' + (e.cx + 14) + ',' + (e.top - 30) + ' Z'"
                [attr.fill]="e.color"
                [attr.stroke]="e.borde"
                stroke-width="1.2"
                stroke-linejoin="round"
              />
            }
            @case ('antena') {
              <path
                [attr.d]="'M ' + e.cx + ',' + e.top + ' V ' + (e.top - 26)"
                [attr.stroke]="e.borde"
                stroke-width="2.4"
                fill="none"
              />
              <circle [attr.cx]="e.cx" [attr.cy]="e.top - 28" r="2.7" [attr.fill]="e.colorAntena" />
            }
          }

          <rect
            [attr.x]="e.x"
            [attr.y]="e.top"
            [attr.width]="e.ancho"
            [attr.height]="e.alto"
            [attr.fill]="e.color"
            [attr.stroke]="e.borde"
            stroke-width="1.3"
          />

          @for (v of e.ventanas; track v.fill) {
            <path [attr.d]="v.d" [attr.fill]="v.fill" />
          }
        </g>
      }

      <path [attr.d]="horizonte" stroke="#3D472A" stroke-width="1.5" fill="none" />
    </svg>
  `,
})
export class Skyline {
  readonly edificios = EDIFICIOS;
  readonly horizonte = HORIZONTE;
}
