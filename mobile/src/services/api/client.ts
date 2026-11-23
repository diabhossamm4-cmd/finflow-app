import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ENV } from '../../config/env';
import { TokenStorage } from '../storage/token-storage';
import { normalizeApiError } from '../../utils/error-mapping';
import { AppError } from '../../types/api.types';

export const apiClient = axios.create({
  baseURL: ENV.API_URL,
  timeout: ENV.TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }
});

// Callback for logout notification (injected by AuthStore to prevent circular dependencies)
let onSessionExpiredCallback: (() => void) | null = null;

export function registerSessionExpiredHandler(callback: () => void): void {
  onSessionExpiredCallback = callback;
}

// 1. Request Interceptor: Attach Access Token
apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await TokenStorage.getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Mutex & Queue state for concurrent token refreshes
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// 2. Response Interceptor: Mutex Refresh & Error Normalization
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Handle 401 Unauthorized with Mutex-serialized Refresh Token Rotation
    if (error.response?.status === 401 && !originalRequest._retry) {
      const isAuthEndpoint =
        originalRequest.url?.includes('/api/auth/refresh') ||
        originalRequest.url?.includes('/api/auth/login') ||
        originalRequest.url?.includes('/api/auth/register');

      if (isAuthEndpoint) {
        return Promise.reject(normalizeApiError(error));
      }

      // If already refreshing, join the queue and wait for the new token
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            return apiClient(originalRequest);
          })
          .catch((queuedErr) => Promise.reject(normalizeApiError(queuedErr)));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const storedRefreshToken = await TokenStorage.getRefreshToken();
        if (!storedRefreshToken) {
          throw new Error('NO_REFRESH_TOKEN: Session has expired');
        }

        // Dedicated refresh request (does not use interceptor)
        const refreshResponse = await axios.post(`${ENV.API_URL}/api/auth/refresh`, {
          refreshToken: storedRefreshToken
        }, {
          headers: { 'Content-Type': 'application/json' },
          timeout: ENV.TIMEOUT_MS
        });

        const { accessToken, refreshToken: newRotatedToken } = refreshResponse.data;

        await TokenStorage.setAccessToken(accessToken);
        await TokenStorage.setRefreshToken(newRotatedToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        }

        processQueue(null, accessToken);
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr as Error, null);
        await TokenStorage.clearTokens();
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
        return Promise.reject(normalizeApiError(refreshErr));
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
