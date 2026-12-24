import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/service/service-auth';

@Component({
  selector: 'app-verify-email',
  imports: [CommonModule, RouterLink],
  templateUrl: './verify-email.html',
  styleUrl: './verify-email.scss'
})
export class VerifyEmail implements OnInit {
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);

  token = signal<string>('');
  status = signal<'ready' | 'success' | 'error'>('ready');
  isSubmitting = signal(false);
  message = signal('');

  ngOnInit(): void {
    const rawToken = this.route.snapshot.queryParamMap.get('token')?.trim() || '';
    if (!rawToken) {
      this.status.set('error');
      this.message.set('El enlace de verificación no es válido o no incluye un token.');
      return;
    }

    this.token.set(rawToken);
    this.status.set('ready');
  }

  onConfirmEmail(): void {
    const currentToken = this.token();
    if (!currentToken || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);
    this.message.set('');

    this.authService.verifyClientEmail(currentToken).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.status.set('success');
        this.message.set(
          res.message || '¡Tu correo ha sido verificado con éxito! Ya puedes iniciar sesión.'
        );
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.status.set('error');
        this.message.set(
          err.error?.error || 'El enlace de verificación no es válido o ya expiró.'
        );
      }
    });
  }
}

export { VerifyEmail as VerifyEmailComponent };
