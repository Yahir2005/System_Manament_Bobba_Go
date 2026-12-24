import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LoyaltyService } from '../../../loyalty/service/service-loyalty';
import { RewardsService } from '../../service/service-rewards';
import {
  CustomerLookupResponse,
  LoyaltyReward,
  ProductReward
} from '../../../loyalty/models/loyalty.model';
import { ClaimRewardResponse } from '../../models/rewards.model';

@Component({
  selector: 'app-reward-claim',
  imports: [CommonModule, FormsModule],
  templateUrl: './reward-claim.html',
  styleUrl: './reward-claim.scss'
})
export class RewardClaim implements OnInit {
  private loyaltyService = inject(LoyaltyService);
  private rewardsService = inject(RewardsService);
  private destroyRef = inject(DestroyRef);

  searchMode = signal<'qr' | 'email'>('qr');
  identifier = signal('');
  customer = signal<CustomerLookupResponse | null>(null);

  fixedRewards = signal<LoyaltyReward[]>([]);
  productRewards = signal<ProductReward[]>([]);
  selectedKind = signal<'reward' | 'product' | null>(null);
  selectedId = signal<number | null>(null);

  otpSent = signal(false);
  otpCode = signal('');
  otpMessage = signal('');
  otpCooldown = signal(0);

  private otpCooldownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearOtpCooldownTimer());
  }

  private clearOtpCooldownTimer(): void {
    if (this.otpCooldownTimer !== null) {
      clearInterval(this.otpCooldownTimer);
      this.otpCooldownTimer = null;
    }
  }

  private startOtpCooldown(seconds: number): void {
    this.clearOtpCooldownTimer();
    const initial = Math.max(1, Math.ceil(seconds));
    this.otpCooldown.set(initial);

    this.otpCooldownTimer = setInterval(() => {
      this.otpCooldown.update((prev) => {
        if (prev <= 1) {
          this.clearOtpCooldownTimer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  isSearching = signal(false);
  isSendingOtp = signal(false);
  isClaiming = signal(false);
  errorMessage = signal('');
  claimResult = signal<ClaimRewardResponse | null>(null);

  readonly selectedCost = computed(() => {
    const kind = this.selectedKind();
    const id = this.selectedId();
    if (!kind || !id) return 0;
    if (kind === 'reward') {
      return this.fixedRewards().find((r) => r.id_reward === id)?.points_cost ?? 0;
    }
    return this.productRewards().find((p) => p.id_product === id)?.points_cost ?? 0;
  });

  readonly canAffordSelected = computed(() => {
    const cust = this.customer();
    const cost = this.selectedCost();
    return Boolean(cust && cost > 0 && cust.available_points >= cost);
  });

  ngOnInit(): void {
    this.rewardsService.getCatalog().subscribe({
      next: (res) => {
        this.fixedRewards.set(res.fixed_rewards || []);
        this.productRewards.set(res.product_rewards || []);
      },
      error: () => {
        this.errorMessage.set('No se pudo cargar el catálogo de recompensas.');
      }
    });
  }

  setMode(mode: 'qr' | 'email'): void {
    this.searchMode.set(mode);
    this.identifier.set('');
    this.customer.set(null);
    this.otpSent.set(false);
    this.otpCode.set('');
    this.otpMessage.set('');
    this.claimResult.set(null);
    this.errorMessage.set('');
  }

  selectItem(kind: 'reward' | 'product', id: number): void {
    this.selectedKind.set(kind);
    this.selectedId.set(id);
    this.otpSent.set(false);
    this.otpCode.set('');
    this.otpMessage.set('');
    this.errorMessage.set('');
  }

  onLookup(): void {
    const val = this.identifier().trim();
    if (!val) {
      this.errorMessage.set(
        this.searchMode() === 'qr' ? 'Ingresa o escanea el código QR.' : 'Ingresa el correo del cliente.'
      );
      return;
    }

    this.isSearching.set(true);
    this.errorMessage.set('');
    this.claimResult.set(null);
    this.otpSent.set(false);
    this.otpCode.set('');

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

  onRequestOtp(): void {
    const cust = this.customer();
    if (!cust || !this.selectedKind() || !this.selectedId()) {
      this.errorMessage.set('Selecciona un cliente y un premio antes de enviar el código OTP.');
      return;
    }
    if (this.isSendingOtp() || this.otpCooldown() > 0) {
      return;
    }

    this.isSendingOtp.set(true);
    this.errorMessage.set('');
    this.otpMessage.set('');

    const payload = {
      email: cust.email,
      ...(this.selectedKind() === 'reward'
        ? { id_reward: this.selectedId()! }
        : { id_product: this.selectedId()! })
    };

    this.rewardsService.requestOtp(payload).subscribe({
      next: (res) => {
        this.isSendingOtp.set(false);
        this.otpSent.set(true);
        this.otpMessage.set(res.message);
        this.startOtpCooldown(60);
      },
      error: (err) => {
        this.isSendingOtp.set(false);
        this.errorMessage.set(err.error?.error || 'No se pudo enviar el código OTP.');
        if (err.status === 429 && err.error?.retryAfterSeconds) {
          this.startOtpCooldown(Number(err.error.retryAfterSeconds));
        }
      }
    });
  }

  onClaim(): void {
    const cust = this.customer();
    if (!cust || !this.selectedKind() || !this.selectedId()) {
      this.errorMessage.set('Selecciona un cliente y un premio.');
      return;
    }

    if (this.searchMode() === 'email' && !/^\d{6}$/.test(this.otpCode().trim())) {
      this.errorMessage.set('Ingresa el código OTP de 6 dígitos enviado al cliente.');
      return;
    }

    this.isClaiming.set(true);
    this.errorMessage.set('');
    this.claimResult.set(null);

    const payload = {
      ...(this.searchMode() === 'qr'
        ? { qr_code: cust.qr_code }
        : { email: cust.email, otp_code: this.otpCode().trim() }),
      ...(this.selectedKind() === 'reward'
        ? { id_reward: this.selectedId()! }
        : { id_product: this.selectedId()! })
    };

    this.rewardsService.claimReward(payload).subscribe({
      next: (res) => {
        this.isClaiming.set(false);
        this.claimResult.set(res);
        this.otpSent.set(false);
        this.otpCode.set('');
        this.otpMessage.set('');
        this.customer.update((prev) =>
          prev ? { ...prev, available_points: res.available_points } : null
        );
      },
      error: (err) => {
        this.isClaiming.set(false);
        this.errorMessage.set(err.error?.error || 'No se pudo procesar el canje.');
      }
    });
  }
}

export { RewardClaim as RewardClaimComponent };
