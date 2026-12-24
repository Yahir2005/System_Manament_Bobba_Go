import { Routes } from '@angular/router';
import { adminGuard } from '../../shared/guards/auth.guard';

export const ADMIN_LOYALTY_ROUTES: Routes = [
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./pages/admin-loyalty-panel/admin-loyalty-panel').then(
        (m) => m.AdminLoyaltyPanel
      )
  }
];
