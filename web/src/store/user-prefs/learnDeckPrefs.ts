import { useCallback } from 'react';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

/** The hide/show groups on My Learning. Order is the page's reading order. */
const LEARN_DRAWERS = ['progress', 'library'] as const;

export type LearnDrawerId = (typeof LEARN_DRAWERS)[number];

export interface LearnDeckPrefs {
  /** Drawers the learner left open. Absent means closed — the calm default. */
  open: LearnDrawerId[];
}

const KEY = STORAGE_KEYS.LEARN_DECK;
const EMPTY: LearnDeckPrefs = { open: [] };

function isDrawerId(value: unknown): value is LearnDrawerId {
  return typeof value === 'string' && (LEARN_DRAWERS as readonly string[]).includes(value);
}

/**
 * Deliberately tolerant: any string array passes. A blob written by an older
 * build can name a drawer that no longer exists, and rejecting the whole thing
 * for one stale id would also close the drawers the learner did leave open.
 * `load` filters instead.
 */
function isPrefs(value: unknown): value is LearnDeckPrefs {
  if (!value || typeof value !== 'object') return false;
  const open = (value as Partial<LearnDeckPrefs>).open;
  return Array.isArray(open) && open.every((entry) => typeof entry === 'string');
}

function load(): LearnDeckPrefs {
  const raw = readStorageJson<LearnDeckPrefs>(KEY, EMPTY, isPrefs);
  return { open: [...new Set(raw.open.filter(isDrawerId))] };
}

const store = createSyncStore<LearnDeckPrefs>(KEY, load);
const temporary = createMemoryStore<LearnDeckPrefs>(EMPTY);

/**
 * Which My Learning drawers are open, per device.
 *
 * Deliberately NOT on the synced learn profile: `normalizeLearningProfile` is a
 * whitelist that round-trips through the profile PATCH, so putting chrome state
 * there would turn a chevron click into a server write and let two open tabs
 * fight over it. Chrome is not learning data.
 */
export function useLearnDeckPrefs(): [LearnDeckPrefs, (id: LearnDrawerId, open: boolean) => void] {
  const [prefs, target] = usePersonalizedStore(store, temporary);
  const setOpen = useCallback(
    (id: LearnDrawerId, open: boolean) => {
      const current = target.get().open;
      const has = current.includes(id);
      if (has === open) return;
      target.set({ open: open ? [...current, id] : current.filter((entry) => entry !== id) });
    },
    [target],
  );
  return [prefs, setOpen];
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetLearnDeckPrefsForTests(): void {
  store.set(load());
}
