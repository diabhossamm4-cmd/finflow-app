import test from 'node:test';
import assert from 'node:assert/strict';
import { LedgerValidator, LedgerValidationError } from '../src/ledger/ledger-validator.js';
import { SYSTEM_ACCOUNTS } from '../src/ledger/ledger.constants.js';

test('Double-Entry: Valid Deposit Journal Entry balances perfectly', () => {
  const userId = 'u_123';
  const currency = 'USD';
  const depositAmount = 10000n; // $100.00

  // Deposit:
  // DEBIT Bank Asset (cash increased)
  // CREDIT User Liability (we owe user $100.00)
  const journalEntry = {
    transactionRef: 'dep_001',
    type: 'DEPOSIT',
    description: 'Initial deposit',
    postings: [
      {
        accountCode: SYSTEM_ACCOUNTS.BANK_SETTLEMENT(currency),
        direction: 'DEBIT',
        amountCents: depositAmount,
        currency
      },
      {
        accountCode: SYSTEM_ACCOUNTS.CUSTOMER_WALLET(userId, currency),
        direction: 'CREDIT',
        amountCents: depositAmount,
        currency
      }
    ]
  };

  assert.equal(LedgerValidator.validateJournalEntry(journalEntry), true);
});

test('Double-Entry: Unbalanced Entry (Single-entry attempt) is strictly rejected', () => {
  const journalEntry = {
    transactionRef: 'fraud_001',
    type: 'DEPOSIT',
    description: 'Unbalanced money creation attempt',
    postings: [
      {
        accountCode: 'LIABILITY:USER:u_123:USD',
        direction: 'CREDIT',
        amountCents: 50000n, // $500.00 created out of thin air
        currency: 'USD'
      }
    ]
  };

  assert.throws(() => {
    LedgerValidator.validateJournalEntry(journalEntry);
  }, LedgerValidationError);
});

test('Double-Entry: Debit != Credit imbalance is rejected with delta report', () => {
  const journalEntry = {
    transactionRef: 'imbalance_001',
    type: 'TRANSFER',
    description: 'Debit and credit mismatch',
    postings: [
      {
        accountCode: 'ASSET:BANK:USD',
        direction: 'DEBIT',
        amountCents: 10000n,
        currency: 'USD'
      },
      {
        accountCode: 'LIABILITY:USER:u_1:USD',
        direction: 'CREDIT',
        amountCents: 9000n, // Missing 1000 cents!
        currency: 'USD'
      }
    ]
  };

  assert.throws(() => {
    LedgerValidator.validateJournalEntry(journalEntry);
  }, (err) => {
    assert.ok(err instanceof LedgerValidationError);
    assert.ok(err.message.includes('Double-entry imbalance detected in currency USD'));
    assert.equal(err.details.imbalance, '1000');
    return true;
  });
});

test('Double-Entry: Zero or negative amounts are rejected', () => {
  const journalEntry = {
    transactionRef: 'zero_001',
    type: 'DEPOSIT',
    description: 'Zero amount posting',
    postings: [
      { accountCode: 'ASSET:BANK:USD', direction: 'DEBIT', amountCents: 0n, currency: 'USD' },
      { accountCode: 'LIABILITY:USER:u_1:USD', direction: 'CREDIT', amountCents: 0n, currency: 'USD' }
    ]
  };

  assert.throws(() => {
    LedgerValidator.validateJournalEntry(journalEntry);
  }, /non-positive amount/);
});

test('Double-Entry: Multi-Currency FX Conversion is balanced across clearing legs', () => {
  // Exchange 100 USD for 92 EUR with 0.50 USD Fee:
  // Leg 1 (USD):
  //   DEBIT User USD Liability: 10000 cents (User gives up 100 USD)
  //   CREDIT Fee Revenue USD: 50 cents (Platform earns 0.50 USD fee)
  //   CREDIT FX Clearing USD: 9950 cents (Net 99.50 USD into clearing)
  //   -> USD Total: Debits = 10000, Credits = 50 + 9950 = 10000 (BALANCED)
  //
  // Leg 2 (EUR):
  //   DEBIT FX Clearing EUR: 9154 cents (EUR out of clearing at 0.92 rate)
  //   CREDIT User EUR Liability: 9154 cents (User receives 91.54 EUR)
  //   -> EUR Total: Debits = 9154, Credits = 9154 (BALANCED)

  const journalEntry = {
    transactionRef: 'fx_swap_001',
    type: 'EXCHANGE',
    description: 'USD to EUR Conversion with 0.5% Fee',
    postings: [
      // USD Leg
      { accountCode: 'LIABILITY:USER:u_1:USD', direction: 'DEBIT', amountCents: 10000n, currency: 'USD' },
      { accountCode: 'REVENUE:FEE:USD', direction: 'CREDIT', amountCents: 50n, currency: 'USD' },
      { accountCode: 'CLEARING:FX:USD', direction: 'CREDIT', amountCents: 9950n, currency: 'USD' },
      // EUR Leg
      { accountCode: 'CLEARING:FX:EUR', direction: 'DEBIT', amountCents: 9154n, currency: 'EUR' },
      { accountCode: 'LIABILITY:USER:u_1:EUR', direction: 'CREDIT', amountCents: 9154n, currency: 'EUR' }
    ]
  };

  assert.equal(LedgerValidator.validateJournalEntry(journalEntry), true);
});

test('Double-Entry: Customer Account negative balance check blocks overdrafts', () => {
  const accountBalances = new Map();
  accountBalances.set('LIABILITY:USER:u_broke:USD', {
    currency: 'USD',
    allowNegative: false,
    currentBalanceCents: 2000n // User only has $20.00
  });

  const journalEntry = {
    transactionRef: 'trf_overdraft',
    type: 'TRANSFER',
    description: 'Attempt to transfer $50 when user only has $20',
    postings: [
      { accountCode: 'LIABILITY:USER:u_broke:USD', direction: 'DEBIT', amountCents: 5000n, currency: 'USD' },
      { accountCode: 'CLEARING:TRANSFER:USD', direction: 'CREDIT', amountCents: 5000n, currency: 'USD' }
    ]
  };

  assert.throws(() => {
    LedgerValidator.validateJournalEntry(journalEntry, accountBalances);
  }, (err) => {
    assert.ok(err instanceof LedgerValidationError);
    assert.ok(err.message.includes('Insufficient balance'));
    return true;
  });
});
