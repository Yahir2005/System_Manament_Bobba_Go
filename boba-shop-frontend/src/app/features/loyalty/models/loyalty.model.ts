export type RoundingMode = 'floor' | 'round' | 'ceil';
export type BannerAudience = 'all' | 'guests' | 'registered';
export type BannerVariant = 'primary' | 'gold' | 'info' | 'dark';

export interface LoyaltySettings {
  id_setting?: number;
  currency_per_point: number;
  rounding_mode: RoundingMode;
  points_expiration_months: number;
  point_money_value: number;
  updated_at?: string;
}

export interface LoyaltyTier {
  id_tier: number;
  name: string;
  slug: 'madera' | 'bambu' | 'plata' | 'dorado' | string;
  min_lifetime_points: number;
  points_multiplier: number;
  benefits_description: string;
  display_order: number;
  updated_at?: string;
}

export interface LoyaltyReward {
  id_reward: number;
  name: string;
  description: string | null;
  points_cost: number;
  id_product: number | null;
  product_name?: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface ProductReward {
  id_product: number;
  name: string;
  description?: string | null;
  price: number;
  points_cost: number;
  image_url: string | null;
  category_name: string;
}

export interface PointTransaction {
  id_transaction: number;
  type: 'earn' | 'redeem' | 'expire' | 'adjust';
  points_delta: number;
  description: string | null;
  created_at: string;
}

export interface PublicLoyaltyInfo {
  settings: LoyaltySettings;
  tiers: LoyaltyTier[];
  rewards: LoyaltyReward[];
}

export interface MyCardResponse {
  profile: {
    id_profile: number;
    id_user: number;
    name: string;
    email: string;
    qr_code: string;
    available_points: number;
    lifetime_points: number;
    id_tier: number;
    tier_name: string;
    tier_slug: string;
    points_multiplier: number;
    tier_benefits: string;
    next_tier: LoyaltyTier | null;
    points_to_next_tier: number;
    progress_percent: number;
  };
  expiring_soon: {
    points: number;
    next_expiration: string | null;
  };
  settings: LoyaltySettings | null;
  tiers: LoyaltyTier[];
  fixed_rewards: LoyaltyReward[];
  product_rewards: ProductReward[];
  transactions: PointTransaction[];
}

export interface CustomerLookupResponse {
  id_profile: number;
  id_user: number;
  name: string;
  email: string;
  phone: string | null;
  qr_code: string;
  email_verified: boolean;
  is_active: boolean;
  available_points: number;
  lifetime_points: number;
  tier: {
    id_tier: number;
    name: string;
    slug: string;
    points_multiplier: number;
  };
}

export interface EarnPointsPayload {
  qr_code?: string;
  email?: string;
  purchase_amount: number;
  ticket_reference?: string;
}

export interface EarnPointsResponse {
  success: boolean;
  message: string;
  points_earned: number;
  multiplier_applied: number;
  available_points: number;
  lifetime_points: number;
  tier_upgraded: boolean;
  tier: {
    id_tier: number;
    name: string;
    slug: string;
    points_multiplier: number;
  };
  customer: {
    id_profile: number;
    name: string;
    email: string;
  };
}

export interface PromotionalBanner {
  id_banner: number;
  title: string;
  message: string;
  target_audience: BannerAudience;
  style_variant: BannerVariant;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_by?: number;
  created_at?: string;
}
