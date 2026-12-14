import {
  formatMinorUnits,
  KYC_TIER_LIMITS,
  KycTier,
  resolveKycTier
} from '../kyc.constants.js';

export interface EnforcedLimitResult {
  tier: KycTier;
  currency: string;
  amountCents: bigint;
  dailyUsage: bigint;
  monthlyUsage: bigint;
  remainingDaily: bigint;
  remainingMonthly: bigint;
}

export class KycLimitService {
  constructor(private readonly pool: any) {}

  /**
   * Enforces server-side KYC transaction limits inside an active PostgreSQL transaction client.
   *
   * ATOMIC SEQUENCE:
   * 1. Acquires row-level lock on users (SELECT ... FOR NO KEY UPDATE) to serialize user transactions.
   * 2. Resolves server-side KYC tier (client input is NEVER trusted).
   * 3. Validates single-transaction limit.
   * 4. Queries rolling 24-hour and 30-day committed usage across transfers & exchanges.
   * 5. Validates daily and monthly limits.
   * 6. Rejects with KYC_LIMIT_EXCEEDED if limits are exceeded, triggering transaction ROLLBACK.
   */
  async checkAndEnforceLimit(
    client: any,
    userId: string,
    amountCents: bigint,
    currency: string
  ): Promise<EnforcedLimitResult> {
    if (!client || typeof client.query !== 'function') {
      throw new Error('INTERNAL_ERROR: An active PostgreSQL transaction client is required for atomic KYC limit enforcement');
    }

    if (!userId || typeof userId !== 'string') {
      const err: any = new Error('UNAUTHORIZED: Authentication required');
      err.statusCode = 401;
      throw err;
    }

    const cleanAmount = typeof amountCents === 'bigint' ? amountCents : BigInt(amountCents);
    if (cleanAmount <= 0n) {
      const err: any = new Error('VALIDATION_ERROR: Transaction amount must be greater than zero');
      err.statusCode = 400;
      throw err;
    }

    const cleanCurrency = String(currency).toUpperCase().trim();

    // 1. Acquire row-level lock on users to serialize concurrent transactions for this user
    const userRes = await client.query(
      `SELECT id, kyc_status FROM users WHERE id = $1 FOR NO KEY UPDATE;`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    // 2. Resolve server-side KYC tier
    const user = userRes.rows[0];
    const tier = resolveKycTier(user.kyc_status);
    const limitConfig = KYC_TIER_LIMITS[tier]?.[cleanCurrency];

    if (!limitConfig) {
      const err: any = new Error(`BAD_REQUEST: Currency '${cleanCurrency}' has no configured limit policy`);
      err.statusCode = 400;
      throw err;
    }

    // 3. Enforce Per-Transaction Limit
    if (cleanAmount > limitConfig.perTransactionLimitCents) {
      const err: any = new Error(
        `KYC_LIMIT_EXCEEDED: Transaction amount of ${formatMinorUnits(cleanAmount)} ${cleanCurrency} exceeds the maximum single transaction limit of ${formatMinorUnits(limitConfig.perTransactionLimitCents)} ${cleanCurrency} for ${tier} accounts. Upgrade to VERIFIED for higher limits.`
      );
      err.statusCode = 422;
      err.code = 'KYC_LIMIT_EXCEEDED';
      err.details = {
        tier,
        currency: cleanCurrency,
        limitCents: limitConfig.perTransactionLimitCents.toString(),
        requestedCents: cleanAmount.toString(),
        limitType: 'PER_TRANSACTION'
      };
      throw err;
    }

    // 4. Calculate Daily Usage (Completed transfers + consumed exchanges in current UTC calendar day)
    const txDailyRes = await client.query(
      `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_transfer_cents
       FROM transfers
       WHERE user_id = $1
         AND source_currency = $2
         AND status = 'COMPLETED'
         AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC');`,
      [userId, cleanCurrency]
    );

    const exDailyRes = await client.query(
      `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_exchange_cents
       FROM exchange_quotes
       WHERE user_id = $1
         AND from_currency = $2
         AND used = true
         AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC');`,
      [userId, cleanCurrency]
    );

    const currentDailyUsage =
      BigInt(txDailyRes.rows[0]?.total_transfer_cents || '0') +
      BigInt(exDailyRes.rows[0]?.total_exchange_cents || '0');

    // 5. Enforce Daily Limit
    if (currentDailyUsage + cleanAmount > limitConfig.dailyLimitCents) {
      const remainingDaily = limitConfig.dailyLimitCents > currentDailyUsage ? limitConfig.dailyLimitCents - currentDailyUsage : 0n;
      const err: any = new Error(
        `KYC_LIMIT_EXCEEDED: Transaction of ${formatMinorUnits(cleanAmount)} ${cleanCurrency} would exceed your 24-hour daily limit of ${formatMinorUnits(limitConfig.dailyLimitCents)} ${cleanCurrency} (current usage: ${formatMinorUnits(currentDailyUsage)} ${cleanCurrency}, remaining: ${formatMinorUnits(remainingDaily)} ${cleanCurrency}). Upgrade to VERIFIED for higher limits.`
      );
      err.statusCode = 422;
      err.code = 'KYC_LIMIT_EXCEEDED';
      err.details = {
        tier,
        currency: cleanCurrency,
        limitCents: limitConfig.dailyLimitCents.toString(),
        currentUsageCents: currentDailyUsage.toString(),
        requestedCents: cleanAmount.toString(),
        remainingCents: remainingDaily.toString(),
        limitType: 'DAILY'
      };
      throw err;
    }

    // 6. Calculate Monthly Usage (Completed transfers + consumed exchanges in current UTC calendar month)
    const txMonthlyRes = await client.query(
      `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_transfer_cents
       FROM transfers
       WHERE user_id = $1
         AND source_currency = $2
         AND status = 'COMPLETED'
         AND created_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC');`,
      [userId, cleanCurrency]
    );

    const exMonthlyRes = await client.query(
      `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_exchange_cents
       FROM exchange_quotes
       WHERE user_id = $1
         AND from_currency = $2
         AND used = true
         AND created_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC');`,
      [userId, cleanCurrency]
    );

    const currentMonthlyUsage =
      BigInt(txMonthlyRes.rows[0]?.total_transfer_cents || '0') +
      BigInt(exMonthlyRes.rows[0]?.total_exchange_cents || '0');

    // 7. Enforce Monthly Limit
    if (currentMonthlyUsage + cleanAmount > limitConfig.monthlyLimitCents) {
      const remainingMonthly = limitConfig.monthlyLimitCents > currentMonthlyUsage ? limitConfig.monthlyLimitCents - currentMonthlyUsage : 0n;
      const err: any = new Error(
        `KYC_LIMIT_EXCEEDED: Transaction of ${formatMinorUnits(cleanAmount)} ${cleanCurrency} would exceed your monthly limit of ${formatMinorUnits(limitConfig.monthlyLimitCents)} ${cleanCurrency} (current usage: ${formatMinorUnits(currentMonthlyUsage)} ${cleanCurrency}, remaining: ${formatMinorUnits(remainingMonthly)} ${cleanCurrency}). Upgrade to VERIFIED for higher limits.`
      );
      err.statusCode = 422;
      err.code = 'KYC_LIMIT_EXCEEDED';
      err.details = {
        tier,
        currency: cleanCurrency,
        limitCents: limitConfig.monthlyLimitCents.toString(),
        currentUsageCents: currentMonthlyUsage.toString(),
        requestedCents: cleanAmount.toString(),
        remainingCents: remainingMonthly.toString(),
        limitType: 'MONTHLY'
      };
      throw err;
    }

    return {
      tier,
      currency: cleanCurrency,
      amountCents: cleanAmount,
      dailyUsage: currentDailyUsage,
      monthlyUsage: currentMonthlyUsage,
      remainingDaily: limitConfig.dailyLimitCents - (currentDailyUsage + cleanAmount),
      remainingMonthly: limitConfig.monthlyLimitCents - (currentMonthlyUsage + cleanAmount)
    };
  }

  /**
   * Retrieves user limits and current usages across all supported currencies.
   * Non-locking read for dashboard & status endpoints.
   */
  async getUserLimitsAndUsage(userId: string): Promise<{ tier: KycTier; limits: Record<string, any> }> {
    const userRes = await this.pool.query(
      `SELECT id, kyc_status FROM users WHERE id = $1;`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      const err: any = new Error('NOT_FOUND: User not found');
      err.statusCode = 404;
      throw err;
    }

    const tier = resolveKycTier(userRes.rows[0].kyc_status);
    const tierLimits = KYC_TIER_LIMITS[tier];
    const limitsMap: Record<string, any> = {};

    for (const [curr, config] of Object.entries(tierLimits)) {
      const txDaily = await this.pool.query(
        `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_transfer_cents
         FROM transfers
         WHERE user_id = $1
           AND source_currency = $2
           AND status = 'COMPLETED'
           AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC');`,
        [userId, curr]
      );

      const exDaily = await this.pool.query(
        `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_exchange_cents
         FROM exchange_quotes
         WHERE user_id = $1
           AND from_currency = $2
           AND used = true
           AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC');`,
        [userId, curr]
      );

      const txMonthly = await this.pool.query(
        `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_transfer_cents
         FROM transfers
         WHERE user_id = $1
           AND source_currency = $2
           AND status = 'COMPLETED'
           AND created_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC');`,
        [userId, curr]
      );

      const exMonthly = await this.pool.query(
        `SELECT COALESCE(SUM(source_amount_cents), 0)::text AS total_exchange_cents
         FROM exchange_quotes
         WHERE user_id = $1
           AND from_currency = $2
           AND used = true
           AND created_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC');`,
        [userId, curr]
      );

      const currentDailyUsageCents =
        BigInt(txDaily.rows[0]?.total_transfer_cents || '0') +
        BigInt(exDaily.rows[0]?.total_exchange_cents || '0');

      const currentMonthlyUsageCents =
        BigInt(txMonthly.rows[0]?.total_transfer_cents || '0') +
        BigInt(exMonthly.rows[0]?.total_exchange_cents || '0');

      limitsMap[curr] = {
        perTransactionLimitCents: config.perTransactionLimitCents,
        dailyLimitCents: config.dailyLimitCents,
        monthlyLimitCents: config.monthlyLimitCents,
        currentDailyUsageCents,
        currentMonthlyUsageCents
      };
    }

    return { tier, limits: limitsMap };
  }
}
