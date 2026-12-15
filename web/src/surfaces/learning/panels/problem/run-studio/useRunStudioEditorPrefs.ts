import { useCallback, useEffect, useState } from 'react';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { DEFAULT_PUZZLE_DRILL, isRunPuzzleDrill, type RunPuzzleDrill } from './runPuzzleDrills';

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const RUN_AUTOCOMPLETE_USER_SET_KEY = `${STORAGE_KEYS.RUN_AUTOCOMPLETE}:user-set`;

function readInitialAutocompletePreference(savePersonalization: boolean): boolean {
  if (!savePersonalization) return true;
  const stored = readStorageJson<boolean>(STORAGE_KEYS.RUN_AUTOCOMPLETE, true, isBoolean);
  if (stored) return true;
  try {
    return window.localStorage?.getItem(RUN_AUTOCOMPLETE_USER_SET_KEY) === '1' ? false : true;
  } catch {
    return true;
  }
}

export function useRunStudioEditorPrefs(savePersonalization: boolean, onAnswerReveal: () => void) {
  const [puzzleDrill, setPuzzleDrillState] = useState<RunPuzzleDrill>(() =>
    savePersonalization
      ? readStorageJson<RunPuzzleDrill>(
          STORAGE_KEYS.RUN_PUZZLE_DRILL,
          DEFAULT_PUZZLE_DRILL,
          isRunPuzzleDrill,
        )
      : DEFAULT_PUZZLE_DRILL,
  );
  const [languageAutocompleteEnabled, setLanguageAutocompleteEnabled] = useState(() =>
    readInitialAutocompletePreference(savePersonalization),
  );
  const [ghostEnabled, setGhostEnabled] = useState(false);
  const [vimEnabled, setVimEnabled] = useState(
    () => savePersonalization && readStorageJson<boolean>(STORAGE_KEYS.RUN_VIM, false, isBoolean),
  );

  useEffect(() => {
    setPuzzleDrillState(
      savePersonalization
        ? readStorageJson<RunPuzzleDrill>(
            STORAGE_KEYS.RUN_PUZZLE_DRILL,
            DEFAULT_PUZZLE_DRILL,
            isRunPuzzleDrill,
          )
        : DEFAULT_PUZZLE_DRILL,
    );
    setLanguageAutocompleteEnabled(readInitialAutocompletePreference(savePersonalization));
    setVimEnabled(
      savePersonalization && readStorageJson<boolean>(STORAGE_KEYS.RUN_VIM, false, isBoolean),
    );
    setGhostEnabled(false);
  }, [savePersonalization]);

  const setPuzzleDrill = useCallback(
    (drill: RunPuzzleDrill) => {
      setPuzzleDrillState(drill);
      if (savePersonalization) writeStorageJson(STORAGE_KEYS.RUN_PUZZLE_DRILL, drill);
    },
    [savePersonalization],
  );

  const setAutocomplete = useCallback(
    (enabled: boolean) => {
      setLanguageAutocompleteEnabled(enabled);
      if (savePersonalization) {
        try {
          window.localStorage?.setItem(RUN_AUTOCOMPLETE_USER_SET_KEY, '1');
        } catch {
          // Ignore storage quota or sandbox errors.
        }
        writeStorageJson(STORAGE_KEYS.RUN_AUTOCOMPLETE, enabled);
      }
    },
    [savePersonalization],
  );

  const setGhost = useCallback(
    (enabled: boolean) => {
      if (enabled) onAnswerReveal();
      setGhostEnabled(enabled);
      if (savePersonalization) writeStorageJson(STORAGE_KEYS.RUN_GHOST, enabled);
    },
    [onAnswerReveal, savePersonalization],
  );

  const setVim = useCallback(
    (enabled: boolean) => {
      setVimEnabled(enabled);
      if (savePersonalization) writeStorageJson(STORAGE_KEYS.RUN_VIM, enabled);
    },
    [savePersonalization],
  );

  return {
    puzzleDrill,
    setPuzzleDrill,
    languageAutocompleteEnabled,
    ghostEnabled,
    setGhostEnabled,
    vimEnabled,
    setAutocomplete,
    setGhost,
    setVim,
  };
}
