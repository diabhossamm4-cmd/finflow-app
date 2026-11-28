import test from 'node:test';
import assert from 'node:assert/strict';
import { TokenStorage } from '../src/services/storage/token-storage.js';

test('TokenStorage: Sets, retrieves, and clears access tokens', async () => {
  await TokenStorage.clearTokens();
  assert.equal(await TokenStorage.getAccessToken(), null);

  await TokenStorage.setAccessToken('access_token_abc123');
  assert.equal(await TokenStorage.getAccessToken(), 'access_token_abc123');

  await TokenStorage.clearTokens();
  assert.equal(await TokenStorage.getAccessToken(), null);
});

test('TokenStorage: Sets, retrieves, and clears refresh tokens', async () => {
  await TokenStorage.clearTokens();
  assert.equal(await TokenStorage.getRefreshToken(), null);

  await TokenStorage.setRefreshToken('refresh_token_xyz789');
  assert.equal(await TokenStorage.getRefreshToken(), 'refresh_token_xyz789');

  await TokenStorage.clearTokens();
  assert.equal(await TokenStorage.getRefreshToken(), null);
});

test('TokenStorage: setTokens sets access and refresh tokens sequentially under mutex protection', async () => {
  await TokenStorage.setTokens({
    accessToken: 'access_pair_1',
    refreshToken: 'refresh_pair_1'
  });

  assert.equal(await TokenStorage.getAccessToken(), 'access_pair_1');
  assert.equal(await TokenStorage.getRefreshToken(), 'refresh_pair_1');

  await TokenStorage.clearTokens();
});
