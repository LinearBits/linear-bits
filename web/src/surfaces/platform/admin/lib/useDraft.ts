import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';

export type DraftState<T> = {
  draft: T;
  setDraft: Dispatch<SetStateAction<T>>;
  /** Whether the draft differs (by value) from the last committed baseline. */
  dirty: boolean;
  /** Replace the draft and make it the saved baseline. */
  commit: (next: T) => void;
  /** Drop the edits: back to the last committed baseline. */
  reset: () => void;
};

/**
 * A form draft paired with its saved baseline. Dirtiness compares serialized
 * values, so a draft edited back to what was committed reads as clean, and
 * each side is serialized only when it actually changes.
 */
export function useDraft<T>(initial: T | (() => T)): DraftState<T> {
  const [draft, setDraft] = useState<T>(initial);
  const [saved, setSaved] = useState(() => ({ value: draft, snapshot: JSON.stringify(draft) }));
  const draftSnapshot = useMemo(() => JSON.stringify(draft), [draft]);
  const commit = useCallback((next: T) => {
    setDraft(next);
    setSaved({ value: next, snapshot: JSON.stringify(next) });
  }, []);
  const reset = useCallback(() => setDraft(saved.value), [saved.value]);
  return { draft, setDraft, dirty: draftSnapshot !== saved.snapshot, commit, reset };
}
