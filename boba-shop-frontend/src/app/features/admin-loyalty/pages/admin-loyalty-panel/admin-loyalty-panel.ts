import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LoyaltyService } from '../../../loyalty/service/service-loyalty';
import {
  BannerAudience,
  BannerVariant,
  LoyaltyReward,
  LoyaltySettings,
  LoyaltyTier,
  PromotionalBanner
} from '../../../loyalty/models/loyalty.model';

type AdminTab = 'settings' | 'tiers' | 'rewards' | 'banners';

@Component({
  selector: 'app-admin-loyalty-panel',
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-loyalty-panel.html',
  styleUrl: './admin-loyalty-panel.scss'
})
export class AdminLoyaltyPanel implements OnInit {
  private loyaltyService = inject(LoyaltyService);

  activeTab = signal<AdminTab>('settings');
  statusMessage = signal('');
  errorMessage = signal('');

  // Reglas
  settings = signal<LoyaltySettings>({
    currency_per_point: 10,
    rounding_mode: 'floor',
    points_expiration_months: 6,
    point_money_value: 1
  });
  savingSettings = signal(false);

  // Niveles
  tiers = signal<LoyaltyTier[]>([]);
  savingTierId = signal<number | null>(null);

  // Premios fijos
  rewards = signal<LoyaltyReward[]>([]);
  editingRewardId = signal<number | null>(null);
  rewardForm = signal({
    name: '',
    description: '',
    points_cost: 50,
    is_active: true
  });
  savingReward = signal(false);

  // Banners
  banners = signal<PromotionalBanner[]>([]);
  editingBannerId = signal<number | null>(null);
  bannerForm = signal<{
    title: string;
    message: string;
    target_audience: BannerAudience;
    style_variant: BannerVariant;
    is_active: boolean;
  }>({
    title: '',
    message: '',
    target_audience: 'all',
    style_variant: 'gold',
    is_active: true
  });
  savingBanner = signal(false);

  ngOnInit(): void {
    this.loadAll();
  }

  setTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    this.statusMessage.set('');
    this.errorMessage.set('');
  }

  private loadAll(): void {
    this.loyaltyService.getSettings().subscribe({
      next: (s) => this.settings.set(s),
      error: () => this.errorMessage.set('Error al cargar configuración de lealtad.')
    });
    this.loyaltyService.getTiers().subscribe({
      next: (t) => this.tiers.set(t)
    });
    this.loyaltyService.getAdminRewards().subscribe({
      next: (r) => this.rewards.set(r)
    });
    this.loyaltyService.getAdminBanners().subscribe({
      next: (b) => this.banners.set(b)
    });
  }

  private showSuccess(msg: string): void {
    this.errorMessage.set('');
    this.statusMessage.set(msg);
  }

  private showError(err: any, fallback: string): void {
    this.statusMessage.set('');
    this.errorMessage.set(err?.error?.error || fallback);
  }

  // --- REGLAS ---
  saveSettings(): void {
    this.savingSettings.set(true);
    this.loyaltyService.updateSettings(this.settings()).subscribe({
      next: (res) => {
        this.savingSettings.set(false);
        this.settings.set(res.settings);
        this.showSuccess(res.message || 'Reglas guardadas correctamente.');
      },
      error: (err) => {
        this.savingSettings.set(false);
        this.showError(err, 'No se pudieron guardar las reglas.');
      }
    });
  }

  // --- NIVELES ---
  saveTier(tier: LoyaltyTier): void {
    this.savingTierId.set(tier.id_tier);
    this.loyaltyService
      .updateTier(tier.id_tier, {
        min_lifetime_points: Number(tier.min_lifetime_points),
        points_multiplier: Number(tier.points_multiplier),
        benefits_description: tier.benefits_description
      })
      .subscribe({
        next: (res) => {
          this.savingTierId.set(null);
          this.tiers.update((list) =>
            list.map((t) => (t.id_tier === res.tier.id_tier ? res.tier : t))
          );
          this.showSuccess(res.message);
        },
        error: (err) => {
          this.savingTierId.set(null);
          this.showError(err, 'No se pudo actualizar el nivel.');
        }
      });
  }

  // --- PREMIOS ---
  editReward(r: LoyaltyReward): void {
    this.editingRewardId.set(r.id_reward);
    this.rewardForm.set({
      name: r.name,
      description: r.description || '',
      points_cost: r.points_cost,
      is_active: Boolean(r.is_active)
    });
  }

  resetRewardForm(): void {
    this.editingRewardId.set(null);
    this.rewardForm.set({ name: '', description: '', points_cost: 50, is_active: true });
  }

  saveReward(): void {
    const form = this.rewardForm();
    this.savingReward.set(true);
    const id = this.editingRewardId();

    const obs = id
      ? this.loyaltyService.updateReward(id, form)
      : this.loyaltyService.createReward(form);

    obs.subscribe({
      next: () => {
        this.savingReward.set(false);
        this.resetRewardForm();
        this.loyaltyService.getAdminRewards().subscribe((r) => this.rewards.set(r));
        this.showSuccess(id ? 'Premio actualizado.' : 'Premio creado correctamente.');
      },
      error: (err) => {
        this.savingReward.set(false);
        this.showError(err, 'No se pudo guardar el premio.');
      }
    });
  }

  deleteReward(id: number): void {
    if (!confirm('¿Eliminar este premio de la tabla fija?')) return;
    this.loyaltyService.deleteReward(id).subscribe({
      next: () => {
        this.rewards.update((list) => list.filter((r) => r.id_reward !== id));
        this.showSuccess('Premio eliminado.');
      },
      error: (err) => this.showError(err, 'No se pudo eliminar el premio.')
    });
  }

  // --- BANNERS ---
  editBanner(b: PromotionalBanner): void {
    this.editingBannerId.set(b.id_banner);
    this.bannerForm.set({
      title: b.title,
      message: b.message,
      target_audience: b.target_audience,
      style_variant: b.style_variant,
      is_active: Boolean(b.is_active)
    });
  }

  resetBannerForm(): void {
    this.editingBannerId.set(null);
    this.bannerForm.set({
      title: '',
      message: '',
      target_audience: 'all',
      style_variant: 'gold',
      is_active: true
    });
  }

  saveBanner(): void {
    const form = this.bannerForm();
    this.savingBanner.set(true);
    const id = this.editingBannerId();

    const obs = id
      ? this.loyaltyService.updateBanner(id, form)
      : this.loyaltyService.createBanner(form);

    obs.subscribe({
      next: () => {
        this.savingBanner.set(false);
        this.resetBannerForm();
        this.loyaltyService.getAdminBanners().subscribe((b) => this.banners.set(b));
        this.showSuccess(id ? 'Banner actualizado.' : 'Banner creado correctamente.');
      },
      error: (err) => {
        this.savingBanner.set(false);
        this.showError(err, 'No se pudo guardar el banner.');
      }
    });
  }

  deleteBanner(id: number): void {
    if (!confirm('¿Eliminar este banner promocional?')) return;
    this.loyaltyService.deleteBanner(id).subscribe({
      next: () => {
        this.banners.update((list) => list.filter((b) => b.id_banner !== id));
        this.showSuccess('Banner eliminado.');
      },
      error: (err) => this.showError(err, 'No se pudo eliminar el banner.')
    });
  }
}
