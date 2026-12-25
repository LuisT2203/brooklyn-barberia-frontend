import { Routes } from '@angular/router';
import { adminAuthGuard, adminLoginGuard, barberoAuthGuard } from './admin/admin-auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'b/brooklyn' },
  {
    path: 'b/:slug/tarjeta/:token',
    title: 'Mi tarjeta · Barbería',
    loadComponent: () => import('./pages/tarjeta/tarjeta').then((m) => m.Tarjeta),
  },
  {
    path: 'b/:slug/tarjeta',
    title: 'Quiero mi tarjeta · Barbería',
    loadComponent: () =>
      import('./pages/quiero-tarjeta/quiero-tarjeta').then((m) => m.QuieroMiTarjeta),
  },
  {
    path: 'b/:slug/cita/:token',
    title: 'Mi cita · Barbería',
    loadComponent: () =>
      import('./pages/gestion-cita/gestion-cita').then((m) => m.GestionCita),
  },
  {
    path: 'b/:slug/reservar',
    title: 'Reservar cita · Barbería',
    loadComponent: () => import('./pages/reserva/reserva').then((m) => m.Reserva),
  },
  {
    path: 'b/:slug',
    // El título lo setea SeoService con el nombre real del negocio al cargar el catálogo.
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'admin/login',
    title: 'Iniciar sesión · Panel · Brooklyn Barbería 2.0',
    canActivate: [adminLoginGuard],
    loadComponent: () => import('./admin/login/login').then((m) => m.AdminLogin),
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'agenda' },
      {
        path: 'agenda',
        title: 'Agenda · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/agenda/agenda').then((m) => m.Agenda),
      },
      {
        path: 'estadisticas',
        title: 'Estadísticas · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () =>
          import('./admin/estadisticas/estadisticas').then((m) => m.AdminEstadisticas),
      },
      {
        path: 'servicios',
        title: 'Servicios y equipo · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/servicios/servicios').then((m) => m.AdminServicios),
      },
      {
        path: 'clientes',
        title: 'Clientes · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/clientes/clientes').then((m) => m.AdminClientes),
      },
      {
        path: 'horarios',
        title: 'Horarios y bloqueos · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/horarios/horarios').then((m) => m.AdminHorarios),
      },
      {
        path: 'fidelidad',
        title: 'Fidelidad · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/fidelidad/fidelidad').then((m) => m.AdminFidelidad),
      },
      {
        path: 'escanear',
        title: 'Escanear tarjeta · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/escanear/escanear').then((m) => m.AdminEscanear),
      },
      {
        path: 'pantallas',
        title: 'Pantalla TV · Panel · Brooklyn Barbería 2.0',
        canActivate: [adminAuthGuard],
        loadComponent: () => import('./admin/pantallas/pantallas').then((m) => m.AdminPantallas),
      },
    ],
  },
  {
    path: 'barbero',
    pathMatch: 'full',
    redirectTo: 'barbero/agenda',
  },
  {
    path: 'barbero/agenda',
    title: 'Mi agenda · Brooklyn Barbería 2.0',
    canActivate: [barberoAuthGuard],
    loadComponent: () =>
      import('./barbero/agenda/barbero-agenda').then((m) => m.BarberoAgenda),
  },
  {
    path: 'barbero/escanear',
    title: 'Escanear tarjeta · Brooklyn Barbería 2.0',
    canActivate: [barberoAuthGuard],
    loadComponent: () =>
      import('./barbero/escanear/barbero-escanear').then((m) => m.BarberoEscanear),
  },
  {
    path: 'tv',
    title: 'Pantalla TV · Brooklyn Barbería 2.0',
    loadComponent: () => import('./pages/tv/tv').then((m) => m.Tv),
  },
  {
    path: 'tv/:token',
    title: 'Pantalla TV en vivo · Brooklyn Barbería 2.0',
    loadComponent: () => import('./pages/tv/tv').then((m) => m.Tv),
  },
  {
    path: '**',
    title: 'Página no encontrada · Brooklyn Barbería 2.0',
    loadComponent: () => import('./pages/no-encontrado/no-encontrado').then((m) => m.NoEncontrado),
  },
];
