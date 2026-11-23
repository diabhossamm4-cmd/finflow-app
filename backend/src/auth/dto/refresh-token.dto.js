/**
 * Refresh Token Request DTO (ESM executable)
 */
export class RefreshTokenDto {
  static validate(data) {
    const errors = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    if (!data.refreshToken || typeof data.refreshToken !== 'string' || data.refreshToken.trim().length === 0) {
      errors.push('refreshToken is required');
    }

    return { valid: errors.length === 0, errors };
  }
}
