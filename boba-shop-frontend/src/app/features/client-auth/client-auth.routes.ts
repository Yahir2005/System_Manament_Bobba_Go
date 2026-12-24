import { Routes } from '@angular/router';

export const CLIENT_AUTH_ROUTES: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/client-login/client-login').then((m) => m.ClientLogin)
  },
  {
    path: 'registro',
    loadComponent: () =>
      import('./pages/client-register/client-register').then((m) => m.ClientRegister)
  },
  {
    path: 'verificar-correo',
    loadComponent: () =>
      import('./pages/verify-email/verify-email').then((m) => m.VerifyEmail)
  },
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  }
];
