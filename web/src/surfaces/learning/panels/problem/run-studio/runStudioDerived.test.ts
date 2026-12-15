import { describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import {
  buildResultStatus,
  buildTestEvidence,
  consoleToneFor,
  outputMatchesForCase,
} from './runStudioDerived';
import type { RunTestCase, SuiteReport } from './runStudioShared';

const shapeCase: RunTestCase = {
  id: 'shape',
  label: 'Example 1',
  detail: 'shape only',
  input: { nums: [2, 7], target: 9 },
  runnerCase: {
    id: 'shape',
    inputId: 'shape',
    comparator: { kind: 'predicate', predicate: 'any-json' },
  },
};

const gradedCase: RunTestCase = {
  ...shapeCase,
  id: 'graded',
  runnerCase: {
    id: 'graded',
    inputId: 'graded',
    comparator: { kind: 'exact', expected: [0, 1] },
  },
};

const result: RunResult = {
  ok: true,
  stdout: '[0,1]\n',
  stderr: '',
  exitCode: 0,
  timeMs: 12,
  engine: 'piston',
};

describe('shape-only Run results', () => {
  it('does not turn a valid but ungraded answer into a case pass', () => {
    expect(outputMatchesForCase(result, shapeCase)).toBeNull();
    expect(outputMatchesForCase(result, gradedCase)).toBe(true);
    expect(outputMatchesForCase({ ...result, stdout: 'not json' }, shapeCase)).toBe(false);
  });

  it('keeps a predicate-only suite and coach evidence neutral', () => {
    const report: SuiteReport = {
      cases: [{ testCase: shapeCase, result, passed: true, verdict: 'accepted' }],
      total: 1,
      durationMs: 12,
      measurement: 'suite-total',
    };
    expect(
      buildResultStatus({
        suiteRunning: false,
        suiteReport: report,
        canonicalCaseCount: 1,
        running: false,
        result: null,
        verdict: null,
      }),
    ).toBe('Ran — output not checked');
    expect(
      consoleToneFor({
        suiteRunning: false,
        suiteReport: report,
        running: false,
        result: null,
        verdict: null,
        outputMatches: null,
      }),
    ).toBe('idle');
    expect(
      buildTestEvidence({
        suiteRunning: false,
        running: false,
        suiteReport: report,
        result: null,
        selectedCase: shapeCase,
        matchOutput: result.stdout,
        passedCaseIds: new Set(['shape']),
        gradedCases: [shapeCase],
        canonicalCaseCount: 1,
      }),
    ).toEqual({ latest: 'unverified', passed: 0, total: 1 });
  });
});
