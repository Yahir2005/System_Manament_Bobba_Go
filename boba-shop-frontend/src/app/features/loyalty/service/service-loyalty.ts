import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CustomerLookupResponse,
  EarnPointsPayload,
  EarnPointsResponse,
  LoyaltyReward,
  LoyaltySettings,
  LoyaltyTier,
  MyCardResponse,
  PromotionalBanner,
  PublicLoyaltyInfo
} from '../models/loyalty.model';

@Injectable({
  providedIn: 'root'
})
export class LoyaltyService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  getPublicInfo(): Observable<PublicLoyaltyInfo> {
    return this.http.get<PublicLoyaltyInfo>(`${this.apiUrl}/loyalty/public-info`);
  }

  getMyCard(): Observable<MyCardResponse> {
    return this.http.get<MyCardResponse>(`${this.apiUrl}/loyalty/my-card`);
  }

  lookupCustomer(payload: { qr_code?: string; email?: string }): Observable<CustomerLookupResponse> {
    return this.http.post<CustomerLookupResponse>(`${this.apiUrl}/loyalty/lookup`, payload);
  }

  earnPoints(payload: EarnPointsPayload): Observable<EarnPointsResponse> {
    return this.http.post<EarnPointsResponse>(`${this.apiUrl}/loyalty/earn`, payload);
  }

  // Banners públicos activos
  getActiveBanners(): Observable<PromotionalBanner[]> {
    return this.http.get<PromotionalBanner[]>(`${this.apiUrl}/banners/active`);
  }

  // Administración de Lealtad
  getSettings(): Observable<LoyaltySettings> {
    return this.http.get<LoyaltySettings>(`${this.apiUrl}/admin/loyalty/settings`);
  }

  updateSettings(settings: LoyaltySettings): Observable<{ message: string; settings: LoyaltySettings }> {
    return this.http.put<{ message: string; settings: LoyaltySettings }>(
      `${this.apiUrl}/admin/loyalty/settings`,
      settings
    );
  }

  getTiers(): Observable<LoyaltyTier[]> {
    return this.http.get<LoyaltyTier[]>(`${this.apiUrl}/admin/loyalty/tiers`);
  }

  updateTier(
    id: number,
    payload: { min_lifetime_points: number; points_multiplier: number; benefits_description: string }
  ): Observable<{ message: string; tier: LoyaltyTier }> {
    return this.http.put<{ message: string; tier: LoyaltyTier }>(
      `${this.apiUrl}/admin/loyalty/tiers/${id}`,
      payload
    );
  }

  getAdminRewards(): Observable<LoyaltyReward[]> {
    return this.http.get<LoyaltyReward[]>(`${this.apiUrl}/admin/loyalty/rewards`);
  }

  createReward(payload: Partial<LoyaltyReward>): Observable<LoyaltyReward> {
    return this.http.post<LoyaltyReward>(`${this.apiUrl}/admin/loyalty/rewards`, payload);
  }

  updateReward(id: number, payload: Partial<LoyaltyReward>): Observable<LoyaltyReward> {
    return this.http.put<LoyaltyReward>(`${this.apiUrl}/admin/loyalty/rewards/${id}`, payload);
  }

  deleteReward(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/admin/loyalty/rewards/${id}`);
  }

  // Administración de Banners
  getAdminBanners(): Observable<PromotionalBanner[]> {
    return this.http.get<PromotionalBanner[]>(`${this.apiUrl}/admin/banners`);
  }

  createBanner(payload: Partial<PromotionalBanner>): Observable<PromotionalBanner> {
    return this.http.post<PromotionalBanner>(`${this.apiUrl}/admin/banners`, payload);
  }

  updateBanner(id: number, payload: Partial<PromotionalBanner>): Observable<PromotionalBanner> {
    return this.http.put<PromotionalBanner>(`${this.apiUrl}/admin/banners/${id}`, payload);
  }

  deleteBanner(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/admin/banners/${id}`);
  }
}

export { LoyaltyService as ServiceLoyalty };
