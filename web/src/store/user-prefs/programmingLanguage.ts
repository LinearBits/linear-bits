import { useCallback } from 'react';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const store = createSyncStore<ProgrammingLanguage>(STORAGE_KEYS.PROGRAMMING_LANGUAGE, () => {
  const stored = readStorageJson<unknown>(
    STORAGE_KEYS.PROGRAMMING_LANGUAGE,
    DEFAULT_PROGRAMMING_LANGUAGE,
  );
  return normalizeProgrammingLanguage(stored) ?? DEFAULT_PROGRAMMING_LANGUAGE;
});
const temporary = createMemoryStore<ProgrammingLanguage>(DEFAULT_PROGRAMMING_LANGUAGE);

export function setProgrammingLanguage(value: unknown): void {
  const language = normalizeProgrammingLanguage(value);
  if (language) store.set(language);
}

export function useProgrammingLanguage(): [ProgrammingLanguage, (value: unknown) => void] {
  const [language, target] = usePersonalizedStore(store, temporary);
  const setLanguage = useCallback(
    (value: unknown) => {
      const next = normalizeProgrammingLanguage(value);
      if (next) target.set(next);
    },
    [target],
  );
  return [language, setLanguage];
}
