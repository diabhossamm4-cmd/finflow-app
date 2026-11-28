export interface EmailDeliveryAdapter {
  sendVerificationEmail(toEmail: string, challengeCode: string): Promise<void>;
}

export interface SentChallengeRecord {
  code: string;
  sentAt: number;
}

/**
 * DevEmailDeliveryAdapter
 * Simulated email delivery for local/dev/test execution.
 * Securely masks recipient email in logs and NEVER leaks raw challenge code into stdout or HTTP responses.
 */
export class DevEmailDeliveryAdapter implements EmailDeliveryAdapter {
  private static challengesByEmail = new Map<string, SentChallengeRecord>();

  async sendVerificationEmail(toEmail: string, challengeCode: string): Promise<void> {
    const normalizedEmail = toEmail.trim().toLowerCase();
    DevEmailDeliveryAdapter.challengesByEmail.set(normalizedEmail, {
      code: challengeCode,
      sentAt: Date.now()
    });

    // Mask recipient email (e.g. j***@example.com)
    const [localPart, domain] = normalizedEmail.split('@');
    const maskedLocal = localPart ? `${localPart[0]}***` : '***';
    const maskedEmail = domain ? `${maskedLocal}@${domain}` : '***';

    // Safe simulation log without exposing raw challenge code
    // console.info(`[DevEmailDeliveryAdapter] Verification email dispatched to ${maskedEmail} (Code: [PROTECTED])`);
  }

  /**
   * Test-only helper to inspect dispatched challenge code.
   */
  static getLastChallenge(email: string): string | undefined {
    return DevEmailDeliveryAdapter.challengesByEmail.get(email.trim().toLowerCase())?.code;
  }

  static clear(): void {
    DevEmailDeliveryAdapter.challengesByEmail.clear();
  }
}
