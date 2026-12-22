import { PlayIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { searchRunCommands, type RunCommand } from './runCommands';
import { createRunCursorStore } from './runCursorStore';
import { diagnosticsForRun, runDiagnostics } from './runDiagnostics';
import { normalizeRunLayout, RUN_SPLIT_LIMITS, runSplitGeometry } from './runWorkspaceLayout';
import { MAX_SAVED_CASES, normalizeSavedCases, savedCaseMatches } from './useRunSavedCases';

describe('normalizeRunLayout', () => {
  it('falls back to the defaults for anything it does not recognise', () => {
    for (const value of [null, 'x', [], { problemPct: 'wide', placement: 'left' }]) {
      expect(normalizeRunLayout(value)).toEqual({
        problemPct: RUN_SPLIT_LIMITS.problem.default,
        belowPct: RUN_SPLIT_LIMITS.below.default,
        besidePct: RUN_SPLIT_LIMITS.beside.default,
        placement: 'bottom',
        consoleOpen: null,
      });
    }
  });

  it('clamps a split that would hide a pane', () => {
    const layout = normalizeRunLayout({ problemPct: 95, belowPct: -4, placement: 'right' });
    expect(layout.problemPct).toBe(RUN_SPLIT_LIMITS.problem.max);
    expect(layout.belowPct).toBe(RUN_SPLIT_LIMITS.below.min);
    expect(layout.placement).toBe('right');
  });
});

describe('runSplitGeometry', () => {
  it('leaves the editor room between a wide problem column and a side console', () => {
    const layout = normalizeRunLayout({ problemPct: 42, besidePct: 45, placement: 'right' });
    const beside = runSplitGeometry(layout, { consoleRight: true, problemOpen: true });
    expect(beside.consolePct - layout.problemPct).toBeGreaterThanOrEqual(20);
    expect(runSplitGeometry(layout, { consoleRight: true, problemOpen: false }).consolePct).toBe(
      45,
    );
  });
});

describe('runDiagnostics', () => {
  it.each([
    ['TypeScript', 'main.ts(3,5): error TS2322: Type A is not assignable.', 3, 'Type A is not'],
    ['Go', '# command-line-arguments\n./main.go:4:2: undefined: seen', 4, 'undefined: seen'],
    ['Java', 'Main.java:2: error: cannot find symbol\n  symbol: x', 2, 'cannot find symbol'],
    [
      'Python',
      'Traceback (most recent call last):\n  File "main.py", line 40, in <module>\n  File "main.py", line 5, in two_sum\nKeyError: 7',
      5,
      'KeyError: 7',
    ],
    [
      'a Java trace',
      'Exception in thread "main" java.lang.NullPointerException\n\tat Solution.solve(Main.java:6)',
      6,
      'NullPointerException',
    ],
    [
      'a Go panic',
      'panic: index out of range [3]\n\ngoroutine 1 [running]:\nmain.solve()\n\t/tmp/main.go:7 +0x1d',
      7,
      'index out of range',
    ],
  ])('pins %s errors to their line', (_name, text, line, message) => {
    const found = runDiagnostics(text, 10);
    expect([...found.keys()]).toEqual([line]);
    expect(found.get(line)).toContain(message);
  });

  it('never pins a harness error to the learner’s code', () => {
    expect(runDiagnostics('./main.go:88:2: undefined: solve', 10).size).toBe(0);
  });

  it('stays quiet after a clean run', () => {
    const result = { ok: true, stderr: './main.go:2:1: note' } as never;
    expect(
      diagnosticsForRun({ result, suiteReport: null, compileLineOffset: 0, draftLineCount: 5 }),
    ).toBeUndefined();
  });
});

describe('saved testcases', () => {
  it('drops malformed and duplicate entries and keeps to the limit', () => {
    const cases = Array.from({ length: MAX_SAVED_CASES + 3 }, (_, index) => ({
      id: `c${index}`,
      name: 'n',
      input: '{}',
      expected: '',
    }));
    const state = normalizeSavedCases({ cases: [null, { id: 1 }, cases[0], ...cases], scratch: 4 });
    expect(state.cases).toHaveLength(MAX_SAVED_CASES);
    expect(new Set(state.cases.map((item) => item.id)).size).toBe(MAX_SAVED_CASES);
    expect(state.scratch).toBeNull();
  });

  it('compares by value, and says nothing without both sides', () => {
    expect(savedCaseMatches('[0, 1]', '[0,1]\n')).toBe(true);
    expect(savedCaseMatches('[0, 1]', '[1,0]\n')).toBe(false);
    expect(savedCaseMatches('', '[0,1]')).toBeNull();
    expect(savedCaseMatches('[0, 1]', null)).toBeNull();
  });
});

describe('searchRunCommands', () => {
  const command = (id: string, group: RunCommand['group'], label: string, keywords = '') =>
    ({ id, group, label, keywords, icon: PlayIcon, run: () => {} }) satisfies RunCommand;
  const commands = [
    command('run', 'Run', 'Run code', 'execute'),
    command('all', 'Run', 'Run all testcases'),
    command('wrap', 'Editor', 'Wrap long lines'),
    command('focus', 'View', 'Focus mode', 'zen'),
  ];

  it('keeps every command, grouped, with no query', () => {
    expect(searchRunCommands(commands, '').map((section) => section.name)).toEqual([
      'Run',
      'Editor',
      'View',
    ]);
  });

  it('finds by keyword and ranks a label match first', () => {
    expect(searchRunCommands(commands, 'zen')[0]?.commands[0]?.id).toBe('focus');
    expect(searchRunCommands(commands, 'run all')[0]?.commands.map((item) => item.id)).toEqual([
      'all',
    ]);
    expect(searchRunCommands(commands, 'nothing here')).toEqual([]);
  });
});

describe('createRunCursorStore', () => {
  it('tells listeners only when the caret actually moved', () => {
    const store = createRunCursorStore();
    let calls = 0;
    const stop = store.subscribe(() => (calls += 1));
    store.set(3, 4);
    store.set(3, 4);
    expect(calls).toBe(1);
    expect(store.get()).toEqual({ line: 3, column: 4 });
    stop();
    store.set(5, 1);
    expect(calls).toBe(1);
  });
});
