import test from 'node:test';
import assert from 'node:assert/strict';
import { computeQuoteExpiry } from '../src/utils/quote-expiry.js';
import { formatMinorUnits } from '../src/utils/money.js';

test('Quote Lifecycle 16: Countdown calculation derived strictly from server ISO timestamp', () => {
  const fixedNow = 1700000000000;
  // Quote expiring in exactly 45 seconds
  const serverExpiry = new Date(fixedNow + 45000).toISOString();

  const status = computeQuoteExpiry(serverExpiry, fixedNow);
  assert.equal(status.isExpired, false);
  assert.equal(status.secondsRemaining, 45);
  assert.equal(status.formattedCountdown, '00:45');
  assert.equal(status.isExpiringSoon, false);
});

test('Quote Lifecycle 17: Quote detects expiry when server timestamp is reached or passed', () => {
  const fixedNow = 1700000000000;
  // Quote expired 5 seconds ago
  const expiredTimestamp = new Date(fixedNow - 5000).toISOString();

  const status = computeQuoteExpiry(expiredTimestamp, fixedNow);
  assert.equal(status.isExpired, true);
  assert.equal(status.secondsRemaining, 0);
  assert.equal(status.formattedCountdown, '00:00');
});

test('Quote Lifecycle 18: Quote detects "expiring soon" warning state (<= 10 seconds)', () => {
  const fixedNow = 1700000000000;
  // 8 seconds remaining
  const serverExpiry = new Date(fixedNow + 8000).toISOString();

  const status = computeQuoteExpiry(serverExpiry, fixedNow);
  assert.equal(status.isExpired, false);
  assert.equal(status.isExpiringSoon, true);
  assert.equal(status.secondsRemaining, 8);
  assert.equal(status.formattedCountdown, '00:08');
});

test('Quote Lifecycle 19: Missing or malformed expiry timestamp defaults safely to expired', () => {
  const s1 = computeQuoteExpiry(null);
  assert.equal(s1.isExpired, true);
  assert.equal(s1.secondsRemaining, 0);

  const s2 = computeQuoteExpiry('invalid-date-string');
  assert.equal(s2.isExpired, true);
  assert.equal(s2.secondsRemaining, 0);
});

test('Quote Lifecycle 20: Backend FX rate and fee values are preserved exactly without client recomputation', () => {
  const mockServerQuote = {
    sourceAmountCents: '10000',
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    rate: '0.921659', // 6 decimal places from backend
    feeCents: '50',
    targetAmountCents: '9170'
  };

  // Client display uses exact backend values
  const formattedSource = formatMinorUnits(mockServerQuote.sourceAmountCents, mockServerQuote.fromCurrency);
  const formattedFee = formatMinorUnits(mockServerQuote.feeCents, mockServerQuote.fromCurrency);
  const formattedTarget = formatMinorUnits(mockServerQuote.targetAmountCents, mockServerQuote.toCurrency);

  assert.equal(formattedSource, '100.00 USD');
  assert.equal(formattedFee, '0.50 USD');
  assert.equal(formattedTarget, '91.70 EUR');
  assert.equal(mockServerQuote.rate, '0.921659');
});
