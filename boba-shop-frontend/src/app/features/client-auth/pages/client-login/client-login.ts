import { Component, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/service/service-auth';

@Component({
  selector: 'app-client-login',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './client-login.html',
  styleUrl: './client-login.scss'
})
export class ClientLogin {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  email = signal('');
  password = signal('');
  mostrarPassword = signal(false);
  isSubmitting = signal(false);
  errorMessage = signal('');
  needsVerification = signal(false);
  resendingEmail = signal(false);
  resendFeedback = signal('');
  resendCooldown = signal(0);

  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearCooldownTimer());
  }

  togglePassword(): void {
    this.mostrarPassword.update((v) => !v);
  }

  private clearCooldownTimer(): void {
    if (this.cooldownTimer !== null) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
  }

  private startResendCooldown(seconds: number): void {
    this.clearCooldownTimer();
    const initial = Math.max(1, Math.ceil(seconds));
    this.resendCooldown.set(initial);

    this.cooldownTimer = setInterval(() => {
      this.resendCooldown.update((prev) => {
        if (prev <= 1) {
          this.clearCooldownTimer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  onSubmit(): void {
    const emailVal = this.email().trim();
    const passVal = this.password();

    if (!emailVal || !passVal) {
      this.errorMessage.set('Por favor ingresa tu correo y contraseña.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.needsVerification.set(false);
    this.resendFeedback.set('');

    this.authService.clientLogin({ email: emailVal, password: passVal }).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/loyalty/my-card';
        this.router.navigateByUrl(returnUrl);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.error || 'Correo o contraseña incorrectos.');
        if (err.error?.code === 'EMAIL_NOT_VERIFIED') {
          this.needsVerification.set(true);
        }
      }
    });
  }

  onResendVerification(): void {
    const emailVal = this.email().trim();
    if (!emailVal || this.resendingEmail() || this.resendCooldown() > 0) return;

    this.resendingEmail.set(true);
    this.resendFeedback.set('');
    this.errorMessage.set('');

    this.authService.resendVerificationEmail(emailVal).subscribe({
      next: (res) => {
        this.resendingEmail.set(false);
        this.resendFeedback.set(res.message || 'Correo de verificación reenviado.');
        this.startResendCooldown(60);
      },
      error: (err) => {
        this.resendingEmail.set(false);
        this.errorMessage.set(err.error?.error || 'No se pudo reenviar el correo.');
        if (err.status === 429 && err.error?.retryAfterSeconds) {
          this.startResendCooldown(Number(err.error.retryAfterSeconds));
        }
      }
    });
  }
}
