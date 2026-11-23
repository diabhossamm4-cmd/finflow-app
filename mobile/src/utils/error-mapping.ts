import { AxiosError } from 'axios';
import { AppError } from '../types/api.types';

/**
 * Normalizes any backend or network exception into a typed AppError
 */
export function normalizeApiError(error: unknown): AppError {
  if (isAxiosError(error)) {
    // 1. Timeout error
    if (error.code === 'ECONNABORTED' || (error.message && error.message.toLowerCase().includes('timeout'))) {
      return {
        statusCode: 408,
        code: 'TIMEOUT',
        message: 'Request timed out. Please check your connection and try again.',
        isNetworkError: true
      };
    }

    // 2. Network / Connection drop
    if (!error.response) {
      return {
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: 'No response received from FinFlow server. Please check your internet connection.',
        isNetworkError: true
      };
    }

    const { status, data } = error.response;
    const body = data as Record<string, unknown> | undefined;

    const message = (body?.message as string) || error.message || 'An unexpected error occurred';
    const code = (body?.code as string) || (body?.errorCode as string) || (body?.error as string) || `HTTP_${status}`;
    const details = (body?.details as Record<string, unknown>) || undefined;

    return {
      statusCode: status,
      code,
      message,
      details,
      isNetworkError: false
    };
  }

  if (error instanceof Error) {
    const customCode = (error as any).code || (error as any).errorCode;
    if (customCode === 'NETWORK_OFFLINE') {
      return {
        statusCode: 0,
        code: 'NETWORK_OFFLINE',
        message: error.message,
        isNetworkError: true
      };
    }
    if (customCode) {
      return {
        statusCode: (error as any).statusCode || (customCode.includes('LOCK') || customCode.includes('QUARANTINE') ? 423 : 400),
        code: customCode,
        message: error.message,
        isNetworkError: false
      };
    }
    return {
      statusCode: 500,
      code: 'CLIENT_ERROR',
      message: error.message,
      isNetworkError: false
    };
  }

  if (typeof error === 'object' && error !== null) {
    const obj = error as Record<string, unknown>;
    if (obj.code || obj.errorCode || obj.message) {
      return {
        statusCode: typeof obj.statusCode === 'number' ? obj.statusCode : 400,
        code: String(obj.code || obj.errorCode || 'UNKNOWN_ERROR'),
        message: String(obj.message || 'An error occurred'),
        isNetworkError: Boolean(obj.isNetworkError)
      };
    }
  }

  return {
    statusCode: 500,
    code: 'UNKNOWN_ERROR',
    message: String(error) || 'An unknown error occurred',
    isNetworkError: false
  };
}

function isAxiosError(error: unknown): error is AxiosError {
  return typeof error === 'object' && error !== null && 'isAxiosError' in error;
}

// Re-export user-facing UI error mapping helpers
export {
  mapErrorToUserFacing,
  getUserFriendlyErrorMessage,
  type UserFacingError
} from './ui-error-mapper';

