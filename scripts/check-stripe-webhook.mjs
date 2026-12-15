#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const STRIPE_WEBHOOK_URL = 'https://linearbits.com/api/billing/webhook';
export const STRIPE_WEBHOOK_API_VERSION = '2025-08-27.basil';
export const STRIPE_WEBHOOK_EVENTS = Object.freeze([
  'charge.dispute.created',
  'charge.refunded',
  'checkout.session.async_payment_failed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.deleted',
  'customer.subscription.updated',
  'invoice.payment_failed',
]);

const CONTRACT = JSON.stringify({
  url: STRIPE_WEBHOOK_URL,
  apiVersion: STRIPE_WEBHOOK_API_VERSION,
  events: STRIPE_WEBHOOK_EVENTS,
});
export const STRIPE_WEBHOOK_CONTRACT_HASH = createHash('sha256').update(CONTRACT).digest('hex');
const ATTESTATION_PREFIX = `stripe-webhook-v1:${STRIPE_WEBHOOK_CONTRACT_HASH}:`;
const ATTESTATION_MAX_AGE_MS = 24 * 60 * 60 * 1_000;
const ATTESTATION_CLOCK_SKEW_MS = 5 * 60 * 1_000;

function fail(message) {
  throw new Error(message);
}

export function validateWebhookEndpoint(endpoint) {
  if (!endpoint || typeof endpoint !== 'object' || Array.isArray(endpoint)) {
    fail('Stripe webhook response is not an endpoint object');
  }
  if (endpoint.livemode !== true) fail('Stripe webhook endpoint is not in live mode');
  if (endpoint.status !== 'enabled') fail(`Stripe webhook status is ${String(endpoint.status)}`);
  if (endpoint.url !== STRIPE_WEBHOOK_URL) {
    fail(`Stripe webhook URL is ${String(endpoint.url)}, expected ${STRIPE_WEBHOOK_URL}`);
  }
  if (endpoint.api_version !== STRIPE_WEBHOOK_API_VERSION) {
    fail(
      `Stripe webhook API version is ${String(endpoint.api_version)}, expected ${STRIPE_WEBHOOK_API_VERSION}`,
    );
  }
  const actual = Array.isArray(endpoint.enabled_events) ? [...new Set(endpoint.enabled_events)].sort() : [];
  const expected = [...STRIPE_WEBHOOK_EVENTS];
  const missing = expected.filter((event) => !actual.includes(event));
  const extra = actual.filter((event) => !expected.includes(event));
  if (missing.length > 0 || extra.length > 0) {
    fail(
      `Stripe webhook event mismatch; missing=[${missing.join(',')}] extra=[${extra.join(',')}]`,
    );
  }
  return endpoint;
}

export function createWebhookAttestation(now = new Date()) {
  return `${ATTESTATION_PREFIX}${now.toISOString()}`;
}

export function validateWebhookAttestation(attestation, now = new Date()) {
  if (typeof attestation !== 'string' || !attestation.startsWith(ATTESTATION_PREFIX)) {
    fail('Stripe webhook attestation does not match the current source contract');
  }
  const checkedAt = new Date(attestation.slice(ATTESTATION_PREFIX.length));
  const age = now.getTime() - checkedAt.getTime();
  if (!Number.isFinite(checkedAt.getTime())) fail('Stripe webhook attestation timestamp is invalid');
  if (age < -ATTESTATION_CLOCK_SKEW_MS || age > ATTESTATION_MAX_AGE_MS) {
    fail('Stripe webhook attestation must come from a successful check in the last 24 hours');
  }
  return attestation;
}

export async function fetchLiveWebhookEndpoint({ apiKey, fetchImpl = fetch }) {
  if (typeof apiKey !== 'string' || !/^(?:sk|rk)_live_[A-Za-z0-9_]+$/.test(apiKey)) {
    fail('STRIPE_SECRET_KEY must be a live secret or restricted key');
  }
  const matches = [];
  let startingAfter = '';
  for (let page = 0; page < 10; page += 1) {
    const url = new URL('https://api.stripe.com/v1/webhook_endpoints');
    url.searchParams.set('limit', '100');
    if (startingAfter) url.searchParams.set('starting_after', startingAfter);
    const response = await fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Stripe-Version': STRIPE_WEBHOOK_API_VERSION,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) fail(`Stripe webhook endpoint lookup failed with HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.data)) fail('Stripe webhook endpoint list is malformed');
    matches.push(...payload.data.filter((endpoint) => endpoint?.url === STRIPE_WEBHOOK_URL));
    if (!payload.has_more) break;
    const last = payload.data.at(-1);
    if (!last?.id) fail('Stripe webhook pagination cursor is missing');
    startingAfter = last.id;
    if (page === 9) fail('Stripe webhook endpoint lookup exceeded 10 pages');
  }
  if (matches.length !== 1) {
    fail(`Expected exactly one Stripe webhook endpoint for ${STRIPE_WEBHOOK_URL}, found ${matches.length}`);
  }
  return validateWebhookEndpoint(matches[0]);
}

async function readStdin() {
  let body = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) body += chunk;
  if (!body.trim()) fail('Expected a Stripe webhook endpoint JSON object on stdin');
  return JSON.parse(body);
}

export async function main(args = process.argv.slice(2), env = process.env) {
  if (args.length === 1 && args[0] === '--stdin') {
    validateWebhookEndpoint(await readStdin());
  } else if (args.length === 1 && args[0] === '--live') {
    await fetchLiveWebhookEndpoint({ apiKey: env.STRIPE_SECRET_KEY });
  } else if (args.length === 1 && args[0] === '--attestation') {
    validateWebhookAttestation(env.STRIPE_WEBHOOK_CONTRACT_ATTESTATION);
    console.log('Stripe live webhook operator attestation OK');
    return;
  } else {
    fail('Usage: check-stripe-webhook.mjs --live | --stdin | --attestation');
  }
  console.log('Stripe live webhook contract OK');
  console.log(`STRIPE_WEBHOOK_CONTRACT_ATTESTATION=${createWebhookAttestation()}`);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error) => {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
