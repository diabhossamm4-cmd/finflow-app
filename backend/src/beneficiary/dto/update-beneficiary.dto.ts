import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * DTO for updating mutable fields of a Beneficiary.
 * Ownership and financial routing fields (userId, id, currency, accountIdentifier, type) are strictly immutable.
 */
export class UpdateBeneficiaryDto {
  @ApiPropertyOptional({
    description: 'Updated recipient full name (2-100 characters)',
    example: 'Jane Doe Updated Bank'
  })
  name?: string;

  @ApiPropertyOptional({
    description: 'Updated bank or financial institution name (max 100 characters)',
    example: 'Chase Manhattan'
  })
  bankName?: string;

  @ApiPropertyOptional({
    description: 'Updated 2 or 3-letter ISO country code (e.g. USA, EGY, GBR, DEU)',
    example: 'USA'
  })
  country?: string;

  @ApiPropertyOptional({
    description: 'Updated beneficiary status',
    enum: ['ACTIVE', 'INACTIVE'],
    example: 'ACTIVE'
  })
  status?: string;

  static validate(data: any): {
    valid: boolean;
    errors: string[];
    parsed?: {
      name?: string;
      bankName?: string | null;
      country?: string;
      status?: string;
    };
  } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    // Check for immutable fields
    const immutableFields = [
      'id',
      'userId',
      'user_id',
      'currency',
      'accountIdentifier',
      'account_identifier',
      'type'
    ];

    for (const field of immutableFields) {
      if (data[field] !== undefined) {
        errors.push(`Field '${field}' is immutable and cannot be updated`);
      }
    }

    const parsed: {
      name?: string;
      bankName?: string | null;
      country?: string;
      status?: string;
    } = {};

    // Name update
    if (data.name !== undefined) {
      if (typeof data.name !== 'string' || data.name.trim().length === 0) {
        errors.push('name cannot be empty');
      } else if (data.name.trim().length < 2 || data.name.trim().length > 100) {
        errors.push('name must be between 2 and 100 characters');
      } else {
        parsed.name = data.name.trim();
      }
    }

    // Bank name update
    const bankNameRaw = data.bankName !== undefined ? data.bankName : data.bank_name;
    if (bankNameRaw !== undefined) {
      if (bankNameRaw === null) {
        parsed.bankName = null;
      } else if (typeof bankNameRaw !== 'string') {
        errors.push('bankName must be a string or null');
      } else if (bankNameRaw.trim().length > 100) {
        errors.push('bankName must not exceed 100 characters');
      } else {
        parsed.bankName = bankNameRaw.trim().length > 0 ? bankNameRaw.trim() : null;
      }
    }

    // Country update
    if (data.country !== undefined) {
      if (typeof data.country !== 'string' || !/^[A-Z]{2,3}$/i.test(data.country.trim())) {
        errors.push('country must be a 2 or 3-letter ISO country code');
      } else {
        parsed.country = data.country.trim().toUpperCase();
      }
    }

    // Status update ('ACTIVE' | 'INACTIVE')
    if (data.status !== undefined) {
      const statusUpper = String(data.status).toUpperCase().trim();
      if (statusUpper !== 'ACTIVE' && statusUpper !== 'INACTIVE') {
        errors.push("status must be either 'ACTIVE' or 'INACTIVE'");
      } else {
        parsed.status = statusUpper;
      }
    }

    // Ensure at least one mutable field is provided
    if (Object.keys(parsed).length === 0 && errors.length === 0) {
      errors.push('At least one mutable field (name, bankName, country, status) must be provided');
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed
    };
  }
}
