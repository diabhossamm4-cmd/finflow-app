import crypto from 'node:crypto';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { IdempotencyService } from './idempotency.service.js';
import { LedgerValidator, LedgerValidationError } from './ledger-validator.js';

export class LedgerService {
  constructor(logger, prisma, idempotency) {
    this.logger = logger;
    this.prisma = prisma;
    this.idempotency = idempotency;
    this.accounts = new Map();
    this.journalEntries = new Map();
    this.postings = [];
    this.logger.setContext('LedgerService');
  }

  async createAccount(dto) {
    if (this.accounts.has(dto.code)) {
      throw new Error(`Ledger account with code '${dto.code}' already exists`);
    }

    const account = {
      id: crypto.randomUUID(),
      code: dto.code,
      name: dto.name,
      type: dto.type,
      currency: dto.currency,
      currentBalanceCents: 0n,
      allowNegative: dto.allowNegative ?? (dto.type !== 'LIABILITY'),
      createdAt: new Date()
    };

    this.accounts.set(dto.code, account);
    this.logger.log(`Created ledger account: ${dto.code} (${dto.type} ${dto.currency})`);

    return this.mapAccountToDto(account);
  }

  async getAccount(code) {
    const acct = this.accounts.get(code);
    return acct ? this.mapAccountToDto(acct) : null;
  }

  async recordJournalEntry(dto, idempotencyKey, userId) {
    // 1. Idempotency Gate
    if (idempotencyKey && userId) {
      const check = await this.idempotency.acquireLock(userId, idempotencyKey, '/ledger/journal-entry', dto);
      if (check.isCached) {
        return check.responseBody;
      }
    }

    try {
      // 2. Check for duplicate transactionRef
      if (this.journalEntries.has(dto.transactionRef)) {
        throw new Error(`Journal entry with transactionRef '${dto.transactionRef}' already exists`);
      }

      // 3. Acquire Row-Level Locks & Retrieve Current State
      const affectedAccountCodes = [...new Set(dto.postings.map(p => p.accountCode))];
      const accountSnapshots = new Map();

      for (const code of affectedAccountCodes) {
        const acct = this.accounts.get(code);
        if (!acct) {
          throw new Error(`Referenced ledger account does not exist: ${code}`);
        }
        await this.prisma.acquireRowLock('ledger_accounts', 'code', code);
        accountSnapshots.set(code, {
          currency: acct.currency,
          allowNegative: acct.allowNegative,
          currentBalanceCents: acct.currentBalanceCents,
          type: acct.type
        });
      }

      // 4. Mathematical Double-Entry Validation
      LedgerValidator.validateJournalEntry(dto, accountSnapshots);

      // 5. ATOMIC EXECUTION: Update Balances & Append to Ledger
      const entryId = crypto.randomUUID();
      const entryTimestamp = new Date();
      const newPostings = [];

      for (const p of dto.postings) {
        const acct = this.accounts.get(p.accountCode);
        const amount = BigInt(p.amountCents);

        if (acct.type === 'ASSET' || acct.type === 'EXPENSE') {
          if (p.direction === 'DEBIT') {
            acct.currentBalanceCents += amount;
          } else {
            acct.currentBalanceCents -= amount;
          }
        } else {
          if (p.direction === 'CREDIT') {
            acct.currentBalanceCents += amount;
          } else {
            acct.currentBalanceCents -= amount;
          }
        }

        const posting = {
          id: crypto.randomUUID(),
          journalEntryId: entryId,
          accountCode: p.accountCode,
          direction: p.direction,
          amountCents: amount,
          currency: p.currency,
          createdAt: entryTimestamp
        };

        newPostings.push(posting);
        this.postings.push(posting);
      }

      const entry = {
        id: entryId,
        transactionRef: dto.transactionRef,
        type: dto.type,
        description: dto.description,
        timestamp: entryTimestamp,
        metadata: dto.metadata,
        postings: newPostings
      };

      this.journalEntries.set(dto.transactionRef, entry);

      const result = {
        id: entryId,
        transactionRef: dto.transactionRef,
        type: dto.type,
        description: dto.description,
        timestamp: entryTimestamp.toISOString(),
        postingsCount: newPostings.length,
        currencies: [...new Set(dto.postings.map(p => p.currency))]
      };

      if (idempotencyKey && userId) {
        await this.idempotency.markComplete(userId, idempotencyKey, 201, result);
      }

      this.logger.log(`Recorded atomic journal entry: ${dto.transactionRef} (${dto.type}) with ${newPostings.length} postings`);
      return result;
    } catch (err) {
      if (idempotencyKey && userId) {
        await this.idempotency.markFailed(userId, idempotencyKey);
      }
      throw err;
    }
  }

  async getAccountPostings(accountCode) {
    return this.postings.filter(p => p.accountCode === accountCode);
  }

  mapAccountToDto(account) {
    return {
      id: account.id,
      code: account.code,
      name: account.name,
      type: account.type,
      currency: account.currency,
      currentBalanceCents: account.currentBalanceCents.toString(),
      allowNegative: account.allowNegative,
      createdAt: account.createdAt.toISOString()
    };
  }
}
