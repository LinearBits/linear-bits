import assert from 'node:assert/strict';
import test from 'node:test';

import { auditTestLane } from './testLaneAudit.mjs';

const nodePass = `
# tests 3
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
`;
const vitestPass = `
 Test Files  1 passed (1)
      Tests  3 passed (3)
`;

test('accepts complete Node and Vitest summaries', () => {
  assert.doesNotThrow(() => auditTestLane(nodePass, 'node'));
  assert.doesNotThrow(() => auditTestLane(nodePass.replaceAll('# ', 'ℹ '), 'node'));
  assert.doesNotThrow(() => auditTestLane(vitestPass, 'vitest'));
  assert.doesNotThrow(() => auditTestLane(`${vitestPass}\n${nodePass}`, 'mixed'));
});

test('rejects skipped, todo, cancelled, failed, empty, and absent Node evidence', () => {
  for (const [counter, value] of [
    ['skipped', 1],
    ['todo', 1],
    ['cancelled', 1],
    ['fail', 1],
    ['tests', 0],
  ]) {
    assert.throws(() =>
      auditTestLane(
        nodePass.replace(new RegExp(`^# ${counter} \\d+$`, 'm'), `# ${counter} ${value}`),
        'node',
      ),
    );
  }
  assert.throws(() => auditTestLane('command completed', 'node'));
  assert.throws(() => auditTestLane(`${nodePass}\nok 1 - unavailable # SKIP`, 'node'));
});

test('rejects incomplete or absent Vitest evidence', () => {
  assert.throws(() => auditTestLane('Tests  2 passed | 1 skipped (3)', 'vitest'));
  assert.throws(() => auditTestLane('Tests  1 failed | 2 passed (3)', 'vitest'));
  assert.throws(() => auditTestLane('Tests  0 passed (0)', 'vitest'));
  assert.throws(() => auditTestLane('command completed', 'vitest'));
});
