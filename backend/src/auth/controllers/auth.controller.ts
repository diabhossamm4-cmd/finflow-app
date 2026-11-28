import { Controller, Post, Body, Req, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from '../services/auth.service.js';
import { EmailVerificationService } from '../services/email-verification.service.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { RegisterDto } from '../dto/register.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { RefreshTokenDto } from '../dto/refresh-token.dto.js';

/**
 * Authentication Controller
 * Routes: /api/auth/register, /api/auth/login, /api/auth/refresh, /api/auth/logout
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly emailVerificationService: EmailVerificationService
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register new user account',
    description: 'Registers a new user, hashes password and PIN with Argon2id, and provisions initial wallets.'
  })
  @ApiBody({
    description: 'User registration payload',
    schema: {
      type: 'object',
      required: ['full_name', 'email', 'password', 'pin'],
      properties: {
        full_name: {
          type: 'string',
          example: 'Alice Smith',
          description: 'User full legal name (2-100 characters)'
        },
        email: {
          type: 'string',
          format: 'email',
          example: 'alice@finflow.local',
          description: 'Unique user email address'
        },
        password: {
          type: 'string',
          format: 'password',
          example: 'StrongP@ssw0rd2026!',
          description: 'Password (min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char)'
        },
        pin: {
          type: 'string',
          example: '1234',
          description: '4 to 6 numeric digits transaction PIN'
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'User successfully created' })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  async register(@Body() body: any, @Req() req: any = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    const payload = {
      ...body,
      fullName: body?.fullName ?? body?.full_name
    };
    return this.authService.register(payload, meta);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Authenticate user & receive tokens',
    description: 'Authenticates with email and password, returning JWT access token and refresh token.'
  })
  @ApiBody({
    description: 'User login credentials',
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: {
          type: 'string',
          format: 'email',
          example: 'alice@finflow.local',
          description: 'User registered email address'
        },
        password: {
          type: 'string',
          format: 'password',
          example: 'StrongP@ssw0rd2026!',
          description: 'Account password'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid email or password' })
  async login(@Body() body: any, @Req() req: any = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    return this.authService.login(body, meta);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Refresh access token',
    description: 'Rotates refresh token and issues a new short-lived JWT access token.'
  })
  @ApiBody({
    description: 'Refresh token payload',
    schema: {
      type: 'object',
      required: ['refreshToken'],
      properties: {
        refreshToken: {
          type: 'string',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTEyMzQtMTIzNC0xMjM0NTY3ODkwMTIiLCJzZXNzaW9uSWQiOiJhYmNkZWYwMS0xMjM0IiwiZXhwIjoxNzk5OTk5OTk5fQ.abc123xyz',
          description: 'Active refresh token returned from login or previous refresh'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Token rotated successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or revoked refresh token' })
  async refresh(@Body() body: any, @Req() req: any = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    return this.authService.refresh(body, meta);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT')
  @ApiOperation({
    summary: 'Revoke active session',
    description: 'Revokes the refresh token and terminates the user session.'
  })
  @ApiBody({
    description: 'Logout payload (optional refreshToken to revoke session)',
    required: false,
    schema: {
      type: 'object',
      properties: {
        refreshToken: {
          type: 'string',
          example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OC0xMjM0LTEyMzQtMTIzNC0xMjM0NTY3ODkwMTIiLCJzZXNzaW9uSWQiOiJhYmNkZWYwMS0xMjM0IiwiZXhwIjoxNzk5OTk5OTk5fQ.abc123xyz',
          description: 'Refresh token associated with session to be revoked (optional if Bearer JWT is supplied)'
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(@Req() req: any = {}, @Body() body: any = {}) {
    const sessionId = req.user?.sessionId;
    const refreshToken = body?.refreshToken;
    return this.authService.logout(sessionId, refreshToken);
  }

  @Post('verify/request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request email verification challenge',
    description: 'Generates and dispatches a single-use 6-digit challenge code to the registered email address of the authenticated user.'
  })
  @ApiResponse({ status: 200, description: 'Verification code dispatched' })
  @ApiResponse({ status: 400, description: 'Invalid request or already verified' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 429, description: 'Rate limit or cooldown exceeded' })
  async requestVerification(@Req() req: any) {
    const userId = req.user?.sub;
    if (!userId) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.emailVerificationService.requestVerification(userId);
  }

  @Post('verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit email verification code',
    description: 'Validates 6-digit challenge code and updates email_verified flag on account for the authenticated user.'
  })
  @ApiResponse({ status: 200, description: 'Email verified successfully' })
  @ApiResponse({ status: 400, description: 'Invalid or expired code' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  async verifyEmail(@Req() req: any, @Body() body: any = {}) {
    const userId = req.user?.sub;
    if (!userId) {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const code = body?.code;
    return this.emailVerificationService.verifyEmail(userId, code);
  }
}
