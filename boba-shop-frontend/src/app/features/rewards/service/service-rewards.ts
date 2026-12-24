import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ClaimRewardPayload,
  ClaimRewardResponse,
  RequestOtpPayload,
  RequestOtpResponse,
  RewardsCatalogResponse
} from '../models/rewards.model';

@Injectable({
  providedIn: 'root'
})
export class RewardsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/rewards`;

  getCatalog(): Observable<RewardsCatalogResponse> {
    return this.http.get<RewardsCatalogResponse>(`${this.apiUrl}/catalog`);
  }

  requestOtp(payload: RequestOtpPayload): Observable<RequestOtpResponse> {
    return this.http.post<RequestOtpResponse>(`${this.apiUrl}/request-otp`, payload);
  }

  claimReward(payload: ClaimRewardPayload): Observable<ClaimRewardResponse> {
    return this.http.post<ClaimRewardResponse>(`${this.apiUrl}/claim`, payload);
  }
}

export { RewardsService as ServiceRewards };
