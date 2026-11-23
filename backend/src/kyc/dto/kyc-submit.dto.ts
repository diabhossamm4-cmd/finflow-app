import { ApiProperty } from '@nestjs/swagger';
import { ALLOWED_DOCUMENT_TYPES, KycDocumentType } from '../kyc.constants.js';

export interface ParsedKycSubmitDto {
  documentType: KycDocumentType;
  documentNumber: string;
}

export interface ValidationResult<T> {
  valid: boolean;
  errors: string[];
  parsed?: T;
}

/**
 * Validates and sanitizes KYC document verification submission.
 * Backward compatible with Phase 1 snake_case (document_type, document_number)
 * and enterprise camelCase (documentType, documentNumber).
 */
export class KycSubmitDto {
  @ApiProperty({
    description: 'Government identity document type',
    enum: ['PASSPORT', 'NATIONAL_ID', 'DRIVERS_LICENSE'],
    example: 'PASSPORT'
  })
  documentType!: KycDocumentType;

  @ApiProperty({
    description: 'Document identification number (4-50 characters, alphanumeric /-_./)',
    example: 'P987654321'
  })
  documentNumber!: string;

  static validate(body: any): ValidationResult<ParsedKycSubmitDto> {
    const errors: string[] = [];

    if (!body || typeof body !== 'object') {
      return { valid: false, errors: ['Request body must be a valid JSON object'] };
    }

    // Resolve documentType
    const rawDocType = body.documentType ?? body.document_type;
    if (!rawDocType || typeof rawDocType !== 'string' || rawDocType.trim().length === 0) {
      errors.push('documentType is required and must be a non-empty string');
    }

    const cleanDocType = rawDocType ? String(rawDocType).trim().toUpperCase() : '';
    if (cleanDocType && !ALLOWED_DOCUMENT_TYPES.includes(cleanDocType as any)) {
      errors.push(`documentType '${cleanDocType}' is invalid. Allowed types: ${ALLOWED_DOCUMENT_TYPES.join(', ')}`);
    }

    // Resolve documentNumber
    const rawDocNum = body.documentNumber ?? body.document_number;
    if (!rawDocNum || typeof rawDocNum !== 'string' || rawDocNum.trim().length === 0) {
      errors.push('documentNumber is required and must be a non-empty string');
    }

    const cleanDocNum = rawDocNum ? String(rawDocNum).trim() : '';
    if (cleanDocNum) {
      if (cleanDocNum.length < 4 || cleanDocNum.length > 50) {
        errors.push('documentNumber length must be between 4 and 50 characters');
      }
      // Basic alphanumeric / common document number chars check
      if (!/^[A-Za-z0-9\-_./]+$/.test(cleanDocNum)) {
        errors.push('documentNumber contains invalid characters');
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        documentType: cleanDocType as KycDocumentType,
        documentNumber: cleanDocNum
      }
    };
  }
}
