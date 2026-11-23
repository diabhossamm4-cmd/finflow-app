/**
 * Users Controller (ESM executable)
 */
export class UsersController {
  constructor(authService) {
    this.authService = authService;
  }

  async getMe(req) {
    if (!req.user || !req.user.sub) {
      const err = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }
    return this.authService.getMe(req.user.sub);
  }
}
