import { z } from 'zod';
import { IS_WEB } from '../utils/platform';

const envSchema = z.object({
  API_URL: z.string().url(),
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  TIMEOUT_MS: z.number().positive().default(15000)
});

// Resolve Expo public environment variables with safe defaults
// On web, default to localhost since the browser can't reach the LAN IP used by the native device
const defaultApiUrl = IS_WEB ? 'http://localhost:3000' : 'http://127.0.0.1:3000';

const rawEnv = {
  API_URL: process.env.EXPO_PUBLIC_API_URL || defaultApiUrl,
  APP_ENV: (process.env.EXPO_PUBLIC_APP_ENV as 'development' | 'staging' | 'production') || 'development',
  TIMEOUT_MS: 15000
};

export const ENV = envSchema.parse(rawEnv);
