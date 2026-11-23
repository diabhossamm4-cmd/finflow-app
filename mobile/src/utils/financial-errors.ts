/**
 * FinFlow Phase 2 - Milestone 7: Financial Domain Errors
 */

export class FinancialLockError extends Error {
  readonly code: string = 'FINANCIAL_LOCK_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'FinancialLockError';
    Object.setPrototypeOf(this, FinancialLockError.prototype);
  }
}

export class FinancialRecoveryError extends Error {
  readonly code: string;

  constructor(message: string, code: string = 'FINANCIAL_RECOVERY_ERROR') {
    super(message);
    this.name = 'FinancialRecoveryError';
    this.code = code;
    Object.setPrototypeOf(this, FinancialRecoveryError.prototype);
  }
}

export class FinancialQuarantineError extends Error {
  readonly code: string = 'FINANCIAL_QUARANTINE_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'FinancialQuarantineError';
    Object.setPrototypeOf(this, FinancialQuarantineError.prototype);
  }
}

export class NetworkOfflineError extends FinancialRecoveryError {
  constructor(
    message: string = 'NETWORK_OFFLINE: Device is currently offline. Financial mutation aborted before dispatch.'
  ) {
    super(message, 'NETWORK_OFFLINE');
    this.name = 'NetworkOfflineError';
    Object.setPrototypeOf(this, NetworkOfflineError.prototype);
  }
}
