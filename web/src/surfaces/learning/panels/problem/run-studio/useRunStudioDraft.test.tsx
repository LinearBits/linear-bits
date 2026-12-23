/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  flushPersistedDraftWritesForTests,
  readDraftJson,
} from '@/store/persistence/persistedDraftWriteQueue';
import { codeDraftsSnapshot, resetCodeDraftsForTests } from '@/store/persistence/codeDrafts';
import { invalidateRunRecallAttempt, readRunRecallAttempt } from '@/store/study/runRecallAttempt';
import { markPendingGuestMigration, resetGuestMigrationGate } from '@/hooks/guestMigrationGate';
import {
  clearTemporaryRunStoresForTests,
  TEMPORARY_RUN_LIMIT,
  useRunStudioDraft,
  type RunStudioDraftSideEffects,
} from './useRunStudioDraft';
import { CUSTOM_CASE_ID, type RunTestCase } from './runStudioShared';

const auth = vi.hoisted(() => ({
  current: { profile: { id: 'acct-1' }, identityEpoch: 1 } as {
    profile: { id: string };
    identityEpoch: number;
    isAnonymous?: boolean;
  },
}));
vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => auth.current,
}));

vi.mock('@/platform', () => ({
  pullDrafts: vi.fn(async () => ({ ok: false })),
  pushDrafts: vi.fn(async () => ({ ok: true, retryable: false, status: 200, code: 'synced' })),
}));

// Pass-through spy so a test can count stored-draft reads without changing them.
vi.mock('@/store/persistence/persistedDraftWriteQueue', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/store/persistence/persistedDraftWriteQueue')>();
  return { ...actual, readDraftJson: vi.fn(actual.readDraftJson) };
});

const REFERENCE = [
  'package main',
  '',
  'func twoSum(nums []int, target int) int {',
  '\treturn 0',
  '}',
].join('\n');
/** The generated answer-free recall starter for REFERENCE. */
const STUB = [
  'package main',
  '',
  'func twoSum(nums []int, target int) int {',
  '\t// TODO: implement twoSum',
  '\tvar result int',
  '\treturn result',
  '}',
  '',
].join('\n');

const testCases: RunTestCase[] = [
  { id: 'example-1', label: 'Example 1', detail: '', input: { values: [1, 2], target: 3 } },
];

function renderDraft(itemId: string, lang = 'go', methodKey = 'go', canSave = true) {
  const sideEffectsRef = createRef<RunStudioDraftSideEffects>() as {
    current: RunStudioDraftSideEffects;
  };
  sideEffectsRef.current = {
    invalidateSuiteEvidence: vi.fn(),
    debugInvalidate: vi.fn(),
    debugReset: vi.fn(),
    clear: vi.fn(),
  };
  const view = renderHook(() =>
    useRunStudioDraft({
      itemId,
      methodKey,
      reference: REFERENCE,
      lang,
      inputId: 'example-1',
      setInputId: vi.fn(),
      testCases,
      sideEffectsRef,
      setTimerRunning: vi.fn(),
      setTimerSec: vi.fn(),
      canSave,
    }),
  );
  return { ...view, sideEffects: sideEffectsRef.current };
}

function pushDraftKey(itemId: string, value: string | null, methodKey = 'go') {
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: STORAGE_KEYS.RUN_RECALL_DRAFT(itemId, methodKey),
        newValue: value,
      }),
    );
  });
}

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

describe('useRunStudioDraft server sync', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    resetCodeDraftsForTests();
    resetGuestMigrationGate(runtime);
    clearTemporaryRunStoresForTests();
    auth.current = { profile: { id: 'acct-1' }, identityEpoch: 1 };
  });

  it('does not clear an active run when case metadata changes for the same method', () => {
    const sideEffectsRef = createRef<RunStudioDraftSideEffects>() as {
      current: RunStudioDraftSideEffects;
    };
    sideEffectsRef.current = {
      invalidateSuiteEvidence: vi.fn(),
      debugInvalidate: vi.fn(),
      debugReset: vi.fn(),
      clear: vi.fn(),
    };
    const view = renderHook(
      ({ cases }) =>
        useRunStudioDraft({
          itemId: 'two-sum',
          methodKey: 'go',
          reference: REFERENCE,
          lang: 'go',
          inputId: 'example-1',
          setInputId: vi.fn(),
          testCases: cases,
          sideEffectsRef,
          setTimerRunning: vi.fn(),
          setTimerSec: vi.fn(),
        }),
      { initialProps: { cases: testCases } },
    );
    const resets = vi.mocked(sideEffectsRef.current.clear).mock.calls.length;
    const draft = view.result.current.draft;

    view.rerender({
      cases: [...testCases, { id: 'example-2', label: 'Example 2', detail: '', input: [3, 4] }],
    });

    expect(view.result.current.draft).toBe(draft);
    expect(sideEffectsRef.current.clear).toHaveBeenCalledTimes(resets);
  });

  it('mirrors the editor buffer into the synced draft corpus', () => {
    const { result } = renderDraft('two-sum');
    act(() => {
      result.current.onCodeChange('func twoSum() int { return 1 }');
    });

    // Same channel recall drafts use, namespaced so both surfaces can coexist.
    expect(codeDraftsSnapshot().drafts['two-sum']?.['run-recall:go']?.code).toBe(
      'func twoSum() int { return 1 }',
    );
    // …and once the coalesced write lands, the localStorage read path keeps its
    // JSON encoding. The write is deferred now (400 ms, like the recall editor)
    // so a keystroke does not pay a synchronous disk-backed setItem.
    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go'))).toBe(
      JSON.stringify('func twoSum() int { return 1 }'),
    );
  });

  it('restores a deliberately emptied editor without repopulating the starter', () => {
    const first = renderDraft('two-sum');
    act(() => first.result.current.onCodeChange(''));
    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go'))).toBe('""');
    first.unmount();
    expect(renderDraft('two-sum').result.current.draft).toBe('');
  });

  it('keeps the open draft when a storage notification contains malformed data', () => {
    const { result, sideEffects } = renderDraft('two-sum');
    act(() => result.current.onCodeChange('keep this work'));
    const invalidations = vi.mocked(sideEffects.invalidateSuiteEvidence).mock.calls.length;
    pushDraftKey('two-sum', '{invalid');
    expect(result.current.draft).toBe('keep this work');
    expect(sideEffects.invalidateSuiteEvidence).toHaveBeenCalledTimes(invalidations);
  });

  it('keeps an independent attempt eligible when another writer publishes its unchanged draft', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum');
    await act(async () => {
      await result.current.startIndependentAttempt();
    });
    expect(result.current.independentMode).toBe(true);
    pushDraftKey('two-sum', JSON.stringify(result.current.draft));
    expect(result.current.independentMode).toBe(true);
  });

  it('keeps a draft for the visit only when the viewer cannot save', () => {
    const { result } = renderDraft('two-sum-visit', 'go', 'go', false);
    act(() => {
      result.current.onCodeChange('func twoSum() int { return 3 }');
    });
    flushPersistedDraftWritesForTests();

    expect(localStorage.getItem(STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum-visit', 'go'))).toBeNull();
    expect(codeDraftsSnapshot().drafts['two-sum-visit']).toBeUndefined();
    const remounted = renderDraft('two-sum-visit', 'go', 'go', false);
    expect(remounted.result.current.draft).toBe('func twoSum() int { return 3 }');
  });

  it('keeps Free custom input in this visit without reading or overwriting saved input', () => {
    const itemId = 'free-custom-input';
    const key = STORAGE_KEYS.RUN_STDIN(itemId, 'go');
    localStorage.setItem(key, JSON.stringify('previous account input'));
    const { result } = renderDraft(itemId, 'go', 'go', false);
    expect(result.current.customText).not.toBe('previous account input');

    act(() => result.current.onCustomChange('current visit input'));
    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(key)).toBe(JSON.stringify('previous account input'));
    const remounted = renderDraft(itemId, 'go', 'go', false);
    expect(remounted.result.current.customText).toBe('current visit input');
  });

  it('does not carry a Free run draft into another account in the same tab', () => {
    const view = renderDraft('free-account-switch', 'go', 'go', false);
    act(() => {
      view.result.current.onCodeChange('private account code');
      view.result.current.onCustomChange('private account input');
      view.result.current.selectCase(CUSTOM_CASE_ID);
    });

    auth.current = { profile: { id: 'acct-2' }, identityEpoch: 2 };
    view.rerender();

    expect(view.result.current.draft).toBe(STUB);
    expect(view.result.current.customText).not.toBe('private account input');
    expect(view.result.current.caseId).toBe('example-1');
    const next = renderDraft('free-account-switch', 'go', 'go', false);
    expect(next.result.current.draft).toBe(STUB);
    expect(next.result.current.customText).not.toBe('private account input');
  });

  it('carries a guest buffer into the account that signs in on this page', () => {
    auth.current = { profile: { id: 'guest-1' }, isAnonymous: true, identityEpoch: 1 };
    let canSave = false;
    const sideEffectsRef = {
      current: {
        invalidateSuiteEvidence: vi.fn(),
        debugInvalidate: vi.fn(),
        debugReset: vi.fn(),
        clear: vi.fn(),
      },
    };
    const view = renderHook(
      () =>
        useRunStudioDraft({
          itemId: 'guest-sign-in',
          methodKey: 'go',
          reference: REFERENCE,
          lang: 'go',
          inputId: 'example-1',
          setInputId: vi.fn(),
          testCases,
          sideEffectsRef,
          setTimerRunning: vi.fn(),
          setTimerSec: vi.fn(),
          canSave,
        }),
      { wrapper },
    );
    act(() => {
      view.result.current.onCodeChange('guest solution');
      view.result.current.onCustomChange('guest input');
    });

    // Signed in to an existing account; Pro access resolves a moment later.
    markPendingGuestMigration(runtime);
    auth.current = { profile: { id: 'acct-pro' }, isAnonymous: false, identityEpoch: 2 };
    view.rerender();
    expect(view.result.current.draft).toBe('guest solution');
    expect(view.result.current.customText).toBe('guest input');

    canSave = true;
    view.rerender();
    flushPersistedDraftWritesForTests();
    expect(view.result.current.draft).toBe('guest solution');
    expect(
      readDraftJson<string | null>(
        STORAGE_KEYS.RUN_RECALL_DRAFT('guest-sign-in', 'go'),
        null,
        (value): value is string | null => value === null || typeof value === 'string',
      ),
    ).toBe('guest solution');
    // Not stamped into the synced corpus: a draft the account keeps on the
    // server must still win the hydrate merge, and the editor adopts it.
    expect(codeDraftsSnapshot().drafts['guest-sign-in']).toBeUndefined();
    pushDraftKey('guest-sign-in', JSON.stringify('server account solution'));
    expect(view.result.current.draft).toBe('server account solution');
  });

  it('never carries a guest buffer into an account signed in from another tab', () => {
    auth.current = { profile: { id: 'guest-3' }, isAnonymous: true, identityEpoch: 1 };
    const view = renderDraft('guest-other-tab', 'go', 'go', false);
    act(() => {
      view.result.current.onCodeChange('someone else typed this');
      view.result.current.onCustomChange('someone else input');
    });

    // No sign-in here: the session changed under this tab (cross-tab re-verify).
    auth.current = { profile: { id: 'acct-other' }, isAnonymous: false, identityEpoch: 2 };
    view.rerender();
    expect(view.result.current.draft).toBe(STUB);
    expect(view.result.current.customText).not.toBe('someone else input');
  });

  it('keeps the account draft over a guest buffer when the account already has one', () => {
    localStorage.setItem(
      STORAGE_KEYS.RUN_RECALL_DRAFT('guest-sign-in-owned', 'go'),
      JSON.stringify('account solution'),
    );
    auth.current = { profile: { id: 'guest-2' }, isAnonymous: true, identityEpoch: 1 };
    const view = renderDraft('guest-sign-in-owned', 'go', 'go', false);
    act(() => view.result.current.onCodeChange('guest solution'));
    expect(view.result.current.draft).toBe('guest solution');

    markPendingGuestMigration();
    auth.current = { profile: { id: 'acct-1' }, isAnonymous: false, identityEpoch: 2 };
    view.rerender();
    const pro = renderDraft('guest-sign-in-owned');
    expect(pro.result.current.draft).toBe('account solution');
  });

  it('keeps a Free visit draft when the same account revalidates its session', () => {
    const view = renderDraft('free-same-account', 'go', 'go', false);
    act(() => view.result.current.onCodeChange('work in progress'));

    auth.current = { profile: { id: 'acct-1' }, identityEpoch: 2 };
    view.rerender();

    expect(view.result.current.draft).toBe('work in progress');
  });

  it('serves the buffer from the coalescing queue before the write lands', () => {
    const { result } = renderDraft('two-sum');
    act(() => {
      result.current.onCodeChange('func twoSum() int { return 2 }');
    });
    // Nothing on disk yet…
    expect(localStorage.getItem(STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go'))).toBeNull();
    // …but a remount must not fall back to the starter stub.
    const remounted = renderDraft('two-sum');
    expect(remounted.result.current.draft).toBe('func twoSum() int { return 2 }');
  });

  it('preserves the full item and language:method identity in synced rows', () => {
    const { result } = renderDraft('two-sum', 'go', 'go:brute-force');
    act(() => result.current.onCodeChange('learner code'));

    expect(codeDraftsSnapshot().drafts['two-sum']?.['run-recall:go:brute-force']?.code).toBe(
      'learner code',
    );
    expect(codeDraftsSnapshot().drafts['two-sum:go']).toBeUndefined();
  });

  it('records a cleared buffer as a stub row so the clear survives a pull', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum');
    act(() => {
      result.current.onCodeChange('draft');
    });
    await act(async () => {
      await result.current.startIndependentAttempt();
    });

    // The clear is durable — the pulled draft cannot resurrect the abandoned one —
    // and what lands in the editor is the signature stub, not an empty buffer.
    expect(codeDraftsSnapshot().drafts['two-sum']?.['run-recall:go']).toMatchObject({ code: STUB });
  });

  it('adopts a draft that arrives on its storage key under a mounted editor', () => {
    const { result, sideEffects } = renderDraft('two-sum');
    pushDraftKey('two-sum', JSON.stringify('pulled from the server'));

    expect(result.current.draft).toBe('pulled from the server');
    // Adopted code is still new code: evidence earned by what it replaced must go.
    expect(sideEffects.invalidateSuiteEvidence).toHaveBeenCalled();
    expect(sideEffects.debugInvalidate).toHaveBeenCalled();
  });

  it('leaves a mid-attempt blank buffer blank when the cleared row removes the key', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum');
    await act(async () => {
      await result.current.startIndependentAttempt();
    });
    // The sync engine represents a cleared draft by deleting the key; answering
    // that with the reference would hand the learner the solution mid-attempt.
    pushDraftKey('two-sum', null);

    expect(result.current.draft).toBe(STUB);
    expect(result.current.draft).not.toContain('return 0');
  });

  it('starts an independent attempt from the signature stub, never an empty buffer', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum');
    await act(async () => {
      await result.current.startIndependentAttempt();
    });

    // The harness finds its entrypoint by scanning the learner's own source, so an
    // empty buffer fails with "No runnable Go function was found" before they type.
    expect(result.current.draft).toContain('func twoSum(nums []int, target int) int {');
    expect(result.current.draft).not.toContain('return 0');
  });

  it('invalidates a revealed recall attempt until it is reset to the starter', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result, sideEffects } = renderDraft('two-sum');
    expect(result.current.independentMode).toBe(false);

    await act(async () => {
      await result.current.startRecallAttempt();
    });
    expect(result.current.independentMode).toBe(true);

    act(() => result.current.markReferenceRevealed());
    expect(result.current.independentMode).toBe(false);
    expect(sideEffects.invalidateSuiteEvidence).toHaveBeenCalled();
    expect(readRunRecallAttempt('two-sum', 'go')).toMatchObject({ eligible: false });
    expect(
      JSON.parse(codeDraftsSnapshot().drafts['two-sum']?.['run-recall-attempt:go']?.code ?? '{}'),
    ).toMatchObject({ eligible: false, invalidatedBy: 'reference' });

    act(() => result.current.resetRecallToStarter());
    expect(result.current.independentMode).toBe(true);
    expect(result.current.draft).toBe(STUB);
  });

  it('closes answer-bearing assists whenever a fresh attempt becomes eligible', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const onFreshAttempt = vi.fn();
    const sideEffectsRef = {
      current: {
        invalidateSuiteEvidence: vi.fn(),
        debugInvalidate: vi.fn(),
        debugReset: vi.fn(),
        clear: vi.fn(),
      },
    };
    const { result } = renderHook(() =>
      useRunStudioDraft({
        itemId: 'two-sum',
        methodKey: 'go',
        reference: REFERENCE,
        lang: 'go',
        inputId: 'example-1',
        setInputId: vi.fn(),
        testCases,
        sideEffectsRef,
        setTimerRunning: vi.fn(),
        setTimerSec: vi.fn(),
        onFreshAttempt,
      }),
    );
    expect(onFreshAttempt).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.startRecallAttempt();
    });
    expect(result.current.independentMode).toBe(true);
    expect(onFreshAttempt).toHaveBeenCalledTimes(1);

    act(() => result.current.markReferenceRevealed());
    act(() => result.current.resetRecallToStarter());
    expect(result.current.independentMode).toBe(true);
    expect(onFreshAttempt).toHaveBeenCalledTimes(2);
  });

  it('does not regain eligibility after same-owner unmount and relogin restore', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const first = renderDraft('two-sum');
    await act(async () => {
      await first.result.current.startRecallAttempt();
    });
    act(() => first.result.current.markReferenceRevealed());
    first.unmount();

    const restored = renderDraft('two-sum');
    expect(restored.result.current.draft).toBe(STUB);
    expect(restored.result.current.independentMode).toBe(false);
  });

  it('treats another-device recall code and even an eligible marker as restored/ineligible', () => {
    localStorage.setItem(
      STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go'),
      JSON.stringify('remote learner code'),
    );
    localStorage.setItem(
      STORAGE_KEYS.RUN_RECALL_ATTEMPT('two-sum', 'go'),
      JSON.stringify({ version: 1, attemptId: 'remote-attempt', eligible: true }),
    );

    const { result } = renderDraft('two-sum');
    expect(result.current.draft).toBe('remote learner code');
    expect(result.current.independentMode).toBe(false);

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.RUN_RECALL_ATTEMPT('two-sum', 'go'),
          newValue: localStorage.getItem(STORAGE_KEYS.RUN_RECALL_ATTEMPT('two-sum', 'go')),
        }),
      );
    });
    expect(result.current.independentMode).toBe(false);
  });

  it('invalidates only the active item+variant from alternate answer surfaces', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum');
    await act(async () => {
      await result.current.startRecallAttempt();
    });
    expect(result.current.independentMode).toBe(true);

    act(() => invalidateRunRecallAttempt('two-sum', 'python', 'copy-panel'));
    expect(result.current.independentMode).toBe(true);

    act(() => invalidateRunRecallAttempt('two-sum', 'go', 'copy-panel'));
    expect(result.current.independentMode).toBe(false);
  });

  it('shows starter unavailable without falling back to the answer', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    const { result } = renderDraft('two-sum-py', 'python');
    await act(async () => {
      await result.current.startIndependentAttempt();
    });

    expect(result.current.draft).toBe('');
    expect(result.current.starterAvailable).toBe(false);
    expect(result.current.draft).not.toBe(REFERENCE);
  });

  it('reads the stored draft at mount only, not on every render', () => {
    const draftKey = STORAGE_KEYS.RUN_RECALL_DRAFT('read-once', 'go');
    const draftReads = () =>
      vi.mocked(readDraftJson).mock.calls.filter(([key]) => key === draftKey).length;
    const beforeMount = draftReads();
    const { rerender } = renderDraft('read-once');
    const afterMount = draftReads();
    expect(afterMount).toBeGreaterThan(beforeMount);

    rerender();
    rerender();
    rerender();

    // Keystrokes and timer ticks re-render; none of them may re-parse the stored draft.
    expect(draftReads()).toBe(afterMount);
  });

  it('leaves lesson scratch buffers out of the synced corpus', () => {
    const { result } = renderDraft('lesson-item', 'go', 'lesson-go');
    act(() => {
      result.current.onCodeChange('scratch');
    });

    expect(codeDraftsSnapshot().drafts['lesson-item']).toBeUndefined();
  });

  it('drops the oldest unsaved draft once the visit cap is hit', () => {
    const first = `item-0`;
    const last = `item-${TEMPORARY_RUN_LIMIT}`;
    for (let index = 0; index <= TEMPORARY_RUN_LIMIT; index += 1) {
      const view = renderDraft(`item-${index}`, 'go', 'go', false);
      act(() => {
        view.result.current.onCodeChange(`solution-${index}`);
      });
      view.unmount();
    }

    const oldest = renderDraft(first, 'go', 'go', false);
    expect(oldest.result.current.draft).toBe(STUB);
    oldest.unmount();

    const newest = renderDraft(last, 'go', 'go', false);
    expect(newest.result.current.draft).toBe(`solution-${TEMPORARY_RUN_LIMIT}`);
  });

  it('drops the oldest unsaved custom input once the visit cap is hit', () => {
    for (let index = 0; index <= TEMPORARY_RUN_LIMIT; index += 1) {
      const view = renderDraft(`input-${index}`, 'go', 'go', false);
      act(() => {
        view.result.current.onCustomChange(`stdin-${index}`);
      });
      view.unmount();
    }

    const oldest = renderDraft('input-0', 'go', 'go', false);
    expect(oldest.result.current.customText).not.toBe('stdin-0');
    oldest.unmount();

    const newest = renderDraft(`input-${TEMPORARY_RUN_LIMIT}`, 'go', 'go', false);
    expect(newest.result.current.customText).toBe(`stdin-${TEMPORARY_RUN_LIMIT}`);
  });

  describe('when only save access changes mid-visit', () => {
    function renderSwitchable(itemId: string, canSave: boolean) {
      const sideEffectsRef = createRef<RunStudioDraftSideEffects>() as {
        current: RunStudioDraftSideEffects;
      };
      sideEffectsRef.current = {
        invalidateSuiteEvidence: vi.fn(),
        debugInvalidate: vi.fn(),
        debugReset: vi.fn(),
        clear: vi.fn(),
      };
      const setInputId = vi.fn();
      const setTimer = vi.fn();
      return renderHook(
        ({ save }) =>
          useRunStudioDraft({
            itemId,
            methodKey: 'go',
            reference: REFERENCE,
            lang: 'go',
            inputId: 'example-1',
            setInputId,
            testCases,
            sideEffectsRef,
            setTimerRunning: setTimer,
            setTimerSec: setTimer,
            canSave: save,
          }),
        { initialProps: { save: canSave } },
      );
    }
    const savedDraft = (itemId: string) => {
      flushPersistedDraftWritesForTests();
      return readDraftJson<string | null>(
        STORAGE_KEYS.RUN_RECALL_DRAFT(itemId, 'go'),
        null,
        (value): value is string | null => value === null || typeof value === 'string',
      );
    };

    it('keeps code typed before access resolved and saves it to the account store', () => {
      const view = renderSwitchable('flip-typed', false);
      act(() => {
        view.result.current.onCodeChange('typed while loading');
        view.result.current.onCustomChange('[9]');
      });

      view.rerender({ save: true });

      expect(view.result.current.draft).toBe('typed while loading');
      expect(view.result.current.customText).toBe('[9]');
      expect(savedDraft('flip-typed')).toBe('typed while loading');
      expect(
        readDraftJson(
          STORAGE_KEYS.RUN_STDIN('flip-typed', 'go'),
          '',
          (value): value is string => typeof value === 'string',
        ),
      ).toBe('[9]');
    });

    it('restores the saved draft when nothing was typed before access resolved', () => {
      localStorage.setItem(
        STORAGE_KEYS.RUN_RECALL_DRAFT('flip-clean', 'go'),
        JSON.stringify('saved earlier'),
      );
      const view = renderSwitchable('flip-clean', false);
      expect(view.result.current.draft).toBe(STUB);

      view.rerender({ save: true });

      expect(view.result.current.draft).toBe('saved earlier');
    });

    it('does not flash the starter when access lapses, and keeps typing across the lapse', () => {
      localStorage.setItem(
        STORAGE_KEYS.RUN_RECALL_DRAFT('flip-lapse', 'go'),
        JSON.stringify('saved earlier'),
      );
      const view = renderSwitchable('flip-lapse', true);
      expect(view.result.current.draft).toBe('saved earlier');

      view.rerender({ save: false });
      expect(view.result.current.draft).toBe('saved earlier');
      act(() => {
        view.result.current.onCodeChange('typed during the lapse');
      });
      expect(savedDraft('flip-lapse')).toBe('saved earlier');

      view.rerender({ save: true });
      expect(view.result.current.draft).toBe('typed during the lapse');
      expect(savedDraft('flip-lapse')).toBe('typed during the lapse');
    });
  });
});
