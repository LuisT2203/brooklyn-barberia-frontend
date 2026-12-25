import { InjectionToken } from '@angular/core';

/** Valores por defecto de SEO/SSR. Se pueden sobrescribir por variables de entorno. */
export const DEFAULT_PUBLIC_BASE_URL = 'https://brooklyn.terandigital.com';
export const DEFAULT_PUBLIC_SLUG = 'brooklyn';
export const DEFAULT_API_INTERNAL_URL = 'http://bk-api:8080';

/** URL pública sin barra final para canonical, Open Graph, robots y sitemap. */
export const PUBLIC_BASE_URL = new InjectionToken<string>('PUBLIC_BASE_URL', {
  providedIn: 'root',
  factory: () => DEFAULT_PUBLIC_BASE_URL,
});

/** Slug público del negocio (redirección de `/` y sitemap). */
export const PUBLIC_SLUG = new InjectionToken<string>('PUBLIC_SLUG', {
  providedIn: 'root',
  factory: () => DEFAULT_PUBLIC_SLUG,
});

/** URL interna de la API usada por el render en servidor. */
export const API_INTERNAL_URL = new InjectionToken<string>('API_INTERNAL_URL', {
  providedIn: 'root',
  factory: () => DEFAULT_API_INTERNAL_URL,
});

export function normalizarUrlBase(valor: string | null | undefined): string {
  return (valor ?? '').trim().replace(/\/+$/, '');
}

export function normalizarSlug(valor: string | null | undefined): string {
  const limpio = (valor ?? '').trim().replace(/^\/+|\/+$/g, '');
  return limpio || DEFAULT_PUBLIC_SLUG;
}
