import { ApiProperty } from '@nestjs/swagger';

/**
 * Login Request DTO
 */
export class LoginDto {
  @ApiProperty({
    description: 'User registered email address',
    example: 'alice@finflow.local',
    required: true
  })
  email!: string;

  @ApiProperty({
    description: 'Account password',
    example: 'StrongP@ssw0rd2026!',
    required: true
  })
  password!: string;

  static validate(data: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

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
