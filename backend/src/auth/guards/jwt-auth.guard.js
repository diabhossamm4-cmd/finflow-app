/**
 * JWT Authentication Guard (ESM executable)
 * Verifies Bearer JWT and validates active session status in PostgreSQL.
 */
export class JwtAuthGuard {
  constructor(tokenService, authService) {
    this.tokenService = tokenService;
    this.authService = authService;
  }

  async canActivate(context) {
    const req = context.switchToHttp ? context.switchToHttp().getRequest() : context;
    const authHeader = req.headers?.authorization || req.headers?.Authorization;

    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      const err = new Error('UNAUTHORIZED: Missing or malformed Bearer authorization token');
      err.statusCode = 401;
      throw err;
    }

    const token = authHeader.substring(7).trim();

    try {
      const payload = this.tokenService.verifyAccessToken(token);

      // Verify session is active in database (revocation check)
      const isSessionActive = await this.authService.validateSession(payload.sessionId, payload.sub);
      if (!isSessionActive) {
        const err = new Error('UNAUTHORIZED: Session has been revoked or expired');
        err.statusCode = 401;
        throw err;
      }

      req.user = payload;
      return true;
    } catch (err) {
      if (!err.statusCode) err.statusCode = 401;
      throw err;
    }
  }
}
