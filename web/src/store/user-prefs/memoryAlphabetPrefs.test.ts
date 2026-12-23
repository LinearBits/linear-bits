/** @vitest-environment happy-dom */
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { STORY_LIMITS, type MemoryAlphabetStory } from './memoryAlphabetStories';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  ROOM_LOCI,
  type MemoryAlphabetRoom,
  type MemoryAlphabetRoomItem,
} from './memoryAlphabetRoom';

const { getSettings, mergeSettings, audience } = vi.hoisted(() => ({
  getSettings: vi.fn(),
  mergeSettings: vi.fn(),
  audience: vi.fn(() => 'account-a'),
}));
vi.mock('@/platform/api/userSettingsApi', () => ({
  getUserSettings: getSettings,
  mergeUserSettings: mergeSettings,
}));
vi.mock('@/platform/api/platformClient', () => ({ getPlatformFetchAudienceKey: audience }));
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  normalizeMemoryAlphabetLanguage,
  readMemoryAlphabetChoice,
  resetMemoryAlphabetPrefsForTests,
  useMemoryAlphabetChoices,
  useMemoryAlphabetLanguage,
} from './memoryAlphabetPrefs';

type AccountContext = { userId: string | null };

const storySnapshot = (id = 'story-one'): MemoryAlphabetStory => ({
  id,
  title: 'Moon pancakes',
  digits: '0120',
  themeId: 'moon-diner',
  scene: 'A ring rolls past a candle and the Twin Tyas, then returns to the ring.',
  chunkSize: 2,
  intensity: 'silly',
  cast: { n0: 'n0-ring', n1: 'n1-candle', n2: 'n2-tya-twins' },
  favorite: false,
});

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createAppRuntime();
  localStorage.clear();
  sessionStorage.clear();
  getSettings.mockReset().mockResolvedValue({ ok: true, data: {} });
  mergeSettings.mockReset().mockImplementation(async (patch) => patch);
  audience.mockReturnValue('account-a');
  resetMemoryAlphabetPrefsForTests(runtime);
});

describe('memory alphabet choices', () => {
  it('starts empty — no peg is pre-answered for anybody', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    expect(result.current.choices).toEqual({});
  });

  it('keeps a guest pick in memory without writing choices to browser storage', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('n9', 'n9-umbrella'));

    expect(result.current.choices.n9).toBe('n9-umbrella');
    expect(readMemoryAlphabetChoice('n9', runtime)).toBe('n9-umbrella');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_CHOICES)).toBeNull();
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('clears one peg without touching the rest', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      result.current.choose('n9', 'n9-umbrella');
      result.current.choose('z', 'z-zap');
    });
    act(() => result.current.clearChoice('n9'));

    expect(result.current.choices.n9).toBeUndefined();
    expect(result.current.choices.z).toBe('z-zap');
  });

  it('clears everything on demand', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('a', 'a-anchor'));
    act(() => result.current.clearAll());
    expect(result.current.choices).toEqual({});
  });

  it('replaces the complete alphabet atomically and clamps invalid entries', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('n1', 'n1-candle'));
    act(() =>
      result.current.replaceAll({
        n2: 'n2-swan',
        n3: 'Not A Slug',
        'not a peg': 'n4-door',
        bad: 42,
      }),
    );

    expect(result.current.choices).toEqual({ n2: 'n2-swan' });
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_CHOICES)).toBeNull();
  });

  it('ignores unslugged ids rather than writing junk to storage', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('__proto__', 'n9-umbrella'));
    act(() => result.current.choose('n9', 'Not A Slug'));
    expect(result.current.choices).toEqual({});
  });

  it('survives a corrupt blob', () => {
    localStorage.setItem(STORAGE_KEYS.MEMORY_ALPHABET_CHOICES, '["not", "an", "object"]');
    resetMemoryAlphabetPrefsForTests(runtime);
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    expect(result.current.choices).toEqual({});
  });
});

describe('display language preference', () => {
  it('defaults to English and normalizes supported language ids', () => {
    const { result } = renderHook(() => useMemoryAlphabetLanguage(), { wrapper });
    expect(result.current[0]).toBe('en');
    expect(normalizeMemoryAlphabetLanguage(' FR ')).toBe('fr');
    expect(normalizeMemoryAlphabetLanguage('de')).toBeNull();
  });

  it('persists a supported language and ignores unsupported values', () => {
    const { result } = renderHook(() => useMemoryAlphabetLanguage(), { wrapper });
    act(() => result.current[1]('es'));
    expect(result.current[0]).toBe('es');
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_LANGUAGE)).toBe('"es"');

    act(() => result.current[1]('de'));
    expect(result.current[0]).toBe('es');
  });

  it('restores the display language but does not restore anonymous choices', () => {
    const choices = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    const language = renderHook(() => useMemoryAlphabetLanguage(), { wrapper });
    act(() => choices.result.current.choose('n9', 'n9-umbrella'));
    act(() => language.result.current[1]('ar'));

    act(() => resetMemoryAlphabetPrefsForTests(runtime));
    expect(language.result.current[0]).toBe('ar');
    expect(choices.result.current.choices).toEqual({});
  });

  it('falls back to English when storage contains an unsupported value', () => {
    localStorage.setItem(STORAGE_KEYS.MEMORY_ALPHABET_LANGUAGE, '"de"');
    resetMemoryAlphabetPrefsForTests(runtime);
    const { result } = renderHook(() => useMemoryAlphabetLanguage(), { wrapper });
    expect(result.current[0]).toBe('en');
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const accountDocument = { version: 1, choices: { a: 'a-anchor' }, hooks: {} };

describe('unsaved changes', () => {
  it('compares the library with the saved copy when it changes, not on every render', () => {
    const { result, rerender } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('n9', 'n9-umbrella'));
    expect(result.current.hasUnsavedChanges).toBe(true);

    const stringify = vi.spyOn(JSON, 'stringify');
    try {
      rerender();
      rerender();
      expect(stringify).not.toHaveBeenCalled();
      expect(result.current.hasUnsavedChanges).toBe(true);
    } finally {
      stringify.mockRestore();
    }
  });
});

async function signedIn() {
  const hook = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
  await waitFor(() => expect(hook.result.current.saveStatus).toBe('saved'));
  return hook;
}

describe('account persistence', () => {
  it('requires sign-in to save a guest draft', async () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.choose('a', 'a-anchor'));
    expect(await result.current.save()).toBe(false);
    expect(result.current.saveStatus).toBe('guest');
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(getSettings).not.toHaveBeenCalled();
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('hydrates account choices and hooks without saving or importing device choices', async () => {
    localStorage.setItem(STORAGE_KEYS.MEMORY_ALPHABET_CHOICES, '{"b":"b-ball"}');
    resetMemoryAlphabetPrefsForTests(runtime);
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabet: {
          ...accountDocument,
          hooks: { a: { text: 'Apples', scene: 'An anchor catches apples.' } },
        },
      },
    });
    const { result } = await signedIn();
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(result.current.hooks.a?.text).toBe('Apples');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('blocks edits and save during hydration', async () => {
    const load = deferred<unknown>();
    getSettings.mockReturnValue(load.promise);
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    expect(result.current.canEdit).toBe(false);
    act(() => result.current.choose('b', 'b-ball'));
    expect(await result.current.save()).toBe(false);
    await act(async () => load.resolve({ ok: true, data: { memoryAlphabet: accountDocument } }));
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('saves choices and associations only after an explicit save', async () => {
    const { result } = await signedIn();
    act(() => {
      result.current.choose('n0', 'n0-ring');
      result.current.setHook('n0', { text: 'My first idea', scene: 'A ring floats over my desk.' });
    });
    expect(result.current.saveStatus).toBe('unsaved');
    expect(mergeSettings).not.toHaveBeenCalled();
    await act(async () => {
      expect(await result.current.save()).toBe(true);
    });
    expect(mergeSettings).toHaveBeenCalledWith(
      {
        memoryAlphabet: result.current.document,
        memoryAlphabetStories: { version: 1, stories: [] },
        memoryAlphabetRoom: EMPTY_MEMORY_ALPHABET_ROOM,
      },
      expect.any(Function),
      { memoryAlphabet: 0, memoryAlphabetStories: 0, memoryAlphabetRoom: 0 },
    );
    expect(result.current.saveStatus).toBe('saved');
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_CHOICES)).toBeNull();
  });

  it('loads saved choices after resetting the in-memory store', async () => {
    const hook = await signedIn();
    act(() => hook.result.current.choose('a', 'a-anchor'));
    await act(async () => {
      await hook.result.current.save();
    });
    const saved = mergeSettings.mock.calls[0]![0];
    hook.unmount();
    resetMemoryAlphabetPrefsForTests(runtime);
    getSettings.mockResolvedValue({ ok: true, data: saved });
    const restored = await signedIn();
    expect(restored.result.current.choices).toEqual({ a: 'a-anchor' });
  });

  it('keeps edits made during save unsaved and deduplicates repeated save clicks', async () => {
    const { result } = await signedIn();
    const pending = deferred<unknown>();
    mergeSettings.mockReturnValue(pending.promise);
    act(() => result.current.choose('a', 'a-anchor'));
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    act(() => {
      first = result.current.save();
      second = result.current.save();
    });
    expect(first).toBe(second);
    act(() => result.current.choose('b', 'b-ball'));
    await act(async () => {
      pending.resolve({ memoryAlphabet: accountDocument });
      await first;
    });
    expect(result.current.choices.b).toBe('b-ball');
    expect(result.current.saveStatus).toBe('unsaved');
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(mergeSettings).toHaveBeenCalledTimes(1);
  });

  it('retains the draft and exposes a retry when saving fails', async () => {
    const { result } = await signedIn();
    act(() => result.current.choose('a', 'a-anchor'));
    mergeSettings.mockResolvedValueOnce(null);
    await act(async () => {
      expect(await result.current.save()).toBe(false);
    });
    expect(result.current.saveStatus).toBe('error');
    expect(result.current.error).toContain('could not be saved');
    expect(result.current.choices.a).toBe('a-anchor');
    await act(async () => {
      expect(await result.current.retry()).toBe(true);
    });
    expect(result.current.saveStatus).toBe('saved');
  });

  it('does not turn a failed account read into an empty writable account', async () => {
    getSettings.mockResolvedValueOnce({ ok: false, status: 503 });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.canEdit).toBe(false);
    act(() => result.current.choose('b', 'b-ball'));
    expect(await result.current.save()).toBe(false);
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabet: accountDocument } });
    await act(async () => {
      expect(await result.current.retry()).toBe(true);
    });
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('does not replace an unsupported saved document with an empty one', async () => {
    getSettings.mockResolvedValueOnce({
      ok: true,
      data: { memoryAlphabet: { version: 99, choices: {} } },
    });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.error).toContain('account copy has not been changed');
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('ignores a stale read from the previous account', async () => {
    const alice = deferred<unknown>();
    const bob = deferred<unknown>();
    getSettings.mockReturnValueOnce(alice.promise).mockReturnValueOnce(bob.promise);
    const { result, rerender } = renderHook(({ userId }) => useMemoryAlphabetChoices({ userId }), {
      initialProps: { userId: 'alice' },
    });
    rerender({ userId: 'bob' });
    await act(async () =>
      bob.resolve({
        ok: true,
        data: { memoryAlphabet: { ...accountDocument, choices: { b: 'b-ball' } } },
      }),
    );
    await act(async () => alice.resolve({ ok: true, data: { memoryAlphabet: accountDocument } }));
    expect(result.current.choices).toEqual({ b: 'b-ball' });
    expect(result.current.saveStatus).toBe('saved');
  });

  it('discards old account choices, hooks, and pending saves on sign-out', async () => {
    const initialProps: AccountContext = { userId: 'alice' };
    const { result, rerender } = renderHook(
      ({ userId }: AccountContext) => useMemoryAlphabetChoices({ userId }),
      { initialProps },
    );
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => {
      result.current.choose('a', 'a-anchor');
      result.current.setHook('a', { text: 'Private', scene: '' });
    });
    const pending = deferred<unknown>();
    mergeSettings.mockReturnValueOnce(pending.promise);
    act(() => {
      void result.current.save();
    });
    const stillCurrent = mergeSettings.mock.calls[0]![1] as () => boolean;
    rerender({ userId: null });
    expect(result.current.choices).toEqual({});
    expect(result.current.hooks).toEqual({});
    expect(result.current.hasGuestDraft).toBe(false);
    expect(stillCurrent()).toBe(false);
    await act(async () => pending.resolve({ memoryAlphabet: accountDocument }));
    expect(result.current.saveStatus).toBe('guest');
    expect(result.current.choices).toEqual({});
  });

  it('invalidates reads and writes when the auth audience changes', async () => {
    const { result } = await signedIn();
    act(() => result.current.choose('a', 'a-anchor'));
    audience.mockReturnValue('account-b');
    expect(readMemoryAlphabetChoice('a', runtime)).toBeUndefined();
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('offers a guest draft after sign-in but only merges it on explicit import', async () => {
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabet: accountDocument } });
    const initialProps: AccountContext = { userId: null };
    const { result, rerender } = renderHook(
      ({ userId }: AccountContext) => useMemoryAlphabetChoices({ userId }),
      { initialProps },
    );
    act(() => result.current.choose('b', 'b-ball'));
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(result.current.hasGuestDraft).toBe(true);
    act(() => {
      expect(result.current.importGuestDraft()).toBe(true);
    });
    expect(result.current.choices).toEqual({ a: 'a-anchor', b: 'b-ball' });
    expect(result.current.hasGuestDraft).toBe(false);
    expect(result.current.saveStatus).toBe('unsaved');
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('creates an expiring handoff only after the explicit sign-in action', async () => {
    const guest = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => guest.result.current.choose('a', 'a-anchor'));
    expect(sessionStorage.length).toBe(0);
    expect(guest.result.current.prepareSignIn()).toBe(true);
    expect(sessionStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT)).toContain(
      'a-anchor',
    );
    guest.unmount();
    resetMemoryAlphabetPrefsForTests(runtime);
    const { result } = await signedIn();
    expect(result.current.choices).toEqual({});
    expect(result.current.hasGuestDraft).toBe(true);
    expect(sessionStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT)).toBeNull();
    act(() => {
      result.current.importGuestDraft();
    });
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('rejects expired handoffs and never restores them into an anonymous board', async () => {
    sessionStorage.setItem(
      STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT,
      JSON.stringify({
        expiresAt: Date.now() - 1,
        document: accountDocument,
      }),
    );
    const guest = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    expect(guest.result.current.choices).toEqual({});
    guest.unmount();
    const { result } = await signedIn();
    expect(result.current.hasGuestDraft).toBe(false);
    expect(sessionStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT)).toBeNull();
  });

  it('round trips custom pegs and hooks atomically, rejecting cross-peg custom data', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    const custom = encodeMemoryAlphabetPersonal('a', {
      name: 'أحمد',
      emoji: '🧑‍🚀',
      why: 'My astronaut friend.',
    })!;
    act(() => {
      result.current.choose('a', custom);
      result.current.setHook('a', { text: 'Launch', scene: 'A rocket lifts off.' });
    });
    const document = JSON.parse(JSON.stringify(result.current.document));
    act(() => result.current.clearAll());
    expect(result.current.hooks).toEqual({});
    act(() => {
      expect(result.current.replaceDocument(document)).toBe(true);
    });
    expect(result.current.choices.a).toBe(custom);
    expect(result.current.hooks.a?.text).toBe('Launch');
    act(() => result.current.choose('b', custom));
    expect(result.current.choices.b).toBeUndefined();
    act(() => {
      expect(result.current.replaceDocument({ version: 12, choices: {} })).toBe(false);
    });
    expect(result.current.choices.a).toBe(custom);
  });

  it('clears the association when its peg choice is removed', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      result.current.choose('a', 'a-anchor');
      result.current.setHook('a', { text: 'Apples', scene: '' });
    });
    act(() => result.current.clearChoice('a'));
    expect(result.current.document).toEqual({ version: 1, choices: {}, hooks: {} });
  });
});

describe('guest auth transitions', () => {
  it('keeps a guest draft if auth verification returns to the guest session', () => {
    const { result, rerender } = renderHook(
      ({ loading }) => useMemoryAlphabetChoices({ userId: null, loading }),
      {
        initialProps: { loading: false },
      },
    );
    act(() => result.current.choose('a', 'a-anchor'));
    rerender({ loading: true });
    expect(result.current.canEdit).toBe(false);
    rerender({ loading: false });
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
    expect(result.current.hasGuestDraft).toBe(false);
    expect(result.current.saveStatus).toBe('guest');
  });

  it('never transfers a pending guest import invitation between signed-in accounts', async () => {
    const initialProps: AccountContext = { userId: null };
    const { result, rerender } = renderHook(
      ({ userId }: AccountContext) => useMemoryAlphabetChoices({ userId }),
      { initialProps },
    );
    act(() => result.current.choose('a', 'a-anchor'));
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(result.current.hasGuestDraft).toBe(true);
    rerender({ userId: 'bob' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(result.current.hasGuestDraft).toBe(false);
    expect(result.current.choices).toEqual({});
  });
});

describe('untrusted account documents and stale UI callbacks', () => {
  it.each([
    { version: 1, choices: { invalid: 'a-anchor' }, hooks: {} },
    { version: 1, choices: { a: 'not a valid option' }, hooks: {} },
    { ...accountDocument, hooks: { a: { text: 'x'.repeat(121), scene: '' } } },
    { ...accountDocument, hooks: { b: { text: 'Orphan', scene: '' } } },
  ])('blocks editing malformed account data without overwriting it', async (memoryAlphabet) => {
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabet } });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.canEdit).toBe(false);
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('rejects old import and edit callbacks after an account switch', async () => {
    const { result, rerender } = renderHook(({ userId }) => useMemoryAlphabetChoices({ userId }), {
      initialProps: { userId: 'alice' },
    });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    const previousActions = result.current;
    rerender({ userId: 'bob' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => {
      previousActions.choose('a', 'a-anchor');
      expect(previousActions.replaceDocument(accountDocument)).toBe(false);
    });
    expect(await previousActions.save()).toBe(false);
    expect(result.current.choices).toEqual({});
    expect(mergeSettings).not.toHaveBeenCalled();
  });
});

describe('private story library persistence', () => {
  it.each([
    null,
    [],
    {},
    { version: 2, stories: [] },
    { version: 1, stories: {} },
    { version: 1, stories: [], unknown: true },
  ])('fails closed for malformed present story namespaces: %j', async (memoryAlphabetStories) => {
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabet: accountDocument,
        memoryAlphabetStories,
      },
    });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.canEdit).toBe(false);
    expect(result.current.error).toContain('story library');
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('distinguishes an absent library from a valid empty saved library', async () => {
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabetStories: { version: 1, stories: [] },
      },
    });
    const { result } = await signedIn();
    expect(result.current.document).toEqual({ version: 2, choices: {}, hooks: {}, stories: [] });
    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  it('keeps story-only guest work in memory and never saves it anonymously', async () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => expect(result.current.upsertStory(storySnapshot())).toBe(true));
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.choices).toEqual({});
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('saves the complete snapshot explicitly and reloads it on the account', async () => {
    const hook = await signedIn();
    act(() => expect(hook.result.current.upsertStory(storySnapshot())).toBe(true));
    expect(hook.result.current.saveStatus).toBe('unsaved');
    expect(mergeSettings).not.toHaveBeenCalled();
    await act(async () => expect(await hook.result.current.save()).toBe(true));
    const saved = mergeSettings.mock.calls[0]![0];
    expect(saved.memoryAlphabet).toEqual({ version: 1, choices: {}, hooks: {} });
    expect(saved.memoryAlphabetStories).toEqual({ version: 1, stories: [storySnapshot()] });
    hook.unmount();
    resetMemoryAlphabetPrefsForTests(runtime);
    getSettings.mockResolvedValue({ ok: true, data: saved });
    const restored = await signedIn();
    expect(restored.result.current.stories).toEqual([storySnapshot()]);
    expect(restored.result.current.hasUnsavedChanges).toBe(false);
  });

  it('preserves cast snapshots when pictures, templates, or the whole alphabet are cleared', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      result.current.upsertStory(storySnapshot());
      result.current.choose('n0', 'n0-bagel');
      result.current.setHook('n0', { text: 'A new connection', scene: '' });
      result.current.replaceAll({ n1: 'n1-pencil' });
    });
    expect(result.current.stories[0]?.cast.n0).toBe('n0-ring');
    act(() => result.current.clearAll());
    expect(result.current.document).toEqual({
      version: 2,
      choices: {},
      hooks: {},
      stories: [storySnapshot()],
    });
    act(() => result.current.removeStory('story-one'));
    expect(result.current.document).toEqual({ version: 2, choices: {}, hooks: {}, stories: [] });
    expect(result.current.hasUnsavedChanges).toBe(false);
  });

  it('rejects a thirteenth story but permits editing and favoriting an existing story', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      for (let index = 0; index < STORY_LIMITS.maxStories; index += 1)
        expect(result.current.upsertStory(storySnapshot(`story-${index}`))).toBe(true);
      expect(result.current.upsertStory(storySnapshot('overflow'))).toBe(false);
      expect(result.current.upsertStory({ ...storySnapshot('story-3'), favorite: true })).toBe(
        true,
      );
    });
    expect(result.current.stories).toHaveLength(12);
    expect(result.current.stories.find((story) => story.id === 'story-3')?.favorite).toBe(true);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('rejects invalid or truncated story writes without changing the current library', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.upsertStory(storySnapshot()));
    const before = result.current.document;
    act(() => {
      expect(result.current.upsertStory({ ...storySnapshot(), title: 'x'.repeat(61) })).toBe(false);
      expect(result.current.upsertStory({ ...storySnapshot(), digits: '01234' })).toBe(false);
    });
    expect(result.current.document).toBe(before);
  });

  it('blocks story writes during hydration and preserves failed writes for retry', async () => {
    const load = deferred<unknown>();
    getSettings.mockReturnValueOnce(load.promise);
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    act(() => expect(result.current.upsertStory(storySnapshot())).toBe(false));
    await act(async () => load.resolve({ ok: true, data: {} }));
    act(() => result.current.upsertStory(storySnapshot()));
    mergeSettings.mockResolvedValueOnce(null);
    await act(async () => expect(await result.current.save()).toBe(false));
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.saveStatus).toBe('error');
    await act(async () => expect(await result.current.retry()).toBe(true));
    expect(result.current.saveStatus).toBe('saved');
  });

  it('hands off story-only guest work explicitly, then keeps it pending until import', async () => {
    const guest = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => guest.result.current.upsertStory(storySnapshot()));
    expect(guest.result.current.prepareSignIn()).toBe(true);
    expect(sessionStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT)).toContain(
      'Moon pancakes',
    );
    guest.unmount();
    resetMemoryAlphabetPrefsForTests(runtime);
    const { result } = await signedIn();
    expect(result.current.stories).toEqual([]);
    expect(result.current.hasGuestDraft).toBe(true);
    expect(sessionStorage.length).toBe(0);
    act(() => expect(result.current.importGuestDraft()).toBe(true));
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.hasGuestDraft).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('retains story-only guest work through a temporary auth verification', () => {
    const { result, rerender } = renderHook(
      ({ loading }) => useMemoryAlphabetChoices({ userId: null, loading }),
      { initialProps: { loading: false }, wrapper },
    );
    act(() => result.current.upsertStory(storySnapshot()));
    rerender({ loading: true });
    expect(result.current.canEdit).toBe(false);
    rerender({ loading: false });
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.saveStatus).toBe('guest');
  });

  it('rejects an oversized paired save without losing the story library', async () => {
    const { result } = await signedIn();
    act(() => {
      for (let index = 0; index < 8; index += 1)
        result.current.upsertStory({
          ...storySnapshot(`long-${index}`),
          scene: 's'.repeat(STORY_LIMITS.maxSceneLength),
        });
    });
    await act(async () => expect(await result.current.save()).toBe(false));
    expect(result.current.stories).toHaveLength(8);
    expect(result.current.error).toContain('too large');
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('refuses a replacement that would grow the document past the save limit', async () => {
    const { result } = await signedIn();
    const longStories = Array.from({ length: 8 }, (_, index) => ({
      ...storySnapshot(`long-${index}`),
      scene: 's'.repeat(STORY_LIMITS.maxSceneLength),
    }));
    const base = { version: 2, choices: {}, hooks: {}, room: EMPTY_MEMORY_ALPHABET_ROOM };
    act(() => {
      expect(result.current.replaceDocument({ ...base, stories: longStories.slice(0, 6) })).toBe(
        true,
      );
    });
    const accepted = result.current.document;
    act(() => {
      expect(result.current.replaceDocument({ ...base, stories: longStories })).toBe(false);
    });
    expect(result.current.document).toBe(accepted);
    expect(result.current.saveStatus).toBe('error');
    expect(result.current.error).toContain('too large');
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('lets an oversized library shrink back under the save limit', async () => {
    const { result } = await signedIn();
    const longStories = Array.from({ length: 8 }, (_, index) => ({
      ...storySnapshot(`long-${index}`),
      scene: 's'.repeat(STORY_LIMITS.maxSceneLength),
    }));
    act(() => {
      for (const story of longStories) expect(result.current.upsertStory(story)).toBe(true);
    });
    const base = { version: 2, choices: {}, hooks: {}, room: EMPTY_MEMORY_ALPHABET_ROOM };
    act(() => {
      expect(result.current.replaceDocument({ ...base, stories: longStories.slice(0, 7) })).toBe(
        true,
      );
    });
    expect(result.current.stories).toHaveLength(7);
    expect(result.current.saveStatus).toBe('error');
    expect(result.current.error).toContain('too large');
    act(() => {
      expect(result.current.replaceDocument({ ...base, stories: longStories.slice(0, 6) })).toBe(
        true,
      );
    });
    expect(result.current.error).toBeNull();
    expect(result.current.saveStatus).toBe('unsaved');
  });

  it('merges guest story ID collisions without overwriting either snapshot', async () => {
    const accountStory = { ...storySnapshot(), title: 'Account story' };
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabet: accountDocument,
        memoryAlphabetStories: { version: 1, stories: [accountStory] },
      },
    });
    const initialProps: AccountContext = { userId: null };
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps },
    );
    act(() => result.current.upsertStory(storySnapshot()));
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => expect(result.current.importGuestDraft()).toBe(true));
    expect(result.current.stories).toEqual([
      accountStory,
      { ...storySnapshot(), id: 'story-one-import-1' },
    ]);
  });

  it('deduplicates identical guest snapshots and retains an over-limit import invitation', async () => {
    const full = Array.from({ length: 12 }, (_, index) => storySnapshot(`story-${index}`));
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabet: accountDocument,
        memoryAlphabetStories: { version: 1, stories: full },
      },
    });
    const initialProps: AccountContext = { userId: null };
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps },
    );
    act(() => {
      result.current.upsertStory(storySnapshot('story-1'));
      result.current.upsertStory(storySnapshot('guest-extra'));
    });
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => expect(result.current.importGuestDraft()).toBe(false));
    expect(result.current.stories).toEqual(full);
    expect(result.current.hasGuestDraft).toBe(true);
    expect(result.current.error).toContain('12 stories');
    act(() => {
      result.current.removeStory('story-0');
      expect(result.current.importGuestDraft()).toBe(true);
    });
    expect(result.current.stories).toHaveLength(12);
    expect(result.current.stories.filter((story) => story.id === 'story-1')).toHaveLength(1);
    expect(result.current.stories.some((story) => story.id === 'guest-extra')).toBe(true);
    expect(result.current.hasGuestDraft).toBe(false);
  });

  it('rejects stale story edits and save completions after switching accounts', async () => {
    const { result, rerender } = renderHook(({ userId }) => useMemoryAlphabetChoices({ userId }), {
      initialProps: { userId: 'alice' },
    });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => result.current.upsertStory(storySnapshot()));
    const previous = result.current;
    const pending = deferred<unknown>();
    mergeSettings.mockReturnValueOnce(pending.promise);
    act(() => {
      void previous.save();
    });
    rerender({ userId: 'bob' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => {
      expect(previous.upsertStory(storySnapshot('stale'))).toBe(false);
      previous.removeStory('story-one');
    });
    await act(async () => pending.resolve({ memoryAlphabet: previous.document }));
    expect(result.current.stories).toEqual([]);
    expect(result.current.saveStatus).toBe('saved');
  });

  it('blocks malformed account story libraries instead of treating them as empty', async () => {
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabet: accountDocument,
        memoryAlphabetStories: { version: 1, stories: [storySnapshot(), storySnapshot()] },
      },
    });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.canEdit).toBe(false);
    act(() => expect(result.current.upsertStory(storySnapshot())).toBe(false));
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('replaces stories only through an explicit whole-document import', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => result.current.upsertStory(storySnapshot()));
    act(() => expect(result.current.replaceDocument(accountDocument)).toBe(true));
    expect(result.current.stories).toEqual([]);
    expect(result.current.choices).toEqual({ a: 'a-anchor' });
  });
});

const roomItem = (locus: MemoryAlphabetRoomItem['locus'] = 'entry'): MemoryAlphabetRoomItem => ({
  id: `room-${locus}`,
  locus,
  cueId: 'inside',
  pegId: 'n0',
  optionId: 'n0-ring',
  memory: 'Remember my keys',
  timeCue: 'dawn',
  time: '06:00',
});
const roomSnapshot = (): MemoryAlphabetRoom => ({
  version: 1,
  title: 'My kitchen',
  items: [roomItem()],
});

describe('private memory room persistence', () => {
  it('keeps room-only guest work in memory and refuses anonymous saves', async () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    expect(result.current.room).toEqual(EMPTY_MEMORY_ALPHABET_ROOM);
    act(() => expect(result.current.replaceRoom(roomSnapshot())).toBe(true));
    expect(result.current.document).toEqual({
      version: 2,
      choices: {},
      hooks: {},
      stories: [],
      room: roomSnapshot(),
    });
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it("names the loaded revisions and merges another tab's room into a story save", async () => {
    getSettings.mockResolvedValue({
      ok: true,
      data: { settingsRevisions: { memoryAlphabetRoom: 3 } },
    });
    const hook = await signedIn();
    act(() => expect(hook.result.current.upsertStory(storySnapshot())).toBe(true));
    const conflict = Object.assign(new Error('settings changed'), { status: 409 });
    mergeSettings.mockRejectedValueOnce(conflict);
    // Another tab saved a room meanwhile.
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabetRoom: roomSnapshot(),
        settingsRevisions: { memoryAlphabetRoom: 4 },
      },
    });
    await act(async () => expect(await hook.result.current.save()).toBe(true));
    expect(mergeSettings).toHaveBeenCalledTimes(2);
    expect(mergeSettings.mock.calls[0]![2]).toEqual({
      memoryAlphabet: 0,
      memoryAlphabetStories: 0,
      memoryAlphabetRoom: 3,
    });
    const [retried, , revisions] = mergeSettings.mock.calls[1]!;
    expect(retried.memoryAlphabetRoom).toEqual(roomSnapshot());
    expect(retried.memoryAlphabetStories).toEqual({ version: 1, stories: [storySnapshot()] });
    expect(revisions.memoryAlphabetRoom).toBe(4);
    expect(hook.result.current.room).toEqual(roomSnapshot());
    expect(hook.result.current.saveStatus).toBe('saved');
  });

  it('stops instead of overwriting a room both tabs changed, then saves on request', async () => {
    const hook = await signedIn();
    const mine = { ...roomSnapshot(), title: 'My study' };
    act(() => expect(hook.result.current.replaceRoom(mine)).toBe(true));
    mergeSettings.mockRejectedValueOnce(Object.assign(new Error('changed'), { status: 409 }));
    getSettings.mockResolvedValue({
      ok: true,
      data: { memoryAlphabetRoom: roomSnapshot(), settingsRevisions: { memoryAlphabetRoom: 1 } },
    });
    await act(async () => expect(await hook.result.current.save()).toBe(false));
    expect(mergeSettings).toHaveBeenCalledTimes(1);
    expect(hook.result.current.saveStatus).toBe('error');
    expect(hook.result.current.error).toContain('memory room also changed in another tab');
    expect(hook.result.current.room.title).toBe('My study');
    await act(async () => expect(await hook.result.current.retry()).toBe(true));
    const [patch, , revisions] = mergeSettings.mock.calls[1]!;
    expect(patch.memoryAlphabetRoom.title).toBe('My study');
    expect(revisions.memoryAlphabetRoom).toBe(1);
  });

  it('saves all three private namespaces atomically and reloads their snapshots', async () => {
    const hook = await signedIn();
    act(() => {
      hook.result.current.choose('n0', 'n0-bagel');
      hook.result.current.upsertStory(storySnapshot());
      expect(hook.result.current.replaceRoom(roomSnapshot())).toBe(true);
    });
    expect(mergeSettings).not.toHaveBeenCalled();
    await act(async () => expect(await hook.result.current.save()).toBe(true));
    const saved = mergeSettings.mock.calls[0]![0];
    expect(mergeSettings).toHaveBeenCalledTimes(1);
    expect(saved).toEqual({
      memoryAlphabet: { version: 1, choices: { n0: 'n0-bagel' }, hooks: {} },
      memoryAlphabetStories: { version: 1, stories: [storySnapshot()] },
      memoryAlphabetRoom: roomSnapshot(),
    });
    hook.unmount();
    resetMemoryAlphabetPrefsForTests(runtime);
    getSettings.mockResolvedValue({ ok: true, data: saved });
    const restored = await signedIn();
    expect(restored.result.current.room).toEqual(roomSnapshot());
    expect(restored.result.current.stories).toEqual([storySnapshot()]);
    expect(restored.result.current.choices.n0).toBe('n0-bagel');
    expect(restored.result.current.hasUnsavedChanges).toBe(false);
  });

  it('updates all six slots, rejects collisions, and removes one room item independently', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      for (const locus of ROOM_LOCI)
        expect(result.current.upsertRoomItem(roomItem(locus))).toBe(true);
    });
    expect(result.current.room.items).toHaveLength(6);
    const before = result.current.document;
    act(() => {
      expect(result.current.upsertRoomItem({ ...roomItem(), id: 'seventh-item' })).toBe(false);
      expect(result.current.upsertRoomItem({ ...roomItem('center'), locus: 'entry' })).toBe(false);
      expect(result.current.setRoomTitle('x'.repeat(61))).toBe(false);
    });
    expect(result.current.document).toBe(before);
    act(() => {
      expect(
        result.current.upsertRoomItem({
          ...roomItem(),
          memory: 'Wallet',
          timeCue: 'custom',
          time: '23:59',
        }),
      ).toBe(true);
      result.current.removeRoomItem('room-center');
      expect(result.current.setRoomTitle('  My office  ')).toBe(true);
    });
    expect(result.current.room.items).toHaveLength(5);
    expect(result.current.room.items[0]?.memory).toBe('Wallet');
    expect(result.current.room.title).toBe('My office');
  });

  it('preserves room and story snapshots through alphabet edits and clearAll', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      result.current.replaceRoom(roomSnapshot());
      result.current.upsertStory(storySnapshot());
      result.current.choose('n0', 'n0-bagel');
      result.current.setHook('n0', { text: 'Breakfast', scene: '' });
      result.current.replaceAll({ a: 'a-anchor' });
      result.current.clearAll();
    });
    expect(result.current.choices).toEqual({});
    expect(result.current.hooks).toEqual({});
    expect(result.current.room).toEqual(roomSnapshot());
    expect(result.current.stories).toEqual([storySnapshot()]);
    act(() => expect(result.current.replaceDocument(accountDocument)).toBe(true));
    expect(result.current.room).toEqual(EMPTY_MEMORY_ALPHABET_ROOM);
    expect(result.current.stories).toEqual([]);
  });

  it.each([roomSnapshot(), { ...EMPTY_MEMORY_ALPHABET_ROOM, title: 'A room title draft' }])(
    'hands off a room-only or title-only guest draft only after explicit sign-in preparation',
    async (room) => {
      const guest = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
      act(() => expect(guest.result.current.replaceRoom(room)).toBe(true));
      expect(sessionStorage.length).toBe(0);
      expect(guest.result.current.prepareSignIn()).toBe(true);
      expect(sessionStorage.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT)).toContain(
        room.title,
      );
      guest.unmount();
      resetMemoryAlphabetPrefsForTests(runtime);
      const { result } = await signedIn();
      expect(result.current.room).toEqual(EMPTY_MEMORY_ALPHABET_ROOM);
      expect(result.current.hasGuestDraft).toBe(true);
      act(() => expect(result.current.importGuestDraft()).toBe(true));
      expect(result.current.room).toEqual(room);
      expect(result.current.hasGuestDraft).toBe(false);
      expect(mergeSettings).not.toHaveBeenCalled();
    },
  );

  it('returns to a clean guest state after removing room work', () => {
    const { result } = renderHook(() => useMemoryAlphabetChoices(), { wrapper });
    act(() => {
      result.current.upsertRoomItem(roomItem());
      result.current.removeRoomItem('room-entry');
    });
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.prepareSignIn()).toBe(true);
    expect(sessionStorage.length).toBe(0);
  });

  it('retains room-only work through temporary auth verification', () => {
    const { result, rerender } = renderHook(
      ({ loading }) => useMemoryAlphabetChoices({ userId: null, loading }),
      { initialProps: { loading: false }, wrapper },
    );
    act(() => result.current.replaceRoom(roomSnapshot()));
    rerender({ loading: true });
    expect(result.current.canEdit).toBe(false);
    rerender({ loading: false });
    expect(result.current.room).toEqual(roomSnapshot());
  });

  it('merges free guest slots and stories without moving account items or replacing their title', async () => {
    const accountRoom = roomSnapshot();
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabetRoom: accountRoom } });
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps: { userId: null, wrapper } as AccountContext },
    );
    act(() => {
      result.current.upsertRoomItem(roomItem('center'));
      result.current.upsertStory(storySnapshot());
    });
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => expect(result.current.importGuestDraft()).toBe(true));
    expect(result.current.room).toEqual({
      ...accountRoom,
      items: [roomItem(), roomItem('center')],
    });
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.hasGuestDraft).toBe(false);
  });

  it('rejects conflicting guest positions atomically, retaining a recoverable invitation', async () => {
    const accountRoom = roomSnapshot();
    getSettings.mockResolvedValue({
      ok: true,
      data: { memoryAlphabet: accountDocument, memoryAlphabetRoom: accountRoom },
    });
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps: { userId: null, wrapper } as AccountContext },
    );
    act(() => {
      result.current.upsertRoomItem({ ...roomItem(), memory: 'Guest wallet' });
      result.current.upsertStory(storySnapshot());
      result.current.choose('b', 'b-ball');
    });
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    const before = result.current.document;
    act(() => expect(result.current.importGuestDraft()).toBe(false));
    expect(result.current.document).toBe(before);
    expect(result.current.error).toContain('entry');
    expect(result.current.hasGuestDraft).toBe(true);
    expect(mergeSettings).not.toHaveBeenCalled();
    act(() => {
      result.current.removeRoomItem('room-entry');
      expect(result.current.importGuestDraft()).toBe(true);
    });
    expect(result.current.room.items[0]?.memory).toBe('Guest wallet');
    expect(result.current.stories).toEqual([storySnapshot()]);
    expect(result.current.choices.b).toBe('b-ball');
  });

  it('deduplicates identical guest room snapshots', async () => {
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabetRoom: roomSnapshot() } });
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps: { userId: null, wrapper } as AccountContext },
    );
    act(() => result.current.replaceRoom(roomSnapshot()));
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => expect(result.current.importGuestDraft()).toBe(true));
    expect(result.current.room).toEqual(roomSnapshot());
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.hasGuestDraft).toBe(false);
  });

  it('does not silently discard a conflicting title-only guest room', async () => {
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabetRoom: roomSnapshot() } });
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      { initialProps: { userId: null, wrapper } as AccountContext },
    );
    act(() => result.current.setRoomTitle('My office'));
    rerender({ userId: 'alice' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => expect(result.current.importGuestDraft()).toBe(false));
    expect(result.current.room).toEqual(roomSnapshot());
    expect(result.current.error).toContain('different titles');
    expect(result.current.hasGuestDraft).toBe(true);
  });

  it.each([
    null,
    {},
    { ...roomSnapshot(), items: [roomItem(), roomItem()] },
    { ...roomSnapshot(), version: 2 },
  ])('fails closed for a present malformed room namespace', async (memoryAlphabetRoom) => {
    getSettings.mockResolvedValue({
      ok: true,
      data: { memoryAlphabet: accountDocument, memoryAlphabetRoom },
    });
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    await waitFor(() => expect(result.current.saveStatus).toBe('error'));
    expect(result.current.canEdit).toBe(false);
    expect(result.current.error).toContain('memory room');
    act(() => expect(result.current.replaceRoom(roomSnapshot())).toBe(false));
    expect(await result.current.save()).toBe(false);
    expect(mergeSettings).not.toHaveBeenCalled();
  });

  it('blocks room writes during hydration and retains failed saves for retry', async () => {
    const load = deferred<unknown>();
    getSettings.mockReturnValueOnce(load.promise);
    const { result } = renderHook(() => useMemoryAlphabetChoices({ userId: 'alice' }), { wrapper });
    act(() => expect(result.current.replaceRoom(roomSnapshot())).toBe(false));
    await act(async () => load.resolve({ ok: true, data: {} }));
    act(() => result.current.replaceRoom(roomSnapshot()));
    mergeSettings.mockResolvedValueOnce(null);
    await act(async () => expect(await result.current.save()).toBe(false));
    expect(result.current.room).toEqual(roomSnapshot());
    await act(async () => expect(await result.current.retry()).toBe(true));
    expect(result.current.saveStatus).toBe('saved');
  });

  it('rejects stale room callbacks and save responses after account changes', async () => {
    const { result, rerender } = renderHook(
      (account: AccountContext) => useMemoryAlphabetChoices(account),
      {
        initialProps: { userId: 'alice' } as AccountContext,
      },
    );
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => result.current.replaceRoom(roomSnapshot()));
    const previous = result.current;
    const pending = deferred<unknown>();
    mergeSettings.mockReturnValueOnce(pending.promise);
    act(() => {
      void previous.save();
    });
    rerender({ userId: 'bob' });
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    act(() => {
      expect(previous.replaceRoom(roomSnapshot())).toBe(false);
      expect(previous.getDocumentSnapshot()).toBeNull();
      expect(previous.upsertRoomItem(roomItem())).toBe(false);
      expect(previous.setRoomTitle('Stale account title')).toBe(false);
      previous.removeRoomItem('room-entry');
    });
    await act(async () => pending.resolve({ memoryAlphabetRoom: roomSnapshot() }));
    expect(result.current.room).toEqual(EMPTY_MEMORY_ALPHABET_ROOM);
    expect(result.current.saveStatus).toBe('saved');
  });

  it('counts room bytes toward the same 56KB save limit and retains all drafts on rejection', async () => {
    const { result } = await signedIn();
    const stories = Array.from({ length: 7 }, (_, index) => ({
      ...storySnapshot(`long-${index}`),
      scene: index < 6 ? 's'.repeat(8000) : 's',
    }));
    const patch = {
      memoryAlphabet: { version: 1, choices: {}, hooks: {} },
      memoryAlphabetStories: { version: 1, stories },
      memoryAlphabetRoom: EMPTY_MEMORY_ALPHABET_ROOM,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(patch)).length;
    stories[6]!.scene = 's'.repeat(1 + 55_900 - bytes);
    expect(new TextEncoder().encode(JSON.stringify(patch)).length).toBe(55_900);
    expect(
      new TextEncoder().encode(JSON.stringify({ ...patch, memoryAlphabetRoom: roomSnapshot() }))
        .length,
    ).toBeGreaterThan(56_000);
    act(() => {
      result.current.replaceRoom(roomSnapshot());
      for (const story of stories) expect(result.current.upsertStory(story)).toBe(true);
    });
    const document = result.current.document;
    await act(async () => expect(await result.current.save()).toBe(false));
    expect(result.current.document).toBe(document);
    expect(result.current.error).toContain('too large');
    expect(mergeSettings).not.toHaveBeenCalled();
  });
});
