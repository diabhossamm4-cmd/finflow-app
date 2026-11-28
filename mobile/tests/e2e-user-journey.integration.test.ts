import test from 'node:test';
import assert from 'node:assert/strict';
import { useAuthStore } from '../src/stores/auth-store.js';
import { TokenStorage } from '../src/services/storage/token-storage.js';
import { WalletApi } from '../src/services/api/wallet.api.js';
import { ExchangeApi } from '../src/services/api/exchange.api.js';
import { BeneficiaryApi } from '../src/services/api/beneficiary.api.js';
import { TransferApi } from '../src/services/api/transfer.api.js';
import {
  FinancialRecoveryStorage,
  FINFLOW_RECOVERY_KEY
} from '../src/services/storage/financial-recovery-storage.js';
import { RecoveryCoordinator } from '../src/services/recovery/recovery-coordinator.js';
import { NetworkConnectivity } from '../src/services/network/network-connectivity.js';
import { apiClient } from '../src/services/api/client.js';
import { FinancialLockError } from '../src/utils/financial-errors.js';
import { mapErrorToUserFacing } from '../src/utils/ui-error-mapper.js';

// In-Memory SecureStore Provider for isolated E2E state
class MockSecureStore {
  constructor() {
    this.storage = new Map();
  }

  async getItemAsync(key) {
    return this.storage.get(key) || null;
  }

  async setItemAsync(key, value) {
    this.storage.set(key, value);
  }

  async deleteItemAsync(key) {
    this.storage.delete(key);
  }

  clear() {
    this.storage.clear();
  }
}

const mockStore = new MockSecureStore();

test('E2E Customer Journey: Full financial lifecycle from registration to recovery and teardown', async (t) => {
  // Inject mock secure storage and initialize Turn-0 startup gate
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  FinancialRecoveryStorage.resetForTesting();
  FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
  mockStore.clear();
  await FinancialRecoveryStorage.initializeOnAppStartup();
  await TokenStorage.clearTokens();

  // Mock server state
  let currentBalances = {
    USD: 0n,
    EUR: 0n,
    GBP: 0n,
    EGP: 0n
  };
  const beneficiaries = [];
  const transfers = [];
  let userSession = null;

  // Intercept apiClient.post and apiClient.get to simulate the authoritative backend
  const originalPost = apiClient.post;
  const originalGet = apiClient.get;
  const httpLog = [];

  apiClient.post = async (url, data, config) => {
    httpLog.push({ method: 'POST', url, data, headers: config?.headers });

    // 1. Auth Register
    if (url === '/api/auth/register') {
      userSession = {
        user: {
          id: 'usr_e2e_001',
          email: data.email,
          fullName: data.fullName,
          kycTier: 'TIER_1'
        },
        tokens: {
          accessToken: 'jwt_mock_access_e2e',
          refreshToken: 'rt_mock_refresh_e2e'
        }
      };
      return { data: userSession };
    }

    // 2. Deposit
    if (url === '/api/wallet/deposit') {
      const amount = BigInt(data.amountCents);
      currentBalances[data.currency] = (currentBalances[data.currency] || 0n) + amount;
      return {
        data: {
          success: true,
          transactionRef: 'dep_ref_001',
          currency: data.currency,
          depositedAmountCents: String(amount),
          currentBalanceCents: String(currentBalances[data.currency]),
          walletId: 'wlt_001',
          status: 'COMPLETED'
        }
      };
    }

    // 3. Exchange Quote
    if (url === '/api/exchange/quote') {
      return {
        data: {
          quoteId: 'qte_e2e_123',
          fromCurrency: data.fromCurrency,
          toCurrency: data.toCurrency,
          sourceAmountCents: data.sourceAmountCents,
          targetAmountCents: '9200', // 100 USD -> 92 EUR
          rate: '0.920000',
          feeCents: '50',
          netSourceCents: '9950',
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 60000).toISOString()
        }
      };
    }

    // 4. Exchange Execution
    if (url === '/api/exchange') {
      currentBalances.USD -= 10000n;
      currentBalances.EUR += 9200n;
      return {
        data: {
          success: true,
          exchangeId: 'ex_001',
          quoteId: data.quoteId,
          fromCurrency: 'USD',
          toCurrency: 'EUR',
          debitedCents: '10000',
          creditedCents: '9200',
          feeCents: '50',
          rate: '0.920000',
          status: 'COMPLETED',
          timestamp: new Date().toISOString()
        }
      };
    }

    // 5. Beneficiary Create
    if (url === '/api/beneficiaries') {
      const newBen = {
        id: `ben_${beneficiaries.length + 1}`,
        name: data.name,
        type: data.type,
        currency: data.currency,
        accountIdentifier: data.accountNumber || data.email,
        createdAt: new Date().toISOString()
      };
      beneficiaries.push(newBen);
      return {
        data: {
          success: true,
          beneficiary: newBen
        }
      };
    }

    // 6. Transfer Execute
    if (url === '/api/transfers') {
      if (data.pin !== '1234') {
        const err = new Error('Invalid 4-digit security PIN');
        err.isAxiosError = true;
        err.response = { status: 400, data: { code: 'INVALID_PIN', message: 'Invalid 4-digit security PIN' } };
        throw err;
      }
      const fee = 50n;
      const amount = BigInt(data.amountCents);
      currentBalances[data.currency] -= (amount + fee);
      const tx = {
        id: `tx_${transfers.length + 1}`,
        userId: 'usr_e2e_001',
        beneficiaryId: data.beneficiaryId,
        beneficiaryName: 'Landlord Rent',
        currency: data.currency,
        sourceCurrency: data.currency,
        targetCurrency: data.currency,
        amountCents: String(amount),
        feeCents: String(fee),
        targetAmountCents: String(amount),
        exchangeRate: '1.0',
        status: 'COMPLETED',
        reference: data.reference,
        idempotencyKey: config?.headers?.['Idempotency-Key'] || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      transfers.push(tx);
      return {
        data: {
          success: true,
          transfer: tx,
          balances: [
            { currency: 'USD', amountCents: String(currentBalances.USD), amount_cents: Number(currentBalances.USD) }
          ]
        }
      };
    }

    throw new Error(`Unhandled POST url: ${url}`);
  };

  apiClient.get = async (url, config) => {
    httpLog.push({ method: 'GET', url, headers: config?.headers });

    if (url === '/api/wallet') {
      return {
        data: {
          walletId: 'wlt_001',
          userId: 'usr_e2e_001',
          status: 'ACTIVE',
          balances: [
            { currency: 'USD', amountCents: String(currentBalances.USD), formatted: '0.00' },
            { currency: 'EUR', amountCents: String(currentBalances.EUR), formatted: '0.00' },
            { currency: 'GBP', amountCents: String(currentBalances.GBP), formatted: '0.00' },
            { currency: 'EGP', amountCents: String(currentBalances.EGP), formatted: '0.00' }
          ]
        }
      };
    }

    if (url === '/api/exchange/rates') {
      return {
        data: {
          'USD/EUR': '0.920000',
          'EUR/USD': '1.086957',
          'USD/GBP': '0.780000',
          'USD/EGP': '48.500000'
        }
      };
    }

    if (url === '/api/beneficiaries') {
      return {
        data: {
          success: true,
          beneficiaries
        }
      };
    }

    throw new Error(`Unhandled GET url: ${url}`);
  };

  try {
    // -------------------------------------------------------------------------
    // Step 1: User Registration & Session Initialization
    // -------------------------------------------------------------------------
    await t.test('Step 1: User Registration & Session Setup', async () => {
      const res = await apiClient.post('/api/auth/register', {
        email: 'customer@finflow.test',
        fullName: 'Jane Customer',
        password: 'Password123!',
        pin: '1234'
      });

      assert.equal(res.data.user.email, 'customer@finflow.test');
      await TokenStorage.setTokens({
        accessToken: res.data.tokens.accessToken,
        refreshToken: res.data.tokens.refreshToken
      });

      const token = await TokenStorage.getAccessToken();
      assert.equal(token, 'jwt_mock_access_e2e', 'User tokens must be securely stored');
    });

    // -------------------------------------------------------------------------
    // Step 2: Initial Multi-Currency Wallet Verification
    // -------------------------------------------------------------------------
    await t.test('Step 2: Initial Wallet Balances are Zeroed', async () => {
      const wallet = await WalletApi.getWallet();
      assert.ok(Array.isArray(wallet.balances));
      const usdBalance = wallet.balances.find((b) => b.currency === 'USD');
      assert.equal(usdBalance?.amountCents, '0');
    });

    // -------------------------------------------------------------------------
    // Step 3: Guarded Deposit of $500.00 USD and Rule 5 Invariant
    // -------------------------------------------------------------------------
    await t.test('Step 3: Guarded Deposit of $500.00 USD and Rule 5 Invariant', async () => {
      const depositRes = await WalletApi.executeGuardedDeposit(
        { amountCents: '50000', currency: 'USD' },
        'idem_dep_001'
      );

      assert.equal(depositRes.status, 'COMPLETED');
      assert.equal(depositRes.depositedAmountCents, '50000');
      assert.equal(currentBalances.USD, 50000n, 'USD balance must be 500.00 USD');

      // Rule 5: Deposit retains record due to unstandardized backend contract
      const pendingRecord = FinancialRecoveryStorage.getPersistedRecord();
      assert.ok(pendingRecord, 'Per Rule 5, deposit retains record in storage');
      assert.equal(pendingRecord.idempotencyKey, 'idem_dep_001');
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), true, 'Mutation lock is active per Rule 5');

      // Reconcile/retire deposit record so subsequent journey steps can proceed cleanly
      await mockStore.deleteItemAsync(FINFLOW_RECOVERY_KEY);
      FinancialRecoveryStorage.resetForTesting();
      FinancialRecoveryStorage.setSecureStoreProvider(mockStore);
      await FinancialRecoveryStorage.initializeOnAppStartup();
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), false, 'Mutation lock cleared for next step');
    });

    // -------------------------------------------------------------------------
    // Step 4: Currency Exchange Rates & Guaranteed Quote
    // -------------------------------------------------------------------------
    let quote;
    await t.test('Step 4: Live Rates and Quote Creation', async () => {
      const rates = await ExchangeApi.getRates();
      assert.ok(rates['USD/EUR'], 'USD/EUR rate must be available');

      quote = await ExchangeApi.createQuote({
        fromCurrency: 'USD',
        toCurrency: 'EUR',
        sourceAmountCents: '10000' // Swap $100 USD -> EUR
      });

      assert.equal(quote.quoteId, 'qte_e2e_123');
      assert.equal(quote.targetAmountCents, '9200');
    });

    // -------------------------------------------------------------------------
    // Step 5: Guarded Currency Exchange Execution
    // -------------------------------------------------------------------------
    await t.test('Step 5: Guarded Exchange Execution', async () => {
      const exchangeRes = await ExchangeApi.executeGuardedExchange(
        { quoteId: quote.quoteId },
        'idem_swap_001'
      );

      assert.equal(exchangeRes.status, 'COMPLETED');
      assert.equal(currentBalances.USD, 40000n, 'USD must be reduced by 100.00');
      assert.equal(currentBalances.EUR, 9200n, 'EUR must be credited by 92.00');

      // Invariant: Exchange successfully matches quoteId and retires cleanly
      assert.equal(FinancialRecoveryStorage.getPersistedRecord(), null);
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
    });

    // -------------------------------------------------------------------------
    // Step 6: Beneficiary Registration
    // -------------------------------------------------------------------------
    let createdBen;
    await t.test('Step 6: Beneficiary Directory Registration', async () => {
      createdBen = await BeneficiaryApi.create({
        name: 'Landlord Rent',
        type: 'BANK',
        currency: 'USD',
        accountNumber: 'US89370400440532013000'
      });

      assert.ok(createdBen.id);
      assert.equal(createdBen.name, 'Landlord Rent');

      const directory = await BeneficiaryApi.list();
      assert.equal(directory.length, 1);
      assert.equal(directory[0].name, 'Landlord Rent');
    });

    // -------------------------------------------------------------------------
    // Step 7: Guarded Outbound Transfer with 4-Digit Security PIN
    // -------------------------------------------------------------------------
    await t.test('Step 7: Guarded Outbound Transfer with PIN', async () => {
      const txRes = await TransferApi.executeGuardedTransfer(
        {
          beneficiaryId: createdBen.id,
          currency: 'USD',
          amountCents: '5000', // $50.00
          pin: '1234',
          reference: 'Rent Payment'
        },
        'idem_tx_001'
      );

      assert.equal(txRes.success, true);
      assert.equal(txRes.transfer.amountCents, '5000');
      assert.equal(txRes.transfer.feeCents, '50');
      assert.equal(currentBalances.USD, 34950n, 'USD must be 40000 - 5050 = 34950 cents');

      // Transfer retired cleanly on matching response identity
      assert.equal(FinancialRecoveryStorage.getPersistedRecord(), null);
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
    });

    // -------------------------------------------------------------------------
    // Step 8: Network Disruption & Durable Recovery Lifecycle
    // -------------------------------------------------------------------------
    await t.test('Step 8: Interrupted Mutation and Recovery Lifecycle', async () => {
      // Inject failure on next HTTP dispatch to simulate transport disconnect
      const failNextTransfer = apiClient.post;
      apiClient.post = async (url, data, config) => {
        if (url === '/api/transfers') {
          const netErr = new Error('Network Error: TCP Connection Dropped');
          netErr.isAxiosError = true;
          netErr.response = undefined;
          throw netErr;
        }
        return failNextTransfer(url, data, config);
      };

      // Attempt transfer: must fail with network error while retaining durable record
      await assert.rejects(async () => {
        await TransferApi.executeGuardedTransfer(
          {
            beneficiaryId: createdBen.id,
            currency: 'USD',
            amountCents: '1000',
            pin: '1234',
            reference: 'Interrupted Transfer'
          },
          'idem_tx_interrupted_999'
        );
      });

      // Verify Turn-0 mutation lock is active
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), true);
      const pending = FinancialRecoveryStorage.getPersistedRecord();
      assert.ok(pending, 'Recovery record must be persisted in SecureStore');
      assert.equal(pending.idempotencyKey, 'idem_tx_interrupted_999');
      assert.equal(pending.pin, undefined, 'PIN must NEVER be in recovery record');

      // Subsequent mutation MUST be blocked by Turn-0 lock
      await assert.rejects(
        async () => {
          await WalletApi.executeGuardedDeposit(
            { amountCents: '1000', currency: 'USD' },
            'idem_dep_blocked'
          );
        },
        (err) => err instanceof FinancialLockError
      );

      // Restore network and execute recovery via RecoveryCoordinator with user-entered PIN
      apiClient.post = failNextTransfer;
      const recoveryOutcome = await RecoveryCoordinator.triggerRecovery('MANUAL_USER_RETRY', '1234');
      assert.equal(recoveryOutcome?.success, true);
      assert.equal(recoveryOutcome?.retired, true);

      // Verify recovery record is retired and lock released
      assert.equal(FinancialRecoveryStorage.getPersistedRecord(), null);
      assert.equal(FinancialRecoveryStorage.isMutationLocked(), false);
    });

    // -------------------------------------------------------------------------
    // Step 9: Error Sanitization Verification
    // -------------------------------------------------------------------------
    await t.test('Step 9: Technical Error Sanitization', () => {
      const leakedPrismaErr = {
        isAxiosError: true,
        response: {
          status: 500,
          data: {
            message: 'FATAL: PostgreSQL PrismaClientKnownRequestError: relation "balances" does not exist'
          }
        }
      };

      const userErr = mapErrorToUserFacing(leakedPrismaErr);
      assert.equal(userErr.title, 'Server Error');
      assert.equal(userErr.message.includes('Prisma'), false);
      assert.equal(userErr.message.includes('PostgreSQL'), false);
      assert.equal(userErr.message.includes('funds are safe'), true);
    });

    // -------------------------------------------------------------------------
    // Step 10: Secure Teardown & Logout
    // -------------------------------------------------------------------------
    await t.test('Step 10: Secure Teardown & Storage Purge', async () => {
      await TokenStorage.clearTokens();
      const token = await TokenStorage.getAccessToken();
      assert.equal(token, null, 'SecureStore tokens must be completely purged');
    });

  } finally {
    // Restore mocks
    apiClient.post = originalPost;
    apiClient.get = originalGet;
    await FinancialRecoveryStorage.resetForTesting();
    mockStore.clear();
  }
});
