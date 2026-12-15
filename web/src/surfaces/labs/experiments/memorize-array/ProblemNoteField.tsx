import { useCallback, useEffect, useRef, useState } from 'react';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import {
  updateMemorizeArrayProblem,
  type MemorizeArrayProblemPatch,
} from '@/store/learn/memorizeArrayState';

type ProblemNoteKey = keyof MemorizeArrayProblemPatch;

type Draft = { problemId: string; value: string };

const COMMIT_IDLE_MS = 400;

/**
 * Local draft for one per-problem free-text field. A store write re-hydrates and
 * re-serializes the whole memorize-array state and re-renders the page, so keystrokes
 * stay local and land after a short idle, on blur, on problem switch, on unmount and
 * when the page is hidden.
 */
function useProblemNoteDraft(problemId: string, field: ProblemNoteKey, stored: string) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const pendingRef = useRef<Draft | null>(null);
  const timerRef = useRef<number | null>(null);

  const commit = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending) return;
    const patch: MemorizeArrayProblemPatch = {};
    patch[field] = pending.value;
    updateMemorizeArrayProblem(pending.problemId, patch);
    // The store holds this text now. Reading it back lets a note saved in another tab show
    // up, rather than a keystroke here writing this older copy over it.
    setDraft((current) => (current === pending ? null : current));
  }, [field]);

  // Problem switch and unmount land the draft through this cleanup. A backgrounded tab
  // can be discarded without its timer ever firing, so page hide lands it too.
  useEffect(() => commit, [problemId, commit]);
  useOnPageHidden(commit);

  const change = useCallback(
    (value: string) => {
      const next = { problemId, value };
      setDraft(next);
      pendingRef.current = next;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(commit, COMMIT_IDLE_MS);
    },
    [problemId, commit],
  );

  return { value: draft?.problemId === problemId ? draft.value : stored, change, commit };
}

type ProblemNoteFieldProps = {
  problemId: string;
  field: ProblemNoteKey;
  stored: string;
  placeholder: string;
  /** Single-line `<input>` instead of a `<textarea>`. */
  inline?: boolean;
  'aria-label'?: string;
  onDraftChange?: (value: string) => void;
};

export function ProblemNoteField({
  problemId,
  field,
  stored,
  inline = false,
  onDraftChange,
  ...attributes
}: ProblemNoteFieldProps) {
  const { value, change, commit } = useProblemNoteDraft(problemId, field, stored);
  const props = {
    ...attributes,
    value,
    onBlur: commit,
    onChange: (event: { target: { value: string } }) => {
      change(event.target.value);
      onDraftChange?.(event.target.value);
    },
  };
  return inline ? <input {...props} /> : <textarea {...props} />;
}
