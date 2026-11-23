import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { TokenService } from '../services/token.service.js';
import { AuthService } from '../services/auth.service.js';

/**
 * JWT Authentication Guard with Real Session Revocation Checking
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly authService: AuthService
  ) {}

  /**
   * Verifies Bearer JWT and checks session revocation in PostgreSQL.
   */
  async canActivate(context: ExecutionContext | any): Promise<boolean> {
    const req = context.switchToHttp ? context.switchToHttp().getRequest() : context;
    const authHeader = req.headers?.authorization || req.headers?.Authorization;

    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      const err: any = new Error('UNAUTHORIZED: Missing or malformed Bearer authorization token');
      err.statusCode = 401;
      throw err;
    }

    const token = authHeader.substring(7).trim();

    try {
      const payload = this.tokenService.verifyAccessToken(token);

      // Verify session is active in database (revocation check)
      const isSessionActive = await this.authService.validateSession(payload.sessionId, payload.sub);
      if (!isSessionActive) {
        const err: any = new Error('UNAUTHORIZED: Session has been revoked or expired');
        err.statusCode = 401;
        throw err;
      }

      req.user = payload;
      return true;
    } catch (err: any) {
      if (!err.statusCode) err.statusCode = 401;
      throw err;
    }
  }
}
