import argon2 from 'argon2';

/**
 * Enterprise Password & PIN Service using Argon2id (ESM executable)
 * Enforces memory-hard, GPU-resistant hashing parameters.
 */
export class PasswordService {
  constructor() {
    this.argon2Options = {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MB memory
      timeCost: 3,       // 3 iterations
      parallelism: 4     // 4 parallel threads
    };

    // Precomputed dummy hash for timing-attack / user enumeration resistance
    this.dummyHashPromise = argon2.hash('DummyPassword#123!', this.argon2Options);
  }

  /**
   * Hashes a user password using Argon2id.
   */
  async hashPassword(password) {
    return argon2.hash(password, this.argon2Options);
  }

  /**
   * Verifies a password against an Argon2id hash.
   */
  async verifyPassword(hash, plainText) {
    try {
      return await argon2.verify(hash, plainText);
    } catch {
      return false;
    }
  }

  /**
   * Hashes a security PIN using Argon2id.
   */
  async hashPin(pin) {
    return argon2.hash(pin, this.argon2Options);
  }

  /**
   * Verifies a security PIN against an Argon2id hash.
   */
  async verifyPin(hash, plainTextPin) {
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
  async dummyVerify(passwordToTest = 'DummyAttempt#123') {
    try {
      const dummyHash = await this.dummyHashPromise;
      await argon2.verify(dummyHash, passwordToTest);
    } catch {
      // Intentionally ignore
    }
  }
}
