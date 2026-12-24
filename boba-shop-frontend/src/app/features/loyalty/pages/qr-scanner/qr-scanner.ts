import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LoyaltyService } from '../../service/service-loyalty';
import { CustomerLookupResponse, EarnPointsResponse } from '../../models/loyalty.model';

@Component({
  selector: 'app-qr-scanner',
  imports: [CommonModule, FormsModule],
  templateUrl: './qr-scanner.html',
  styleUrl: './qr-scanner.scss'
})
export class QrScanner {
  private loyaltyService = inject(LoyaltyService);

  searchMode = signal<'qr' | 'email'>('qr');
  identifier = signal('');
  purchaseAmount = signal<number | null>(null);
  ticketReference = signal('');

  isSearching = signal(false);
  isSubmitting = signal(false);
  errorMessage = signal('');
  customer = signal<CustomerLookupResponse | null>(null);
  earnResult = signal<EarnPointsResponse | null>(null);

  setMode(mode: 'qr' | 'email'): void {
    this.searchMode.set(mode);
    this.identifier.set('');
    this.customer.set(null);
    this.earnResult.set(null);
    this.errorMessage.set('');
  }

  onLookup(): void {
    const val = this.identifier().trim();
    if (!val) {
      this.errorMessage.set(
        this.searchMode() === 'qr'
          ? 'Escanea o pega el código QR del cliente.'
          : 'Ingresa el correo electrónico del cliente.'
      );
      return;
    }

    this.isSearching.set(true);
    this.errorMessage.set('');
    this.earnResult.set(null);

    const payload = this.searchMode() === 'qr' ? { qr_code: val } : { email: val };
    this.loyaltyService.lookupCustomer(payload).subscribe({
      next: (data) => {
        this.customer.set(data);
        this.isSearching.set(false);
      },
      error: (err) => {
        this.customer.set(null);
        this.isSearching.set(false);
        this.errorMessage.set(err.error?.error || 'Cliente no encontrado.');
      }
    });
  }

  onEarnPoints(): void {
    const cust = this.customer();
    const amount = Number(this.purchaseAmount());

    if (!cust) {
      this.errorMessage.set('Primero busca y selecciona un cliente.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this.errorMessage.set('Ingresa un monto de compra válido mayor a $0.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.earnResult.set(null);

    const payload = {
      ...(this.searchMode() === 'qr' ? { qr_code: cust.qr_code } : { email: cust.email }),
      purchase_amount: amount,
      ticket_reference: this.ticketReference().trim() || undefined
    };

    this.loyaltyService.earnPoints(payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.earnResult.set(res);
        this.purchaseAmount.set(null);
        this.ticketReference.set('');
        // Actualizar ficha del cliente en pantalla
        this.customer.update((prev) =>
          prev
            ? {
                ...prev,
                available_points: res.available_points,
                lifetime_points: res.lifetime_points,
                tier: res.tier
              }
            : null
        );
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err.error?.error || 'No se pudieron acreditar los puntos.');
      }
    });
  }
}

export { QrScanner as QrScannerComponent };
