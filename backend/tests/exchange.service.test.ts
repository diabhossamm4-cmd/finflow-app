import test from 'node:test';
import assert from 'node:assert/strict';
import { DeterministicFxCalculator } from '../src/exchange/services/deterministic-fx-calculator.js';
import { MockFxProvider } from '../src/exchange/services/mock-fx-provider.js';
import { ExchangeQuoteDto } from '../src/exchange/dto/exchange-quote.dto.js';
import { ExecuteExchangeDto } from '../src/exchange/dto/execute-exchange.dto.js';

test('DeterministicFxCalculator: parseRateToMicros parses strings without floating point math', () => {
  assert.equal(DeterministicFxCalculator.parseRateToMicros('0.92'), 920000n);
  assert.equal(DeterministicFxCalculator.parseRateToMicros('1.087'), 1087000n);
  assert.equal(DeterministicFxCalculator.parseRateToMicros('49.50'), 49500000n);
  assert.equal(DeterministicFxCalculator.parseRateToMicros('0.0202'), 20200n);
  assert.equal(DeterministicFxCalculator.parseRateToMicros('1'), 1000000n);

  assert.throws(() => {
    DeterministicFxCalculator.parseRateToMicros('abc');
  }, /Invalid exchange rate representation/);
});

test('DeterministicFxCalculator: formatMicrosToRate outputs exact Decimal(18,6) strings', () => {
  assert.equal(DeterministicFxCalculator.formatMicrosToRate(920000n), '0.920000');
  assert.equal(DeterministicFxCalculator.formatMicrosToRate(1087000n), '1.087000');
  assert.equal(DeterministicFxCalculator.formatMicrosToRate(49500000n), '49.500000');
  assert.equal(DeterministicFxCalculator.formatMicrosToRate(20200n), '0.020200');
});

test('DeterministicFxCalculator: Fee calculation rules (0.5% with min 50 cents)', () => {
  // $100 (10,000 cents) -> 0.5% = 50 cents (exact minimum boundary)
  assert.equal(DeterministicFxCalculator.calculateFeeCents(10000n), 50n);

  // $10 (1,000 cents) -> 0.5% is 5 cents, clamped to min 50 cents
  assert.equal(DeterministicFxCalculator.calculateFeeCents(1000n), 50n);

  // $1,000 (100,000 cents) -> 0.5% is 500 cents ($5.00)
  assert.equal(DeterministicFxCalculator.calculateFeeCents(100000n), 500n);

  // $105.50 (10,550 cents) -> 0.5% = 52.75 -> half-up rounds to 53 cents
  assert.equal(DeterministicFxCalculator.calculateFeeCents(10550n), 53n);
});

test('DeterministicFxCalculator: Target amount calculation with half-up rounding', () => {
  // Net 9,950 cents USD at rate 0.920000 -> 9,154 cents EUR
  const targetEUR = DeterministicFxCalculator.calculateTargetCents(9950n, 920000n);
  assert.equal(targetEUR, 9154n);

  // Net 10,000 cents USD at rate 49.500000 -> 495,000 cents EGP
  const targetEGP = DeterministicFxCalculator.calculateTargetCents(10000n, 49500000n);
  assert.equal(targetEGP, 495000n);
});

test('DeterministicFxCalculator: computeQuote handles full conversion quote', () => {
  const quote = DeterministicFxCalculator.computeQuote(10000n, '0.920000');

  assert.equal(quote.sourceAmountCents, 10000n);
  assert.equal(quote.feeCents, 50n);
  assert.equal(quote.netSourceCents, 9950n);
  assert.equal(quote.targetAmountCents, 9154n);
  assert.equal(quote.rate, '0.920000');
});

test('DeterministicFxCalculator: Amount too small to cover fee is rejected', () => {
  assert.throws(() => {
    // 40 cents is smaller than minimum 50 cents fee
    DeterministicFxCalculator.computeQuote(40n, '0.920000');
  }, /Amount too small to cover exchange fee/);
});

test('MockFxProvider: Returns deterministic rates for all supported pairs', async () => {
  const provider = new MockFxProvider();

  const rateUSDEUR = await provider.getRate('USD', 'EUR');
  assert.equal(rateUSDEUR, '0.920000');

  const rateSame = await provider.getRate('USD', 'USD');
  assert.equal(rateSame, '1.000000');

  await assert.rejects(async () => {
    await provider.getRate('USD', 'XYZ');
  }, /Unsupported currency pair/);
});

test('Exchange DTO Validations: Strict inputs', () => {
  // Valid quote DTO
  const valid = ExchangeQuoteDto.validate({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 10000
  });
  assert.equal(valid.valid, true);

  // Same currency rejection
  const same = ExchangeQuoteDto.validate({
    fromCurrency: 'USD',
    toCurrency: 'USD',
    sourceAmountCents: 10000
  });
  assert.equal(same.valid, false);

  // Float rejection
  const floatVal = ExchangeQuoteDto.validate({
    fromCurrency: 'USD',
    toCurrency: 'EUR',
    sourceAmountCents: 10.5
  });
  assert.equal(floatVal.valid, false);

  // Valid execute exchange DTO
  const validExec = ExecuteExchangeDto.validate({
    quoteId: '123e4567-e89b-12d3-a456-426614174000'
  });
  assert.equal(validExec.valid, true);

  // Non-uuid execute exchange DTO
  const badExec = ExecuteExchangeDto.validate({
    quoteId: 'not-a-uuid'
  });
  assert.equal(badExec.valid, false);
});
