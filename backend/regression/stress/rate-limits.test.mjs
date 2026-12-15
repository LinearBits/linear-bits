import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBurstBoundary } from './rate-limits.mjs';

test('rate boundary requires the full burst and every excess request to throttle', () => {
  const exact = evaluateBurstBoundary({
    limit: 10,
    requestCount: 15,
    elapsedMs: 100,
    statuses: [...Array(10).fill(401), ...Array(5).fill(429)],
    baseStatuses: [401]
  });
  assert.equal(exact.passed, true);
  assert.equal(exact.maximumAccepted, 10);

  const falsePositive = evaluateBurstBoundary({
    limit: 10,
    requestCount: 15,
    elapsedMs: 100,
    statuses: [...Array(11).fill(401), ...Array(4).fill(429)],
    baseStatuses: [401]
  });
  assert.equal(falsePositive.passed, false);
});

test('rate boundary accounts only for tokens that can refill during the burst', () => {
  const result = evaluateBurstBoundary({
    limit: 120,
    requestCount: 140,
    elapsedMs: 550,
    statuses: [...Array(121).fill(200), ...Array(19).fill(429)],
    baseStatuses: [200]
  });
  assert.equal(result.maximumAccepted, 121);
  assert.equal(result.passed, true);
});
