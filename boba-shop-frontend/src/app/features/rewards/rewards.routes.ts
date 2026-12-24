import { Routes } from '@angular/router';
import { authGuard } from '../../shared/guards/auth.guard';

export const REWARDS_ROUTES: Routes = [
  {
    path: 'claim',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/reward-claim/reward-claim').then((m) => m.RewardClaim)
  },
  {
    path: '',
    redirectTo: 'claim',
    pathMatch: 'full'
  }
];
