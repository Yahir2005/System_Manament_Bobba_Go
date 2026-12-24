import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../features/auth/service/service-auth';

/**
 * Guardia para rutas operativas de personal (administrator o employee).
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.estaAutenticado() && authService.isStaff()) {
    return true;
  }

  if (authService.estaAutenticado() && authService.isClient()) {
    router.navigate(['/loyalty/my-card']);
    return false;
  }

  router.navigate(['/auth/login'], { queryParams: { returnUrl: state.url } });
  return false;
};

/** Guardia para vistas exclusivas de Administrador */
export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.estaAutenticado() && authService.isAdmin()) {
    return true;
  }

  router.navigate(['/menu']);
  return false;
};

/** Guardia para vistas exclusivas de Clientes registrados */
export const clientGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.estaAutenticado() && authService.isClient()) {
    return true;
  }

  router.navigate(['/cliente/login'], { queryParams: { returnUrl: state.url } });
  return false;
};

/** Guardia para /lealtad/info: si ya está logueado como cliente, lo lleva directo a su tarjeta */
export const loyaltyInfoGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.estaAutenticado() && authService.isClient()) {
    router.navigate(['/loyalty/my-card']);
    return false;
  }

  return true;
};
