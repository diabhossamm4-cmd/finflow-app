import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CURRENCIES } from '../../ledger/ledger.constants.js';

export type BeneficiaryType = 'INTERNAL' | 'BANK';

/**
 * DTO for creating a new Beneficiary.
 * Supports both camelCase and snake_case for Phase 1 contract compatibility.
 */
export class CreateBeneficiaryDto {
  @ApiProperty({
    description: 'Recipient full name or entity name (2-100 characters)',
    example: 'Jane Doe Bank'
  })
  name!: string;

  @ApiPropertyOptional({
    description: 'Beneficiary type (BANK account or INTERNAL peer wallet)',
    enum: ['INTERNAL', 'BANK'],
    example: 'BANK',
    default: 'BANK'
  })
  type?: BeneficiaryType;

  @ApiProperty({
    description: 'Bank account number/IBAN for BANK type, or user UUID/email for INTERNAL type',
    example: 'US880001000200030004'
  })
  accountIdentifier!: string;

  @ApiProperty({
    description: 'Currency code supported by the platform',
    enum: ['USD', 'EUR', 'EGP', 'GBP'],
    example: 'USD'
  })
  currency!: string;

  @ApiPropertyOptional({
    description: '2 or 3-letter ISO country code (e.g. USA, EGY, GBR, DEU). Defaults automatically based on currency if omitted.',
    example: 'USA'
  })
  country?: string;

  @ApiPropertyOptional({
    description: 'Bank or financial institution name (required/defaulted for BANK type)',
    example: 'JPMorgan Chase'
  })
  bankName?: string;

  static validate(data: any): {
    valid: boolean;
    errors: string[];
    parsed?: {
      name: string;
      type: BeneficiaryType;
      accountIdentifier: string;
      currency: string;
      country: string;
      bankName: string | null;
    };
  } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    // Name validation
    const nameRaw = data.name;
    if (!nameRaw || typeof nameRaw !== 'string' || nameRaw.trim().length === 0) {
      errors.push('name is required');
    } else if (nameRaw.trim().length < 2 || nameRaw.trim().length > 100) {
      errors.push('name must be between 2 and 100 characters');
    }

    // Account Identifier validation (supports accountIdentifier or account_identifier)
    const accountRaw = data.accountIdentifier || data.account_identifier;
    if (!accountRaw || typeof accountRaw !== 'string' || accountRaw.trim().length === 0) {
      errors.push('accountIdentifier is required');
    } else if (accountRaw.trim().length < 3 || accountRaw.trim().length > 50) {
      errors.push('accountIdentifier must be between 3 and 50 characters');
    }

    // Currency validation
    const currencyRaw = data.currency;
    if (!currencyRaw || typeof currencyRaw !== 'string' || currencyRaw.trim().length === 0) {
      errors.push('currency is required');
    }
    const currency = currencyRaw ? String(currencyRaw).toUpperCase().trim() : '';
    if (currency && !CURRENCIES.includes(currency)) {
      errors.push(`Invalid currency '${currency}'. Supported: ${CURRENCIES.join(', ')}`);
    }

    // Type validation ('INTERNAL' | 'BANK')
    const typeRaw = data.type ? String(data.type).toUpperCase().trim() : 'BANK';
    if (typeRaw !== 'INTERNAL' && typeRaw !== 'BANK') {
      errors.push(`Invalid beneficiary type '${typeRaw}'. Allowed: INTERNAL, BANK`);
    }
    const type: BeneficiaryType = typeRaw as BeneficiaryType;

    // Country validation
    let country = data.country ? String(data.country).toUpperCase().trim() : '';
    if (country) {
      if (!/^[A-Z]{2,3}$/.test(country)) {
        errors.push('country must be a 2 or 3-letter ISO country code (e.g. USA, EGY, GBR, DEU)');
      }
    } else {
      // Default country based on currency
      if (currency === 'EGP') country = 'EGY';
      else if (currency === 'EUR') country = 'DEU';
      else if (currency === 'GBP') country = 'GBR';
      else country = 'USA';
    }

    // Bank name validation
    const bankNameRaw = data.bankName !== undefined ? data.bankName : data.bank_name;
    let bankName: string | null = null;
    if (bankNameRaw !== undefined && bankNameRaw !== null) {
      const trimmed = String(bankNameRaw).trim();
      if (trimmed.length > 100) {
        errors.push('bankName must not exceed 100 characters');
      } else {
        bankName = trimmed.length > 0 ? trimmed : null;
      }
    } else if (type === 'BANK') {
      bankName = 'Bank';
    }

    // Reject immutable or security-sensitive fields if client tries to set them
    if (data.userId !== undefined || data.user_id !== undefined) {
      errors.push('userId must not be provided in request body; ownership is derived from authenticated session');
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        name: nameRaw.trim(),
        type,
        accountIdentifier: accountRaw.trim(),
        currency,
        country,
        bankName
      }
    };
  }
}
