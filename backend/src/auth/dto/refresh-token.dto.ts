import { ApiProperty } from '@nestjs/swagger';

/**
 * Refresh Token Request DTO
 */
export class RefreshTokenDto {
  @ApiProperty({
    description: 'Active refresh token returned from login or previous refresh',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTEyMzQtMTIzNC0xMjM0NTY3ODkwMTIiLCJzZXNzaW9uSWQiOiJhYmNkZWYwMS0xMjM0IiwiZXhwIjoxNzk5OTk5OTk5fQ.abc123xyz',
    required: true
  })
  refreshToken!: string;

  static validate(data: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    if (!data.refreshToken || typeof data.refreshToken !== 'string' || data.refreshToken.trim().length === 0) {
      errors.push('refreshToken is required');
    }

    return { valid: errors.length === 0, errors };
  }
}
