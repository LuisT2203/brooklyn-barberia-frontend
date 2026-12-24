import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconoServicio } from '../core/modelos';

export type IconoNombre =
  | IconoServicio
  | 'whatsapp'
  | 'telefono'
  | 'ubicacion'
  | 'reloj'
  | 'horario'
  | 'calendario'
  | 'instagram'
  | 'regalo'
  | 'check'
  | 'flecha-derecha'
  | 'flecha-izquierda'
  | 'diagonal'
  | 'cerrar'
  | 'qr'
  | 'enlace'
  | 'play'
  | 'mas'
  | 'lapiz'
  | 'basura'
  | 'usuarios'
  | 'tv'
  | 'inicio'
  | 'tarjeta'
  | 'bebida'
  | 'ruta'
  | 'reiniciar'
  | 'info'
  | 'alerta'
  | 'rayo'
  | 'barras'
  | 'destello'
  | 'salir'
  | 'buscar'
  | 'candado';

/** Set de íconos propio (trazo 1.8, 24×24) para no depender de librerías externas. */
@Component({
  selector: 'app-icono',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex shrink-0 leading-none',
    'aria-hidden': 'true',
  },
  template: `
    <svg
      [attr.width]="tamano()"
      [attr.height]="tamano()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
      aria-hidden="true"
    >
      @switch (nombre()) {
        @case ('tijera') {
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="M8.12 8.12 20 4" />
          <path d="M14.47 14.48 20 20" />
          <path d="M8.12 15.88 12 12" />
        }
        @case ('combo') {
          <path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z" />
          <path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
        }
        @case ('fade') {
          <path d="M3.5 20h4.2v-4h4.1v-4h4.1V8h4.6" />
          <circle cx="19.6" cy="4.2" r="1.2" fill="currentColor" stroke="none" />
        }
        @case ('navaja') {
          <path
            d="M4.2 16.6 15.3 6.2a2 2 0 0 1 2.8.05l1.2 1.25a2 2 0 0 1-.05 2.8L8.8 20.2l-3.2-.2a1.8 1.8 0 0 1-1.4-3.4z"
          />
          <path d="M7.8 16.6l8.5-8" />
        }
        @case ('nino') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M8.4 13.8c.9 1.4 2.2 2.1 3.6 2.1s2.7-.7 3.6-2.1" />
          <circle cx="9.2" cy="9.8" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="9.8" r="1" fill="currentColor" stroke="none" />
        }
        @case ('cejas') {
          <path
            d="M2.8 13.4c2.4-2.8 5.7-4.2 9.2-4.2s6.8 1.4 9.2 4.2c-2.4 2.8-5.7 4.2-9.2 4.2s-6.8-1.4-9.2-4.2z"
          />
          <circle cx="12" cy="13.4" r="2.4" />
          <path d="M5 6.4c4.4-1.6 9.6-1.6 14 0" />
        }
        @case ('flecha-derecha') {
          <path d="M4.5 12h15" />
          <path d="m13 5.5 6.5 6.5-6.5 6.5" />
        }
        @case ('flecha-izquierda') {
          <path d="M19.5 12h-15" />
          <path d="M11 5.5 4.5 12l6.5 6.5" />
        }
        @case ('diagonal') {
          <path d="M7 17 17 7" />
          <path d="M8.5 7H17v8.5" />
        }
        @case ('cerrar') {
          <path d="M6 6l12 12" />
          <path d="M18 6 6 18" />
        }
        @case ('check') {
          <path d="m4.5 12.5 5 5 10-11" />
        }
        @case ('mas') {
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        }
        @case ('lapiz') {
          <path d="M4 20h4.2L19.6 8.6a2.1 2.1 0 0 0 0-3l-1.2-1.2a2.1 2.1 0 0 0-3 0L4 15.8z" />
          <path d="m14.2 5.6 4.2 4.2" />
        }
        @case ('basura') {
          <path d="M4 7h16" />
          <path d="M9.5 7V4.8h5V7" />
          <path d="M6.2 7l.9 12.2a1.8 1.8 0 0 0 1.8 1.8h6.2a1.8 1.8 0 0 0 1.8-1.8L17.8 7" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
        }
        @case ('usuarios') {
          <circle cx="9" cy="8" r="3.4" />
          <path d="M2.8 20c.5-3.3 3-5.4 6.2-5.4s5.7 2.1 6.2 5.4" />
          <path d="M15.8 5.2a3.2 3.2 0 0 1 0 6.1" />
          <path d="M18.2 15.2c1.6.8 2.7 2.4 3 4.8" />
        }
        @case ('calendario') {
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M8 3v4" />
          <path d="M16 3v4" />
          <path d="M3.5 10h17" />
          <path d="M8 14h2" />
          <path d="M14 14h2" />
          <path d="M8 17.2h2" />
        }
        @case ('reloj') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3.2 2" />
        }
        @case ('horario') {
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3.2 2" />
          <path d="M12 2.6v1.4" />
          <path d="M21.4 12H20" />
          <path d="M12 21.4V20" />
          <path d="M4 12H2.6" />
        }
        @case ('ubicacion') {
          <path d="M12 21s6.8-5.8 6.8-11.2A6.8 6.8 0 0 0 5.2 9.8C5.2 15.2 12 21 12 21z" />
          <circle cx="12" cy="9.8" r="2.5" />
        }
        @case ('telefono') {
          <path
            d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
          />
        }
        @case ('whatsapp') {
          <path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.4L3.6 20.3l1.3-4.5A8.4 8.4 0 1 1 20.5 11.6z" />
          <g transform="translate(7.2 6.9) scale(0.44)">
            <path
              stroke-width="4"
              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
            />
          </g>
        }
        @case ('instagram') {
          <rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
        }
        @case ('regalo') {
          <rect x="3.5" y="8" width="17" height="4" rx="1" />
          <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          <path d="M12 8v13" />
          <path d="M12 8c-1-2.6-2.6-4-4.3-4a2.1 2.1 0 0 0 0 4.2H12z" />
          <path d="M12 8c1-2.6 2.6-4 4.3-4a2.1 2.1 0 0 1 0 4.2H12z" />
        }
        @case ('qr') {
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" />
          <rect x="14" y="3.5" width="6.5" height="6.5" rx="1" />
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1" />
          <rect x="6" y="6" width="1.5" height="1.5" fill="currentColor" stroke="none" />
          <rect x="16.5" y="6" width="1.5" height="1.5" fill="currentColor" stroke="none" />
          <rect x="6" y="16.5" width="1.5" height="1.5" fill="currentColor" stroke="none" />
          <path d="M14 14h3v3h-3z" />
          <path d="M18.5 14H21" />
          <path d="M14 18.5h3" />
          <path d="M18.5 18.5H21V21" />
        }
        @case ('enlace') {
          <path d="M10 13.5a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1.2 1.2" />
          <path d="M14 10.5a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1.2-1.2" />
        }
        @case ('play') {
          <path
            d="M7.5 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z"
            fill="currentColor"
            stroke="none"
          />
        }
        @case ('tv') {
          <rect x="2.8" y="4.5" width="18.4" height="12.5" rx="2.5" />
          <path d="M8.5 21h7" />
          <path d="M12 17v4" />
        }
        @case ('inicio') {
          <path d="M3.5 11 12 4l8.5 7" />
          <path d="M5.5 9.5V20h13V9.5" />
          <path d="M10 20v-5.5h4V20" />
        }
        @case ('tarjeta') {
          <rect x="2.8" y="5" width="18.4" height="14" rx="3" />
          <circle cx="8.2" cy="11.2" r="2" />
          <path d="M5.2 16c.5-1.4 1.6-2.2 3-2.2s2.5.8 3 2.2" />
          <path d="M13.5 10h5" />
          <path d="M13.5 13.5h3.5" />
        }
        @case ('bebida') {
          <path d="M5 8.5h14l-1.3 10.7a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8z" />
          <path d="M4 8.5h16" />
          <path d="M13.5 8.5 15.5 3" />
          <path d="M9 12.5c1 .7 2 .7 3 0s2-.7 3 0" />
        }
        @case ('ruta') {
          <path d="M9 4 3.5 6.2v13.6L9 17.6l6 2.2 5.5-2.2V3.8L15 6z" />
          <path d="M9 4v13.6" />
          <path d="M15 6v13.8" />
        }
        @case ('reiniciar') {
          <path d="M3.5 4.5v5h5" />
          <path d="M4.4 14.4a8.3 8.3 0 1 0 1.9-8.3L3.5 9.5" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 11v5" />
          <circle cx="12" cy="7.9" r="1" fill="currentColor" stroke="none" />
        }
        @case ('alerta') {
          <path d="M12 3.8 21 19.5H3z" />
          <path d="M12 9.5v4.5" />
          <circle cx="12" cy="16.6" r="1" fill="currentColor" stroke="none" />
        }
        @case ('rayo') {
          <path d="M13 2.5 4.5 13.5H11L10 21.5 19.5 10H13z" />
        }
        @case ('barras') {
          <path d="M4 20V11" />
          <path d="M10 20V4" />
          <path d="M16 20v-6" />
          <path d="M22 20H2" />
        }
        @case ('destello') {
          <path
            d="M12 2.5c.8 5.4 2.1 7.7 9.5 9.5-7.4 1.8-8.7 4.1-9.5 9.5-.8-5.4-2.1-7.7-9.5-9.5 7.4-1.8 8.7-4.1 9.5-9.5z"
          />
        }
        @case ('salir') {
          <path d="M9.5 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3" />
          <path d="M15.5 8 19.5 12l-4 4" />
          <path d="M19.5 12H9" />
        }
        @case ('buscar') {
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        }
        @case ('candado') {
          <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
          <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        }
      }
    </svg>
  `,
})
export class Icono {
  readonly nombre = input.required<IconoNombre>();
  readonly tamano = input<number>(20);
}
