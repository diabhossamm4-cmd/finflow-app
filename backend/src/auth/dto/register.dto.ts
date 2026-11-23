import { ApiProperty } from '@nestjs/swagger';

/**
 * Registration Request DTO
 */
export class RegisterDto {
  @ApiProperty({
    description: 'User full legal name (2-100 characters)',
    example: 'Alice Smith',
    required: false
  })
  full_name?: string;

  @ApiProperty({
    description: 'User full legal name (2-100 characters)',
    example: 'Alice Smith',
    required: false
  })
  fullName!: string;

  @ApiProperty({
    description: 'Unique email address',
    example: 'alice@finflow.local',
    required: true
  })
  email!: string;

  @ApiProperty({
    description: 'Password (min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character)',
    example: 'StrongP@ssw0rd2026!',
    required: true
  })
  password!: string;

  @ApiProperty({
    description: '4 to 6 numeric digits security PIN',
    example: '1234',
    required: true
  })
  pin!: string;

  /**
   * Validates registration inputs strictly.
   */
  static validate(data: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data || typeof data !== 'object') {
      return { valid: false, errors: ['Request body must be a JSON object'] };
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.email || typeof data.email !== 'string' || !emailRegex.test(data.email.trim())) {
      errors.push('A valid email address is required');
    }

    // Full name validation (supports camelCase and snake_case)
    const fullName = data.fullName !== undefined ? data.fullName : data.full_name;
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 100) {
      errors.push('Full name must be between 2 and 100 characters');
    }

    // Password complexity: min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,128}$/;
    if (!data.password || typeof data.password !== 'string' || !passwordRegex.test(data.password)) {
      errors.push('Password must be 8-128 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character');
    }

    // PIN: 4-6 numeric digits
    const pinRegex = /^\d{4,6}$/;
    if (!data.pin || typeof data.pin !== 'string' || !pinRegex.test(data.pin)) {
      errors.push('PIN must be 4 to 6 numeric digits');
    }

    return { valid: errors.length === 0, errors };
  }
}
