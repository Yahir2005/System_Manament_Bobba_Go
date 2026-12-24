import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LoyaltyService } from '../../service/service-loyalty';
import { PublicLoyaltyInfo } from '../../models/loyalty.model';

@Component({
  selector: 'app-loyalty-info',
  imports: [CommonModule, RouterLink],
  templateUrl: './loyalty-info.html',
  styleUrl: './loyalty-info.scss'
})
export class LoyaltyInfo implements OnInit {
  private loyaltyService = inject(LoyaltyService);

  info = signal<PublicLoyaltyInfo | null>(null);
  isLoading = signal(true);
  errorMessage = signal('');

  ngOnInit(): void {
    this.loyaltyService.getPublicInfo().subscribe({
      next: (data) => {
        this.info.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('No se pudo cargar la información del programa de lealtad.');
        this.isLoading.set(false);
      }
    });
  }

  roundingLabel(mode: string): string {
    switch (mode) {
      case 'ceil':
        return 'redondeo hacia arriba';
      case 'round':
        return 'redondeo estándar';
      default:
        return 'puntos completos';
    }
  }
}
