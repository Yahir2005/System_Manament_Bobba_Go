import { Routes } from '@angular/router';
import { authGuard, clientGuard } from '../../shared/guards/auth.guard';

export const LOYALTY_ROUTES: Routes = [
  {
    path: 'my-card',
    canActivate: [clientGuard],
    loadComponent: () =>
      import('./pages/customer-card/customer-card').then((m) => m.CustomerCard)
  },
  {
    path: 'scan',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/qr-scanner/qr-scanner').then((m) => m.QrScanner)
  },
  {
    path: '',
    redirectTo: 'my-card',
    pathMatch: 'full'
  }
];
