/**
 * Authentication Controller (ESM executable)
 */
export class AuthController {
  constructor(authService) {
    this.authService = authService;
  }

  async register(body, req = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    return this.authService.register(body, meta);
  }

  async login(body, req = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    return this.authService.login(body, meta);
  }

  async refresh(body, req = {}) {
    const meta = {
      ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      userAgent: req.headers?.['user-agent'] || 'FinFlow-Client'
    };
    return this.authService.refresh(body, meta);
  }

  async logout(req = {}, body = {}) {
    const sessionId = req.user?.sessionId;
    const refreshToken = body.refreshToken;
    return this.authService.logout(sessionId, refreshToken);
  }
}
