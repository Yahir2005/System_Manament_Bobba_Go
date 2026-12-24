import { Routes } from '@angular/router';
import { authGuard, adminGuard } from '../../shared/guards/auth.guard';

export const USERS_ROUTES: Routes = [
  {
    path: '',
    canActivate: [authGuard, adminGuard],
    loadComponent: () =>
      import('./pages/user-form/user-form').then((m) => m.UserForm)
  }
];
