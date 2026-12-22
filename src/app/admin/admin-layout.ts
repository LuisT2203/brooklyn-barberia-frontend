import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AdminAuthService } from '../core/admin-auth.service';
import { AvisoReservas } from '../shared/aviso-reservas';
import { BadgeMarca } from '../shared/badge-marca';
import { Icono } from '../shared/icono';

@Component({
  selector: 'app-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, BadgeMarca, Icono, AvisoReservas],
  templateUrl: './admin-layout.html',
  styleUrl: './admin-layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLayout {
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);

  readonly usuario = this.auth.usuario;
  readonly inicial = this.auth.inicial;
  readonly cerrando = signal(false);

  async cerrarSesion(): Promise<void> {
    if (this.cerrando()) {
      return;
    }
    this.cerrando.set(true);
    try {
      await this.auth.cerrarSesion();
    } finally {
      this.cerrando.set(false);
      await this.router.navigateByUrl('/admin/login');
    }
  }
}
