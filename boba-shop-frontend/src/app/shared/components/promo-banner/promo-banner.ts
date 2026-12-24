import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../features/auth/service/service-auth';
import { LoyaltyService } from '../../../features/loyalty/service/service-loyalty';
import { PromotionalBanner } from '../../../features/loyalty/models/loyalty.model';

@Component({
  selector: 'app-promo-banner',
  imports: [CommonModule, RouterLink],
  templateUrl: './promo-banner.html',
  styleUrl: './promo-banner.scss'
})
export class PromoBannerComponent {
  private authService = inject(AuthService);
  private loyaltyService = inject(LoyaltyService);

  private allBanners = signal<PromotionalBanner[]>([]);
  private dismissedIds = signal<number[]>([]);

  readonly visibleBanners = computed(() => {
    const dismissed = this.dismissedIds();
    return this.allBanners().filter((b) => !dismissed.includes(b.id_banner));
  });

  readonly isLoggedIn = this.authService.isLoggedIn;

  constructor() {
    effect(() => {
      // Re-consulta los banners cada vez que cambia el estado de sesión
      this.authService.currentUser();
      this.loadBanners();
    });
  }

  private loadBanners(): void {
    this.loyaltyService.getActiveBanners().subscribe({
      next: (banners) => this.allBanners.set(banners || []),
      error: () => this.allBanners.set([])
    });
  }

  dismiss(id: number): void {
    this.dismissedIds.update((ids) => [...ids, id]);
  }
}
