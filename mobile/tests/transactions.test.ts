import test from 'node:test';
import assert from 'node:assert/strict';
import { TransactionsApi } from '../src/services/api/transactions.api.js';
import { apiClient } from '../src/services/api/client.js';

test('Transactions API 1: listTransactions calls GET /api/transactions with params and unwraps pagination', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';
  let interceptedConfig: any = null;

  apiClient.get = async (url, config) => {
    interceptedUrl = url;
    interceptedConfig = config;
    return {
      data: {
        transactions: [
          {
            id: 'tx-101',
            type: 'DEPOSIT',
            direction: 'INCOMING',
            currency: 'USD',
            amountCents: '10000',
            formatted: '100.00',
            feeCents: '0',
            formattedFee: '0.00',
            status: 'COMPLETED',
            description: 'Direct Bank Deposit',
            reference: 'dep_ref_101',
            createdAt: '2026-11-28T02:00:00.000Z',
            metadata: { depositRef: 'dep_ref_101' }
          },
          {
            id: 'tx-102',
            type: 'EXCHANGE',
            direction: 'OUTGOING',
            currency: 'USD',
            amountCents: '5000',
            formatted: '50.00',
            feeCents: '25',
            formattedFee: '0.25',
            status: 'COMPLETED',
            description: 'Converted USD to EUR',
            reference: 'ex_ref_102',
            createdAt: '2026-11-28T01:50:00.000Z',
            metadata: { fromCurrency: 'USD', toCurrency: 'EUR', exchangeRate: '0.92' }
          }
        ],
        pagination: {
          total: 2,
          limit: 20,
          offset: 0,
          hasMore: false
        }
      }
    };
  };

  try {
    const result = await TransactionsApi.listTransactions({
      type: 'DEPOSIT',
      currency: 'USD',
      status: 'COMPLETED',
      limit: 10,
      offset: 0
    });

    assert.equal(interceptedUrl, '/api/transactions');
    assert.deepEqual(interceptedConfig?.params, {
      type: 'DEPOSIT',
      currency: 'USD',
      status: 'COMPLETED',
      limit: 10,
      offset: 0
    });

    assert.equal(result.transactions.length, 2);
    assert.equal(result.pagination.total, 2);
    assert.equal(result.pagination.hasMore, false);
    assert.equal(result.transactions[0].id, 'tx-101');
    assert.equal(result.transactions[0].type, 'DEPOSIT');
    assert.equal(result.transactions[0].formatted, '100.00');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Transactions API 2: getTransactionById calls GET /api/transactions/:id and returns single record', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';

  apiClient.get = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        id: 'tx-202',
        type: 'TRANSFER',
        direction: 'OUTGOING',
        currency: 'USD',
        amountCents: '2500',
        formatted: '25.00',
        feeCents: '50',
        formattedFee: '0.50',
        status: 'COMPLETED',
        description: 'Transfer to Alice Smith',
        reference: 'Dinner Split',
        createdAt: '2026-11-28T03:00:00.000Z',
        metadata: {
          counterpartyName: 'Alice Smith',
          counterpartyType: 'BANK',
          counterpartyIdentifier: 'US123456789'
        }
      }
    };
  };

  try {
    const tx = await TransactionsApi.getTransactionById('tx-202');
    assert.equal(interceptedUrl, '/api/transactions/tx-202');
    assert.equal(tx.id, 'tx-202');
    assert.equal(tx.type, 'TRANSFER');
    assert.equal(tx.direction, 'OUTGOING');
    assert.equal(tx.amountCents, '2500');
    assert.equal(tx.formatted, '25.00');
    assert.equal(tx.metadata?.counterpartyName, 'Alice Smith');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Transactions API 3: getTransactionById normalizes 404 Not Found cleanly', async () => {
  const originalGet = apiClient.get;

  apiClient.get = async () => {
    const error: any = new Error('Request failed with status code 404');
    error.isAxiosError = true;
    error.response = {
      status: 404,
      data: {
        statusCode: 404,
        message: 'NOT_FOUND: Transaction not found'
      }
    };
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await TransactionsApi.getTransactionById('non-existent-uuid');
      },
      (err: any) => {
        assert.equal(err.statusCode, 404);
        assert.ok(err.message.includes('not found') || err.message.includes('NOT_FOUND'));
        return true;
      }
    );
  } finally {
    apiClient.get = originalGet;
  }
});

test('Transactions API 4: Network failure during listTransactions normalizes to network error', async () => {
  const originalGet = apiClient.get;

  apiClient.get = async () => {
    const error: any = new Error('Network Error');
    error.isAxiosError = true;
    error.code = 'ECONNABORTED';
    throw error;
  };

  try {
    await assert.rejects(
      async () => {
        await TransactionsApi.listTransactions();
      },
      (err: any) => {
        assert.equal(err.isNetworkError, true);
        return true;
      }
    );
  } finally {
    apiClient.get = originalGet;
  }
});
