import test from 'node:test';
import assert from 'node:assert/strict';

test('Token Refresh Mutex: Concurrency queue resolves all waiting requests upon successful refresh', async () => {
  let isRefreshing = false;
  let failedQueue = [];

  const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
      if (error) prom.reject(error);
      else prom.resolve(token);
    });
    failedQueue = [];
  };

  // Simulate 3 concurrent API requests hitting 401 simultaneously
  const makeRequest = (id) => {
    return new Promise((resolve, reject) => {
      if (isRefreshing) {
        // Enqueue concurrent request
        failedQueue.push({ resolve, reject });
      } else {
        // First request acquires mutex and initiates token refresh
        isRefreshing = true;

        setTimeout(() => {
          const newAccessToken = 'new_rotated_jwt_token_2026';
          // Resolve primary
          resolve(`Response for ${id} with ${newAccessToken}`);
          // Flush waiting queue
          processQueue(null, newAccessToken);
          isRefreshing = false;
        }, 50);
      }
    });
  };

  const [res1, res2, res3] = await Promise.all([
    makeRequest('Request 1'),
    makeRequest('Request 2'),
    makeRequest('Request 3')
  ]);

  assert.ok(res1.includes('new_rotated_jwt_token_2026'));
  assert.equal(res2, 'new_rotated_jwt_token_2026');
  assert.equal(res3, 'new_rotated_jwt_token_2026');
  assert.equal(failedQueue.length, 0);
  assert.equal(isRefreshing, false);
});

test('Token Refresh Mutex: Token refresh rejection purges queue and informs all waiting callers', async () => {
  let isRefreshing = false;
  let failedQueue = [];

  const processQueue = (error, token = null) => {
    failedQueue.forEach((prom) => {
      if (error) prom.reject(error);
      else prom.resolve(token);
    });
    failedQueue = [];
  };

  const makeFailingRefreshRequest = (id) => {
    return new Promise((resolve, reject) => {
      if (isRefreshing) {
        failedQueue.push({ resolve, reject });
      } else {
        isRefreshing = true;
        setTimeout(() => {
          const authError = new Error('TOKEN_REUSE_DETECTED: Session revoked');
          reject(authError);
          processQueue(authError, null);
          isRefreshing = false;
        }, 50);
      }
    });
  };

  const results = await Promise.allSettled([
    makeFailingRefreshRequest('Req A'),
    makeFailingRefreshRequest('Req B'),
    makeFailingRefreshRequest('Req C')
  ]);

  assert.equal(results.every(r => r.status === 'rejected'), true);
  assert.equal(results[0].reason.message, 'TOKEN_REUSE_DETECTED: Session revoked');
  assert.equal(results[1].reason.message, 'TOKEN_REUSE_DETECTED: Session revoked');
  assert.equal(results[2].reason.message, 'TOKEN_REUSE_DETECTED: Session revoked');
  assert.equal(failedQueue.length, 0);
  assert.equal(isRefreshing, false);
});
