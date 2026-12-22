import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AdminAuthService } from '../core/admin-auth.service';

/**
 * Devuelve una ruta interna de /admin segura como destino posterior al login.
 * Evita redirecciones abiertas y bucles hacia /admin/login.
 */
export function returnUrlSeguro(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  if (url !== '/admin' && !url.startsWith('/admin/')) {
    return null;
  }
  if (
    url === '/admin/login' ||
    url.startsWith('/admin/login?') ||
    url.startsWith('/admin/login/')
  ) {
    return null;
  }
  if (url.includes('//') || url.includes('\\') || url.includes('://')) {
    return null;
  }
  return url;
}

/** Destino del dueño tras iniciar sesión: returnUrl válido de /admin o /admin/agenda. */
export function destinoTrasLogin(url: string | null | undefined): string {
  const seguro = returnUrlSeguro(url);
  if (!seguro || seguro === '/admin') {
    return '/admin/agenda';
  }
  return seguro;
}

/**
 * Destino tras iniciar sesión según el rol: el dueño va a su ruta de /admin (o returnUrl
 * seguro) y el barbero siempre a su agenda móvil.
 */
export function destinoSegunRol(rol: string | null | undefined, url?: string | null): string {
  if (rol === 'BARBERO') {
    return '/barbero/agenda';
  }
  return destinoTrasLogin(url);
}

/**
 * Protege /admin/** para el dueño. Espera la carga de la sesión:
 * - sin sesión → /admin/login?returnUrl=...
 * - sesión BARBERO → /barbero/agenda (nunca entra al panel del dueño)
 * - sesión DUENO → permite
 */
export const adminAuthGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  await auth.cargarSesion();

  if (auth.esDueno()) {
    return true;
  }
  if (auth.esBarbero()) {
    return router.parseUrl('/barbero/agenda');
  }
  return router.createUrlTree(['/admin/login'], {
    queryParams: { returnUrl: state.url },
  });
};

/**
 * Protege /barbero/agenda: solo rol BARBERO. Si hay sesión de dueño lo manda a /admin/agenda;
 * sin sesión, al login.
 */
export const barberoAuthGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  await auth.cargarSesion();

  if (auth.esBarbero()) {
    return true;
  }
  if (auth.esDueno()) {
    return router.parseUrl('/admin/agenda');
  }
  return router.createUrlTree(['/admin/login'], {
    queryParams: { returnUrl: '/barbero/agenda' },
  });
};

/**
 * /admin/login es pública para el equipo. Si ya hay sesión activa redirige según el rol:
 * dueño → returnUrl seguro o /admin/agenda; barbero → /barbero/agenda.
 */
export const adminLoginGuard: CanActivateFn = async (route) => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  await auth.cargarSesion();

  if (auth.esDueno()) {
    return router.parseUrl(destinoTrasLogin(route.queryParamMap.get('returnUrl')));
  }
  if (auth.esBarbero()) {
    return router.parseUrl('/barbero/agenda');
  }
  return true;
};
