/**
 * Authentication domain types for FinFlow Mobile
 */
export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  pinSet?: boolean;
  kycStatus?: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  emailVerified?: boolean;
  email_verified?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

/**
 * Backend POST /api/auth/register response contract:
 * Returns the created user entity without tokens.
 */
export interface RegisterResponse {
  user: UserProfile;
}

export interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

export interface LogoutResponse {
  message: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  fullName: string;
  email: string;
  password: string;
  pin: string;
}

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
  cancelled?: boolean;
}
