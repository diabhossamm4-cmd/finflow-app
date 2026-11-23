import { apiClient } from './client';
import {
  LoginDto,
  RegisterDto,
  AuthResponse,
  RegisterResponse,
  RefreshResponse,
  LogoutResponse,
  UserProfile
} from '../../types/auth.types';

/**
 * Authentication API Service
 * Interacts directly with FinFlow Phase 2 NestJS backend authentication routes.
 */
export const AuthApi = {
  /**
   * Authenticate user with email & password.
   * POST /api/auth/login
   * Returns: { user, accessToken, refreshToken }
   */
  async login(credentials: LoginDto): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>('/api/auth/login', {
      email: credentials.email.trim(),
      password: credentials.password
    });
    return response.data;
  },

  /**
   * Register new user with full name, email, password, and security PIN.
   * POST /api/auth/register
   * Returns: { user: UserProfile } (Backend returns created user entity)
   */
  async register(payload: RegisterDto): Promise<RegisterResponse> {
    const response = await apiClient.post<RegisterResponse>('/api/auth/register', {
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      password: payload.password,
      pin: payload.pin
    });
    return response.data;
  },

  /**
   * Refresh expired access token using rotating refresh token.
   * POST /api/auth/refresh
   * Returns: { accessToken, refreshToken }
   */
  async refresh(refreshToken: string): Promise<RefreshResponse> {
    const response = await apiClient.post<RefreshResponse>('/api/auth/refresh', {
      refreshToken
    });
    return response.data;
  },

  /**
   * Revoke active session on server.
   * POST /api/auth/logout
   */
  async logout(refreshToken?: string): Promise<LogoutResponse> {
    const response = await apiClient.post<LogoutResponse>('/api/auth/logout', {
      refreshToken: refreshToken || ''
    });
    return response.data;
  },

  /**
   * Get current authenticated user's profile.
   * GET /api/users/me
   */
  async getCurrentUser(): Promise<UserProfile> {
    const response = await apiClient.get<UserProfile>('/api/users/me');
    return response.data;
  }
};
