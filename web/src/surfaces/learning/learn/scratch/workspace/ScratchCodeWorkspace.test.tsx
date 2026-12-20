// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CodeLanguageDetector } from '@/components/code/pasteLanguageSuggestion';
import { ScratchCodeWorkspace } from './ScratchCodeWorkspace';
import {
  createScratch,
  getMultiScratches,
  resetMultiScratchesForTests,
  type ScratchItem,
} from '@/store/persistence/multiScratchStore';

const runner = vi.hoisted(() => ({
  run: vi.fn(),
  clear: vi.fn(),
  available: true,
  result: null as null | {
    ok: boolean;
    stdout: string;
    stderr: string;
    exitCode: number | null;
    timeMs: number;
    engine: 'worker' | 'piston';
  },
}));
vi.mock('@/lib/run', async () => {
  const actual = await vi.importActual<typeof import('@/lib/run')>('@/lib/run');
  const types =
    await vi.importActual<typeof import('@/lib/run/runnerTypes')>('@/lib/run/runnerTypes');
  return {
    ...actual,
    useRunnableLang: (lang: string) =>
      runner.available
        ? { runnable: types.runnableLang(lang), disabledReason: types.runDisabledReason(lang) }
        : { runnable: false, disabledReason: 'No runner here.' },
    useCodeRunner: () => ({
      running: false,
      result: runner.result,
      run: runner.run,
      clear: runner.clear,
    }),
  };
});

vi.mock('@/components/code/CodeMirrorEditor', () => ({
  CodeMirrorEditor: ({ value, onChange }: { value: string; onChange?: (v: string) => void }) => (
    <textarea aria-label="Code" value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));

const navigation = vi.hoisted(() => ({ openProblem: vi.fn() }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => navigation,
  useWorkspaceAppearance: () => ({ theme: 'dark', themePreset: 'default' }),
}));

const languageDetector = vi.hoisted(() => ({ current: null as CodeLanguageDetector | null }));
vi.mock('@/hooks/useCodeLanguageDetector', () => ({
  useCodeLanguageDetector: () => languageDetector.current,
}));

const flags = vi.hoisted(() => ({ debug_trace: false }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => key === 'debug_trace' && flags.debug_trace,
}));

const examples = vi.hoisted(() => ({
  current: [] as Array<{ id: string; label: string; input: unknown; workedOutcome?: string }>,
}));
vi.mock('../runner/useScratchProblemExamples', () => ({
  useScratchProblemExamples: (problemId: string | undefined) => (problemId ? examples.current : []),
}));

const lockedItems = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) =>
      lockedItems.ids.has(itemId)
        ? { state: 'locked' as const, reason: 'plan' as const }
        : actual.useCatalogItemAccess(itemId),
  };
});

const tokens = vi.hoisted(() => ({ available: false, balance: 0 }));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: false,
    signedIn: tokens.available,
    available: tokens.available,
    unlimited: false,
    balance: tokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T12:00:00Z'),
    costOf: (action: string) => (action === 'code_run' ? 1 : 3),
    canAfford: (action: string) => (action === 'code_run' ? 1 : 3) <= tokens.balance,
    isUnlocked: () => false,
    spend: () => Promise.resolve({ ok: false as const, reason: 'unavailable' as const, error: '' }),
    refresh: vi.fn(),
    noteCharged: vi.fn(),
  }),
  useTokensUnlimited: () => false,
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: (feature: Parameters<typeof actual.usePremiumFeature>[0]) => ({
      ...actual.usePremiumFeature(feature),
      ...(flags.debug_trace ? { allowed: true, resolved: true } : {}),
    }),
  };
});

const meterLocks = vi.hoisted(() => ({ run: false, debug: false }));
vi.mock('@/surfaces/learning/learn/studio/components/runner/runMeter', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('@/surfaces/learning/learn/studio/components/runner/runMeter')
    >();
  return {
    ...actual,
    useRunMeter: (feature: string, source: string) => {
      const meter = actual.useRunMeter(feature, source);
      return {
        ...meter,
        runLocked: meter.runLocked || meterLocks.run,
        debugLocked: meter.debugLocked || meterLocks.debug,
      };
    },
  };
});

const toast = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => toast }));

function scratchOf(options: Parameters<typeof createScratch>[0]): ScratchItem {
  return createScratch({ type: 'code', ...options });
}

describe('ScratchCodeWorkspace', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    runner.run.mockReset();
    runner.clear.mockReset();
    runner.available = true;
    runner.result = null;
    examples.current = [];
    lockedItems.ids = new Set();
    navigation.openProblem.mockReset();
    tokens.available = false;
    tokens.balance = 0;
    flags.debug_trace = false;
    meterLocks.run = false;
    meterLocks.debug = false;
    languageDetector.current = null;
    toast.push.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders the title, the runner’s languages (Java included), and the editor', () => {
    const scratch = scratchOf({ title: 'Algorithm Scratch', codeLang: 'typescript', content: 'x' });
    render(<ScratchCodeWorkspace scratch={scratch} />);

    expect(screen.getByDisplayValue('Algorithm Scratch')).toBeTruthy();
    const select = screen.getByLabelText('Language') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toContain('java');
    fireEvent.change(select, { target: { value: 'java' } });
    expect(getMultiScratches().find((s) => s.id === scratch.id)?.codeLang).toBe('java');
  });

  describe('language suggestion on paste', () => {
    const PY =
      'def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        pass';
    const paste = (editor: HTMLElement) =>
      fireEvent.paste(editor, { clipboardData: { getData: () => PY } });

    it('offers a switch for a pasted snippet in another language and waits for the learner', async () => {
      const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
        lang: 'python',
        confidence: 0.95,
      });
      languageDetector.current = detect;
      const scratch = scratchOf({ codeLang: 'java', content: '' });
      render(<ScratchCodeWorkspace scratch={scratch} />);

      paste(await screen.findByRole('textbox', { name: 'Code' }));
      expect(await screen.findByText('Looks like Python — switch?')).toBeTruthy();
      expect(detect).toHaveBeenCalledTimes(1);
      expect(getMultiScratches().find((s) => s.id === scratch.id)?.codeLang).toBe('java');

      fireEvent.click(screen.getByRole('button', { name: 'Switch the language to Python' }));
      expect(getMultiScratches().find((s) => s.id === scratch.id)?.codeLang).toBe('python');
    });

    it('never asks for a lesson snippet pinned to its authored language', async () => {
      const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
        lang: 'python',
        confidence: 0.95,
      });
      languageDetector.current = detect;
      const scratch = scratchOf({
        codeLang: 'java',
        content: 'class A {}',
        snippet: { key: 'k', itemId: 'lesson-1', lang: 'java', source: 'class A {}' },
      });
      render(<ScratchCodeWorkspace scratch={scratch} />);

      paste(await screen.findByRole('textbox', { name: 'Code' }));
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(detect).not.toHaveBeenCalled();
      expect(screen.queryByText(/Looks like/)).toBeNull();
    });
  });

  it('runs browser JavaScript in the worker without touching the wallet', () => {
    const scratch = scratchOf({ codeLang: 'javascript', content: 'console.log(1)' });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    expect(runner.run).toHaveBeenCalledWith({
      code: 'console.log(1)',
      lang: 'javascript',
      stdin: '',
    });
  });

  it('never strips TypeScript into the worker: without a sandbox, Run is disabled with the studio’s reason', async () => {
    vi.stubEnv('VITE_PISTON_URL', '');
    const scratch = scratchOf({ codeLang: 'typescript', content: 'const x: number = 1;' });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    const run = document.querySelector<HTMLButtonElement>('.tal-run__run-button')!;
    expect(run.disabled).toBe(true);
    expect(run.getAttribute('aria-label')).not.toBe('Run');
    fireEvent.keyDown(await screen.findByRole('textbox', { name: 'Code' }), {
      key: 'Enter',
      metaKey: true,
    });
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('sends metered TypeScript through the wallet pre-flight and refuses an empty wallet', () => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
    vi.stubEnv('VITE_PISTON_LANGUAGES', 'go,python,java,typescript');
    tokens.available = true;
    tokens.balance = 0;
    const scratch = scratchOf({ codeLang: 'typescript', content: 'console.log(1)' });
    render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('button', { name: /^run, costs 1 token$/i }));
    expect(screen.getByTestId('run-out-of-tokens')).toBeTruthy();
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('runs only the focused scratch on ⌘/Ctrl+Enter', async () => {
    const first = scratchOf({ codeLang: 'javascript', content: 'console.log("a")' });
    const second = scratchOf({ codeLang: 'javascript', content: 'console.log("b")' });
    render(
      <>
        <ScratchCodeWorkspace scratch={first} />
        <ScratchCodeWorkspace scratch={second} />
      </>,
    );
    const [, secondEditor] = await screen.findAllByRole('textbox', { name: 'Code' });
    fireEvent.keyDown(secondEditor!, { key: 'Enter', ctrlKey: true });
    expect(runner.run).toHaveBeenCalledTimes(1);
    expect(runner.run.mock.calls[0]?.[0]).toMatchObject({ code: 'console.log("b")' });
  });

  it('runs a problem’s published example through the Run studio builder', () => {
    examples.current = [
      { id: 's1', label: 'Example 1', input: { nums: [2, 7], target: 9 }, workedOutcome: '[0,1]' },
      { id: 's2', label: 'Example 2', input: { nums: [3, 3], target: 6 } },
    ];
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'function twoSum(nums, target) { return [0, 1]; }',
      problemId: 'two-sum',
      problemTitle: 'Two Sum',
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('option', { name: /^example 1/i }));
    expect(screen.getByRole('region', { name: 'Worked outcome' }).textContent).toContain('[0,1]');
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    const request = runner.run.mock.calls[0]?.[0] as { code: string; stdin: string };
    expect(request.code).toContain('twoSum');
    expect(request.code).not.toBe('function twoSum(nums, target) { return [0, 1]; }');

    // A withheld sample keeps its input and never shows an expected result.
    fireEvent.click(screen.getByRole('option', { name: /^example 2/i }));
    expect(screen.queryByRole('region', { name: 'Worked outcome' })).toBeNull();
    expect(screen.getByText(/checked on the Run page/i)).toBeTruthy();
  });

  it('withholds a locked problem’s examples, as its Run page does', () => {
    examples.current = [
      { id: 's1', label: 'Example 1', input: { nums: [2, 7], target: 9 }, workedOutcome: '[0,1]' },
    ];
    lockedItems.ids = new Set(['pro-problem']);
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'function solve() {}',
      problemId: 'pro-problem',
      problemTitle: 'Pro problem',
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);

    expect(screen.queryByRole('option', { name: /^example 1/i })).toBeNull();
    expect(screen.queryByText('[0,1]')).toBeNull();
  });

  it('shows each settled output only under the case that was run', () => {
    examples.current = [{ id: 's1', label: 'Example 1', input: { n: 1 } }];
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'function solve(n) { return n; }',
      problemId: 'one-example',
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('option', { name: /^example 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    runner.result = {
      ok: true,
      stdout: 'first result',
      stderr: '',
      exitCode: 0,
      timeMs: 2,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);
    expect(screen.getByRole('region', { name: 'Your output' }).textContent).toContain(
      'first result',
    );

    fireEvent.click(screen.getByRole('option', { name: /your input · your input/i }));
    expect(screen.queryByRole('region', { name: 'Your output' })).toBeNull();
    expect(screen.getByText('Run this case')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    expect(runner.run).toHaveBeenCalledTimes(2);
    runner.result = {
      ok: true,
      stdout: '',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);
    expect(screen.getByRole('region', { name: 'Your output' }).textContent).toContain('No output');
    expect(screen.queryByText('first result')).toBeNull();
  });

  it('offers the problem and its Run page from the chips', () => {
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'x',
      problemId: 'two-sum',
      problemTitle: 'Two Sum',
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /run page/i }));
    expect(navigation.openProblem).toHaveBeenCalledWith('two-sum', { stage: 'run' });
    fireEvent.click(screen.getByTitle('Open associated problem'));
    expect(navigation.openProblem).toHaveBeenLastCalledWith('two-sum', undefined);
  });

  it('shows imported examples as example rows, apart from the learner’s own input', () => {
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'function add(a, b) { return a + b; }',
      examples: [{ id: 'c1', label: 'Case 1', input: '{"a":1,"b":2}', expected: '3' }],
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    expect(screen.getByRole('option', { name: /case 1 · example/i })).toBeTruthy();
    expect(screen.getByRole('option', { name: /your input · your input/i })).toBeTruthy();
    expect(
      screen.getByRole('region', { name: 'Expected (from your import)' }).textContent,
    ).toContain('3');
  });

  it('calls imported one-item null examples after a language switch', () => {
    const scratch = scratchOf({
      codeLang: 'typescript',
      content: 'function identity(value) { return value; }',
      examples: [{ id: 'null', label: 'Null input', input: 'null', expected: 'null' }],
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'javascript' } });
    const switched = getMultiScratches().find((item) => item.id === scratch.id)!;
    rerender(<ScratchCodeWorkspace scratch={switched} />);
    expect(screen.getByRole('option', { name: /null input · example/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    const request = runner.run.mock.calls[0]?.[0] as { code: string; lang: string };
    expect(request.lang).toBe('javascript');
    expect(request.code).toContain('__runnerArgs');
    expect(request.code).toContain('[null]');
  });

  it('loads a past run back into your input, including its stdin', async () => {
    examples.current = [{ id: 's1', label: 'Example 1', input: { n: 1 } }];
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'console.log("from-history")',
      problemId: 'one-example',
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('option', { name: /your input/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /input \(stdin\)/i }), {
      target: { value: '42' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    runner.result = {
      ok: true,
      stdout: 'from-history\n',
      stderr: '',
      exitCode: 0,
      timeMs: 3,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('option', { name: /^example 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /recent runs/i }));
    fireEvent.click(screen.getByRole('button', { name: /run completed/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Load that code' }));

    expect(screen.getByRole('option', { name: /your input/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(
      ((await screen.findByRole('textbox', { name: 'Code' })) as HTMLTextAreaElement).value,
    ).toBe('console.log("from-history")');
    expect(
      (screen.getByRole('textbox', { name: /input \(stdin\)/i }) as HTMLTextAreaElement).value,
    ).toBe('42');

    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    const request = runner.run.mock.calls.at(-1)?.[0] as { code: string; stdin: string };
    expect(request.code).toContain('from-history');
    expect(request.stdin).toBe('42');
  });

  it('clears the case mark when the output is cleared', () => {
    const scratch = scratchOf({ codeLang: 'javascript', content: 'console.log(1)' });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    runner.result = {
      ok: true,
      stdout: '1\n',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);
    expect(screen.getByRole('option', { name: /your input · your input · ran/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear run output' }));
    expect(screen.getByRole('option', { name: /your input · your input · not run/i })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Your output' })).toBeNull();
  });

  it('stays on your input when examples arrive after you start typing', () => {
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'console.log(1)',
      problemId: 'late-examples',
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.change(screen.getByRole('textbox', { name: /input \(stdin\)/i }), {
      target: { value: 'keep-me' },
    });

    examples.current = [{ id: 's1', label: 'Example 1', input: { n: 1 } }];
    rerender(<ScratchCodeWorkspace scratch={scratch} />);

    expect(screen.getByRole('option', { name: /your input/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(
      (screen.getByRole('textbox', { name: /input \(stdin\)/i }) as HTMLTextAreaElement).value,
    ).toBe('keep-me');
  });

  it('follows the first example when it arrives before a case is picked', () => {
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'console.log(1)',
      problemId: 'late-examples',
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);
    examples.current = [{ id: 's1', label: 'Example 1', input: { n: 1 } }];
    rerender(<ScratchCodeWorkspace scratch={scratch} />);

    expect(screen.getByRole('option', { name: /^example 1/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('keeps the last output and says it is stale after the language changes', () => {
    const scratch = scratchOf({ codeLang: 'javascript', content: 'console.log(1)' });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    runner.result = {
      ok: true,
      stdout: '1\n',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);
    expect(screen.queryByText(/changed since this run/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'python' } });
    const switched = getMultiScratches().find((item) => item.id === scratch.id)!;
    rerender(<ScratchCodeWorkspace scratch={switched} />);

    expect(screen.getByText(/language, or input changed since this run/i)).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Your output' }).textContent).toContain('1');
  });

  it('saves a restore point and puts it back into the editor', async () => {
    const scratch = scratchOf({ codeLang: 'javascript', content: 'console.log("v1")' });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save a restore point' }));

    fireEvent.change(await screen.findByRole('textbox', { name: 'Code' }), {
      target: { value: 'console.log("v2")' },
    });
    const edited = getMultiScratches().find((s) => s.id === scratch.id)!;
    rerender(<ScratchCodeWorkspace scratch={edited} />);
    const restore = screen.getByRole('combobox', {
      name: 'Restore a saved point',
    }) as HTMLSelectElement;
    fireEvent.change(restore, { target: { value: restore.options[1]!.value } });
    expect(getMultiScratches().find((s) => s.id === scratch.id)?.content).toBe('console.log("v1")');
  });

  it('keeps cleared code as a restore point and offers Undo', () => {
    const scratch = scratchOf({ codeLang: 'javascript', content: 'console.log("keep me")' });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);

    fireEvent.click(screen.getByRole('button', { name: 'Clear editor code' }));

    expect(getMultiScratches().find((s) => s.id === scratch.id)?.content).toBe('');
    expect(toast.push).toHaveBeenCalledWith('Cleared the editor.', 'info', {
      label: 'Undo',
      onClick: expect.any(Function),
    });
    const cleared = getMultiScratches().find((s) => s.id === scratch.id)!;
    rerender(<ScratchCodeWorkspace scratch={cleared} />);
    const restore = screen.getByRole('combobox', {
      name: 'Restore a saved point',
    }) as HTMLSelectElement;
    expect(restore.options).toHaveLength(2);

    toast.push.mock.calls[0]![2].onClick();
    expect(getMultiScratches().find((s) => s.id === scratch.id)?.content).toBe(
      'console.log("keep me")',
    );
  });

  it('traces the function the learner picks, priced as a trace', () => {
    flags.debug_trace = true;
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: [
        'function double(x) {',
        '  return x * 2;',
        '}',
        'function triple(x) {',
        '  return x * 3;',
        '}',
        'console.log(double(2), triple(2));',
      ].join('\n'),
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Function to trace' }), {
      target: { value: 'triple' },
    });
    fireEvent.click(screen.getByRole('button', { name: /trace triple step by step/i }));
    expect((runner.run.mock.calls[0]?.[0] as { meterAction?: string }).meterAction).toBe('debug');
  });

  it('keeps Play and Bug under the small Pro lock once running and tracing resolve as plan-held', () => {
    flags.debug_trace = true;
    meterLocks.run = true;
    meterLocks.debug = true;
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: ['function double(x) {', '  return x * 2;', '}', 'console.log(double(2));'].join(
        '\n',
      ),
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);

    const run = screen.getByRole('button', { name: /^run \(locked\)$/i });
    expect(run.querySelector('.lucide-play')).toBeTruthy();
    expect(run.querySelector('[data-pro-lock]')).toBeTruthy();
    const debug = screen.getByRole('button', { name: /step by step \(locked\)$/i });
    expect(debug.querySelector('.lucide-bug')).toBeTruthy();
    expect(debug.querySelector('[data-pro-lock]')).toBeTruthy();
  });

  it('shows no lock on Run or Debug while they are open', () => {
    flags.debug_trace = true;
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: ['function double(x) {', '  return x * 2;', '}', 'console.log(double(2));'].join(
        '\n',
      ),
    });
    render(<ScratchCodeWorkspace scratch={scratch} />);
    expect(
      screen.getByRole('button', { name: /^run$/i }).querySelector('[data-pro-lock]'),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: /step by step$/i }).querySelector('[data-pro-lock]'),
    ).toBeNull();
  });

  it('grades replayed historical runs against replay.expectedStdout rather than the currently selected case', () => {
    const scratch = scratchOf({
      codeLang: 'javascript',
      content: 'function solve(n) { return n + 1; }',
      examples: [
        { id: 'c1', label: 'Case 1', input: '{"n":1}', expected: '2' },
        { id: 'c2', label: 'Case 2', input: '{"n":2}', expected: '5' },
      ],
    });
    const { rerender } = render(<ScratchCodeWorkspace scratch={scratch} />);

    // Run Case 1 (expected "2", actual "2\n" -> pass).
    fireEvent.click(screen.getByRole('option', { name: /^case 1 · example/i }));
    fireEvent.click(screen.getByRole('button', { name: /^run$/i }));
    runner.result = {
      ok: true,
      stdout: '2\n',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    };
    rerender(<ScratchCodeWorkspace scratch={scratch} />);

    // Switch to Case 2 (expected "5") and inspect the earlier Case 1 run from Recent runs.
    fireEvent.click(screen.getByRole('option', { name: /^case 2 · example/i }));
    fireEvent.click(screen.getByRole('button', { name: /recent runs/i }));
    fireEvent.click(screen.getByRole('button', { name: /run completed/i }));

    expect(screen.getByText('Earlier run')).toBeTruthy();
    expect(screen.queryByText('Expected 5')).toBeNull();
    expect(screen.getByRole('region', { name: 'Your output' }).className).not.toContain('bad');
  });
});
