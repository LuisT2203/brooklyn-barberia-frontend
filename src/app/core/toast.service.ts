import { Injectable, signal } from '@angular/core';

export type TipoToast = 'info' | 'exito' | 'alerta';

export interface Toast {
  id: number;
  texto: string;
  tipo: TipoToast;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private siguienteId = 1;

  mostrar(texto: string, tipo: TipoToast = 'info', duracionMs = 4600): void {
    const id = this.siguienteId++;
    this._toasts.update((toasts) => [...toasts.slice(-2), { id, texto, tipo }]);
    setTimeout(() => this.cerrar(id), duracionMs);
  }

  cerrar(id: number): void {
    this._toasts.update((toasts) => toasts.filter((t) => t.id !== id));
  }
}
