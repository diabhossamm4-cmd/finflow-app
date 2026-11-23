import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapErrorToUserFacing,
  getUserFriendlyErrorMessage
} from '../src/utils/ui-error-mapper.js';
import {
  FinancialLockError,
  FinancialQuarantineError,
  NetworkOfflineError
} from '../src/utils/financial-errors.js';

test('UI Error Mapper 1: Network & Offline errors map cleanly', () => {
  const offlineErr = new NetworkOfflineError();
  const mapped = mapErrorToUserFacing(offlineErr);

  assert.equal(mapped.code, 'NETWORK_OFFLINE');
  assert.equal(mapped.title, 'Connection Issue');
  assert.equal(mapped.canRetry, true);
  assert.equal(mapped.message.includes('internet connection'), true);

  const rawAxiosNetworkErr = {
    isAxiosError: true,
    response: undefined,
    message: 'Network Error'
  };
  const mappedAxios = mapErrorToUserFacing(rawAxiosNetworkErr);
  assert.equal(mappedAxios.code, 'NETWORK_OFFLINE');
  assert.equal(mappedAxios.title, 'Connection Issue');
  assert.equal(mappedAxios.canRetry, true);
});

test('UI Error Mapper 2: Timeout errors map with retryable status', () => {
  const timeoutErr = {
    isAxiosError: true,
    code: 'ECONNABORTED',
    message: 'timeout of 15000ms exceeded'
  };
  const mapped = mapErrorToUserFacing(timeoutErr);
  assert.equal(mapped.code, 'TIMEOUT');
  assert.equal(mapped.title, 'Request Timed Out');
  assert.equal(mapped.canRetry, true);
});

test('UI Error Mapper 3: INSUFFICIENT_FUNDS requires DEPOSIT action and cannot retry immediately', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 422,
      data: {
        code: 'INSUFFICIENT_FUNDS',
        message: 'Account USD cannot go negative'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'INSUFFICIENT_FUNDS');
  assert.equal(mapped.title, 'Insufficient Balance');
  assert.equal(mapped.canRetry, false);
  assert.equal(mapped.actionRequired, 'DEPOSIT');
  assert.equal(mapped.message.includes('insufficient to complete this transaction'), true);
});

test('UI Error Mapper 4: QUOTE_EXPIRED maps with refresh recommendation', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 410,
      data: {
        code: 'QUOTE_EXPIRED',
        message: 'Exchange quote has expired'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'QUOTE_EXPIRED');
  assert.equal(mapped.title, 'Quote Expired');
  assert.equal(mapped.canRetry, true);
  assert.equal(mapped.message.includes('rate has expired'), true);
});

test('UI Error Mapper 5: IDEMPOTENCY_CONFLICT maps to non-retryable transaction conflict', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 409,
      data: {
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'CONFLICT: Idempotency key was used with different payload'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal(mapped.title, 'Transaction Conflict');
  assert.equal(mapped.canRetry, false);
  assert.equal(mapped.message.includes('different parameters'), true);
});

test('UI Error Mapper 6: OPERATION_IN_PROGRESS maps with WAIT action', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 409,
      data: {
        code: 'OPERATION_IN_PROGRESS',
        message: 'Financial operation is currently processing'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'OPERATION_IN_PROGRESS');
  assert.equal(mapped.title, 'Transaction Processing');
  assert.equal(mapped.canRetry, true);
  assert.equal(mapped.actionRequired, 'WAIT');
});

test('UI Error Mapper 7: KYC_TIER_LIMIT_EXCEEDED requires KYC_UPGRADE action', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 422,
      data: {
        code: 'KYC_TIER_LIMIT_EXCEEDED',
        message: 'Daily transfer limit of 1000 USD exceeded'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'KYC_TIER_LIMIT_EXCEEDED');
  assert.equal(mapped.title, 'Limit Exceeded');
  assert.equal(mapped.canRetry, false);
  assert.equal(mapped.actionRequired, 'KYC_UPGRADE');
  assert.equal(mapped.message.includes('identity verification'), true);
});

test('UI Error Mapper 8: Authentication errors (401) distinguish credentials vs expired session', () => {
  const credsErr = {
    isAxiosError: true,
    response: {
      status: 401,
      data: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials provided'
      }
    }
  };
  const mappedCreds = mapErrorToUserFacing(credsErr);
  assert.equal(mappedCreds.code, 'INVALID_CREDENTIALS');
  assert.equal(mappedCreds.title, 'Authentication Failed');
  assert.equal(mappedCreds.canRetry, true);

  const sessionErr = {
    isAxiosError: true,
    response: {
      status: 401,
      data: {
        code: 'TOKEN_EXPIRED',
        message: 'Access token expired'
      }
    }
  };
  const mappedSession = mapErrorToUserFacing(sessionErr);
  assert.equal(mappedSession.code, 'SESSION_EXPIRED');
  assert.equal(mappedSession.title, 'Session Expired');
  assert.equal(mappedSession.canRetry, false);
  assert.equal(mappedSession.actionRequired, 'LOGIN');
});

test('UI Error Mapper 9: REFRESH_TOKEN_REUSE maps to security revocation notice', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 401,
      data: {
        code: 'REFRESH_TOKEN_REUSE',
        message: 'Session revoked due to token reuse'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'SESSION_REVOKED');
  assert.equal(mapped.title, 'Session Terminated');
  assert.equal(mapped.canRetry, false);
  assert.equal(mapped.actionRequired, 'LOGIN');
});

test('UI Error Mapper 10: RATE_LIMIT_EXCEEDED (429) prompts 60 second wait', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 429,
      data: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(mapped.title, 'Too Many Requests');
  assert.equal(mapped.canRetry, true);
  assert.equal(mapped.actionRequired, 'WAIT');
  assert.equal(mapped.message.includes('60 seconds'), true);
});

test('UI Error Mapper 11: Beneficiary duplication and not-found errors', () => {
  const dupErr = {
    isAxiosError: true,
    response: {
      status: 409,
      data: {
        code: 'DUPLICATE_BENEFICIARY',
        message: 'Beneficiary with this account already exists'
      }
    }
  };
  const mappedDup = mapErrorToUserFacing(dupErr);
  assert.equal(mappedDup.code, 'DUPLICATE_BENEFICIARY');
  assert.equal(mappedDup.title, 'Recipient Exists');
  assert.equal(mappedDup.canRetry, false);

  const notFoundErr = {
    isAxiosError: true,
    response: {
      status: 404,
      data: {
        code: 'BENEFICIARY_NOT_FOUND',
        message: 'Beneficiary not found'
      }
    }
  };
  const mappedNotFound = mapErrorToUserFacing(notFoundErr);
  assert.equal(mappedNotFound.code, 'BENEFICIARY_NOT_FOUND');
  assert.equal(mappedNotFound.title, 'Recipient Not Found');
  assert.equal(mappedNotFound.canRetry, false);
});

test('UI Error Mapper 12: INVALID_PIN prompts user to re-enter PIN', () => {
  const err = {
    isAxiosError: true,
    response: {
      status: 400,
      data: {
        code: 'INVALID_PIN',
        message: 'Security PIN verification failed'
      }
    }
  };
  const mapped = mapErrorToUserFacing(err);
  assert.equal(mapped.code, 'INVALID_PIN');
  assert.equal(mapped.title, 'Incorrect PIN');
  assert.equal(mapped.canRetry, true);
});

test('UI Error Mapper 13: Financial Lock & Quarantine errors map accurately', () => {
  const lockErr = new FinancialLockError('Financial mutation lock is held');
  const mappedLock = mapErrorToUserFacing(lockErr);
  assert.equal(mappedLock.code, 'FINANCIAL_MUTATION_LOCKED');
  assert.equal(mappedLock.title, 'Transaction Pending');
  assert.equal(mappedLock.canRetry, false);
  assert.equal(mappedLock.actionRequired, 'WAIT');

  const quarantineErr = new FinancialQuarantineError('Quarantine conflict');
  const mappedQuarantine = mapErrorToUserFacing(quarantineErr);
  assert.equal(mappedQuarantine.code, 'FINANCIAL_QUARANTINE_ERROR');
  assert.equal(mappedQuarantine.title, 'Transaction Under Review');
  assert.equal(mappedQuarantine.canRetry, false);
  assert.equal(mappedQuarantine.actionRequired, 'SUPPORT');
});

test('UI Error Mapper 14: Strict Sanitization - DB leaks, SQL errors, and stack traces are suppressed', () => {
  const dirtySqlError = new Error(
    'QueryFailedError: PrismaClientKnownRequestError: Unique constraint failed on the fields: (`idempotency_key`) at Object.execute (/node_modules/postgres/client.js:123)'
  );
  const mapped = mapErrorToUserFacing(dirtySqlError);
  assert.equal(mapped.title, 'Server Error');
  assert.equal(mapped.message.includes('Prisma'), false);
  assert.equal(mapped.message.includes('postgres'), false);
  assert.equal(mapped.message.includes('node_modules'), false);
  assert.equal(mapped.message.includes('funds are safe'), true);

  const dirty500 = {
    isAxiosError: true,
    response: {
      status: 500,
      data: {
        message: 'PostgreSQL connection terminated unexpectedly at /app/dist/db.js:45'
      }
    }
  };
  const mapped500 = mapErrorToUserFacing(dirty500);
  assert.equal(mapped500.title, 'Server Error');
  assert.equal(mapped500.message.includes('PostgreSQL'), false);
  assert.equal(mapped500.message.includes('funds are safe'), true);
});

test('UI Error Mapper 15: getUserFriendlyErrorMessage convenience helper', () => {
  const simpleMsg = getUserFriendlyErrorMessage({
    code: 'INSUFFICIENT_FUNDS'
  });
  assert.equal(
    simpleMsg,
    'Your wallet balance is insufficient to complete this transaction and cover associated fees.'
  );
});
