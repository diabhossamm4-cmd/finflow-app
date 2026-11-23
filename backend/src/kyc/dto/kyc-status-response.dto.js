import { formatMinorUnits } from '../kyc.constants.js';

export class KycStatusResponseDto {
  static format(status, tier, documentType, documentRef, limitsMap) {
    let maskedRef = null;
    if (documentRef && typeof documentRef === 'string') {
      const trimmed = documentRef.trim();
      if (trimmed.length > 4) {
        maskedRef = trimmed.slice(0, 1) + '*'.repeat(Math.max(trimmed.length - 4, 3)) + trimmed.slice(-3);
      } else {
        maskedRef = '****';
      }
    }

    const formattedLimits = {};

    for (const [curr, lim] of Object.entries(limitsMap)) {
      const perTx = BigInt(lim.perTransactionLimitCents ?? 0n);
      const daily = BigInt(lim.dailyLimitCents ?? 0n);
      const monthly = BigInt(lim.monthlyLimitCents ?? 0n);
      const dailyUsage = BigInt(lim.currentDailyUsageCents ?? 0n);
      const monthlyUsage = BigInt(lim.currentMonthlyUsageCents ?? 0n);

      const remDaily = daily > dailyUsage ? daily - dailyUsage : 0n;
      const remMonthly = monthly > monthlyUsage ? monthly - monthlyUsage : 0n;

      formattedLimits[curr] = {
        currency: curr,
        perTransactionLimitCents: perTx.toString(),
        dailyLimitCents: daily.toString(),
        monthlyLimitCents: monthly.toString(),
        currentDailyUsageCents: dailyUsage.toString(),
        currentMonthlyUsageCents: monthlyUsage.toString(),
        remainingDailyCents: remDaily.toString(),
        remainingMonthlyCents: remMonthly.toString(),
        formattedPerTransactionLimit: formatMinorUnits(perTx),
        formattedDailyLimit: formatMinorUnits(daily),
        formattedMonthlyLimit: formatMinorUnits(monthly),
        formattedRemainingDaily: formatMinorUnits(remDaily),
        formattedRemainingMonthly: formatMinorUnits(remMonthly)
      };
    }

    return {
      status,
      kyc_status: status,
      kycStatus: status,
      tier,
      documentType: documentType || null,
      documentRefMasked: maskedRef,
      limits: formattedLimits
    };
  }
}
