import test from 'node:test';
import assert from 'node:assert/strict';
import { BeneficiaryApi } from '../src/services/api/beneficiary.api.js';
import { apiClient } from '../src/services/api/client.js';

test('Beneficiary API 1: list calls GET /api/beneficiaries and unwraps response envelope', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';

  apiClient.get = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        beneficiaries: [
          {
            id: 'ben-001',
            userId: 'user-001',
            name: 'Jane Doe Bank',
            type: 'BANK',
            accountIdentifier: 'US880001000200030004',
            country: 'USA',
            currency: 'USD',
            bankName: 'JPMorgan Chase',
            status: 'ACTIVE',
            createdAt: '2026-11-22T20:00:00.000Z',
            updatedAt: '2026-11-22T20:00:00.000Z'
          }
        ]
      }
    };
  };

  try {
    const list = await BeneficiaryApi.list();
    assert.equal(interceptedUrl, '/api/beneficiaries');
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'ben-001');
    assert.equal(list[0].name, 'Jane Doe Bank');
    assert.equal(list[0].type, 'BANK');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Beneficiary API 2: getById calls GET /api/beneficiaries/:id and unwraps single beneficiary', async () => {
  const originalGet = apiClient.get;
  let interceptedUrl = '';

  apiClient.get = async (url) => {
    interceptedUrl = url;
    return {
      data: {
        beneficiary: {
          id: 'ben-002',
          userId: 'user-001',
          name: 'Bob Peer',
          type: 'INTERNAL',
          accountIdentifier: 'bob@finflow.local',
          country: 'USA',
          currency: 'USD',
          bankName: null,
          status: 'ACTIVE',
          createdAt: '2026-11-22T20:00:00.000Z',
          updatedAt: '2026-11-22T20:00:00.000Z'
        }
      }
    };
  };

  try {
    const ben = await BeneficiaryApi.getById('ben-002');
    assert.equal(interceptedUrl, '/api/beneficiaries/ben-002');
    assert.equal(ben.id, 'ben-002');
    assert.equal(ben.name, 'Bob Peer');
    assert.equal(ben.type, 'INTERNAL');
  } finally {
    apiClient.get = originalGet;
  }
});

test('Beneficiary API 3: create calls POST /api/beneficiaries with BANK payload', async () => {
  const originalPost = apiClient.post;
  let interceptedUrl = '';
  let interceptedBody = null;

  apiClient.post = async (url, body) => {
    interceptedUrl = url;
    interceptedBody = body;
    return {
      data: {
        beneficiary: {
          id: 'ben-created-001',
          userId: 'user-001',
          name: body.name,
          type: body.type,
          accountIdentifier: body.accountIdentifier,
          country: body.country || 'USA',
          currency: body.currency,
          bankName: body.bankName,
          status: 'ACTIVE',
          createdAt: '2026-11-22T21:00:00.000Z',
          updatedAt: '2026-11-22T21:00:00.000Z'
        }
      }
    };
  };

  try {
    const created = await BeneficiaryApi.create({
      name: 'Alice Bank Corp',
      type: 'BANK',
      accountIdentifier: 'US12345678901234',
      currency: 'USD',
      bankName: 'Citibank',
      country: 'USA'
    });

    assert.equal(interceptedUrl, '/api/beneficiaries');
    assert.equal(interceptedBody.name, 'Alice Bank Corp');
    assert.equal(interceptedBody.type, 'BANK');
    assert.equal(created.id, 'ben-created-001');
    assert.equal(created.bankName, 'Citibank');
  } finally {
    apiClient.post = originalPost;
  }
});

test('Beneficiary API 4: create calls POST /api/beneficiaries with INTERNAL peer payload (email or UUID)', async () => {
  const originalPost = apiClient.post;
  let interceptedBody = null;

  apiClient.post = async (url, body) => {
    interceptedBody = body;
    return {
      data: {
        beneficiary: {
          id: 'ben-created-002',
          userId: 'user-001',
          name: body.name,
          type: 'INTERNAL',
          accountIdentifier: body.accountIdentifier,
          country: 'USA',
          currency: 'USD',
          bankName: null,
          status: 'ACTIVE',
          createdAt: '2026-11-22T21:00:00.000Z',
          updatedAt: '2026-11-22T21:00:00.000Z'
        }
      }
    };
  };

  try {
    const created = await BeneficiaryApi.create({
      name: 'Peer Receiver',
      type: 'INTERNAL',
      accountIdentifier: 'peer_user_123@finflow.local',
      currency: 'USD'
    });

    assert.equal(interceptedBody.name, 'Peer Receiver');
    assert.equal(interceptedBody.type, 'INTERNAL');
    assert.equal(interceptedBody.accountIdentifier, 'peer_user_123@finflow.local');
    assert.equal(created.type, 'INTERNAL');
    assert.equal(created.bankName, null);
  } finally {
    apiClient.post = originalPost;
  }
});

test('Beneficiary API 5: update calls PATCH /api/beneficiaries/:id with mutable fields', async () => {
  const originalPatch = apiClient.patch;
  let interceptedUrl = '';
  let interceptedBody = null;

  apiClient.patch = async (url, body) => {
    interceptedUrl = url;
    interceptedBody = body;
    return {
      data: {
        beneficiary: {
          id: 'ben-001',
          userId: 'user-001',
          name: body.name,
          type: 'BANK',
          accountIdentifier: 'US880001000200030004',
          country: 'USA',
          currency: 'USD',
          bankName: body.bankName,
          status: 'ACTIVE',
          createdAt: '2026-11-22T20:00:00.000Z',
          updatedAt: '2026-11-22T21:05:00.000Z'
        }
      }
    };
  };

  try {
    const updated = await BeneficiaryApi.update('ben-001', {
      name: 'Updated Name',
      bankName: 'New Bank N.A.'
    });

    assert.equal(interceptedUrl, '/api/beneficiaries/ben-001');
    assert.equal(interceptedBody.name, 'Updated Name');
    assert.equal(updated.name, 'Updated Name');
    assert.equal(updated.bankName, 'New Bank N.A.');
  } finally {
    apiClient.patch = originalPatch;
  }
});

test('Beneficiary API 6: delete calls DELETE /api/beneficiaries/:id and returns { success: true }', async () => {
  const originalDelete = apiClient.delete;
  let interceptedUrl = '';

  apiClient.delete = async (url) => {
    interceptedUrl = url;
    return {
      data: { success: true }
    };
  };

  try {
    const result = await BeneficiaryApi.delete('ben-001');
    assert.equal(interceptedUrl, '/api/beneficiaries/ben-001');
    assert.equal(result.success, true);
  } finally {
    apiClient.delete = originalDelete;
  }
});

test('Beneficiary API 7: normalizes 400 validation error from backend', async () => {
  const originalPost = apiClient.post;

  apiClient.post = async () => {
    const error = new Error('Request failed with status code 400');
    error.isAxiosError = true;
    error.response = {
      status: 400,
      data: {
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        message: 'VALIDATION_ERROR: name is required; currency is required'
      }
    };
    throw error;
  };

  try {
    await BeneficiaryApi.create({ name: '', accountIdentifier: '', currency: 'USD' });
    assert.fail('Should have thrown');
  } catch (err) {
    assert.equal(err.statusCode, 400);
    assert.ok(err.message.includes('VALIDATION_ERROR'));
  } finally {
    apiClient.post = originalPost;
  }
});
