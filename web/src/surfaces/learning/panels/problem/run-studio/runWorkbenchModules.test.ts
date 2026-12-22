import { PlayIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { searchRunCommands, type RunCommand } from './runCommands';
import { createRunCursorStore } from './runCursorStore';
import { diagnosticsForRun, runDiagnostics } from './runDiagnostics';
import { singleRunState } from './runResultCopy';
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

  it('pins the learner’s own frame, not a deeper library or harness one', () => {
    const java = [
      'Exception in thread "main" java.lang.IndexOutOfBoundsException: Index 3 out of bounds',
      '\tat java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:64)',
      '\tat java.base/java.util.ArrayList.get(ArrayList.java:427)',
      '\tat Main.twoSum(Main.java:30)',
    ].join('\n');
    expect([...runDiagnostics(java, 500, 20).keys()]).toEqual([10]);

    const python = [
      'Traceback (most recent call last):',
      '  File "/box/main.py", line 25, in two_sum',
      '  File "/box/main.py", line 4, in helper',
      '  File "/usr/local/lib/python3.12/json/decoder.py", line 30, in decode',
      'ValueError: bad',
    ].join('\n');
    expect([...runDiagnostics(python, 100, 20)]).toEqual([[5, 'ValueError: bad']]);

    const go = [
      'panic: boom',
      'goroutine 1 [running]:',
      'slices.Insert(...)',
      '\t/usr/local/go/src/slices/slices.go:31 +0x1d',
      'main.solve()',
      '\t/tmp/main.go:29 +0x1d',
    ].join('\n');
    expect([...runDiagnostics(go, 100, 20).keys()]).toEqual([9]);
  });

  it('reads a coloured Python traceback', () => {
    const text =
      '  File \u001b[35m"/tmp/main.py"\u001b[0m, line \u001b[35m3\u001b[0m\n\u001b[1;35mIndentationError\u001b[0m: \u001b[35mexpected an indented block\u001b[0m';
    expect([...runDiagnostics(text, 10)]).toEqual([
      [3, 'IndentationError: expected an indented block'],
    ]);
  });

  it('reports lines inside a message in editor terms too', () => {
    const text = './main.go:27:2: x redeclared, other declaration at main.go:24:2';
    expect([...runDiagnostics(text, 50, 20)]).toEqual([
      [7, 'x redeclared, other declaration at main.go:4:2'],
    ]);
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
    expect(state.scratch).toEqual({});
  });

  it('compares by value, and says nothing without both sides', () => {
    expect(savedCaseMatches('[0, 1]', '[0,1]\n')).toBe(true);
    expect(savedCaseMatches('[0, 1]', '[1,0]\n')).toBe(false);
    expect(savedCaseMatches('', '[0,1]')).toBeNull();
    expect(savedCaseMatches('[0, 1]', null)).toBeNull();
  });
});

describe('singleRunState', () => {
  it('does not say nothing was checked when the learner said what to expect', () => {
    expect(singleRunState(null, null).detail).toMatch(/No automatic check/);
    expect(singleRunState(null, null, '[0, 1]').detail).toMatch(/output you expected/);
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
