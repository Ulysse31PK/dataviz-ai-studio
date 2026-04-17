export type Role = string;

export interface User {
  id: string;
  email: string;
  name: string;
  roles: Role[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export type LoginResponse =
  | { accessToken: string; refreshToken: string; requiresTwoFactor?: false }
  | { requiresTwoFactor: true; twoFactorToken: string };

export interface MeResponse {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  roles: string[];
  twoFactorEnabled: boolean;
}

export interface RoleRecord {
  id: string;
  name: string;
  label: string;
  description: string | null;
  isSystem: boolean;
  abilities: AbilityRecord[];
}

export interface AbilityRecord {
  id: string;
  name: string;
  action: string;
  subject: string;
  description: string | null;
}
