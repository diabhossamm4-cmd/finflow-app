import { randomUUID } from 'node:crypto';
import { lstat, rename, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

export interface EmailDeliveryAdapter {
  sendVerificationEmail(toEmail: string, challengeCode: string): Promise<void>;
}

export interface SentChallengeRecord {
  code: string;
  sentAt: number;
}

/**
 * DevEmailDeliveryAdapter
 * Simulated delivery for automated tests and optional manual testing on the backend host.
 */
export class DevEmailDeliveryAdapter implements EmailDeliveryAdapter {
  private static challengesByEmail = new Map<string, SentChallengeRecord>();

  async sendVerificationEmail(toEmail: string, challengeCode: string): Promise<void> {
    const normalizedEmail = toEmail.trim().toLowerCase();
    const record = { code: challengeCode, sentAt: Date.now() };
    const directory = process.env.NODE_ENV === 'development' ? process.env.FINFLOW_DEV_EMAIL_OUTBOX : undefined;
    const syntheticRecipient = /^([a-z0-9][a-z0-9._+-]{0,63})@finflow\.local$/.exec(normalizedEmail);

    if (directory && syntheticRecipient) {
      await this.saveToLocalOutbox(directory, syntheticRecipient[1], record);
    }

    DevEmailDeliveryAdapter.challengesByEmail.set(normalizedEmail, record);
  }

  private async saveToLocalOutbox(directory: string, mailbox: string, record: SentChallengeRecord): Promise<void> {
    if (!isAbsolute(directory)) throw new Error('FINFLOW_DEV_EMAIL_OUTBOX must be an absolute private directory.');

    const stats = await lstat(directory).catch(() => undefined);
    if (!stats?.isDirectory() || stats.uid !== process.getuid?.() || (stats.mode & 0o077) !== 0) {
      throw new Error('FINFLOW_DEV_EMAIL_OUTBOX must be a private directory owned by the backend user.');
    }

    const temporaryPath = join(directory, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temporaryPath, JSON.stringify(record), { flag: 'wx', mode: 0o600 });
      await rename(temporaryPath, join(directory, `${mailbox}.json`));
    } catch (error) {
      throw new Error('Unable to write to the development email outbox.', { cause: error });
    } finally {
      await unlink(temporaryPath).catch(() => {});
    }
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
