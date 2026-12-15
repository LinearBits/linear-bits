import { describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import { lessonRunOutputMatches, normalizeLessonRunOutput } from '@/lib/run/runnerOutputMatch';
import {
  addSnapshot,
  appendRunHistory,
  changedVars,
  clampFontSize,
  diffOutputLines,
  draftStats,
  EDITOR_FONT_DEFAULT,
  EDITOR_FONT_MAX,
  EDITOR_FONT_MIN,
  formatDebugValue,
  formatRunDuration,
  highlightSegments,
  normalizeRunnerPrefs,
  outcomeLabel,
  outcomeTone,
  prepareDebugSource,
  RUN_HISTORY_LIMIT,
  runOutcomeOf,
  searchOutput,
  SNAPSHOT_LIMIT,
  traceableFunctions,
  type RunHistoryEntry,
} from './lessonRunnerModel';

function entry(overrides: Partial<RunHistoryEntry> = {}): RunHistoryEntry {
  return {
    id: 'run-1',
    outcome: 'pass',
    timeMs: 10,
    engine: 'piston',
    exitCode: 0,
    at: 1_700_000_000_000,
    code: 'print(1)',
    stdin: '',
    stdout: '1\n',
    stderr: '',
    ...overrides,
  };
}

function result(overrides: Partial<RunResult> = {}): RunResult {
  return {
    ok: true,
    stdout: '',
    stderr: '',
    exitCode: 0,
    timeMs: 5,
    engine: 'piston',
    ...overrides,
  };
}

describe('output normalization', () => {
  it('strips CR and a single trailing newline', () => {
    expect(normalizeLessonRunOutput('one\r\ntwo\r\n')).toBe('one\ntwo');
    expect(lessonRunOutputMatches('hello\r\n', 'hello\n')).toBe(true);
    expect(lessonRunOutputMatches('hello\n\n', 'hello\n')).toBe(false);
  });
});

describe('diffOutputLines', () => {
  it('reports identical output with no rows to fix', () => {
    const diff = diffOutputLines('a\nb\n', 'a\nb');
    expect(diff.identical).toBe(true);
    expect(diff.firstMismatch).toBeNull();
    expect(diff.extraLines).toBe(0);
    expect(diff.missingLines).toBe(0);
  });

  it('marks produced lines as + and expected lines as -, pointing at the first mismatch', () => {
    const diff = diffOutputLines('one\nTWO\nthree', 'one\ntwo\nthree');
    expect(diff.identical).toBe(false);
    expect(diff.firstMismatch).toBe(2);
    expect(diff.extraLines).toBe(1);
    expect(diff.missingLines).toBe(1);
    expect(diff.rows.map((row) => `${row.mark}:${row.text}`)).toEqual([
      'same:one',
      'actual:TWO',
      'expected:two',
      'same:three',
    ]);
  });

  it('treats whitespace as significant — a trailing space is a real difference', () => {
    const diff = diffOutputLines('hello ', 'hello');
    expect(diff.identical).toBe(false);
    expect(diff.extraLines).toBe(1);
    expect(diff.missingLines).toBe(1);
  });

  it('flags a missing line when the program printed too little', () => {
    const diff = diffOutputLines('one', 'one\ntwo');
    expect(diff.missingLines).toBe(1);
    expect(diff.extraLines).toBe(0);
    expect(diff.firstMismatch).toBe(2);
  });
});

describe('searchOutput / highlightSegments', () => {
  it('filters matching lines case-insensitively and counts them', () => {
    const search = searchOutput('alpha\nBETA\nbeta again\ngamma', 'beta');
    expect(search.matches).toBe(2);
    expect(search.rows).toEqual([
      { line: 2, text: 'BETA' },
      { line: 3, text: 'beta again' },
    ]);
    expect(search.truncated).toBe(false);
  });

  it('matches nothing for an empty query', () => {
    expect(searchOutput('alpha', '   ')).toEqual({ rows: [], matches: 0, truncated: false });
  });

  it('splits a line into plain and matched segments', () => {
    expect(highlightSegments('a beta b', 'beta')).toEqual([
      { text: 'a ', match: false },
      { text: 'beta', match: true },
      { text: ' b', match: false },
    ]);
    expect(highlightSegments('plain', '')).toEqual([{ text: 'plain', match: false }]);
  });
});

describe('run outcomes', () => {
  it('folds the expected-stdout check into the outcome', () => {
    expect(runOutcomeOf(result(), null)).toBe('pass');
    expect(runOutcomeOf(result(), true)).toBe('pass');
    expect(runOutcomeOf(result(), false)).toBe('fail');
    expect(runOutcomeOf(result({ ok: false }), null)).toBe('crash');
    expect(runOutcomeOf(result({ error: 'offline' }), null)).toBe('error');
  });

  it('blames the snippet, not the platform, when the worker deadline stops a loop', () => {
    expect(
      runOutcomeOf(result({ ok: false, engine: 'worker', error: 'Timed out after 8000ms' }), null),
    ).toBe('crash');
  });

  it('labels a plain success differently when the lesson asserts output', () => {
    expect(outcomeLabel('pass', false)).toBe('Run completed');
    expect(outcomeLabel('pass', true)).toBe('Output matched');
    expect(outcomeLabel('stopped', true)).toBe('Stopped');
    expect(outcomeTone('pass')).toBe('good');
    expect(outcomeTone('fail')).toBe('bad');
    expect(outcomeTone('stopped')).toBe('neutral');
  });
});

describe('run history', () => {
  it('keeps the newest runs first and caps the list', () => {
    let history: RunHistoryEntry[] = [];
    for (let index = 0; index < RUN_HISTORY_LIMIT + 3; index += 1) {
      history = appendRunHistory(history, entry({ id: `run-${index}`, timeMs: index }));
    }
    expect(history).toHaveLength(RUN_HISTORY_LIMIT);
    expect(history[0]?.id).toBe(`run-${RUN_HISTORY_LIMIT + 2}`);
  });

  it('bounds stored code so history cannot grow without limit', () => {
    const history = appendRunHistory([], entry({ code: 'x'.repeat(9000) }));
    expect(history[0]?.code.length).toBe(6000);
  });

  it('keeps the expectation a run was checked against', () => {
    const history = appendRunHistory([], entry({ expectedStdout: '1\n' }));
    expect(history[0]?.expectedStdout).toBe('1\n');
  });

  // A trimmed expectation no longer matches the run's stdout, so a replay would
  // fail a run that passed: an oversized one is left out rather than cut.
  it('drops an expectation too long to store instead of trimming it', () => {
    const history = appendRunHistory([], entry({ expectedStdout: 'x'.repeat(6001) }));
    expect(history[0]).not.toHaveProperty('expectedStdout');
    expect(history[0]?.stdout).toBe('1\n');
    const atLimit = appendRunHistory([], entry({ expectedStdout: 'x'.repeat(6000) }));
    expect(atLimit[0]?.expectedStdout).toHaveLength(6000);
  });
});

describe('snapshots', () => {
  it('keeps the newest checkpoints and caps the list', () => {
    let snapshots = addSnapshot([], { id: 'a', label: '10:00', code: 'a', at: 1 });
    snapshots = addSnapshot(snapshots, { id: 'b', label: '10:01', code: 'b', at: 2 });
    snapshots = addSnapshot(snapshots, { id: 'c', label: '10:02', code: 'c', at: 3 });
    snapshots = addSnapshot(snapshots, { id: 'd', label: '10:03', code: 'd', at: 4 });
    expect(snapshots).toHaveLength(SNAPSHOT_LIMIT);
    expect(snapshots.map((snapshot) => snapshot.id)).toEqual(['d', 'c', 'b']);
  });
});

describe('preferences', () => {
  it('clamps font size into the supported range', () => {
    expect(clampFontSize(2)).toBe(EDITOR_FONT_MIN);
    expect(clampFontSize(99)).toBe(EDITOR_FONT_MAX);
    expect(clampFontSize(Number.NaN)).toBe(EDITOR_FONT_DEFAULT);
  });

  it('fills defaults for a partial or broken stored blob', () => {
    expect(normalizeRunnerPrefs(null)).toEqual({
      fontSize: EDITOR_FONT_DEFAULT,
      wrap: true,
      fullscreen: false,
      autoRun: false,
    });
    expect(normalizeRunnerPrefs({ fontSize: 40, autoRun: true })).toEqual({
      fontSize: EDITOR_FONT_MAX,
      wrap: true,
      fullscreen: false,
      autoRun: true,
    });
  });
});

describe('step tracing', () => {
  const GO_SNIPPET = [
    'package main',
    '',
    'import "fmt"',
    '',
    'func double(x int) int {',
    '\treturn x * 2',
    '}',
    '',
    'func main() {',
    '\tfmt.Println(double(21))',
    '}',
    '',
  ].join('\n');

  it('offers named helpers and never func main for Go', () => {
    expect(traceableFunctions(GO_SNIPPET, 'go')).toEqual(['double']);
  });

  it('reads defs, function declarations, and methods per language', () => {
    expect(traceableFunctions('def solve(n):\n    return n\n', 'python')).toEqual(['solve']);
    expect(traceableFunctions('export function solve(n) {\n  return n;\n}\n', 'js')).toEqual([
      'solve',
    ]);
    expect(
      traceableFunctions('public static int solve(int n) {\n  return n;\n}\n', 'java'),
    ).toEqual(['solve']);
  });

  it('skips signatures the tracer cannot instrument', () => {
    // Multi-line signature: the instrumenters require the brace on the header line.
    expect(traceableFunctions('func wide(\n\tx int,\n) int {\n\treturn x\n}\n', 'go')).toEqual([]);
    expect(traceableFunctions(GO_SNIPPET, 'ruby')).toEqual([]);
  });

  it('gives Go the aliased imports its emitted tracer helper needs', () => {
    const prepared = prepareDebugSource(GO_SNIPPET, 'go', 'double');
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.code).toContain('import __runner_fmt "fmt"');
    expect(prepared.code).toContain('import __runner_json "encoding/json"');
    // The original program shell survives, so the traced function still gets called.
    expect(prepared.code).toContain('func main() {');
    expect(prepared.code.indexOf('package main')).toBeLessThan(
      prepared.code.indexOf('import __runner_fmt'),
    );
  });

  it('surfaces the tracer refusal instead of running a broken program', () => {
    const prepared = prepareDebugSource(GO_SNIPPET, 'go', 'main');
    expect(prepared.ok).toBe(false);
    if (prepared.ok) return;
    expect(prepared.error).toMatch(/func main/i);
  });

  it('formats traced values and flags the ones that changed', () => {
    expect(formatDebugValue('hi')).toBe('"hi"');
    expect(formatDebugValue([1, 2])).toBe('[1,2]');
    expect(formatDebugValue(undefined)).toBe('undefined');

    const changed = changedVars({ i: 2, sum: 3 }, { i: 1, sum: 3 });
    expect([...changed]).toEqual(['i']);
    expect([...changedVars({ i: 0 }, undefined)]).toEqual(['i']);
  });
});

describe('misc formatting', () => {
  it('formats durations in ms below a second and seconds above', () => {
    expect(formatRunDuration(12.4)).toBe('12ms');
    expect(formatRunDuration(1500)).toBe('1.50s');
    expect(formatRunDuration(-1)).toBe('0ms');
    // Rounding to 1000 crosses the unit boundary: never "1000ms".
    expect(formatRunDuration(999.6)).toBe('1.00s');
  });

  it('counts draft lines, chars, and whether it diverged from the lesson source', () => {
    expect(draftStats('a\nb', 'a\nb')).toEqual({ lines: 2, chars: 3, modified: false });
    expect(draftStats('a\nb\n', 'a\nb')).toEqual({ lines: 3, chars: 4, modified: true });
    expect(draftStats('', 'a')).toEqual({ lines: 0, chars: 0, modified: true });
  });
});
