import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVATE_CONTENT_SENTINELS,
  auditSourceBoundary,
  privateSentinelsIn,
} from './paid-offline-content-boundary.mjs';

test('detects every adversarial paid lesson/checkpoint sentinel', () => {
  for (const sentinel of PRIVATE_CONTENT_SENTINELS) {
    assert.deepEqual(privateSentinelsIn(`prefix ${sentinel} suffix`), [sentinel]);
  }
  assert.deepEqual(privateSentinelsIn('public metadata only'), []);
});

test('current public artifacts and runtime source do not import authored banks', () => {
  assert.deepEqual(auditSourceBoundary(), []);
});
