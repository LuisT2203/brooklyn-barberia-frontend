import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Paneles, TV y flujos con token/sesión: siempre en el navegador.
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'barbero', renderMode: RenderMode.Client },
  { path: 'barbero/**', renderMode: RenderMode.Client },
  { path: 'tv', renderMode: RenderMode.Client },
  { path: 'tv/:token', renderMode: RenderMode.Client },
  { path: 'b/:slug/reservar', renderMode: RenderMode.Client },
  { path: 'b/:slug/tarjeta', renderMode: RenderMode.Client },
  { path: 'b/:slug/tarjeta/:token', renderMode: RenderMode.Client },
  { path: 'b/:slug/cita/:token', renderMode: RenderMode.Client },

  // Landing pública: HTML renderizado en el servidor con el catálogo real.
  { path: '', renderMode: RenderMode.Server },
  { path: 'b/:slug', renderMode: RenderMode.Server },

  // Cualquier otra ruta (incluida la página no encontrada) se resuelve en el cliente.
  { path: '**', renderMode: RenderMode.Client },
];
