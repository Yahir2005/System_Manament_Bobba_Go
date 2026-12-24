export interface UserRole {
  id_role: number;
  name: string;
}

export interface UserItem {
  id_user: number;
  id_role: number;
  role: string | UserRole;
  name: string;
  email: string;
  is_active: number | boolean;
  created_at?: string;
}

export interface CreateEmployeeDto {
  name: string;
  email: string;
  password: string;
  id_role?: number;
}
