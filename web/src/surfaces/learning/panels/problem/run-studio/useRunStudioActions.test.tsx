/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useRunStudioActions, type UseRunStudioActionsOptions } from './useRunStudioActions';

const personalization = vi.hoisted(() => ({ canMark: true, canSave: true }));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: personalization.canMark,
    canSave: personalization.canSave,
  }),
}));

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

const REFERENCE = [
  'func twoSum(nums []int, target int) []int {',
  '\tseen := map[int]int{}',
  '\tfor i, v := range nums {',
  '\t\tif j, ok := seen[target-v]; ok {',
  '\t\t\treturn []int{j, i}',
  '\t\t}',
  '\t\tseen[v] = i',
  '\t}',
  '\treturn nil',
  '}',
].join('\n');

function baseOptions(
  setWarning: (value: string | null) => void,
  independentMode = true,
): UseRunStudioActionsOptions {
  return {
    itemId: 'two-sum',
    itemTitle: 'Two Sum',
    active: 0,
    lang: 'go',
    reference: REFERENCE,
    runnable: true,
    practiceAllowed: true,
    practiceSettled: true,
    debugSupported: false,
    canonicalSuiteCurrent: true,
    suiteRunning: false,
    cooldownSeconds: 0,
    result: null,
    suiteReport: null,
    selectedCase: null,
    selectedInputText: '',
    prepared: { ok: true, program: { source: REFERENCE, stdin: '' } },
    // The draft is the reference verbatim, so it is never independent.
    draftRef: { current: REFERENCE },
    independentModeRef: { current: independentMode },
    runningRef: { current: false },
    run: vi.fn(),
    beginSingleRun: vi.fn(),
    triggerRunAll: vi.fn(),
    debugRecord: vi.fn(),
    debugReset: vi.fn(),
    debugCurrentStepLine: undefined,
    setWarning,
  };
}

function renderActions(
  independentMode: boolean,
  setWarning: (value: string | null) => void,
  overrides: Partial<UseRunStudioActionsOptions> = {},
) {
  const options = { ...baseOptions(setWarning, independentMode), ...overrides };
  const view = renderHook(() => useRunStudioActions(options));
  return { ...view, run: options.run, beginSingleRun: options.beginSingleRun };
}

describe('useRunStudioActions reference diff', () => {
  it('ignores spaces by default', () => {
    const view = renderHook(() => useRunStudioActions(baseOptions(vi.fn())));
    expect(view.result.current.diffIgnoreSpaces).toBe(true);
    expect(view.result.current.diffIgnoreNewlines).toBe(true);
  });
});

describe('useRunStudioActions answer assists', () => {
  it('turns Ghost and the reference peek off for a fresh attempt and for the next problem', () => {
    const onAnswerReveal = vi.fn();
    const view = renderHook(() => useRunStudioActions({ ...baseOptions(vi.fn()), onAnswerReveal }));
    act(() => {
      view.result.current.setGhost(true);
      view.result.current.setReferenceOpen(true);
    });
    expect(view.result.current.ghostEnabled).toBe(true);
    expect(view.result.current.referenceOpen).toBe(true);

    act(() => view.result.current.closeAnswerAssists());
    expect(view.result.current.ghostEnabled).toBe(false);
    expect(view.result.current.referenceOpen).toBe(false);

    act(() => view.result.current.setGhost(true));
    act(() => view.result.current.onMethodKeyChange());
    expect(view.result.current.ghostEnabled).toBe(false);
  });
});

describe('useRunStudioActions personalization', () => {
  afterEach(() => {
    personalization.canMark = true;
    personalization.canSave = true;
    localStorage.clear();
  });

  it('keeps Free runner toggles in this browser, and only a read-only view keeps them temporary', () => {
    localStorage.setItem(STORAGE_KEYS.RUN_PUZZLE_DRILL, JSON.stringify('parsons'));
    localStorage.setItem(STORAGE_KEYS.RUN_VIM, JSON.stringify(true));
    // Free: run prefs are browser-local on every plan.
    personalization.canMark = false;
    personalization.canSave = true;
    const free = renderHook(() => useRunStudioActions(baseOptions(vi.fn())));
    expect(free.result.current.puzzleDrill).toBe('parsons');
    expect(free.result.current.vimEnabled).toBe(true);
    act(() => {
      free.result.current.setPuzzleDrill('blanks');
    });
    expect(localStorage.getItem(STORAGE_KEYS.RUN_PUZZLE_DRILL)).toBe(JSON.stringify('blanks'));
    free.unmount();

    // A viewer that cannot save (read-only staff view) neither reads nor writes them.
    personalization.canSave = false;
    const view = renderHook(() => useRunStudioActions(baseOptions(vi.fn())));
    expect(view.result.current.puzzleDrill).toBe('blocks');
    expect(view.result.current.vimEnabled).toBe(false);
    act(() => {
      view.result.current.setPuzzleDrill('parsons');
      view.result.current.setVim(false);
    });
    expect(localStorage.getItem(STORAGE_KEYS.RUN_PUZZLE_DRILL)).toBe(JSON.stringify('blanks'));
    expect(localStorage.getItem(STORAGE_KEYS.RUN_VIM)).toBe(JSON.stringify(true));

    personalization.canSave = true;
    view.rerender();
    expect(view.result.current.puzzleDrill).toBe('blanks');
    expect(view.result.current.vimEnabled).toBe(true);
  });

  it('defaults language autocomplete to enabled even when legacy storage held false, and persists explicit toggles', () => {
    localStorage.setItem(STORAGE_KEYS.RUN_AUTOCOMPLETE, JSON.stringify(false));
    const first = renderHook(() => useRunStudioActions(baseOptions(vi.fn())));
    expect(first.result.current.languageAutocompleteEnabled).toBe(true);

    act(() => {
      first.result.current.setAutocomplete(false);
    });
    expect(first.result.current.languageAutocompleteEnabled).toBe(false);
    first.unmount();

    const second = renderHook(() => useRunStudioActions(baseOptions(vi.fn())));
    expect(second.result.current.languageAutocompleteEnabled).toBe(false);
  });
});

describe('useRunStudioActions triggerRun', () => {
  it('sends a learner who has not started fresh to the Start fresh action', () => {
    const setWarning = vi.fn();
    const { result } = renderActions(false, setWarning);
    act(() => {
      result.current.triggerRun();
    });
    expect(setWarning).toHaveBeenCalledWith(expect.stringContaining('Reset recall'));
  });

  it('stops naming Start fresh once it is taken — the action is no longer rendered', () => {
    const setWarning = vi.fn();
    const { result, run } = renderActions(true, setWarning, { expectedProfileId: 'user-7' });
    act(() => {
      result.current.triggerRun();
    });
    expect(setWarning).toHaveBeenCalledWith(expect.stringContaining('too closely'));
    expect(setWarning).not.toHaveBeenCalledWith(expect.stringContaining('Start fresh'));
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ meterProblemId: 'two-sum', expectedProfileId: 'user-7' }),
    );
  });
});

describe('useRunStudioActions run chord', () => {
  const chord = (init: { shiftKey?: boolean; repeat?: boolean } = {}) =>
    ({
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
      repeat: false,
      key: 'Enter',
      target: document.body,
      preventDefault: vi.fn(),
      ...init,
    }) as unknown as KeyboardEvent;

  it('runs once per press and ignores the auto-repeat of a held chord', () => {
    const { result, run } = renderActions(true, vi.fn());
    act(() => result.current.onKeyDownCapture(chord()));
    expect(run).toHaveBeenCalledTimes(1);

    // Held: by the time a repeat arrives the previous run has settled, so each
    // one would start another metered run. It is still swallowed so the editor
    // does not take the chord as a newline.
    const held = chord({ repeat: true });
    act(() => result.current.onKeyDownCapture(held));
    expect(run).toHaveBeenCalledTimes(1);
    expect(held.preventDefault).toHaveBeenCalled();
  });

  it('does not repeat Run all while the chord is held', () => {
    const triggerRunAll = vi.fn();
    const { result } = renderActions(true, vi.fn(), { triggerRunAll });
    act(() => result.current.onKeyDownCapture(chord({ shiftKey: true })));
    expect(triggerRunAll).toHaveBeenCalledTimes(1);

    act(() => result.current.onKeyDownCapture(chord({ shiftKey: true, repeat: true })));
    expect(triggerRunAll).toHaveBeenCalledTimes(1);
  });

  it('does not record another debug trace while the chord is held', () => {
    const debugRecord = vi.fn();
    const { result } = renderActions(true, vi.fn(), { debugSupported: true, debugRecord });
    act(() => result.current.enterDebugMode());
    expect(debugRecord).toHaveBeenCalledTimes(1);

    act(() => result.current.onKeyDownCapture(chord()));
    expect(debugRecord).toHaveBeenCalledTimes(2);
    act(() => result.current.onKeyDownCapture(chord({ repeat: true })));
    expect(debugRecord).toHaveBeenCalledTimes(2);
  });
});

describe('useRunStudioActions with the typealong flag', () => {
  afterEach(() => {
    flags.off.clear();
    window.history.replaceState({}, '', '/learn/studio');
  });

  it('opens guided typing while on, and neither a ?drill=type link nor the menu does while off', () => {
    const on = renderActions(true, vi.fn());
    act(() => on.result.current.onEnterGuidedTyping());
    expect(on.result.current.guidedTyping).toBe(true);
    on.unmount();

    flags.off.add('typealong');
    window.history.replaceState({}, '', '/learn/studio?item=two-sum&tab=run&drill=type');
    const { result } = renderActions(true, vi.fn());
    expect(result.current.guidedTyping).toBe(false);
    act(() => result.current.onEnterGuidedTyping());
    expect(result.current.guidedTyping).toBe(false);
  });
});

describe('useRunStudioActions when practice is withheld', () => {
  const blocked = { practiceAllowed: false } as const;

  afterEach(() => {
    window.history.replaceState({}, '', '/learn/studio');
  });

  it('runs nothing — the ⌘↵ path never reaches the runner', () => {
    const { result, run, beginSingleRun } = renderActions(true, vi.fn(), blocked);
    act(() => {
      result.current.triggerRun();
    });
    expect(run).not.toHaveBeenCalled();
    expect(beginSingleRun).not.toHaveBeenCalled();
  });

  it('refuses the drill a ?drill= link seeds, and strips the param', () => {
    window.history.replaceState({}, '', '/learn/studio?item=two-sum&tab=run&drill=puzzle');
    const { result } = renderActions(true, vi.fn(), blocked);
    expect(result.current.puzzleMode).toBe(false);
    expect(result.current.guidedTyping).toBe(false);
    expect(window.location.search).not.toContain('drill=puzzle');
  });

  it('keeps a seeded drill for a viewer whose entitlements resolve into access', () => {
    window.history.replaceState({}, '', '/learn/studio?item=two-sum&tab=run&drill=puzzle');
    // The first render of a paying subscriber is 'resolving' — blocked. Losing
    // the seed there would cost them the workspace their link asked for.
    const { result, rerender } = renderHook(
      ({ practiceAllowed }: { practiceAllowed: boolean }) =>
        useRunStudioActions({ ...baseOptions(vi.fn()), practiceAllowed }),
      { initialProps: { practiceAllowed: false } },
    );
    expect(result.current.puzzleMode).toBe(false);

    rerender({ practiceAllowed: true });
    expect(result.current.puzzleMode).toBe(true);
  });

  it('opens neither drill workspace on request', () => {
    const { result } = renderActions(true, vi.fn(), blocked);
    act(() => {
      result.current.enterPuzzleMode();
      result.current.onEnterGuidedTyping();
    });
    expect(result.current.puzzleMode).toBe(false);
    expect(result.current.guidedTyping).toBe(false);
  });

  it('records no debug trace', () => {
    const debugRecord = vi.fn();
    const { result } = renderActions(true, vi.fn(), {
      ...blocked,
      debugSupported: true,
      debugRecord,
    });
    act(() => {
      result.current.enterDebugMode();
    });
    expect(debugRecord).not.toHaveBeenCalled();
    expect(result.current.debugMode).toBe(false);
  });

  it('stops the debug shortcut when access is revoked after Debug opened', () => {
    const debugRecord = vi.fn();
    const options = {
      ...baseOptions(vi.fn()),
      debugSupported: true,
      debugRecord,
    };
    const { result, rerender } = renderHook(
      ({ practiceAllowed }: { practiceAllowed: boolean }) =>
        useRunStudioActions({ ...options, practiceAllowed }),
      { initialProps: { practiceAllowed: true } },
    );

    act(() => result.current.enterDebugMode());
    expect(result.current.debugMode).toBe(true);
    expect(debugRecord).toHaveBeenCalledTimes(1);

    rerender({ practiceAllowed: false });
    act(() => {
      result.current.onKeyDownCapture({
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        key: 'Enter',
        target: document.body,
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent);
    });

    expect(debugRecord).toHaveBeenCalledTimes(1);
  });
});
