import { ApiProperty } from '@nestjs/swagger';

/**
 * Execute Exchange Request DTO
 */
export class ExecuteExchangeDto {
  @ApiProperty({
    description: 'Active quote UUID returned from POST /api/exchange/quote',
    example: 'a0b1c2d3-e4f5-4a5b-8c9d-0e1f2a3b4c5d',
    required: true
  })
  quoteId!: string;

  @ApiProperty({
    description: 'Optional snake_case alias for quoteId',
    example: 'a0b1c2d3-e4f5-4a5b-8c9d-0e1f2a3b4c5d',
    required: false
  })
  quote_id?: string;

  idempotencyKey?: string;

  static validate(data: any): { valid: boolean; errors: string[]; parsed?: { quoteId: string } } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    const quoteIdRaw = data.quoteId || data.quote_id;

    if (!quoteIdRaw || typeof quoteIdRaw !== 'string' || quoteIdRaw.trim().length === 0) {
      errors.push('quoteId is required');
    } else {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(quoteIdRaw.trim())) {
        errors.push('quoteId must be a valid UUID');
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      errors: [],
      parsed: {
        quoteId: quoteIdRaw.trim()
      }
    };
  }
}
