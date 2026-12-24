import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../../features/auth/service/service-auth';

/**
 * Interceptor HTTP de autenticación JWT.
 * Añade Authorization: Bearer <token> y maneja 401 según tipo de sesión.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const token = localStorage.getItem('token');

  const clonedReq = token
    ? req.clone({
        headers: req.headers.set('Authorization', `Bearer ${token}`)
      })
    : req;

  const isPublicAuthUrl =
    req.url.includes('/api/auth/login') ||
    req.url.includes('/api/client-auth/') ||
    req.url.includes('/api/banners/active');

  return next(clonedReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !isPublicAuthUrl) {
        const wasClient = authService.isClient();
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        authService.currentUser.set(null);
        router.navigate([wasClient ? '/cliente/login' : '/auth/login']);
      }
      return throwError(() => err);
    })
  );
};
