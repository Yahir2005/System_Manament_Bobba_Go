import { LoyaltyReward, ProductReward } from '../../loyalty/models/loyalty.model';

export interface RewardsCatalogResponse {
  fixed_rewards: LoyaltyReward[];
  product_rewards: ProductReward[];
}

export interface RequestOtpPayload {
  email: string;
  id_reward?: number;
  id_product?: number;
}

export interface RequestOtpResponse {
  message: string;
  email: string;
  expires_in_seconds: number;
  email_sent: boolean;
  email_simulated: boolean;
}

export interface ClaimRewardPayload {
  qr_code?: string;
  email?: string;
  otp_code?: string;
  id_reward?: number;
  id_product?: number;
}

export interface ClaimRewardResponse {
  success: boolean;
  message: string;
  id_redemption: number;
  reward_name: string;
  points_spent: number;
  available_points: number;
  lifetime_points: number;
  verification_method: 'qr' | 'email_otp';
  customer: {
    id_profile: number;
    name: string;
    email: string;
  };
  redeemed_at: string;
}
