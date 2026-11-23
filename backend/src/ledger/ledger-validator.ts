// Double-Entry Ledger Mathematical Invariant Validator
// Enforces: Sum(Debits) === Sum(Credits) per currency in every Journal Entry

export interface LedgerPostingValidationEntry {
  amountCents: string | bigint | number;
  direction: 'DEBIT' | 'CREDIT' | string;
  currency: string;
  accountCode: string;
}

export interface JournalEntryValidationInput {
  transactionRef: string;
  type?: string;
  description?: string;
  postings: LedgerPostingValidationEntry[];
}

export interface AccountBalanceValidationInfo {
  currency: string;
  allowNegative: boolean;
  type?: string;
  currentBalanceCents?: bigint;
}

export class LedgerValidationError extends Error {
  public details: Record<string, any>;

  constructor(message: string, details: Record<string, any> = {}) {
    super(message);
    this.name = 'LedgerValidationError';
    this.details = details;
  }
}

export class LedgerValidator {
  /**
   * Validates that an atomic journal entry strictly complies with double-entry invariants.
   * @param journalEntry - { transactionRef, type, description, postings: [...] }
   * @param currentAccountBalances - accountCode -> { currentBalance, allowNegative, type, currency }
   */
  static validateJournalEntry(
    journalEntry: JournalEntryValidationInput,
    currentAccountBalances: Map<string, AccountBalanceValidationInfo> = new Map()
  ): boolean {
    if (!journalEntry.transactionRef) {
      throw new LedgerValidationError('Journal entry must have a unique transactionRef');
    }

    if (!Array.isArray(journalEntry.postings) || journalEntry.postings.length < 2) {
      throw new LedgerValidationError(
        'Journal entry must contain at least two postings to satisfy double-entry accounting',
        {
          postingsCount: journalEntry.postings?.length || 0
        }
      );
    }

    // Currency -> { debits: BigInt, credits: BigInt }
    const currencyTotals = new Map<string, { debits: bigint; credits: bigint }>();

    for (let i = 0; i < journalEntry.postings.length; i++) {
      const p = journalEntry.postings[i];
      const amount = BigInt(p.amountCents);

      if (amount <= 0n) {
        throw new LedgerValidationError(
          `Posting at index ${i} has non-positive amount: ${p.amountCents}. All amounts must be strictly > 0`,
          {
            index: i,
            amountCents: p.amountCents
          }
        );
      }

      if (!['DEBIT', 'CREDIT'].includes(p.direction)) {
        throw new LedgerValidationError(`Invalid posting direction: ${p.direction}`, { index: i });
      }

      const cur = p.currency;
      if (!currencyTotals.has(cur)) {
        currencyTotals.set(cur, { debits: 0n, credits: 0n });
      }

      const totals = currencyTotals.get(cur)!;
      if (p.direction === 'DEBIT') {
        totals.debits += amount;
      } else {
        totals.credits += amount;
      }

      // Check account negative balance restriction
      if (currentAccountBalances.has(p.accountCode)) {
        const acct = currentAccountBalances.get(p.accountCode)!;
        if (acct.currency !== p.currency) {
          throw new LedgerValidationError(
            `Currency mismatch on account ${p.accountCode}: account is ${acct.currency}, posting is ${p.currency}`
          );
        }

        // For Liabilities (customer wallets):
        // DEBIT decreases liability balance (withdrawal/transfer), CREDIT increases liability (deposit)
        // If current balance - debit < 0, reject immediately!
        if (!acct.allowNegative && p.direction === 'DEBIT') {
          const currentBal = BigInt(acct.currentBalanceCents || 0n);
          if (currentBal < amount) {
            throw new LedgerValidationError(
              `Insufficient balance on account ${p.accountCode}: current ${currentBal}, required debit ${amount}`,
              { accountCode: p.accountCode, currentBalance: currentBal.toString(), requiredDebit: amount.toString() }
            );
          }
        }
      }
    }

    // Verify mathematical equality: Sum(Debit) === Sum(Credit) per currency
    for (const [cur, totals] of currencyTotals.entries()) {
      if (totals.debits !== totals.credits) {
        const imbalance = totals.debits - totals.credits;
        throw new LedgerValidationError(
          `Double-entry imbalance detected in currency ${cur}: Debits (${totals.debits}) != Credits (${totals.credits}). Net delta: ${imbalance}`,
          {
            currency: cur,
            debits: totals.debits.toString(),
            credits: totals.credits.toString(),
            imbalance: imbalance.toString()
          }
        );
      }
    }

    return true;
  }
}
