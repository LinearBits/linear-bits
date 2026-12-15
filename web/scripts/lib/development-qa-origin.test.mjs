import test from 'node:test';
import assert from 'node:assert/strict';
import { assertDirectDevelopmentQaOrigin } from './development-qa-origin.mjs';

test('automated QA rejects development Worker origins', () => {
  assert.throws(
    () =>
      assertDirectDevelopmentQaOrigin(
        new URL('https://learn-dev.linearbits.com/learn'),
        'LINEAR_LEARN_URL',
      ),
    /LINEAR_LEARN_URL uses the Cloudflare development Worker\. Use the development service's direct origin/,
  );
  assert.throws(
    () =>
      assertDirectDevelopmentQaOrigin(
        new URL('https://api-dev.linearbits.com/readyz'),
        'STAGING_API_URL',
      ),
    /STAGING_API_URL uses the Cloudflare development Worker/,
  );
});

test('automated QA accepts direct Railway, local, and production origins', () => {
  for (const raw of [
    'https://learn-hub-development.example.up.railway.app/',
    'https://api-development.example.up.railway.app/readyz',
    'http://localhost:4321/',
    'https://linearbits.com/',
  ]) {
    const url = new URL(raw);
    assert.equal(assertDirectDevelopmentQaOrigin(url, 'QA_BASE_URL'), url);
  }
});
