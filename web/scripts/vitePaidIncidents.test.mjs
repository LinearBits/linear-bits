import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { parseAst } from 'vite';
import { PAID_CONTENT_CANARIES } from './gates/check-paid-browser-boundary.mjs';
import { redactPaidIncidents } from './vitePaidIncidents.mts';

test('blanks every authored answer after the first and nothing else', () => {
  const code = `const a = { x: [
    { symptom: 's1', rootCause: 'r1', mitigation: 'm1' },
    { symptom: 's2', rootCause: 'r2', mitigation: \`m2\` },
  ], y: [{ title: 't1' }, { title: 't2' }] };`;
  const result = redactPaidIncidents(code, parseAst(code));
  assert.equal(result.redacted, 2);
  assert.equal(result.code, code.replace("'r2'", "''").replace('`m2`', "''"));
  assert.equal(redactPaidIncidents('const b = [];', parseAst('const b = [];')).redacted, 0);
});

test('removes the paid canaries from the real encyclopedia module', () => {
  const entry = fileURLToPath(import.meta.resolve('@linearbits/encyclopedia'));
  const source = readFileSync(new URL('./operational.js', `file://${entry}`), 'utf8');
  const canaries = PAID_CONTENT_CANARIES.filter((canary) => source.includes(canary));
  assert.equal(canaries.length, 2);
  const result = redactPaidIncidents(source, parseAst(source));
  assert.equal(result.redacted, 8);
  for (const canary of canaries) assert.ok(!result.code.includes(canary));
  assert.ok(result.code.includes('Single command thread blocked by KEYS *'));
});
