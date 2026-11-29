export type UserRole = "admin" | "guru_piket";

export interface UserProfile {
  id: string;
  nama: string;
  email: string;
  no_hp: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile;
}
