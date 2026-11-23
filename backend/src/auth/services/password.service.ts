import argon2 from 'argon2';

/**
 * Enterprise Password & PIN Service using Argon2id
 * Enforces memory-hard, GPU-resistant hashing parameters.
 */
export class PasswordService {
  private readonly argon2Options: any = {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MB memory
    timeCost: 3,       // 3 iterations
    parallelism: 4     // 4 parallel threads
  };

  // Precomputed dummy hash for timing-attack / user enumeration resistance
  private dummyHashPromise: Promise<any> = argon2.hash('DummyPassword#123!', this.argon2Options);

  /**
   * Hashes a user password using Argon2id.
   */
  async hashPassword(password: string): Promise<string> {
    return (await argon2.hash(password, this.argon2Options)) as any;
  }

  /**
   * Verifies a password against an Argon2id hash.
   */
  async verifyPassword(hash: string, plainText: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plainText);
    } catch {
      return false;
    }
  }

  /**
   * Hashes a security PIN using Argon2id.
   */
  async hashPin(pin: string): Promise<string> {
    return (await argon2.hash(pin, this.argon2Options)) as any;
  }

  /**
   * Verifies a security PIN against an Argon2id hash.
   */
  async verifyPin(hash: string, plainTextPin: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plainTextPin);
    } catch {
      return false;
    }
  }

  /**
   * Performs a dummy Argon2id verification when a user is not found to prevent
   * response timing attacks that allow user enumeration.
   */
  async dummyVerify(passwordToTest: string = 'DummyAttempt#123'): Promise<void> {
    try {
      const dummyHash = await this.dummyHashPromise;
      await argon2.verify(dummyHash, passwordToTest);
    } catch {
      // Intentionally ignore
    }
  }
}
