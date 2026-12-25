import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface AccesoReciente {
  id: number;
  /** Fecha-hora local del negocio "YYYY-MM-DDTHH:mm". */
  fecha: string;
  usuarioId: number | null;
  correo: string | null;
  rol: string | null;
  ip: string | null;
}

/** Últimos inicios de sesión exitosos del equipo (solo dueño). */
@Injectable({ providedIn: 'root' })
export class AccesosAdminService {
  private readonly http = inject(HttpClient);

  async recientes(): Promise<AccesoReciente[]> {
    return firstValueFrom(
      this.http.get<AccesoReciente[]>('/api/admin/auth/accesos', { withCredentials: true }),
    );
  }
}
