/**
 * @vitest-environment happy-dom
 *
 * "Edit & Run" on a lesson snippet opens the snippet's own scratch in Quick
 * Scratch — no dialog — and that scratch runs through the lesson run session.
 * The host below stands in for the drawer: it renders the active scratch's
 * workspace while Quick Scratch is open.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { EDITOR_FONT_DEFAULT } from './lessonRunnerModel';

const runner = vi.hoisted(() => ({
  available: true,
  running: false,
  result: null as {
    ok: boolean;
    stdout: string;
    stderr: string;
    exitCode: number | null;
    timeMs: number;
    engine: 'worker' | 'piston';
    error?: string;
    denied?: {
      reason: 'insufficient' | 'signin' | 'unavailable';
      message: string;
      cost?: number;
      balance?: number;
      allowance?: number;
      periodEnd?: string;
    };
    charged?: { cost: number; balance: number; unlimited: boolean };
  } | null,
  run: vi.fn(),
  clear: vi.fn(),
}));

const runnerSnippetSupportedMock = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/lib/run/runnerSnippetSupport', () => ({
  runnerSnippetSupported: runnerSnippetSupportedMock,
}));

vi.mock('@/lib/run', async () => {
  const actual = await vi.importActual<typeof import('@/lib/run')>('@/lib/run');
  return {
    ...actual,
    useRunnableLang: () => ({
      runnable: runner.available,
      disabledReason: 'Go runner is unavailable on this deployment.',
    }),
    useCodeRunner: () => ({
      running: runner.running,
      result: runner.result,
      run: runner.run,
      clear: runner.clear,
    }),
  };
});

const navigation = vi.hoisted(() => ({ openProblem: vi.fn() }));
vi.mock('@/store/workspace', () => {
  const workspace = { theme: 'light', themePreset: 'default', openProblem: navigation.openProblem };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useOptionalWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange?: (value: string) => void;
  }) => (
    <textarea
      aria-label="Lesson code editor"
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

vi.mock('../typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code }: { code: string }) => <pre data-testid="typealong">{code}</pre>,
}));

const featureFlagState = vi.hoisted(() => ({ debug_trace: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string, fallback = true) =>
    key === 'debug_trace' ? featureFlagState.debug_trace : fallback,
}));

const accessState = vi.hoisted(() => ({
  current: { state: 'open' } as { state: 'open' } | { state: 'locked'; reason: 'sign-in' | 'plan' },
  askedFor: [] as string[],
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) => {
      accessState.askedFor.push(itemId);
      return accessState.current;
    },
  };
});
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked-notice">{drill} is locked</div>
  ),
}));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: () => ({
    locked: false,
    prompt: vi.fn(),
    planName: 'Pro',
  }),
}));

// The snippet runner's wallet. Unmetered by default; flipped per test to
// assert the price up front and the answer when the wallet is empty.
const lessonTokens = vi.hoisted(() => ({
  available: false,
  unlimited: false,
  balance: 0,
  prices: { code_run: 1, debug_trace: 3 } as Record<string, number | undefined>,
  refresh: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: false,
    signedIn: lessonTokens.available,
    available: lessonTokens.available,
    unlimited: lessonTokens.unlimited,
    balance: lessonTokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T12:00:00Z'),
    costOf: (action: string) => lessonTokens.prices[action] ?? null,
    canAfford: (action: string) =>
      lessonTokens.unlimited || (lessonTokens.prices[action] ?? 0) <= lessonTokens.balance,
    isUnlocked: () => false,
    spend: () => Promise.resolve({ ok: false as const, reason: 'unavailable' as const, error: '' }),
    refresh: lessonTokens.refresh,
    noteCharged: lessonTokens.refresh,
  }),
}));

import { LessonRunnableSnippet } from './LessonRunnableSnippet';
import {
  resetMultiScratchesForTests,
  snippetScratchKey,
  useActiveScratch,
  useMultiScratches,
} from '@/store/persistence/multiScratchStore';
import {
  closeQuickScratch,
  resetQuickScratchForTests,
  useQuickScratchState,
} from '@/store/learn/quickScratchStore';
import { ScratchCodeWorkspace } from '@/surfaces/learning/learn/scratch/workspace/ScratchCodeWorkspace';

const SOURCE = 'package main\nimport "fmt"\nfunc main() { fmt.Println("hello") }\n';
const LESSON_ID = 'go-tiny-variables';
const ITEM_ID = `lesson-${LESSON_ID}-basic`;

/** Quick Scratch, reduced to what this suite needs: the open scratch's workspace. */
function ScratchHost() {
  const { open } = useQuickScratchState();
  const active = useActiveScratch();
  if (!open || active?.type !== 'code') return null;
  return (
    <div data-testid="quick-scratch">
      <ScratchCodeWorkspace key={active.id} scratch={active} />
    </div>
  );
}

function renderSnippet(
  runConfig: { stdin?: string; expectedStdout?: string; challenge?: string } = {},
  props: { code?: string; lang?: string; itemId?: string } = {},
) {
  return render(
    <>
      <LessonRunnableSnippet
        code={props.code ?? SOURCE}
        lang={props.lang ?? 'go'}
        itemId={props.itemId ?? ITEM_ID}
        curriculumItemId={LESSON_ID}
        run={runConfig}
      />
      <ScratchHost />
    </>,
  );
}

async function launchScratch() {
  fireEvent.click(await screen.findByRole('button', { name: /edit & run/i }));
  const host = await screen.findByTestId('quick-scratch');
  const editor = await within(host).findByRole('textbox', { name: /lesson code editor/i });
  return { host, editor };
}

async function openScratch(
  runConfig: Parameters<typeof renderSnippet>[0] = {},
  props: Parameters<typeof renderSnippet>[1] = {},
) {
  const view = renderSnippet(runConfig, props);
  await launchScratch();
  return view;
}

const JS_SOURCE = 'console.log("hello");\n';

function runButton() {
  return screen.getByRole('button', { name: /^run\b/i });
}

/** The runner hook is stubbed; a no-op edit nudges the re-render that reads it. */
function nudge() {
  const title = screen.getByRole('textbox', { name: 'Scratch title' }) as HTMLInputElement;
  fireEvent.change(title, { target: { value: `${title.value} ` } });
}

beforeEach(() => {
  localStorage.clear();
  resetMultiScratchesForTests();
  resetQuickScratchForTests();
  lessonTokens.available = false;
  lessonTokens.unlimited = false;
  lessonTokens.balance = 0;
  lessonTokens.prices = { code_run: 1, debug_trace: 3 };
  lessonTokens.refresh.mockClear();
  runner.available = true;
  runner.running = false;
  runner.result = null;
  runner.run.mockReset();
  runner.clear.mockReset();
  runner.clear.mockImplementation(() => {
    runner.result = null;
  });
  runnerSnippetSupportedMock.mockReset();
  runnerSnippetSupportedMock.mockResolvedValue(true);
  accessState.current = { state: 'open' };
  accessState.askedFor = [];
  navigation.openProblem.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('LessonRunnableSnippet → Scratch', () => {
  it('opens the snippet in Quick Scratch instead of a dialog and runs the authored stdin', async () => {
    const { container } = renderSnippet({ stdin: 'Ada\n', challenge: 'Change the greeting.' });
    expect(screen.getByTestId('typealong')).toBeTruthy();
    await waitFor(() =>
      expect(container.querySelector('.lesson-runner__code .snippet-run-float')).toBeTruthy(),
    );

    const { host, editor } = await launchScratch();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('typealong')).toBeTruthy();
    expect(within(host).getByText('Change the greeting.')).toBeTruthy();
    // The scratch says where it came from.
    expect(within(host).getByTestId('scratch-lesson-chip').textContent).toContain('basic');

    fireEvent.change(editor, { target: { value: `${SOURCE}\n// changed` } });
    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true });

    expect(runner.run).toHaveBeenCalledWith({
      code: `${SOURCE}\n// changed`,
      lang: 'go',
      stdin: 'Ada\n',
    });
  });

  it('reopening the same snippet returns the same scratch and its draft', async () => {
    renderSnippet();
    const { editor } = await launchScratch();
    fireEvent.change(editor, { target: { value: `${SOURCE}// mine` } });
    act(() => closeQuickScratch());
    expect(screen.queryByTestId('quick-scratch')).toBeNull();

    const again = await launchScratch();
    expect((again.editor as HTMLTextAreaElement).value).toBe(`${SOURCE}// mine`);

    function Count() {
      const scratches = useMultiScratches();
      return (
        <span data-testid="snippet-count">
          {scratches.filter((s) => s.snippet?.key === snippetScratchKey(ITEM_ID, 'go')).length}
        </span>
      );
    }
    render(<Count />);
    expect(screen.getByTestId('snippet-count').textContent).toBe('1');
  });

  it('harnesses Go helpers without func main and passes JSON arguments', async () => {
    const helper = [
      'func twoSum(numbers []int, target int) []int {',
      '\treturn []int{1, 2}',
      '}',
    ].join('\n');
    await openScratch({}, { code: helper, itemId: `${ITEM_ID}-helper` });

    expect(screen.getByText(/No func main/i)).toBeTruthy();
    const input = screen.getByRole('textbox', { name: /input \(json arguments\)/i });
    fireEvent.change(input, { target: { value: '{"numbers":[2,7,11,15],"target":9}' } });
    fireEvent.click(runButton());

    expect(runner.run).toHaveBeenCalledTimes(1);
    const request = runner.run.mock.calls[0]?.[0] as { code: string; lang: string; stdin: string };
    expect(request.lang).toBe('go');
    expect(request.code).toContain('func main()');
    expect(request.code).toContain('twoSum([]int{2, 7, 11, 15}, 9)');
    expect(request.stdin).toBe('');
  });

  it('runs a complete program as written, with raw stdin from the learner row', async () => {
    await openScratch({ stdin: 'Ada\n' });

    fireEvent.click(screen.getByRole('option', { name: /your input/i }));
    const stdinBox = screen.getByRole('textbox', { name: /input \(stdin\)/i });
    expect((stdinBox as HTMLTextAreaElement).value).toBe('Ada\n');
    fireEvent.change(stdinBox, { target: { value: 'Grace\n' } });
    fireEvent.click(runButton());

    expect(runner.run).toHaveBeenCalledWith({ code: SOURCE, lang: 'go', stdin: 'Grace\n' });

    fireEvent.click(screen.getByRole('option', { name: /sample/i }));
    fireEvent.click(runButton());
    expect(runner.run).toHaveBeenLastCalledWith({ code: SOURCE, lang: 'go', stdin: 'Ada\n' });
  });

  it('checks expected stdout after newline normalization', async () => {
    await openScratch({ expectedStdout: 'hello\n' });
    fireEvent.click(runButton());
    runner.result = {
      ok: true,
      stdout: 'hello\r\n',
      stderr: '',
      exitCode: 0,
      timeMs: 4,
      engine: 'piston',
    };
    nudge();

    expect(screen.getByText('Output matched the expected stdout')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Expected stdout' })).toBeTruthy();
  });

  it('diffs a mismatch line by line and marks the sample failed', async () => {
    await openScratch({ expectedStdout: 'one\ntwo\n' });
    fireEvent.click(runButton());
    runner.result = {
      ok: true,
      stdout: 'one\nTWO\n',
      stderr: '',
      exitCode: 0,
      timeMs: 8,
      engine: 'piston',
    };
    nudge();

    expect(screen.getByText('Output differs from the expected stdout')).toBeTruthy();
    const diff = document.querySelector('.lesson-runner__diff') as HTMLElement;
    expect(
      Array.from(diff.querySelectorAll('li')).map(
        (li) => `${li.getAttribute('data-mark')}:${li.querySelector('code')?.textContent}`,
      ),
    ).toEqual(['same:one', 'actual:TWO', 'expected:two']);
    expect(screen.getByRole('option', { name: /sample.*failed/i })).toBeTruthy();
  });

  it('keeps an ungraded run neutral', async () => {
    await openScratch();
    fireEvent.click(runButton());
    runner.result = {
      ok: true,
      stdout: 'hello\n',
      stderr: '',
      exitCode: 0,
      timeMs: 4,
      engine: 'piston',
    };
    nudge();

    expect(screen.getByText(/nothing to check this output against/i)).toBeTruthy();
    expect(document.querySelector('.tal-run__state')?.getAttribute('data-state')).toBe('ran');
    expect(screen.getByRole('option', { name: /your input.*ran/i })).toBeTruthy();
  });

  it('names a compile error in its own state', async () => {
    await openScratch();
    fireEvent.click(runButton());
    runner.result = {
      ok: false,
      stdout: '',
      stderr: './prog.go:3:2: undefined: fmtx\n',
      exitCode: 1,
      timeMs: 12,
      engine: 'piston',
    };
    nudge();
    expect(document.querySelector('.tal-run__state')?.getAttribute('data-state')).toBe(
      'compile-error',
    );
  });

  it('disables Run with the studio’s reason when the language cannot run here', async () => {
    runner.available = false;
    await openScratch();
    const run = screen.getByRole('button', {
      name: 'Go runner is unavailable on this deployment.',
    });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole('textbox', { name: /lesson code editor/i }), {
      key: 'Enter',
      metaKey: true,
    });
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('swaps Run for Stop while a run is in flight and cancels it', async () => {
    runner.running = true;
    await openScratch();
    expect(screen.queryByRole('button', { name: /^run\b/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /stop the run/i }));
    expect(runner.clear).toHaveBeenCalled();
  });

  it('ignores the auto-repeat of a held Cmd+Enter instead of stopping the run it just bought', async () => {
    const { editor } = await (async () => {
      renderSnippet();
      return launchScratch();
    })();

    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true });
    expect(runner.run).toHaveBeenCalledTimes(1);

    runner.running = true;
    fireEvent.change(editor, { target: { value: `${SOURCE}// a` } });
    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true, repeat: true });
    expect(runner.clear).not.toHaveBeenCalled();

    runner.running = false;
    fireEvent.change(editor, { target: { value: `${SOURCE}// b` } });
    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true, repeat: true });
    expect(runner.run).toHaveBeenCalledTimes(1);

    runner.running = true;
    fireEvent.change(editor, { target: { value: `${SOURCE}// c` } });
    fireEvent.keyDown(editor, { key: 'Enter', metaKey: true });
    expect(runner.clear).toHaveBeenCalledTimes(1);
  });

  it('records each finished run in history and replays it', async () => {
    runner.result = {
      ok: true,
      stdout: 'hello\n',
      stderr: '',
      exitCode: 0,
      timeMs: 21,
      engine: 'piston',
    };
    await openScratch();

    fireEvent.click(screen.getByRole('button', { name: /recent runs/i }));
    fireEvent.click(screen.getByRole('button', { name: /run completed/i }));
    expect(screen.getByText(/viewing the run from/i)).toBeTruthy();
    expect(
      JSON.parse(
        localStorage.getItem(STORAGE_KEYS.LESSON_RUN_HISTORY(ITEM_ID, 'lesson-go')) ?? '[]',
      ),
    ).toHaveLength(1);
  });

  it('drops a trace once the draft changes, since its line numbers no longer apply', async () => {
    const TRACEABLE = [
      'package main',
      '',
      'func double(x int) int {',
      '\treturn x * 2',
      '}',
      '',
      'func main() {',
      '\tdouble(21)',
      '}',
      '',
    ].join('\n');
    await openScratch({}, { code: TRACEABLE });
    fireEvent.click(screen.getByRole('button', { name: /trace double step by step/i }));
    expect((runner.run.mock.calls[0]?.[0] as { meterAction?: string }).meterAction).toBe('debug');

    runner.result = {
      ok: true,
      stdout: '__DBG__{"l":4,"v":{"x":21}}\n',
      stderr: '',
      exitCode: 0,
      timeMs: 9,
      engine: 'piston',
    };
    nudge();
    expect(screen.getByText('Step 1 / 1')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: /lesson code editor/i }), {
      target: { value: `${TRACEABLE}// edited` },
    });
    expect(screen.queryByText('Step 1 / 1')).toBeNull();
  });

  it('auto-runs only an in-browser language, a debounce after edits', async () => {
    await openScratch({}, { code: JS_SOURCE, lang: 'javascript', itemId: `${ITEM_ID}-js` });
    vi.useFakeTimers();

    fireEvent.click(screen.getByRole('button', { name: /^auto$/i }));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(runner.run).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole('textbox', { name: /lesson code editor/i }), {
      target: { value: `${JS_SOURCE}// more` },
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(runner.run).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(runner.run).toHaveBeenCalledTimes(2);
  });

  it('never buys a sandbox run on a typing pause, whatever the stored preference says', async () => {
    localStorage.setItem(
      STORAGE_KEYS.LESSON_RUN_PREFS,
      JSON.stringify({
        fontSize: EDITOR_FONT_DEFAULT,
        wrap: true,
        fullscreen: false,
        autoRun: true,
      }),
    );
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    lessonTokens.available = true;
    lessonTokens.balance = 100;
    await openScratch();

    const editor = screen.getByRole('textbox', { name: /lesson code editor/i });
    vi.useFakeTimers();
    for (const edit of [1, 2, 3]) {
      fireEvent.change(editor, { target: { value: `${SOURCE}// edit ${edit}` } });
      act(() => {
        vi.advanceTimersByTime(2000);
      });
    }
    expect(runner.run).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^auto$/i })).toBeNull();
  });
});

describe('Scratch snippet gate', () => {
  it('asks the practice gate about the lesson, never the prefixed snippet key', async () => {
    await openScratch();
    expect(accessState.askedFor).toContain(LESSON_ID);
    expect(accessState.askedFor).not.toContain(ITEM_ID);
  });

  it('shows the existing lock instead of a runnable editor for a locked item', async () => {
    await openScratch();
    accessState.current = { state: 'locked', reason: 'plan' };
    nudge();

    expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
    const run = screen.getByRole('button', { name: /item is locked/i });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole('textbox', { name: /lesson code editor/i }), {
      key: 'Enter',
      metaKey: true,
    });
    expect(runner.run).not.toHaveBeenCalled();
  });
});

describe('Scratch snippet run meter', () => {
  beforeEach(() => {
    // Go only reaches a metered sandbox when a same-origin runner is configured.
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
  });

  it('shows the price on Run before the click', async () => {
    lessonTokens.available = true;
    lessonTokens.balance = 40;
    await openScratch();
    expect(screen.getByRole('button', { name: 'Run, costs 1 token' })).toBeTruthy();
  });

  it('shows an unlimited plan no price at all', async () => {
    lessonTokens.available = true;
    lessonTokens.unlimited = true;
    lessonTokens.balance = 40;
    await openScratch();
    expect(screen.queryByText(/costs \d+ token/)).toBeNull();
  });

  it('will not start a run the wallet cannot cover', async () => {
    lessonTokens.available = true;
    lessonTokens.balance = 0;
    await openScratch();

    fireEvent.click(runButton());
    expect(screen.getByTestId('run-out-of-tokens').textContent).toContain(
      'Running this scratch costs 1 token, and you have 0 left.',
    );
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('answers a refused run with the wallet instead of reporting broken code', async () => {
    lessonTokens.available = true;
    lessonTokens.balance = 5;
    await openScratch();

    fireEvent.click(runButton());
    expect(runner.run).toHaveBeenCalled();
    runner.result = {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'You are out of tokens for this month.',
      denied: {
        reason: 'insufficient',
        message: 'You are out of tokens for this month.',
        cost: 1,
        balance: 0,
        allowance: 1000,
        periodEnd: '2026-10-01T12:00:00.000Z',
      },
    };
    nudge();

    expect(screen.getByTestId('run-out-of-tokens')).toBeTruthy();
    expect(screen.queryByText('You are out of tokens for this month.')).toBeNull();
    expect(runner.clear).toHaveBeenCalled();
  });

  it('does not price or block an in-browser language', async () => {
    lessonTokens.available = true;
    lessonTokens.balance = 0;
    await openScratch({}, { code: 'console.log("hi")\n', lang: 'javascript', itemId: 'lesson-js' });

    expect(screen.queryByText(/costs \d+ token/)).toBeNull();
    fireEvent.click(runButton());
    expect(runner.run).toHaveBeenCalled();
    expect(screen.queryByTestId('run-out-of-tokens')).toBeNull();
  });

  it('repaints the balance with the figure the debit reported', async () => {
    lessonTokens.available = true;
    lessonTokens.balance = 40;
    await openScratch();

    fireEvent.click(runButton());
    runner.result = {
      ok: true,
      stdout: 'hello\n',
      stderr: '',
      exitCode: 0,
      timeMs: 4,
      engine: 'piston',
      charged: { cost: 1, balance: 39, unlimited: false },
    };
    nudge();
    expect(lessonTokens.refresh).toHaveBeenCalledWith(39);
  });
});
