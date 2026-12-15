import assert from 'node:assert/strict';
import test from 'node:test';
import {
  corsAllowsOrigin,
  parseBrowserSentryDsn,
  sentryTestEnvelope,
} from './sentryBrowserIngest.lib.mjs';

test('derives a hosted and path-prefixed envelope endpoint', () => {
  assert.equal(
    parseBrowserSentryDsn('https://public@o0.ingest.sentry.io/42').envelopeUrl.href,
    'https://o0.ingest.sentry.io/api/42/envelope/?sentry_key=public&sentry_version=7',
  );
  assert.equal(
    parseBrowserSentryDsn('https://public@errors.example/sentry/42').envelopeUrl.pathname,
    '/sentry/api/42/envelope/',
  );
});

test('rejects missing, insecure, and malformed browser DSNs', () => {
  assert.throws(() => parseBrowserSentryDsn(''), /missing/);
  assert.throws(() => parseBrowserSentryDsn('http://key@errors.example/42'), /HTTPS/);
  assert.throws(() => parseBrowserSentryDsn('https://errors.example/42'), /public key/);
  assert.throws(() => parseBrowserSentryDsn('https://key@errors.example/project'), /numeric/);
});

test('accepts wildcard or exact-origin CORS with POST support', () => {
  assert.equal(
    corsAllowsOrigin(
      new Headers({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'OPTIONS, POST',
      }),
      'https://linearpad.linearbits.com',
    ),
    true,
  );
  assert.equal(
    corsAllowsOrigin(
      new Headers({ 'Access-Control-Allow-Origin': 'https://evil.example' }),
      'https://linearpad.linearbits.com',
    ),
    false,
  );
});

test('test envelope is release-stamped and synthetic', () => {
  const config = parseBrowserSentryDsn('https://public@errors.example/42');
  const envelope = sentryTestEnvelope(config, {
    eventId: 'a'.repeat(32),
    release: 'release-1',
    appOrigin: 'https://linearpad.linearbits.com',
    sentAt: '2026-08-11T00:00:00.000Z',
  });
  assert.match(envelope, /"release":"release-1"/);
  assert.match(envelope, /"synthetic":"true"/);
  assert.equal(envelope.trimEnd().split('\n').length, 3);
});
