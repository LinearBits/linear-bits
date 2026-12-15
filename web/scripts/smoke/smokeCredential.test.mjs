import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSmokeCredential } from './smokeCredential.lib.mjs';

const variableName = 'TEST_SMOKE_CREDENTIAL';

test('accepts name=value credentials without truncating the value', () => {
  assert.deepEqual(parseSmokeCredential('session=part=two', variableName), {
    name: 'session',
    value: 'part=two',
  });
});

test('accepts the JSON credential shape', () => {
  assert.deepEqual(parseSmokeCredential('{"name":"session","value":"opaque"}', variableName), {
    name: 'session',
    value: 'opaque',
  });
});

test('returns null when no credential is configured', () => {
  assert.equal(parseSmokeCredential(undefined, variableName), null);
  assert.equal(parseSmokeCredential('  ', variableName), null);
});

test('reports the configured variable without including credential data', () => {
  assert.throws(
    () => parseSmokeCredential('missing-separator', variableName),
    new Error('TEST_SMOKE_CREDENTIAL must be name=value or JSON.'),
  );
  assert.throws(
    () => parseSmokeCredential('{"name":7,"value":"opaque"}', variableName),
    new Error('TEST_SMOKE_CREDENTIAL JSON needs string name and value fields.'),
  );
});
