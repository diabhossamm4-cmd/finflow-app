import { randomBytes } from 'node:crypto';

let localSecret: string | undefined;

export function resolveJwtSecret(secret = process.env.JWT_SECRET, environment = process.env.NODE_ENV || 'development'): string {
  if (environment !== 'development' && environment !== 'test') {
    if (!secret || secret.trim().length < 32) {
      throw new Error('JWT_SECRET must be set to at least 32 characters outside development and test.');
    }
    return secret;
  }

  if (secret?.trim()) return secret;

  // Local sessions can use a process-local key when no persistent key is configured.
  localSecret ??= randomBytes(32).toString('hex');
  return localSecret;
}
