import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STRIPE_WEBHOOK_API_VERSION,
  STRIPE_WEBHOOK_EVENTS,
  STRIPE_WEBHOOK_URL,
  createWebhookAttestation,
  fetchLiveWebhookEndpoint,
  validateWebhookAttestation,
  validateWebhookEndpoint,
} from './check-stripe-webhook.mjs';

const validEndpoint = Object.freeze({
  id: 'we_live_contract',
  livemode: true,
  status: 'enabled',
  url: STRIPE_WEBHOOK_URL,
  api_version: STRIPE_WEBHOOK_API_VERSION,
  enabled_events: [...STRIPE_WEBHOOK_EVENTS],
});

test('the exact live webhook contract is accepted', () => {
  assert.equal(validateWebhookEndpoint(validEndpoint), validEndpoint);
});

test('missing, extra, or wildcard events fail closed', () => {
  for (const enabled_events of [
    STRIPE_WEBHOOK_EVENTS.slice(1),
    [...STRIPE_WEBHOOK_EVENTS, 'invoice.paid'],
    ['*'],
  ]) {
    assert.throws(
      () => validateWebhookEndpoint({ ...validEndpoint, enabled_events }),
      /event mismatch/,
    );
  }
});

test('URL, mode, status, and API version mismatches fail closed', () => {
  for (const patch of [
    { url: 'https://example.com/webhook' },
    { livemode: false },
    { status: 'disabled' },
    { api_version: null },
    { api_version: '2020-08-27' },
  ]) {
    assert.throws(() => validateWebhookEndpoint({ ...validEndpoint, ...patch }));
  }
});

test('live lookup uses auth privately and validates the one matching endpoint', async () => {
  const apiKey = 'rk_live_private_test_key';
  let receivedAuthorization = '';
  const endpoint = await fetchLiveWebhookEndpoint({
    apiKey,
    fetchImpl: async (_url, init) => {
      receivedAuthorization = init.headers.Authorization;
      return new Response(JSON.stringify({ data: [validEndpoint], has_more: false }));
    },
  });
  assert.deepEqual(endpoint, validEndpoint);
  assert.equal(receivedAuthorization, `Bearer ${apiKey}`);
});

test('test keys, failed API calls, and duplicate endpoint matches fail closed without key leakage', async () => {
  await assert.rejects(
    fetchLiveWebhookEndpoint({ apiKey: 'sk_test_not_live', fetchImpl: async () => new Response() }),
    /live secret or restricted key/,
  );
  const apiKey = 'sk_live_do_not_leak';
  await assert.rejects(
    fetchLiveWebhookEndpoint({
      apiKey,
      fetchImpl: async () => new Response('', { status: 503 }),
    }),
    (error) => {
      assert.doesNotMatch(error.message, new RegExp(apiKey));
      return /HTTP 503/.test(error.message);
    },
  );
  await assert.rejects(
    fetchLiveWebhookEndpoint({
      apiKey,
      fetchImpl: async () =>
        new Response(JSON.stringify({ data: [validEndpoint, validEndpoint], has_more: false })),
    }),
    /found 2/,
  );
});

test('operator attestations are contract-bound and expire after 24 hours', () => {
  const now = new Date('2026-08-11T18:00:00.000Z');
  const attestation = createWebhookAttestation(now);
  assert.equal(validateWebhookAttestation(attestation, now), attestation);
  assert.throws(
    () => validateWebhookAttestation(attestation, new Date('2026-08-12T18:00:00.001Z')),
    /last 24 hours/,
  );
  assert.throws(
    () => validateWebhookAttestation(attestation.replace('stripe-webhook-v1:', 'stripe-webhook-v2:'), now),
    /current source contract/,
  );
});

test('release checklist contains the executable Stripe source contract', () => {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const docs = readFileSync(join(root, 'docs', 'RELEASE_CHECKLIST.md'), 'utf8');
  assert.match(docs, /scripts\/check-stripe-webhook\.mjs --stdin/);
  assert.ok(docs.includes(STRIPE_WEBHOOK_URL));
  assert.ok(docs.includes(STRIPE_WEBHOOK_API_VERSION));
  for (const event of STRIPE_WEBHOOK_EVENTS) assert.ok(docs.includes(event), event);
});
