/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import { diffLines } from './lineDiff';
import { classifyRunnerOutage, verdictForRun } from '@/lib/run/runVerdict';
import { firstDiagnosticLine, programLineOffset, remapCompilerLines } from './compilerLines';
import { firstMismatch } from './outputDiff';
import { codeStats, outlineSymbols } from './codeOutline';
import { edgePresets, fuzzCase } from './caseLab';
import { buildLineDecorations, buildResultStatus, consoleToneFor } from './runStudioDerived';
import {
  appendRunHistory,
  clearRunHistory,
  previewLine,
  readRunHistory,
  RUN_HISTORY_LIMIT,
} from '@/store/persistence/runHistory';

describe('diffLines', () => {
  it('reports identical drafts', () => {
    const diff = diffLines('a\nb', 'a\nb');
    expect(diff.identical).toBe(true);
    expect(diff.addedLines).toBe(0);
    expect(diff.rows.every((row) => row.mark === 'same')).toBe(true);
  });

  it('marks added and removed lines with draft line numbers', () => {
    const diff = diffLines('a\nmine\nb', 'a\ntheirs\nb');
    expect(diff.addedLines).toBe(1);
    expect(diff.removedLines).toBe(1);
    expect(diff.draftChanged.has(2)).toBe(true);
    const added = diff.rows.find((row) => row.mark === 'added');
    expect(added).toMatchObject({ text: 'mine', line: 2 });
  });

  it('ignores indentation-only changes', () => {
    const diff = diffLines('  x := 1', 'x := 1');
    expect(diff.identical).toBe(true);
  });
});

describe('buildLineDecorations', () => {
  it('leaves space-only lines unmarked while ignore spaces is on', () => {
    const { referenceDiff, lineDecorations } = buildLineDecorations({
      draft: 'for i:=0;i<n{',
      reference: 'for i := 0; i < n {',
      referenceOpen: true,
      referenceTab: 'diff',
      ignoreSpaces: true,
      ignoreNewlines: true,
      debugMode: false,
      debugStatus: 'idle',
      debugLine: undefined,
    });
    expect(referenceDiff?.identical).toBe(true);
    expect(lineDecorations).toBeUndefined();
  });

  it('leaves a newline-only difference unmarked', () => {
    const { referenceDiff, lineDecorations } = buildLineDecorations({
      draft: 'for i:=0;\ni<n{',
      reference: 'for i := 0; i < n {',
      referenceOpen: true,
      referenceTab: 'diff',
      ignoreSpaces: true,
      ignoreNewlines: true,
      debugMode: false,
      debugStatus: 'idle',
      debugLine: undefined,
    });
    expect(referenceDiff?.identical).toBe(true);
    expect(lineDecorations).toBeUndefined();
  });

  it('marks a space-only line when ignore spaces is off', () => {
    const { lineDecorations } = buildLineDecorations({
      draft: 'for i:=0;i<n{',
      reference: 'for i := 0; i < n {',
      referenceOpen: true,
      referenceTab: 'diff',
      ignoreSpaces: false,
      ignoreNewlines: true,
      debugMode: false,
      debugStatus: 'idle',
      debugLine: undefined,
    });
    expect(lineDecorations?.get(1)).toBe('cm-diff-changed');
  });
});

describe('firstMismatch', () => {
  it('returns null for matching output modulo trailing whitespace', () => {
    expect(firstMismatch('[0,1]  \n', '[0,1]')).toBeNull();
  });

  it('locates the first divergent character', () => {
    const mismatch = firstMismatch('[0,2]', '[0,1]');
    expect(mismatch).not.toBeNull();
    expect(mismatch?.index).toBe(3);
    expect(mismatch?.actual.divergent.startsWith('2')).toBe(true);
    expect(mismatch?.expected.divergent.startsWith('1')).toBe(true);
    expect(mismatch?.location).toBe('line 1, column 4');
  });

  it('reports multi-line locations', () => {
    const mismatch = firstMismatch('a\nbX', 'a\nbY');
    expect(mismatch?.location).toBe('line 2, column 2');
  });
});

describe('outlineSymbols', () => {
  it('finds Go funcs, methods, and types', () => {
    const code = [
      'type Stack struct { data []int }',
      'func (s *Stack) Push(v int) {}',
      'func twoSum(nums []int, target int) []int { return nil }',
    ].join('\n');
    const symbols = outlineSymbols(code, 'go');
    expect(symbols).toEqual([
      { name: 'Stack', kind: 'type', line: 1, detail: 'struct' },
      { name: 'Push', kind: 'method', line: 2, detail: 'Stack' },
      { name: 'twoSum', kind: 'func', line: 3 },
    ]);
  });

  it('finds JS functions and arrows', () => {
    const symbols = outlineSymbols(
      'function a() {}\nconst b = (x) => x;\nclass C {}',
      'javascript',
    );
    expect(symbols.map((symbol) => symbol.name)).toEqual(['a', 'b', 'C']);
  });

  it('finds python defs and classes', () => {
    const symbols = outlineSymbols('class Solution:\n    def solve(self):\n        pass', 'py');
    expect(symbols).toEqual([
      { name: 'Solution', kind: 'class', line: 1 },
      { name: 'solve', kind: 'method', line: 2 },
    ]);
  });
});

describe('codeStats', () => {
  it('counts code lines, loops, branches, and returns', () => {
    const code = [
      '// comment',
      'func f(n int) int {',
      '\tfor i := 0; i < n; i++ {',
      '\t\tif i > 2 {',
      '\t\t\treturn i',
      '\t\t}',
      '\t}',
      '\treturn 0',
      '}',
    ].join('\n');
    const stats = codeStats(code, 'go');
    expect(stats.loops).toBe(1);
    expect(stats.branches).toBe(1);
    expect(stats.returns).toBe(2);
    expect(stats.functions).toBe(1);
    expect(stats.codeLines).toBe(8);
  });
});

describe('outlineSymbols with Go generics', () => {
  it('lists generic types, methods on them, and generic functions', () => {
    const code = [
      'type Stack[T any] struct {',
      '\titems []T',
      '}',
      'func (s *Stack[T]) Push(v T) {}',
      'func Max[T int | float64](a, b T) T {',
      '\treturn a',
      '}',
    ].join('\n');
    const symbols = outlineSymbols(code, 'go');
    // An empty outline ("No functions found yet") used to hide all three.
    expect(symbols.map((s) => `${s.kind}:${s.name}`)).toEqual([
      'type:Stack',
      'method:Push',
      'func:Max',
    ]);
    expect(symbols[1]?.detail).toBe('Stack');
    expect(codeStats(code, 'go').functions).toBe(2);
  });
});

describe('outlineSymbols for Java', () => {
  it('lists classes and their methods, not calls or control flow', () => {
    const code = [
      'import java.util.*;',
      '',
      'public class Solution {',
      '    public int[] twoSum(int[] nums, int target) {',
      '        Map<Integer, Integer> seen = new HashMap<>();',
      '        for (int i = 0; i < nums.length; i++) {',
      '            if (seen.containsKey(target - nums[i])) {',
      '                return new int[] { seen.get(target - nums[i]), i };',
      '            } else if (nums[i] < 0) {',
      '                helper(i);',
      '            }',
      '        }',
      '        return new int[0];',
      '    }',
      '',
      '    private static <T> List<T> wrap(T value) {',
      '        return List.of(value);',
      '    }',
      '}',
      'interface Shape {}',
    ].join('\n');
    const symbols = outlineSymbols(code, 'java');
    // Java used to fall through to the JavaScript patterns: methods never listed.
    expect(symbols.map((s) => `${s.kind}:${s.name}`)).toEqual([
      'class:Solution',
      'method:twoSum',
      'method:wrap',
      'class:Shape',
    ]);
    expect(symbols[1]?.detail).toBe('Solution');
    expect(codeStats(code, 'java').functions).toBe(2);
  });
});

describe('caseLab', () => {
  const input = { nums: [2, 7, 11, 15], target: 9 };

  it('fuzz keeps the record shape and value types', () => {
    const fuzzed = fuzzCase(input, () => 0.42) as { nums: unknown; target: unknown };
    expect(Array.isArray(fuzzed.nums)).toBe(true);
    expect(typeof fuzzed.target).toBe('number');
    expect((fuzzed.nums as unknown[]).every((entry) => typeof entry === 'number')).toBe(true);
  });

  it('edge presets cover array and number shapes', () => {
    const presets = edgePresets(input);
    const ids = presets.map((preset) => preset.id);
    expect(ids).toContain('empty');
    expect(ids).toContain('duplicates');
    expect(ids).toContain('negatives');
    const empty = presets.find((preset) => preset.id === 'empty')?.value as { nums: unknown[] };
    expect(empty.nums).toEqual([]);
    const negatives = presets.find((preset) => preset.id === 'negatives')?.value as {
      target: number;
    };
    expect(negatives.target).toBe(-9);
  });

  it('offers a scale preset so a brute force can be felt, not just argued about', () => {
    const large = edgePresets(input).find((preset) => preset.id === 'large')?.value as {
      nums: unknown[];
      target: number;
    };

    expect(large.nums.length).toBeGreaterThanOrEqual(4000);
    // Tiling, not invention: the values stay ones the problem already accepted.
    expect(new Set(large.nums)).toEqual(new Set(input.nums));
    expect(large.target).toBe(input.target);
  });

  it('reshapes a field as a whole and leaves its rows and pairs intact', () => {
    const grid = [
      [1, 0, 1],
      [0, 1, 0],
    ];
    const edges = [
      [1, 0],
      [2, 1],
    ];
    const preset = (id: string) =>
      edgePresets({ grid, edges }).find((entry) => entry.id === id)?.value as {
        grid: number[][];
        edges: number[][];
      };

    expect(preset('single')).toEqual({ grid: [[1, 0, 1]], edges: [[1, 0]] });
    expect(preset('reversed').edges).toEqual([
      [2, 1],
      [1, 0],
    ]);
    expect(preset('sorted').edges).toEqual(edges);
    const large = preset('large');
    expect(large.grid.length).toBeGreaterThanOrEqual(4000);
    expect(large.grid.every((row) => row.length === 3)).toBe(true);

    const fuzzed = fuzzCase({ edges }, () => 0.42) as { edges: number[][] };
    expect(fuzzed.edges.every((pair) => pair.length === 2)).toBe(true);
  });

  it('offers no array presets for scalar-only input', () => {
    const presets = edgePresets({ n: 4 });
    expect(presets.map((preset) => preset.id)).toEqual(['negatives', 'zeros']);
  });
});

describe('runHistory', () => {
  beforeEach(() => {
    clearRunHistory('account-a', 'item', 'v0');
  });

  it('prepends entries and clamps at the limit', () => {
    for (let index = 0; index < RUN_HISTORY_LIMIT + 5; index += 1) {
      appendRunHistory('account-a', 'item', 'v0', {
        at: index,
        status: 'ran',
        caseLabel: `Run ${index}`,
        ms: index,
        preview: '',
      });
    }
    const history = readRunHistory('account-a', 'item', 'v0');
    expect(history).toHaveLength(RUN_HISTORY_LIMIT);
    expect(history[0]?.at).toBe(RUN_HISTORY_LIMIT + 4);
  });

  it('drops malformed persisted data', () => {
    appendRunHistory('account-a', 'item', 'v0', {
      at: 1,
      status: 'passed',
      caseLabel: 'Example 1',
      ms: 12,
      preview: '[0,1]',
    });
    expect(readRunHistory('account-a', 'item', 'v0')[0]?.status).toBe('passed');
    clearRunHistory('account-a', 'item', 'v0');
    expect(readRunHistory('account-a', 'item', 'v0')).toEqual([]);
  });

  it('keeps the newest source-carrying rows even behind a run of code-free ones', () => {
    appendRunHistory('account-a', 'item', 'v0', {
      at: 1,
      status: 'passed',
      caseLabel: 'Suite',
      ms: 40,
      preview: '3/3 passed',
      suite: { passed: 3, total: 3 },
      code: 'func solve() {}',
    });
    // Single runs carry no source, so they must not spend the code budget the
    // submission list reads from.
    for (let index = 0; index < 8; index += 1) {
      appendRunHistory('account-a', 'item', 'v0', {
        at: index + 2,
        status: 'ran',
        caseLabel: 'Example 1',
        ms: index,
        preview: '',
      });
    }

    expect(readRunHistory('account-a', 'item', 'v0').find((entry) => entry.suite)?.code).toBe(
      'func solve() {}',
    );
  });

  it('drops over-budget source whole instead of truncating it mid-token', () => {
    appendRunHistory('account-a', 'item', 'v0', {
      at: 1,
      status: 'passed',
      caseLabel: 'Suite',
      ms: 40,
      preview: '3/3 passed',
      suite: { passed: 3, total: 3 },
      code: 'x'.repeat(16_001),
    });
    const entry = readRunHistory('account-a', 'item', 'v0')[0];
    expect(entry?.suite).toEqual({ passed: 3, total: 3 });
    expect(entry?.code).toBeUndefined();
  });

  it('previewLine never leaves half an emoji at the cut', () => {
    const line = `${'a'.repeat(79)}🎉🎉`;
    expect(previewLine(line)).toBe(`${'a'.repeat(79)}🎉…`);
  });

  it('previewLine clips to one short line', () => {
    expect(previewLine('a'.repeat(120))).toHaveLength(81);
    expect(previewLine('one\ntwo')).toBe('one');
  });
});

describe('runStudioDerived', () => {
  it('builds result status for suite and single runs', async () => {
    const { buildResultStatus, outputMatchesForCase } = await import('./runStudioDerived');

    expect(
      buildResultStatus({
        suiteRunning: false,
        suiteReport: null,
        canonicalCaseCount: 3,
        running: false,
        result: null,
        verdict: null,
      }),
    ).toBe('Ready');
    expect(
      buildResultStatus({
        suiteRunning: false,
        suiteReport: null,
        canonicalCaseCount: 3,
        running: false,
        result: {
          ok: true,
          stdout: '1',
          stderr: '',
          exitCode: 0,
          timeMs: 1,
          engine: 'worker',
        },
        verdict: 'accepted',
      }),
      // A single matching example is not an acceptance of the problem.
    ).toBe('Case passed');
    expect(outputMatchesForCase(null, null)).toBeNull();
  });

  it('only paints the console verdict green for a suite that finished clean', async () => {
    const { consoleToneFor } = await import('./runStudioDerived');
    const ok: RunResult = {
      ok: true,
      stdout: '[0,1]',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    };
    const suiteCase = (passed: boolean) => ({
      testCase: { id: 'a', label: 'Example 1', detail: 'n = 2', input: {} },
      result: ok,
      passed,
      verdict: passed ? ('accepted' as const) : ('wrong-answer' as const),
    });
    const base = {
      suiteRunning: false,
      running: false,
      suiteReport: null,
      result: null,
      verdict: null,
      outputMatches: null,
    };

    expect(consoleToneFor(base)).toBe('idle');
    expect(consoleToneFor({ ...base, running: true })).toBe('busy');
    expect(consoleToneFor({ ...base, suiteRunning: true })).toBe('busy');
    expect(
      consoleToneFor({
        ...base,
        suiteReport: {
          cases: [suiteCase(true)],
          total: 1,
          durationMs: 9,
          measurement: 'suite-total',
        },
      }),
    ).toBe('ok');
    expect(
      consoleToneFor({
        ...base,
        suiteReport: {
          cases: [suiteCase(false)],
          total: 1,
          durationMs: 9,
          measurement: 'suite-total',
        },
      }),
    ).toBe('bad');
    // A suite cut short reports zero failures too; that is not a pass.
    expect(
      consoleToneFor({
        ...base,
        suiteReport: {
          cases: [suiteCase(true)],
          total: 3,
          durationMs: 9,
          measurement: 'suite-total',
        },
      }),
    ).toBe('idle');
    // A single run only goes green when the case actually had an expectation.
    expect(consoleToneFor({ ...base, result: ok, verdict: 'accepted' })).toBe('idle');
    expect(consoleToneFor({ ...base, result: ok, verdict: 'accepted', outputMatches: true })).toBe(
      'ok',
    );
    expect(consoleToneFor({ ...base, result: ok, verdict: 'wrong-answer' })).toBe('bad');
  });
});

describe('runVerdict', () => {
  function result(overrides: Partial<RunResult>): RunResult {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: 1,
      timeMs: 10,
      engine: 'piston',
      ...overrides,
    };
  }

  it('reads a sandbox kill as a time limit, not a crash', () => {
    // Piston reports run_timeout as signal SIGKILL + null code; the client drops
    // the signal, so a null code with no diagnostics is all that survives.
    expect(verdictForRun(result({ exitCode: null, timeMs: 3000 }), null)).toBe(
      'time-limit-exceeded',
    );
    expect(verdictForRun(result({ exitCode: null, stdout: '[0,1]', ok: false }), true)).toBe(
      'accepted',
    );
    expect(
      verdictForRun(
        result({ engine: 'worker', exitCode: null, error: 'Timed out after 5000ms' }),
        null,
      ),
    ).toBe('time-limit-exceeded');
  });

  it('separates a compile failure from a panic', () => {
    expect(
      verdictForRun(result({ exitCode: 2, stderr: './main.go:47:2: undefined: total' }), null),
    ).toBe('compile-error');
    expect(
      verdictForRun(
        result({
          exitCode: 2,
          stderr:
            'panic: runtime error: index out of range\n\ngoroutine 1 [running]:\nmain.main()\n\t/box/main.go:20',
        }),
        null,
      ),
    ).toBe('runtime-error');
    expect(
      verdictForRun(
        result({
          stderr: 'Traceback (most recent call last):\n  File "main.py", line 8\nKeyError',
        }),
        null,
      ),
    ).toBe('runtime-error');
  });

  it('grades a finished run against the canonical comparison', () => {
    expect(verdictForRun(result({ ok: true, exitCode: 0, stdout: '[0,1]' }), true)).toBe(
      'accepted',
    );
    expect(verdictForRun(result({ ok: true, exitCode: 0, stdout: '[0,2]' }), false)).toBe(
      'wrong-answer',
    );
    // Nothing authoritative to check against is not a verdict.
    expect(verdictForRun(result({ ok: true, exitCode: 0, stdout: '[0,2]' }), null)).toBeNull();
  });

  it('reports an infrastructure failure as an internal error', () => {
    expect(
      verdictForRun(
        result({ exitCode: null, error: 'Run service unreachable', engine: 'piston', stderr: 'x' }),
        null,
      ),
    ).toBe('internal-error');
  });

  it('classifies a 429 into a human message with a cooldown', () => {
    const outage = classifyRunnerOutage(
      'Run service error (HTTP 429): Too many run requests from this client. Try again shortly.',
    );
    expect(outage?.kind).toBe('rate-limited');
    expect(outage?.cooldownMs).toBeGreaterThan(0);
    expect(outage?.message).toContain('Too many run requests from this client');
  });

  it('classifies an outage and leaves a cancel alone', () => {
    expect(classifyRunnerOutage('Run service unreachable')?.kind).toBe('unavailable');
    expect(classifyRunnerOutage('Run service error (HTTP 503): down')?.kind).toBe('unavailable');
    expect(classifyRunnerOutage('Timed out after 16000ms')?.cooldownMs).toBe(0);
    expect(classifyRunnerOutage('Run canceled')).toBeNull();
    expect(classifyRunnerOutage(undefined)).toBeNull();
  });
});

describe('compilerLines', () => {
  const draft = ['func twoSum(nums []int) int {', '\ttotal := 0', '\treturn total', '}'].join('\n');
  const assembled = [
    'package main',
    '',
    'import (__runner_json "encoding/json")',
    '',
    'type ListNode struct { Val int }',
    '',
    draft,
  ].join('\n');

  it('finds the offset the harness introduced', () => {
    expect(programLineOffset(assembled, draft)).toBe(6);
    // A buffer that cannot be located must not invent a shift.
    expect(programLineOffset(assembled, 'something else entirely here')).toBe(0);
  });

  it('rewrites diagnostics into editor coordinates', () => {
    expect(remapCompilerLines('./main.go:8:2: undefined: total', 6)).toBe(
      './main.go:2:2: undefined: total',
    );
    expect(remapCompilerLines('File "main.py", line 9', 6)).toBe('File "main.py", line 3');
    expect(remapCompilerLines('main.ts(9,5): error TS2345', 6)).toBe('main.ts(3,5): error TS2345');
    // Never below the first line, and never touched without an offset.
    expect(remapCompilerLines('main.go:1:1: bad', 6)).toBe('main.go:1:1: bad');
    expect(remapCompilerLines('main.go:8:2: bad', 0)).toBe('main.go:8:2: bad');
  });

  it('locates the first diagnostic line for a jump affordance', () => {
    expect(firstDiagnosticLine('./main.go:2:2: undefined: total')).toBe(2);
    expect(firstDiagnosticLine('no diagnostics here')).toBeNull();
  });
});

describe('a suite that checked nothing does not claim a pass', () => {
  // Nine `prep-*` problems grade entirely with the `any-json` predicate — the
  // weakest sound check, chosen deliberately because those questions have many
  // valid answers. Every case therefore "passes" for any program that prints
  // valid JSON: `print(0)` on serialize-and-deserialize reported 2/2 passed, in
  // green. No server credit was minted (attestingCases already refuses to attest
  // a predicate-only suite) but the console still told the learner their wrong
  // answer was right.
  const ranOk: RunResult = {
    ok: true,
    stdout: '0',
    stderr: '',
    timeMs: 3,
    exitCode: 0,
    engine: 'worker',
  };
  const predicateCase = (id: string) => ({
    testCase: {
      id,
      label: `Example ${id}`,
      detail: '',
      input: {},
      runnerCase: {
        id: `${id}-runner`,
        inputId: `${id}-input`,
        input: {},
        comparator: { kind: 'predicate' as const, predicate: 'any-json' as const },
      },
    },
    result: ranOk,
    passed: true,
    verdict: 'accepted' as const,
  });
  const gradedCase = (id: string) => ({
    testCase: {
      id,
      label: `Example ${id}`,
      detail: '',
      input: {},
      runnerCase: {
        id: `${id}-runner`,
        inputId: `${id}-input`,
        input: {},
        comparator: { kind: 'exact' as const, expected: 0 },
      },
    },
    result: ranOk,
    passed: true,
    verdict: 'accepted' as const,
  });
  const report = (cases: ReturnType<typeof predicateCase>[]) => ({
    cases,
    total: cases.length,
    durationMs: 9,
    measurement: 'suite-total' as const,
  });
  const base = {
    suiteRunning: false,
    running: false,
    result: null,
    verdict: null,
    outputMatches: null,
    canonicalCaseCount: 2,
  };

  it('says what happened instead of "2/2 passed"', () => {
    expect(
      buildResultStatus({
        ...base,
        suiteReport: report([predicateCase('a'), predicateCase('b')]),
      }),
    ).toBe('Ran — output not checked');
  });

  it('is not painted green', () => {
    expect(
      consoleToneFor({ ...base, suiteReport: report([predicateCase('a'), predicateCase('b')]) }),
    ).toBe('idle');
  });

  it('still counts a suite with one real expectation', () => {
    const mixed = report([predicateCase('a'), gradedCase('b') as never]);
    expect(buildResultStatus({ ...base, suiteReport: mixed })).toBe('2/2 passed');
    expect(consoleToneFor({ ...base, suiteReport: mixed })).toBe('ok');
  });
});
