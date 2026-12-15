import assert from 'node:assert/strict';
import test from 'node:test';
import { operationDeck, operations } from './workload.mjs';

test('stratified workload deck preserves every committed operation weight', () => {
  const deck = operationDeck(() => 0.5);
  assert.equal(deck.length, 100);
  for (const operation of operations) {
    assert.equal(deck.filter((entry) => entry.name === operation.name).length, operation.weight);
  }
});

test('backend health traffic exercises readiness, including the database', () => {
  const health = operations.find((operation) => operation.name === 'health');
  assert.equal(health.path(), '/readyz');
  assert.equal(health.semantic({ ok: true, arcade: true, database: 'ok' }), true);
});

test('learning writes exercise an accessible problem and reject silent no-op responses', () => {
  const context = { problemId: 'premium-fixture', learningProblemId: 'two-sum-sorted' };
  const progress = operations.find((operation) => operation.name === 'progress_put');
  const attempts = operations.find((operation) => operation.name === 'attempt_post');
  assert.equal(progress.body(context, {}, 1).problems[0].problemId, 'two-sum-sorted');
  assert.equal(attempts.body(context, {}, 1).attempts[0].problemId, 'two-sum-sorted');
  assert.equal(progress.semantic({ problems: [] }, context), false);
  assert.equal(progress.semantic({ problems: [{ problemId: 'two-sum-sorted' }] }, context), true);
  assert.equal(attempts.semantic({ ok: true }), false);
  assert.equal(attempts.semantic({ ok: true, conflicted: null }), true);
  assert.equal(attempts.semantic({ ok: true, conflicted: ['conflict-id'] }), false);
});
