import { Routes } from '@angular/router';
import { loyaltyInfoGuard } from './shared/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'menu',
    pathMatch: 'full'
  },
  {
    path: 'menu',
    loadChildren: () =>
      import('./features/menu/menu.routes').then((m) => m.MENU_ROUTES)
  },
  {
    path: 'lealtad/info',
    canActivate: [loyaltyInfoGuard],
    loadComponent: () =>
      import('./features/loyalty/pages/loyalty-info/loyalty-info').then(
        (m) => m.LoyaltyInfo
      )
  },
  {
    path: 'auth',
    loadChildren: () =>
      import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES)
  },
  {
    path: 'cliente',
    loadChildren: () =>
      import('./features/client-auth/client-auth.routes').then(
        (m) => m.CLIENT_AUTH_ROUTES
      )
  },
  {
    path: 'products',
    loadChildren: () =>
      import('./features/products/products.routes').then((m) => m.PRODUCTS_ROUTES)
  },
  {
    path: 'categories',
    loadChildren: () =>
      import('./features/categories/categories.routes').then((m) => m.CATEGORIES_ROUTES)
  },
  {
    path: 'users',
    loadChildren: () =>
      import('./features/users/users.routes').then((m) => m.USERS_ROUTES)
  },
  {
    path: 'loyalty',
    loadChildren: () =>
      import('./features/loyalty/loyalty.routes').then((m) => m.LOYALTY_ROUTES)
  },
  {
    path: 'rewards',
    loadChildren: () =>
      import('./features/rewards/rewards.routes').then((m) => m.REWARDS_ROUTES)
  },
  {
    path: 'admin/loyalty',
    loadChildren: () =>
      import('./features/admin-loyalty/admin-loyalty.routes').then(
        (m) => m.ADMIN_LOYALTY_ROUTES
      )
  },
  {
    path: '**',
    redirectTo: 'menu'
  }
];
