import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedWrite } from '@/lib/hooks/useDebouncedWrite';
import { useAuthOptional } from '@/platform/session/authContext';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  addSnapshot,
  appendRunHistory,
  isDraftSnapshot,
  isRunHistoryEntry,
  normalizeRunnerPrefs,
  type DraftSnapshot,
  type LessonRunnerPrefs,
  type RunHistoryEntry,
} from './lessonRunnerModel';

function readHistory(key: string): RunHistoryEntry[] {
  return readStorageJson<RunHistoryEntry[]>(key, [], (value): value is RunHistoryEntry[] => {
    return Array.isArray(value) && value.every(isRunHistoryEntry);
  });
}

function readSnapshots(key: string): DraftSnapshot[] {
  return readStorageJson<DraftSnapshot[]>(key, [], (value): value is DraftSnapshot[] => {
    return Array.isArray(value) && value.every(isDraftSnapshot);
  });
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

const EMPTY_HISTORY: RunHistoryEntry[] = [];
const EMPTY_SNAPSHOTS: DraftSnapshot[] = [];

/**
 * Everything the runner dialog keeps across sessions: the learner's stdin (debounced),
 * editor preferences (global), and per-snippet run history and restore points.
 */
export function useLessonRunnerStorage(
  itemId: string,
  lang: string,
  authoredStdin: string,
  savePersonalization = true,
) {
  const ownerId = useAuthOptional()?.profile?.id ?? null;
  const currentOwnerRef = useRef(ownerId);
  currentOwnerRef.current = ownerId;
  const [storedOwnerId, setStoredOwnerId] = useState(ownerId);
  const ownerChanged = storedOwnerId !== ownerId;
  const variant = `lesson-${lang}`;
  const stdinKey = useMemo(() => STORAGE_KEYS.LESSON_RUN_STDIN(itemId, variant), [itemId, variant]);
  const historyKey = useMemo(
    () => STORAGE_KEYS.LESSON_RUN_HISTORY(itemId, variant),
    [itemId, variant],
  );
  const snapshotKey = useMemo(
    () => STORAGE_KEYS.LESSON_RUN_SNAPSHOTS(itemId, variant),
    [itemId, variant],
  );
  // Scratch switches a tab's language in place, so the rows held below can
  // belong to the previous key until they are read again for this one.
  const [storedHistoryKey, setStoredHistoryKey] = useState(historyKey);
  const [storedPersonalization, setStoredPersonalization] = useState(savePersonalization);
  const personalizationChanged = storedPersonalization !== savePersonalization;
  const stale = ownerChanged || storedHistoryKey !== historyKey || personalizationChanged;

  const [stdin, setStdin] = useState(
    () =>
      (savePersonalization
        ? readStorageJson<string | null>(stdinKey, null, isNullableString)
        : null) ?? authoredStdin,
  );
  const [prefs, setPrefs] = useState<LessonRunnerPrefs>(() =>
    normalizeRunnerPrefs(
      savePersonalization ? readStorageJson<unknown>(STORAGE_KEYS.LESSON_RUN_PREFS, null) : null,
    ),
  );
  const [history, setHistory] = useState<RunHistoryEntry[]>(() =>
    savePersonalization ? readHistory(historyKey) : [],
  );
  const [snapshots, setSnapshots] = useState<DraftSnapshot[]>(() =>
    savePersonalization ? readSnapshots(snapshotKey) : [],
  );

  const savePrefs = useCallback(
    (next: Partial<LessonRunnerPrefs>) => {
      setPrefs((current) => {
        const merged = { ...current, ...next };
        if (savePersonalization) writeStorageJson(STORAGE_KEYS.LESSON_RUN_PREFS, merged);
        return merged;
      });
    },
    [savePersonalization],
  );

  const persistStdin = useCallback(
    (entry: { key: string; ownerId: string | null; value: string }) => {
      if (savePersonalization && currentOwnerRef.current === entry.ownerId)
        writeStorageJson(entry.key, entry.value);
    },
    [savePersonalization],
  );
  // `schedule`/`flush` are stable; the wrapper object is not, so callers depend on these.
  const { schedule: scheduleStdinWrite, flush: flushStdin } = useDebouncedWrite(persistStdin);
  const updateStdin = useCallback(
    (next: string) => {
      if (stale || currentOwnerRef.current !== ownerId) return;
      setStdin(next);
      scheduleStdinWrite({ key: stdinKey, ownerId, value: next });
    },
    [ownerId, scheduleStdinWrite, stale, stdinKey],
  );

  // Sample ⇄ Custom behaves like the studio's case tabs: switching back to the sample
  // parks the learner's own input so one click restores it.
  const visibleStdin = stale ? authoredStdin : stdin;
  const onSampleInput = visibleStdin === authoredStdin;
  const customStdinRef = useRef('');
  if (!stale && !onSampleInput) customStdinRef.current = visibleStdin;
  const customStdin = stale ? '' : customStdinRef.current;

  useEffect(() => {
    if (!ownerChanged) return;
    setStdin(authoredStdin);
    setHistory([]);
    setSnapshots([]);
    customStdinRef.current = '';
    setStoredOwnerId(ownerId);
  }, [authoredStdin, ownerChanged, ownerId]);

  useEffect(() => {
    if (ownerChanged || (storedHistoryKey === historyKey && !personalizationChanged)) return;
    setStdin(
      (savePersonalization
        ? readStorageJson<string | null>(stdinKey, null, isNullableString)
        : null) ?? authoredStdin,
    );
    setPrefs(
      normalizeRunnerPrefs(
        savePersonalization ? readStorageJson<unknown>(STORAGE_KEYS.LESSON_RUN_PREFS, null) : null,
      ),
    );
    setHistory(savePersonalization ? readHistory(historyKey) : []);
    setSnapshots(savePersonalization ? readSnapshots(snapshotKey) : []);
    customStdinRef.current = '';
    setStoredHistoryKey(historyKey);
    setStoredPersonalization(savePersonalization);
  }, [
    authoredStdin,
    historyKey,
    ownerChanged,
    personalizationChanged,
    savePersonalization,
    snapshotKey,
    stdinKey,
    storedHistoryKey,
  ]);

  const showSampleInput = useCallback(
    () => updateStdin(authoredStdin),
    [authoredStdin, updateStdin],
  );
  const showCustomInput = useCallback(() => {
    if (customStdinRef.current) updateStdin(customStdinRef.current);
  }, [updateStdin]);

  const recordRun = useCallback(
    (entry: RunHistoryEntry) => {
      if (stale || currentOwnerRef.current !== ownerId) return;
      setHistory((current) => {
        if (currentOwnerRef.current !== ownerId) return current;
        const next = appendRunHistory(current, entry);
        if (savePersonalization) writeStorageJson(historyKey, next);
        return next;
      });
    },
    [historyKey, ownerId, savePersonalization, stale],
  );

  const clearHistory = useCallback(() => {
    if (stale || currentOwnerRef.current !== ownerId) return;
    setHistory([]);
    if (savePersonalization) writeStorageJson(historyKey, []);
  }, [historyKey, ownerId, savePersonalization, stale]);

  const keepSnapshot = useCallback(
    (snapshot: DraftSnapshot) => {
      if (stale || currentOwnerRef.current !== ownerId) return;
      setSnapshots((current) => {
        if (currentOwnerRef.current !== ownerId) return current;
        const next = addSnapshot(current, snapshot);
        if (savePersonalization) writeStorageJson(snapshotKey, next);
        return next;
      });
    },
    [ownerId, savePersonalization, snapshotKey, stale],
  );

  return {
    stdin: visibleStdin,
    updateStdin,
    flushStdin,
    onSampleInput,
    customStdin,
    showSampleInput,
    showCustomInput,
    prefs,
    savePrefs,
    history: stale ? EMPTY_HISTORY : history,
    recordRun,
    clearHistory,
    snapshots: stale ? EMPTY_SNAPSHOTS : snapshots,
    keepSnapshot,
  };
}
