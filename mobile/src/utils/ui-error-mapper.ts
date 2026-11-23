import { AppError } from '../types/api.types';
import { normalizeApiError } from './error-mapping';

export interface UserFacingError {
  title: string;
  message: string;
  code: string;
  statusCode: number;
  canRetry: boolean;
  actionRequired?: 'LOGIN' | 'KYC_UPGRADE' | 'DEPOSIT' | 'WAIT' | 'SUPPORT';
}

/**
 * Maps any error (AppError, AxiosError, Error, string, unknown) into a clean,
 * sanitized, user-friendly error object with zero technical stack traces or DB leakage.
 */
export function mapErrorToUserFacing(error: unknown): UserFacingError {
  const appError: AppError = normalizeApiError(error);
  const code = (appError.code || '').toUpperCase();
  const statusCode = appError.statusCode || 0;
  const rawMessage = (appError.message || '').trim();

  // 1. Request Timeout (check before generic network error)
  if (code === 'TIMEOUT' || code === 'ECONNABORTED' || rawMessage.toLowerCase().includes('timeout') || statusCode === 408) {
    return {
      title: 'Request Timed Out',
      message: 'The server took too long to respond. Please check your connection and try again.',
      code: 'TIMEOUT',
      statusCode: 408,
      canRetry: true
    };
  }

  // 2. Network & Offline errors
  if (appError.isNetworkError || code === 'NETWORK_ERROR' || code === 'NETWORK_OFFLINE' || statusCode === 0) {
    return {
      title: 'Connection Issue',
      message: 'Unable to reach FinFlow servers. Please check your internet connection.',
      code: 'NETWORK_OFFLINE',
      statusCode: 0,
      canRetry: true
    };
  }

  // 3. Financial Ledger / Balances
  if (code === 'INSUFFICIENT_FUNDS' || rawMessage.includes('INSUFFICIENT_FUNDS')) {
    return {
      title: 'Insufficient Balance',
      message: 'Your wallet balance is insufficient to complete this transaction and cover associated fees.',
      code: 'INSUFFICIENT_FUNDS',
      statusCode: statusCode || 422,
      canRetry: false,
      actionRequired: 'DEPOSIT'
    };
  }

  // 4. Exchange Quotes
  if (code === 'QUOTE_EXPIRED' || code === 'EXPIRED_QUOTE' || rawMessage.includes('QUOTE_EXPIRED') || statusCode === 410) {
    return {
      title: 'Quote Expired',
      message: 'This guaranteed FX rate has expired. Please refresh to lock in a new exchange rate.',
      code: 'QUOTE_EXPIRED',
      statusCode: 410,
      canRetry: true
    };
  }

  // 5. Idempotency Conflicts
  if (code === 'IDEMPOTENCY_CONFLICT' || (statusCode === 409 && rawMessage.toLowerCase().includes('payload'))) {
    return {
      title: 'Transaction Conflict',
      message: 'A transaction with different parameters was already submitted with this reference. Please start a fresh transaction.',
      code: 'IDEMPOTENCY_CONFLICT',
      statusCode: 409,
      canRetry: false
    };
  }

  if (code === 'OPERATION_IN_PROGRESS' || (statusCode === 409 && rawMessage.toLowerCase().includes('processing'))) {
    return {
      title: 'Transaction Processing',
      message: 'This financial operation is currently processing. Please wait a moment for completion.',
      code: 'OPERATION_IN_PROGRESS',
      statusCode: 409,
      canRetry: true,
      actionRequired: 'WAIT'
    };
  }

  // 6. KYC & Transaction Limits
  if (code === 'KYC_TIER_LIMIT_EXCEEDED' || code === 'KYC_LIMIT_EXCEEDED' || rawMessage.includes('KYC_LIMIT_EXCEEDED')) {
    return {
      title: 'Limit Exceeded',
      message: 'This transaction exceeds your current tier limit. Complete identity verification to unlock higher transaction limits.',
      code: 'KYC_TIER_LIMIT_EXCEEDED',
      statusCode: statusCode || 422,
      canRetry: false,
      actionRequired: 'KYC_UPGRADE'
    };
  }

  if (code === 'TRANSFER_LIMIT_EXCEEDED' || rawMessage.toLowerCase().includes('limit exceeded')) {
    return {
      title: 'Transfer Limit Exceeded',
      message: 'You have reached your daily or monthly transfer allowance. Please check your limit gauges in Profile.',
      code: 'TRANSFER_LIMIT_EXCEEDED',
      statusCode: statusCode || 422,
      canRetry: false,
      actionRequired: 'KYC_UPGRADE'
    };
  }

  // 7. Authentication & Sessions
  if (code === 'INVALID_CREDENTIALS' || (statusCode === 401 && rawMessage.toLowerCase().includes('credential'))) {
    return {
      title: 'Authentication Failed',
      message: 'Incorrect email or password. Please verify your credentials and try again.',
      code: 'INVALID_CREDENTIALS',
      statusCode: 401,
      canRetry: true
    };
  }

  if (code === 'REFRESH_TOKEN_REUSE' || code === 'SESSION_REVOKED') {
    return {
      title: 'Session Terminated',
      message: 'Your session was terminated for security reasons. Please log in again to continue.',
      code: 'SESSION_REVOKED',
      statusCode: 401,
      canRetry: false,
      actionRequired: 'LOGIN'
    };
  }

  if (code === 'TOKEN_EXPIRED' || statusCode === 401) {
    return {
      title: 'Session Expired',
      message: 'Your login session has expired. Please sign in again.',
      code: 'SESSION_EXPIRED',
      statusCode: 401,
      canRetry: false,
      actionRequired: 'LOGIN'
    };
  }

  // 8. Rate Limiting
  if (statusCode === 429 || code === 'RATE_LIMIT_EXCEEDED' || rawMessage.toLowerCase().includes('too many')) {
    return {
      title: 'Too Many Requests',
      message: 'You have made too many requests in a short period. Please wait 60 seconds before trying again.',
      code: 'RATE_LIMIT_EXCEEDED',
      statusCode: 429,
      canRetry: true,
      actionRequired: 'WAIT'
    };
  }

  // 9. Beneficiaries
  if (code === 'DUPLICATE_BENEFICIARY' || (statusCode === 409 && rawMessage.toLowerCase().includes('beneficiary'))) {
    return {
      title: 'Recipient Exists',
      message: 'A beneficiary with this account number or email already exists in your directory.',
      code: 'DUPLICATE_BENEFICIARY',
      statusCode: 409,
      canRetry: false
    };
  }

  if (code === 'BENEFICIARY_NOT_FOUND' || (statusCode === 404 && rawMessage.toLowerCase().includes('beneficiary'))) {
    return {
      title: 'Recipient Not Found',
      message: 'The selected recipient could not be found or has been removed.',
      code: 'BENEFICIARY_NOT_FOUND',
      statusCode: 404,
      canRetry: false
    };
  }

  // 10. Security PIN
  if (code === 'INVALID_PIN' || rawMessage.toLowerCase().includes('pin')) {
    return {
      title: 'Incorrect PIN',
      message: 'The 4-digit security PIN entered was incorrect. Please try again.',
      code: 'INVALID_PIN',
      statusCode: statusCode || 400,
      canRetry: true
    };
  }

  // 11. Financial Recovery & Mutation Lock
  if (code === 'FINANCIAL_LOCK_ERROR' || code === 'FINANCIAL_MUTATION_LOCKED') {
    return {
      title: 'Transaction Pending',
      message: 'A previous transaction is currently awaiting network confirmation. Please review the recovery banner.',
      code: 'FINANCIAL_MUTATION_LOCKED',
      statusCode: 423,
      canRetry: false,
      actionRequired: 'WAIT'
    };
  }

  if (code === 'FINANCIAL_QUARANTINE_ERROR') {
    return {
      title: 'Transaction Under Review',
      message: 'This transaction encountered an ambiguous status and has been quarantined for safety. Please contact support.',
      code: 'FINANCIAL_QUARANTINE_ERROR',
      statusCode: 423,
      canRetry: false,
      actionRequired: 'SUPPORT'
    };
  }

  // 12. Input & Ledger Validation
  if (code === 'LEDGER_VALIDATION_FAILED' || code === 'VALIDATION_ERROR' || statusCode === 400) {
    const isCleanMessage = rawMessage && !containsTechnicalLeaks(rawMessage);
    return {
      title: 'Invalid Request',
      message: isCleanMessage ? rawMessage : 'The transaction parameters provided are invalid. Please check your entries.',
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      canRetry: true
    };
  }

  // 13. General Server & Fallback
  if (statusCode >= 500) {
    return {
      title: 'Server Error',
      message: 'The FinFlow service is experiencing temporary difficulties. Your funds are safe. Please try again shortly.',
      code: 'INTERNAL_ERROR',
      statusCode: statusCode,
      canRetry: true
    };
  }

  // Default Fallback
  const sanitized = containsTechnicalLeaks(rawMessage)
    ? 'An unexpected error occurred. Please try again.'
    : (rawMessage || 'An unexpected error occurred. Please try again.');

  return {
    title: 'Notice',
    message: sanitized,
    code: code || `HTTP_${statusCode}`,
    statusCode: statusCode,
    canRetry: true
  };
}

/**
 * Returns only the user-friendly string message for display in UI toasts and banners.
 */
export function getUserFriendlyErrorMessage(error: unknown): string {
  return mapErrorToUserFacing(error).message;
}

/**
 * Detects whether an error message contains internal technical details,
 * database leaks, stack traces, or framework names that should never be shown to users.
 */
function containsTechnicalLeaks(text: string): boolean {
  const leaks = [
    'prisma',
    'postgresql',
    'postgres',
    'sqlite',
    'sqlstate',
    'stack trace',
    'at object.',
    'at async',
    'node_modules',
    'econnrefused',
    'enotfound',
    'syntaxerror',
    'typeerror',
    'assertionerror',
    'unhandledrejection',
    'nullpointer'
  ];
  const lower = text.toLowerCase();
  return leaks.some((leak) => lower.includes(leak));
}
