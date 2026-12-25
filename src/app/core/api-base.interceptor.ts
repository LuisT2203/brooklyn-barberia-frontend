import { isPlatformServer } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { API_INTERNAL_URL } from './runtime-config';

/**
 * En el navegador las peticiones siguen siendo relativas (`/api/...`) para usar el proxy
 * del mismo origen. En SSR se resuelven contra la URL interna de la API.
 */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const apiInterna = inject(API_INTERNAL_URL);

  if (isPlatformServer(platformId) && apiInterna && req.url.startsWith('/api/')) {
    return next(req.clone({ url: `${apiInterna}${req.url}` }));
  }
  return next(req);
};
