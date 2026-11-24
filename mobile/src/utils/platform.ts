/**
 * FinFlow Dev Web Mode - Platform Detection & Feature Flags
 *
 * Enables running the app in a web browser for development and testing ONLY.
 * All dev-web shims are stripped / disabled in production builds.
 *
 * Security guarantee: DEV_WEB mode uses localStorage (non-encrypted, non-hardware-backed).
 * This is acceptable ONLY for local development. Production MUST use expo-secure-store.
 */

import { Platform } from 'react-native';

/**
 * True when running on web platform (react-native-web).
 */
export const IS_WEB = Platform.OS === 'web';

/**
 * True ONLY when:
 * 1. Running on web platform, AND
 * 2. EXPO_PUBLIC_DEV_WEB flag is explicitly "true", AND
 * 3. App environment is NOT production
 *
 * This flag gates all web shims. When false, the app behaves exactly as before.
 */
export const DEV_WEB_MODE: boolean =
  IS_WEB &&
  process.env.EXPO_PUBLIC_DEV_WEB === 'true' &&
  process.env.EXPO_PUBLIC_APP_ENV !== 'production';

/**
 * Console banner shown once when dev web mode is active.
 */
if (DEV_WEB_MODE && typeof console !== 'undefined') {
  console.info(
    '%c🌐 FinFlow DEV WEB MODE ACTIVE',
    'background: #F59E0B; color: #0F172A; font-weight: bold; padding: 4px 8px; border-radius: 4px;',
    '\nUsing localStorage for token/recovery storage.',
    '\nBiometrics and hardware keystore are bypassed.',
    '\n⚠️  This mode is NOT safe for production use.'
  );
}
