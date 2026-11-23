/**
 * Client-side validation matching FinFlow Phase 2 backend rules exactly.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,128}$/;
const PIN_REGEX = /^[0-9]{4}$/;

export function validateEmail(email: string): { valid: boolean; error?: string } {
  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return { valid: false, error: 'Please enter a valid email address' };
  }
  return { valid: true };
}

export function validateFullName(name: string): { valid: boolean; error?: string } {
  if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    return { valid: false, error: 'Full name must be between 2 and 100 characters' };
  }
  return { valid: true };
}

export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (!password || typeof password !== 'string') {
    return { valid: false, error: 'Password is required' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long' };
  }
  if (!PASSWORD_REGEX.test(password)) {
    return {
      valid: false,
      error: 'Password must include uppercase, lowercase, a number, and a symbol'
    };
  }
  return { valid: true };
}

export function validatePin(pin: string): { valid: boolean; error?: string } {
  if (!pin || typeof pin !== 'string' || !PIN_REGEX.test(pin)) {
    return { valid: false, error: 'Security PIN must be exactly 4 digits' };
  }
  return { valid: true };
}

export function validateLoginForm(data: { email?: string; password?: string }): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const emailRes = validateEmail(data.email || '');
  if (!emailRes.valid && emailRes.error) {
    errors.email = emailRes.error;
  }

  if (!data.password || data.password.length === 0) {
    errors.password = 'Password is required';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

export function validateRegisterForm(data: {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  pin?: string;
  confirmPin?: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  const nameRes = validateFullName(data.fullName || '');
  if (!nameRes.valid && nameRes.error) {
    errors.fullName = nameRes.error;
  }

  const emailRes = validateEmail(data.email || '');
  if (!emailRes.valid && emailRes.error) {
    errors.email = emailRes.error;
  }

  const passRes = validatePassword(data.password || '');
  if (!passRes.valid && passRes.error) {
    errors.password = passRes.error;
  }

  if (data.password !== data.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  if (data.pin !== undefined) {
    const pinRes = validatePin(data.pin || '');
    if (!pinRes.valid && pinRes.error) {
      errors.pin = pinRes.error;
    }

    if (data.confirmPin !== undefined && data.pin !== data.confirmPin) {
      errors.confirmPin = 'PIN codes do not match';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP'];

/**
 * Validates deposit amount input with strict zero floating-point arithmetic.
 * Ensures the amount is parsed into positive integer minor units (BigInt).
 */
export function validateDepositInput(
  amountStr: string,
  currency: string
): {
  valid: boolean;
  amountCents?: bigint;
  error?: string;
} {
  const curr = (currency || '').trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(curr)) {
    return {
      valid: false,
      error: `Invalid currency '${currency}'. Supported: USD, EUR, GBP, EGP`
    };
  }

  if (!amountStr || typeof amountStr !== 'string' || amountStr.trim().length === 0) {
    return {
      valid: false,
      error: 'Deposit amount is required'
    };
  }

  try {
    const { parseMinorUnits } = require('./money');
    const amountBig = parseMinorUnits(amountStr);

    if (amountBig <= 0n) {
      return {
        valid: false,
        error: 'Deposit amount must be strictly greater than 0'
      };
    }

    return {
      valid: true,
      amountCents: amountBig
    };
  } catch (err: any) {
    return {
      valid: false,
      error: 'Please enter a valid currency amount (e.g. 100.50)'
    };
  }
}

/**
 * Validates currency exchange inputs:
 * 1. Checks source and target currencies are valid supported currencies.
 * 2. Ensures source and target currencies differ.
 * 3. Parses amount using parseMinorUnits (zero floating point arithmetic).
 * 4. Ensures amount is strictly greater than zero.
 */
export function validateExchangeInput(
  amountStr: string,
  fromCurrency: string,
  toCurrency: string
): {
  valid: boolean;
  amountCents?: bigint;
  error?: string;
} {
  const from = (fromCurrency || '').trim().toUpperCase();
  const to = (toCurrency || '').trim().toUpperCase();

  if (!SUPPORTED_CURRENCIES.includes(from)) {
    return {
      valid: false,
      error: `Invalid source currency '${fromCurrency}'. Supported: USD, EUR, GBP, EGP`
    };
  }

  if (!SUPPORTED_CURRENCIES.includes(to)) {
    return {
      valid: false,
      error: `Invalid destination currency '${toCurrency}'. Supported: USD, EUR, GBP, EGP`
    };
  }

  if (from === to) {
    return {
      valid: false,
      error: 'Source and destination currencies must differ'
    };
  }

  if (!amountStr || typeof amountStr !== 'string' || amountStr.trim().length === 0) {
    return {
      valid: false,
      error: 'Exchange amount is required'
    };
  }

  try {
    const { parseMinorUnits } = require('./money');
    const amountBig = parseMinorUnits(amountStr);

    if (amountBig <= 0n) {
      return {
        valid: false,
        error: 'Exchange amount must be strictly greater than 0'
      };
    }

    return {
      valid: true,
      amountCents: amountBig
    };
  } catch (err: any) {
    return {
      valid: false,
      error: 'Please enter a valid currency amount (e.g. 100.50)'
    };
  }
}

export const ALLOWED_KYC_DOCUMENT_TYPES = ['PASSPORT', 'NATIONAL_ID', 'DRIVERS_LICENSE'] as const;

/**
 * Validates KYC document submission input:
 * 1. Checks documentType is one of PASSPORT, NATIONAL_ID, DRIVERS_LICENSE.
 * 2. Checks documentNumber is 4-50 characters matching ^[A-Za-z0-9\-_./]+$.
 */
export function validateKycDocumentInput(data: {
  documentType?: string;
  documentNumber?: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  parsed?: {
    documentType: 'PASSPORT' | 'NATIONAL_ID' | 'DRIVERS_LICENSE';
    documentNumber: string;
  };
} {
  const errors: Record<string, string> = {};

  const docType = (data.documentType || '').trim().toUpperCase();
  if (!docType || !ALLOWED_KYC_DOCUMENT_TYPES.includes(docType as any)) {
    errors.documentType = `Document type must be one of: ${ALLOWED_KYC_DOCUMENT_TYPES.join(', ')}`;
  }

  const rawDocNum = data.documentNumber;
  if (!rawDocNum || typeof rawDocNum !== 'string' || rawDocNum.trim().length === 0) {
    errors.documentNumber = 'Document number is required';
  } else {
    const cleanDocNum = rawDocNum.trim();
    if (cleanDocNum.length < 4 || cleanDocNum.length > 50) {
      errors.documentNumber = 'Document number must be between 4 and 50 characters';
    } else if (!/^[A-Za-z0-9\-_./]+$/.test(cleanDocNum)) {
      errors.documentNumber = 'Document number contains invalid characters';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    parsed: {
      documentType: docType as any,
      documentNumber: (data.documentNumber || '').trim()
    }
  };
}

/**
 * Masks document number for privacy & display compliance (e.g. "P*****321").
 */
export function maskDocumentNumber(docNum: string): string {
  if (!docNum || typeof docNum !== 'string') return '****';
  const trimmed = docNum.trim();
  if (trimmed.length > 4) {
    return trimmed.slice(0, 1) + '*'.repeat(Math.max(trimmed.length - 4, 3)) + trimmed.slice(-3);
  }
  return '****';
}

