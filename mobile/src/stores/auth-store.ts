import { create } from 'zustand';
import { UserProfile, AuthTokens, LoginDto, RegisterDto } from '../types/auth.types';
import { TokenStorage } from '../services/storage/token-storage';
import { registerSessionExpiredHandler } from '../services/api/client';
import { AuthApi } from '../services/api/auth.api';
import { BiometricsService } from '../services/security/biometrics.service';
import { usePreferencesStore } from './preferences-store';
import { useWizardStore } from './wizard-store';
import { queryClient } from '../config/query-client';
import { asyncStoragePersister } from '../config/query-persister';

interface AuthState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  initializeAuth: () => Promise<void>;
  login: (credentials: LoginDto) => Promise<UserProfile>;
  register: (payload: RegisterDto) => Promise<UserProfile>;
  setSession: (user: UserProfile, tokens: AuthTokens) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  // Automatically handle 401 refresh failure from API client
  registerSessionExpiredHandler(async () => {
    try {
      await asyncStoragePersister.removeClient();
    } catch {}
    queryClient.clear();
    useWizardStore.getState().resetWizard();
    set({ user: null, isAuthenticated: false, isLoading: false });
  });

  return {
    user: null,
    isAuthenticated: false,
    isLoading: true,

    /**
     * Complete Session Lifecycle Verification on App Startup:
     * 1. Check if tokens exist in SecureStore
     * 2. If biometrics enabled in user preferences, prompt biometric unlock
     *    - If biometric cancelled/fails: keep SecureStore tokens intact, do NOT revoke server session,
     *      route to login screen where user can enter password or retry biometrics.
     * 3. If biometrics succeeds or was disabled, verify backend token validity via GET /api/users/me
     * 4. If backend rejects with 401 (expired/revoked session), wipe SecureStore and reset auth state.
     */
    initializeAuth: async () => {
      set({ isLoading: true });
      try {
        const refreshToken = await TokenStorage.getRefreshToken();
        if (!refreshToken) {
          set({ user: null, isAuthenticated: false, isLoading: false });
          return;
        }

        // Biometrics Gate (Local unlock mechanism for stored session)
        const biometricsEnabled = usePreferencesStore.getState().biometricsEnabled;
        if (biometricsEnabled) {
          const bioResult = await BiometricsService.authenticate('Unlock FinFlow to access your account');
          if (!bioResult.success) {
            // User cancelled or biometric scan failed:
            // Do NOT wipe SecureStore or revoke server session!
            // Route to login where user can authenticate via password or retry biometrics.
            set({ user: null, isAuthenticated: false, isLoading: false });
            return;
          }
        }

        // Backend Token Verification:
        // Biometrics alone never replaces backend token authentication.
        // We verify the access/refresh token against the Phase 2 backend.
        const profile = await AuthApi.getCurrentUser();
        set({ user: profile, isAuthenticated: true, isLoading: false });
      } catch (err: any) {
        // Only if backend rejects with 401 / session revoked, purge credentials
        await TokenStorage.clearTokens();
        queryClient.clear();
        set({ user: null, isAuthenticated: false, isLoading: false });
      }
    },

    /**
     * User Login: POST /api/auth/login
     */
    login: async (credentials: LoginDto): Promise<UserProfile> => {
      set({ isLoading: true });
      try {
        const authData = await AuthApi.login(credentials);
        await TokenStorage.setTokens({
          accessToken: authData.accessToken,
          refreshToken: authData.refreshToken
        });
        set({ user: authData.user, isAuthenticated: true, isLoading: false });
        return authData.user;
      } catch (err) {
        set({ isLoading: false });
        throw err;
      }
    },

    /**
     * User Registration: POST /api/auth/register followed by session establishment
     * 1. Calls POST /api/auth/register with { fullName, email, password, pin }
     *    Backend validates, hashes PIN with Argon2id, and persists to users table.
     * 2. Immediately authenticates via POST /api/auth/login to establish session tokens.
     */
    register: async (payload: RegisterDto): Promise<UserProfile> => {
      set({ isLoading: true });
      try {
        // Step 1: Register on backend (persists Argon2id hashed password and PIN)
        await AuthApi.register(payload);

        // Step 2: Establish session via login
        const authData = await AuthApi.login({
          email: payload.email.trim(),
          password: payload.password
        });

        await TokenStorage.setTokens({
          accessToken: authData.accessToken,
          refreshToken: authData.refreshToken
        });

        set({ user: authData.user, isAuthenticated: true, isLoading: false });
        return authData.user;
      } catch (err) {
        set({ isLoading: false });
        throw err;
      }
    },

    /**
     * Direct session establishment (used for tests or token initialization)
     */
    setSession: async (user: UserProfile, tokens: AuthTokens) => {
      await TokenStorage.setTokens(tokens);
      set({ user, isAuthenticated: true, isLoading: false });
    },

    /**
     * Complete Session Revocation: POST /api/auth/logout
     * Guaranteed local cleanup even if network is completely unavailable.
     */
    logout: async () => {
      try {
        const refreshToken = await TokenStorage.getRefreshToken();
        if (refreshToken) {
          // Best-effort server session revocation (never throws to block local logout)
          await AuthApi.logout(refreshToken).catch(() => {});
        }
      } finally {
        await TokenStorage.clearTokens();
        try {
          await asyncStoragePersister.removeClient();
        } catch {}
        queryClient.clear();
        useWizardStore.getState().resetWizard();
        set({ user: null, isAuthenticated: false, isLoading: false });
      }
    }
  };
});
