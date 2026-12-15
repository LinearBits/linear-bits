import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectEvidence, sanitizeEvidence } from './sanitize-evidence.mjs';

test('evidence sanitizer removes path and query capabilities plus machine identifiers', () => {
  const root = '/Users/example/work/linear-pad/regression';
  const source = JSON.stringify({
    suitename: `${root}/04-interview`,
    urls: [
      'http://127.0.0.1/api/interviews/token/abcdef0123456789/results',
      'http://127.0.0.1/api/calendly/manage/manage-secret/calendar.ics',
      'http://127.0.0.1/api/rooms/ROOMCAP12345/touch',
      'ws://127.0.0.1/ws?room=ROOMCAP12345&pid=profile-secret&code=oauth-code'
    ],
    xml: '<testsuite hostname="Developer-Mac.local" />'
  });
  const result = sanitizeEvidence(source, root);
  assert.equal(inspectEvidence(result.text, root).passed, true);
  assert.ok(result.sensitiveValuesRedacted >= 6);
  assert.ok(result.localIdentifiersNormalized >= 2);
  assert.doesNotMatch(result.text, /abcdef0123456789|ROOMCAP12345|profile-secret|oauth-code|Developer-Mac|\/Users\/example/);
  assert.doesNotThrow(() => JSON.parse(result.text));
});

test('evidence sanitizer is idempotent', () => {
  const first = sanitizeEvidence('/api/rooms/ROOMCAP12345?token=secret', '/tmp/regression');
  const second = sanitizeEvidence(first.text, '/tmp/regression');
  assert.equal(second.text, first.text);
  assert.equal(second.sensitiveValuesRedacted, 0);
});
