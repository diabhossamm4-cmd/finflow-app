/**
 * Login Request DTO (ESM executable)
 */
export class LoginDto {
  static validate(data) {
    const errors = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.email || typeof data.email !== 'string' || !emailRegex.test(data.email.trim())) {
      errors.push('A valid email address is required');
    }

    if (!data.password || typeof data.password !== 'string' || data.password.length === 0) {
      errors.push('Password is required');
    }

    return { valid: errors.length === 0, errors };
  }
}
