import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';
import { BadgeMarca } from '../../shared/badge-marca';
import { Icono } from '../../shared/icono';
import { Skyline } from '../../shared/skyline';
import { destinoSegunRol } from '../admin-auth.guard';

@Component({
  selector: 'app-admin-login',
  imports: [ReactiveFormsModule, RouterLink, BadgeMarca, Icono, Skyline],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLogin {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly formulario = this.fb.nonNullable.group({
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    contrasena: ['', [Validators.required, Validators.maxLength(200)]],
  });

  readonly ingresando = signal(false);
  readonly errorServidor = signal<string | null>(null);
  readonly mostrarContrasena = signal(false);
  private readonly enviado = signal(false);

  private readonly campoCorreo = viewChild<ElementRef<HTMLInputElement>>('campoCorreo');
  private readonly campoContrasena = viewChild<ElementRef<HTMLInputElement>>('campoContrasena');

  correoInvalido(): boolean {
    const control = this.formulario.controls.correo;
    return control.invalid && (control.touched || this.enviado());
  }

  contrasenaInvalida(): boolean {
    const control = this.formulario.controls.contrasena;
    return control.invalid && (control.touched || this.enviado());
  }

  mensajeCorreo(): string {
    const control = this.formulario.controls.correo;
    if (control.hasError('required')) {
      return 'Ingresa tu correo electrónico.';
    }
    if (control.hasError('email')) {
      return 'Ingresa un correo electrónico válido.';
    }
    if (control.hasError('maxlength')) {
      return 'El correo no puede superar los 254 caracteres.';
    }
    return '';
  }

  mensajeContrasena(): string {
    const control = this.formulario.controls.contrasena;
    if (control.hasError('required')) {
      return 'Ingresa tu contraseña.';
    }
    if (control.hasError('maxlength')) {
      return 'La contraseña no puede superar los 200 caracteres.';
    }
    return '';
  }

  alternarContrasena(): void {
    this.mostrarContrasena.update((visible) => !visible);
  }

  async iniciarSesion(): Promise<void> {
    if (this.ingresando()) {
      return;
    }
    this.errorServidor.set(null);
    this.enviado.set(true);
    this.formulario.markAllAsTouched();

    if (this.formulario.invalid) {
      if (this.formulario.controls.correo.invalid) {
        this.campoCorreo()?.nativeElement.focus();
      } else {
        this.campoContrasena()?.nativeElement.focus();
      }
      return;
    }

    const { correo, contrasena } = this.formulario.getRawValue();
    this.ingresando.set(true);
    const resultado = await this.auth.iniciarSesion(correo.trim(), contrasena);

    if (!resultado.ok) {
      this.ingresando.set(false);
      this.errorServidor.set(
        resultado.mensaje ??
          'No se pudo iniciar sesión. Verifica tu conexión e intenta nuevamente.',
      );
      return;
    }

    const destino = destinoSegunRol(
      this.auth.usuario()?.rol,
      this.route.snapshot.queryParamMap.get('returnUrl'),
    );
    await this.router.navigateByUrl(destino);
  }
}
