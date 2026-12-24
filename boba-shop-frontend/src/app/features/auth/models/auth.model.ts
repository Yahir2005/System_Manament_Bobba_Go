export interface Role {
  id_role?: number;
  name?: 'administrator' | 'employee' | 'client' | string;
}

export interface ClientProfileSummary {
  id_profile: number;
  qr_code: string;
  available_points: number;
  lifetime_points: number;
  id_tier: number;
  tier_name: string;
  tier_slug: string;
  points_multiplier: number;
}

export interface User {
  id_user: number;
  id_role: number;
  name: string;
  email: string;
  phone?: string | null;
  birth_date?: string | null;
  email_verified?: boolean;
  is_active: boolean;
  created_at?: string;
  role?: Role;
  profile?: ClientProfileSummary | null;
}

export interface LoginCredentials {
  email: string;
  password?: string;
  password_hash?: string;
}

export interface ClientRegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  birth_date?: string;
}

export interface ClientRegisterResponse {
  message: string;
  email: string;
  email_sent?: boolean;
  email_simulated?: boolean;
}

export interface AuthResponse {
  message?: string;
  token: string;
  user: User;
}
