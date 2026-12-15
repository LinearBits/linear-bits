import { describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import { starterStubFor } from './starterStub';
import { suitePerformanceNote } from './suitePerformance';
import type { RunTestCase, SuiteCaseResult, SuiteReport } from './runStudioShared';

const REFERENCE = [
  'package main',
  '',
  'type pair struct {',
  '\ta int',
  '}',
  '',
  'func twoSum(nums []int, target int) int {',
  '\tfor i := range nums {',
  '\t\treturn i',
  '\t}',
  '\treturn -1',
  '}',
].join('\n');

function suiteCase(timeMs: number, hidden = false): SuiteCaseResult {
  const testCase: RunTestCase = {
    id: 'case-a',
    label: 'Case A',
    detail: '',
    input: null,
    ...(hidden ? { visibility: 'hidden' as const } : {}),
  };
  const result: RunResult = {
    ok: true,
    stdout: '',
    stderr: '',
    exitCode: 0,
    timeMs,
    engine: 'piston',
  };
  return { testCase, result, passed: true, verdict: 'accepted' };
}

function report(overrides: Partial<SuiteReport>): SuiteReport {
  return {
    cases: [suiteCase(100)],
    total: 1,
    durationMs: 100,
    measurement: 'suite-total',
    ...overrides,
  };
}

describe('starterStubFor', () => {
  it('keeps the exact public signature without copying authored helpers or the answer', () => {
    const stub = starterStubFor(REFERENCE, 'go');

    expect(stub).toBe(
      [
        'package main',
        '',
        'func twoSum(nums []int, target int) int {',
        '\t// TODO: implement twoSum',
        '\tvar result int',
        '\treturn result',
        '}',
        '',
      ].join('\n'),
    );
    expect(stub).not.toContain('type pair struct {');
    expect(stub).not.toContain('return -1');
  });

  it('keeps the Python runner signature without copying the answer', () => {
    expect(starterStubFor('def two_sum(nums, target):\n    return -1\n', 'python')).toBe(
      [
        'from typing import Any, Dict, List, Optional, Set, Tuple',
        '',
        'def two_sum(nums, target):',
        '    # TODO: implement two_sum',
        '    result = None',
        '    return result',
        '',
      ].join('\n'),
    );
    expect(starterStubFor('', 'go')).toBe('');
  });

  it('refuses to hand back a source it could not stub', () => {
    // No func/type declarations means extractSkeleton echoes the input; returning
    // that would be the solution under another name.
    expect(starterStubFor('package main\n\nconst answer = 42\n', 'go')).toBe('');
  });
});

describe('suitePerformanceNote', () => {
  it('says what it measured rather than implying execution time', () => {
    const note = suitePerformanceNote(report({ durationMs: 220 }));

    expect(note?.level).toBe('measured');
    expect(note?.message).toContain('220 ms end to end');
    expect(note?.message).toContain('compile and network included');
  });

  it('flags a run close to the sandbox kill and names the held-out inputs', () => {
    const note = suitePerformanceNote(
      report({ durationMs: 2_400, cases: [suiteCase(2_400), suiteCase(2_400, true)] }),
    );

    expect(note?.level).toBe('near-limit');
    expect(note?.message).toContain('held-out large inputs');
  });

  it('does not promise held-out inputs to a problem that has none', () => {
    const note = suitePerformanceNote(report({ durationMs: 2_400 }));

    expect(note?.level).toBe('near-limit');
    expect(note?.message).not.toContain('held-out');
    expect(note?.message).toContain('killed mid-run');
  });

  it('measures the slowest case when the suite ran case by case', () => {
    const note = suitePerformanceNote(
      report({
        measurement: 'per-case',
        cases: [suiteCase(120), suiteCase(2_800)],
        durationMs: 2_920,
      }),
    );

    // The total of N separate requests is not one program's runtime; the slowest
    // single case is the number that says something about the algorithm.
    expect(note?.message).toContain('2,800 ms');
    expect(note?.level).toBe('near-limit');
  });

  it('stays quiet when nothing was measured', () => {
    expect(suitePerformanceNote(null)).toBeNull();
    expect(suitePerformanceNote(report({ cases: [], durationMs: 0 }))).toBeNull();
  });
});
