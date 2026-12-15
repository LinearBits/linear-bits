import { describe, expect, it } from 'vitest';
import { hasPassedCanonicalCases } from '@/store/study/canonicalRunEvidence';
import type { RunnerCase } from '@/core/types';
import {
  attestingCases,
  isShapeOnlyCase,
  suiteIsAccepted,
  type RunTestCase,
  type SuiteCaseResult,
  type SuiteReport,
} from './runStudioShared';

function testCase(id: string, comparator?: RunnerCase['comparator']): RunTestCase {
  return {
    id,
    label: id,
    detail: '',
    input: null,
    ...(comparator ? { runnerCase: { id, inputId: id, comparator } } : {}),
  };
}

function passing(target: RunTestCase): SuiteCaseResult {
  return {
    testCase: target,
    result: { ok: true, stdout: '', stderr: '', exitCode: 0, timeMs: 10, engine: 'piston' },
    passed: true,
    verdict: 'accepted',
  };
}

function report(cases: SuiteCaseResult[], total: number): SuiteReport {
  return { cases, total, durationMs: 10, measurement: 'suite-total' };
}

const SHAPE = testCase('shape', { kind: 'predicate', predicate: 'non-empty' });
const EXACT = testCase('exact', { kind: 'exact', expected: 3 });
const ONE_OF = testCase('one-of', { kind: 'one-of', options: [1, 5] });

describe('attestingCases', () => {
  it('drops shape-only checks and keeps every real expectation', () => {
    expect(attestingCases([EXACT, SHAPE, ONE_OF, testCase('ungraded')])).toEqual([EXACT, ONE_OF]);
    expect(isShapeOnlyCase(SHAPE)).toBe(true);
    expect(isShapeOnlyCase(ONE_OF)).toBe(false);
  });

  it('never lets a suite of shape checks alone attest a solve', () => {
    // A "non-empty answer" check passes any answer of the right kind, so a green
    // suite built only from them is not evidence the problem was solved.
    const passedEverything = new Set(['shape']);

    expect(hasPassedCanonicalCases(attestingCases([SHAPE]), passedEverything)).toBe(false);
  });

  it('does not treat a suite the runner cut short as accepted', () => {
    // Two of three cases ran before the runner died: no failures, no acceptance.
    expect(suiteIsAccepted(report([passing(EXACT), passing(ONE_OF)], 3))).toBe(false);
    expect(suiteIsAccepted(report([passing(EXACT), passing(ONE_OF)], 2))).toBe(true);
    expect(suiteIsAccepted(report([], 0))).toBe(false);
    expect(suiteIsAccepted(null)).toBe(false);
  });

  it('does not treat an all-green suite of shape checks as accepted', () => {
    expect(suiteIsAccepted(report([passing(SHAPE)], 1))).toBe(false);
    expect(suiteIsAccepted(report([passing(SHAPE), passing(EXACT)], 2))).toBe(true);
  });

  it('still attests when a real expectation passes alongside a shape check', () => {
    const attesting = attestingCases([EXACT, SHAPE]);

    expect(hasPassedCanonicalCases(attesting, new Set(['exact']))).toBe(true);
    expect(hasPassedCanonicalCases(attesting, new Set(['shape']))).toBe(false);
  });
});
