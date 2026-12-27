/* ==========================================================================
   Cloudflare Turnstile (render explícito) para la reserva pública.
   - El site key se lee en el navegador desde `window.__BK_PUBLIC_CONFIG__`
     (lo sirve `GET /config-publico.js` en `server.ts`).
   - El script oficial se carga una sola vez (promesa cacheada; si falla se
     limpia para permitir reintentar).
   - Nada de `window`/`document` a nivel de módulo: todo se accede dentro de
     funciones, así el bundle puede importarse sin romper en SSR.
   ========================================================================== */

const URL_SCRIPT_TURNSTILE =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TIEMPO_MAXIMO_CARGA_MS = 15_000;

export type TurnstileWidgetId = string | number;

export interface TurnstileOpciones {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  size?: 'normal' | 'flexible' | 'compact';
}

export interface TurnstileApi {
  render(contenedor: HTMLElement | string, opciones: TurnstileOpciones): TurnstileWidgetId;
  reset(widgetId?: TurnstileWidgetId): void;
  remove(widgetId?: TurnstileWidgetId): void;
}

interface ConfigPublicaRuntime {
  turnstileSiteKey?: string;
}

declare global {
  interface Window {
    __BK_PUBLIC_CONFIG__?: ConfigPublicaRuntime;
    turnstile?: TurnstileApi;
  }
}

let promesaScript: Promise<TurnstileApi> | null = null;

/** Site key público de Turnstile, o cadena vacía si no está configurado o no hay navegador. */
export function leerSiteKeyTurnstile(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const valor = window.__BK_PUBLIC_CONFIG__?.turnstileSiteKey;
  return typeof valor === 'string' ? valor.trim() : '';
}

/** Carga el script oficial de Turnstile una sola vez (promesa cacheada; reintentable si falla). */
export function cargarTurnstile(): Promise<TurnstileApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Turnstile solo está disponible en el navegador.'));
  }
  if (window.turnstile?.render) {
    return Promise.resolve(window.turnstile);
  }
  if (promesaScript) {
    return promesaScript;
  }
  promesaScript = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = URL_SCRIPT_TURNSTILE;
    script.async = true;
    script.defer = true;
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    const fallar = (mensaje: string) => {
      if (temporizador !== null) {
        clearTimeout(temporizador);
        temporizador = null;
      }
      promesaScript = null;
      script.remove();
      reject(new Error(mensaje));
    };
    temporizador = setTimeout(
      () => fallar('Tiempo de espera agotado al cargar Turnstile.'),
      TIEMPO_MAXIMO_CARGA_MS,
    );
    script.onload = () => {
      if (window.turnstile?.render) {
        if (temporizador !== null) {
          clearTimeout(temporizador);
          temporizador = null;
        }
        resolve(window.turnstile);
      } else {
        fallar('Turnstile no se inicializó.');
      }
    };
    script.onerror = () => fallar('No se pudo cargar el script de Turnstile.');
    document.head.appendChild(script);
  });
  return promesaScript;
}
