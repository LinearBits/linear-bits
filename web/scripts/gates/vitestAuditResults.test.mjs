import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { auditVitestReport, formatIncompleteTests } from './vitestAuditResults.lib.mjs';
import { resolveVitestAuditScope } from './vitestAuditScope.lib.mjs';

function workspace(t) {
  const parent = mkdtempSync(join(tmpdir(), 'vitest-audit-scope-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const padRoot = join(parent, 'linear-bits');
  const nativeRoot = join(parent, 'linear-mobile-oss');
  mkdirSync(padRoot);
  return { parent, padRoot, nativeRoot };
}

test('declares optional native parity out of scope only when its checkout is absent', (t) => {
  const { padRoot } = workspace(t);
  const scope = resolveVitestAuditScope(padRoot, {});
  assert.deepEqual(scope.excludedTests, [
    'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleDraftCheck.test.tsx',
    'src/surfaces/learning/learn/mobile/deck/nativeImageQuizExport.test.ts',
    'src/content/dojo/problem/nativeRecallDojoExport.test.ts',
  ]);
  assert.match(scope.diagnostics.join('\n'), /no native parity evidence/);
  assert.match(scope.diagnostics.join('\n'), /LINEARBITS_MOBILE_LEARN_ROOT/);
});

test('selects native parity when the checkout exists even if generated data is missing', (t) => {
  const { padRoot, nativeRoot } = workspace(t);
  mkdirSync(nativeRoot, { recursive: true });
  writeFileSync(join(nativeRoot, 'package.json'), '{}');
  const scope = resolveVitestAuditScope(padRoot, {});
  assert.deepEqual(scope.excludedTests, [
    'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleDraftCheck.test.tsx',
  ]);
  assert.match(
    scope.diagnostics.join('\n'),
    /native image-quiz and Recall Dojo parity are selected/,
  );
});

test('selects an explicitly configured native checkout outside the sibling layout', (t) => {
  const { parent, padRoot } = workspace(t);
  const nativeRoot = join(parent, 'native-worktree', 'learn');
  mkdirSync(nativeRoot, { recursive: true });
  writeFileSync(join(nativeRoot, 'package.json'), '{}');
  const scope = resolveVitestAuditScope(padRoot, { LINEARBITS_MOBILE_LEARN_ROOT: nativeRoot });
  assert.deepEqual(scope.excludedTests, [
    'src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleDraftCheck.test.tsx',
  ]);
});

test('fails rather than excluding parity when an explicitly configured checkout is missing', (t) => {
  const { parent, padRoot } = workspace(t);
  assert.throws(
    () =>
      resolveVitestAuditScope(padRoot, {
        LINEARBITS_MOBILE_LEARN_ROOT: join(parent, 'missing-native'),
      }),
    /LINEARBITS_MOBILE_LEARN_ROOT.*no package\.json/,
  );
});

function report(assertions, overrides = {}) {
  const passed = assertions.filter(({ status }) => status === 'passed').length;
  const failed = assertions.filter(({ status }) => status === 'failed').length;
  const pending = assertions.filter(({ status }) =>
    ['skipped', 'pending', 'disabled'].includes(status),
  ).length;
  const todo = assertions.filter(({ status }) => status === 'todo').length;
  return {
    numTotalTests: assertions.length,
    numPassedTests: passed,
    numFailedTests: failed,
    numPendingTests: pending,
    numTodoTests: todo,
    numPendingTestSuites: 0,
    success: failed === 0,
    testResults: [
      {
        name: '/workspace/example.test.ts',
        assertionResults: assertions.map((assertion) => ({
          title: assertion.name,
          fullName: `suite ${assertion.name}`,
          ...assertion,
        })),
      },
    ],
    ...overrides,
  };
}

test('accepts a non-empty successful report with every test executed', () => {
  const result = auditVitestReport(report([{ name: 'works', status: 'passed' }]));

  assert.equal(result.complete, true);
  assert.deepEqual(result.incompleteTests, []);
});

test('rejects skipped, pending, todo, and disabled tests with their names', () => {
  const result = auditVitestReport(
    report([
      { name: 'skip case', status: 'skipped' },
      { name: 'pending case', status: 'pending' },
      { name: 'todo case', status: 'todo' },
      { name: 'disabled case', status: 'disabled' },
    ]),
  );

  assert.equal(result.complete, false);
  assert.deepEqual(
    result.incompleteTests.map(({ status }) => status),
    ['skipped', 'pending', 'todo', 'disabled'],
  );
  assert.match(formatIncompleteTests(result), /suite todo case/);
});

test('fails closed on counter-only pending work and unknown statuses', () => {
  const counterOnly = auditVitestReport(
    report([{ name: 'works', status: 'passed' }], { numPendingTestSuites: 1 }),
  );
  const unknown = auditVitestReport(report([{ name: 'new state', status: 'blocked' }]));

  assert.equal(counterOnly.complete, false);
  assert.match(formatIncompleteTests(counterOnly), /pending suites=1/);
  assert.equal(unknown.complete, false);
  assert.equal(unknown.incompleteTests[0].status, 'unknown:blocked');
});

test('keeps ordinary failures distinct from incomplete tests', () => {
  const result = auditVitestReport(report([{ name: 'breaks', status: 'failed' }]));

  assert.equal(result.complete, false);
  assert.equal(result.counts.failed, 1);
  assert.deepEqual(result.incompleteTests, []);
});

test('rejects malformed and empty reports', () => {
  assert.throws(() => auditVitestReport({}), /missing testResults/);
  assert.equal(auditVitestReport(report([])).complete, false);
});
