import { useCallback } from 'react';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

/** Paper themes — mirrors Apple Books White / Sepia / Gray / Night. */
export const BOOK_THEMES = ['white', 'paper', 'gray', 'night'] as const;
export type BookTheme = (typeof BOOK_THEMES)[number];

/** Type scale steps for the overview book body (0 = smallest). */
export const BOOK_TYPE_MIN = 0;
export const BOOK_TYPE_MAX = 4;
const BOOK_TYPE_DEFAULT = 3;

export interface BookAppearancePrefs {
  theme: BookTheme;
  typeSize: number;
}

const KEY = STORAGE_KEYS.BOOK_APPEARANCE;
export const DEFAULT_BOOK_APPEARANCE: Readonly<BookAppearancePrefs> = {
  theme: 'gray',
  typeSize: BOOK_TYPE_DEFAULT,
};

function isBookTheme(v: unknown): v is BookTheme {
  return typeof v === 'string' && (BOOK_THEMES as readonly string[]).includes(v);
}

function clampTypeSize(n: number): number {
  if (!Number.isFinite(n)) return BOOK_TYPE_DEFAULT;
  return Math.min(BOOK_TYPE_MAX, Math.max(BOOK_TYPE_MIN, Math.round(n)));
}

function clampPrefs(data: Partial<BookAppearancePrefs>): BookAppearancePrefs {
  return {
    theme: isBookTheme(data.theme) ? data.theme : DEFAULT_BOOK_APPEARANCE.theme,
    typeSize:
      typeof data.typeSize === 'number'
        ? clampTypeSize(data.typeSize)
        : DEFAULT_BOOK_APPEARANCE.typeSize,
  };
}

function load(): BookAppearancePrefs {
  const data = readStorageJson(
    KEY,
    null as Partial<BookAppearancePrefs> | null,
    (value): value is Partial<BookAppearancePrefs> => value !== null && typeof value === 'object',
  );
  return data ? clampPrefs(data) : DEFAULT_BOOK_APPEARANCE;
}

const store = createSyncStore<BookAppearancePrefs>(KEY, load);
const temporary = createMemoryStore<BookAppearancePrefs>(DEFAULT_BOOK_APPEARANCE);

export function useBookAppearancePrefs(): [
  BookAppearancePrefs,
  (patch: Partial<BookAppearancePrefs>) => void,
] {
  const [current, target] = usePersonalizedStore(store, temporary);
  const set = useCallback(
    (patch: Partial<BookAppearancePrefs>) => {
      target.set(clampPrefs({ ...target.get(), ...patch }));
    },
    [target],
  );
  return [current, set];
}

/** Reset after localStorage.clear() in tests. */
export function resetBookAppearancePrefsForTests(): void {
  store.set(DEFAULT_BOOK_APPEARANCE);
}
