import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BadgeMarca } from '../../shared/badge-marca';
import { Icono } from '../../shared/icono';
import { Skyline } from '../../shared/skyline';

@Component({
  selector: 'app-no-encontrado',
  imports: [RouterLink, Icono, BadgeMarca, Skyline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="zona-oscura grano relative flex min-h-dvh flex-col overflow-hidden bg-tinta text-papel">
      <div class="patron-puntos-claro pointer-events-none absolute inset-0 opacity-30" aria-hidden="true"></div>

      <header class="contenedor relative z-10 flex h-16 items-center">
        <a
          routerLink="/b/brooklyn"
          class="inline-flex min-h-11 items-end gap-2 py-1 text-papel"
          aria-label="Brooklyn Barbería 2.0, ir al inicio"
        >
          <span class="font-display text-[1.7rem] leading-none tracking-[0.02em]">BROOKLYN</span>
          <span class="mb-0.5 font-mono text-[0.5rem] font-bold leading-[1.15] tracking-[0.18em] text-lima"
            >BARBERÍA<br />2.0</span
          >
        </a>
      </header>

      <main
        id="contenido"
        class="contenedor relative z-10 flex flex-1 flex-col items-center justify-center py-16 pb-52 text-center sm:pb-64"
      >
        <app-badge-marca [tamano]="76" />
        <p class="etiqueta mt-5 text-lima">Error 404</p>
        <p
          class="mt-2 font-display text-[clamp(5rem,22vw,12rem)] leading-[0.8] text-papel"
          aria-hidden="true"
        >
          4<span class="text-lima">0</span>4
        </p>
        <h1 class="mt-4 font-display text-[clamp(2rem,6vw,3.4rem)] uppercase leading-[0.95]">
          Esta silla no existe
        </h1>
        <p class="mt-3 max-w-md text-[0.95rem] leading-relaxed text-salvia">
          La página que buscas no está disponible o cambió de dirección. Vuelve al inicio y reserva
          tu cita en Brooklyn Barbería 2.0.
        </p>
        <div class="mt-7 flex flex-col gap-3 sm:flex-row">
          <a routerLink="/b/brooklyn" class="btn btn-lima">
            <app-icono nombre="inicio" [tamano]="18" />
            Ir al inicio
          </a>
          <a routerLink="/admin/agenda" class="btn btn-linea btn-sobre-oscuro">
            <app-icono nombre="calendario" [tamano]="18" />
            Ver el panel
          </a>
        </div>
      </main>

      <div class="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-44 sm:h-56" aria-hidden="true">
        <app-skyline class="h-full w-full" />
      </div>
    </div>
  `,
})
export class NoEncontrado {}
