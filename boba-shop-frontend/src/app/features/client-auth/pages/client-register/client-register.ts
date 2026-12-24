import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/service/service-auth';

@Component({
  selector: 'app-client-register',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './client-register.html',
  styleUrl: './client-register.scss'
})
export class ClientRegister {
  private authService = inject(AuthService);

  name = signal('');
  email = signal('');
  phone = signal('');
  birthDate = signal('');
  password = signal('');
  confirmPassword = signal('');

  isSubmitting = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  onSubmit(): void {
    this.errorMessage.set('');
    this.successMessage.set('');

    if (!this.name().trim() || !this.email().trim() || !this.password()) {
      this.errorMessage.set('Nombre, correo y contraseña son obligatorios.');
      return;
    }

    if (this.password().length < 6) {
      this.errorMessage.set('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (this.password() !== this.confirmPassword()) {
      this.errorMessage.set('Las contraseñas no coinciden.');
      return;
    }

    this.isSubmitting.set(true);

    this.authService
      .clientRegister({
        name: this.name().trim(),
        email: this.email().trim(),
        password: this.password(),
        phone: this.phone().trim() || undefined,
        birth_date: this.birthDate() || undefined
      })
      .subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          this.successMessage.set(
            res.message || 'Cuenta creada. Revisa tu correo para verificar tu cuenta.'
          );
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(err.error?.error || 'No se pudo completar el registro.');
        }
      });
  }
}
