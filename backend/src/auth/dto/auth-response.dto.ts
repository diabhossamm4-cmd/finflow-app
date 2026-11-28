/**
 * Authentication Response DTOs
 */

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  kycStatus: string;
  emailVerified?: boolean;
  email_verified?: boolean;
  createdAt: Date | string;
  updatedAt?: Date | string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number; // in seconds (e.g. 900 for 15 minutes)
  user: SafeUser;
}

export interface RefreshResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}
