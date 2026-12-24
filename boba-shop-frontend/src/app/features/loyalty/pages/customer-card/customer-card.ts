import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoyaltyService } from '../../service/service-loyalty';
import { AuthService } from '../../../auth/service/service-auth';
import { MyCardResponse } from '../../models/loyalty.model';

@Component({
  selector: 'app-customer-card',
  imports: [CommonModule],
  templateUrl: './customer-card.html',
  styleUrl: './customer-card.scss'
})
export class CustomerCard implements OnInit {
  private loyaltyService = inject(LoyaltyService);
  private authService = inject(AuthService);

  cardData = signal<MyCardResponse | null>(null);
  isLoading = signal(true);
  errorMessage = signal('');
  copiedQr = signal(false);

  readonly qrImageUrl = computed(() => {
    const code = this.cardData()?.profile.qr_code;
    if (!code) return '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(code)}`;
  });

  ngOnInit(): void {
    this.loadCard();
  }

  loadCard(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.loyaltyService.getMyCard().subscribe({
      next: (data) => {
        this.cardData.set(data);
        this.isLoading.set(false);
        this.authService.updateClientProfileSummary({
          id_profile: data.profile.id_profile,
          qr_code: data.profile.qr_code,
          available_points: data.profile.available_points,
          lifetime_points: data.profile.lifetime_points,
          id_tier: data.profile.id_tier,
          tier_name: data.profile.tier_name,
          tier_slug: data.profile.tier_slug,
          points_multiplier: data.profile.points_multiplier
        });
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.error || 'No se pudo cargar tu tarjeta digital.');
      }
    });
  }

  copyQrCode(): void {
    const code = this.cardData()?.profile.qr_code;
    if (!code || !navigator.clipboard) return;
    navigator.clipboard.writeText(code).then(() => {
      this.copiedQr.set(true);
      setTimeout(() => this.copiedQr.set(false), 2000);
    });
  }

  txBadgeClass(type: string): string {
    switch (type) {
      case 'earn':
        return 'bg-success-subtle text-success';
      case 'redeem':
        return 'bg-primary-subtle text-primary';
      case 'expire':
        return 'bg-warning-subtle text-warning-emphasis';
      default:
        return 'bg-secondary-subtle text-secondary';
    }
  }

  txLabel(type: string): string {
    switch (type) {
      case 'earn':
        return 'Acumulación';
      case 'redeem':
        return 'Canje';
      case 'expire':
        return 'Expiración';
      default:
        return 'Ajuste';
    }
  }
}
