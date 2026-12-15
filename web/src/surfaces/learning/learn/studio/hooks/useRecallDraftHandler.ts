import { useCallback } from 'react';
import { strictRecallDraft } from '@/lib/code';
import { useCodeStudioContent, useCodeStudioDraft, useCodeStudioEditor } from './useCodeStudio';

/** Gate a draft value through strict-recall mode: on a mistake it resets to empty. */
export function applyStrictRecall(
  reference: string,
  next: string,
  strict: boolean,
  ignoreWhitespace = true,
): string {
  return strict ? strictRecallDraft(reference, next, '', ignoreWhitespace) : next;
}

/**
 * The onDraftChange handler for recall editors. With Strict recall enabled, any typing
 * mistake resets the whole attempt to empty (reset-on-mistake study mode); otherwise the raw
 * value is persisted. Returns the applied (possibly reset) value so the editor can resync
 * itself immediately — persistDraft alone isn't enough: React's same-value bailout means
 * setDraft('') is a no-op once the draft state is already empty (e.g. right after a prior
 * reset), so a second consecutive mistake would never re-render and the editor would keep
 * showing the rejected keystroke while state/storage stayed empty.
 */
export function useRecallDraftHandler(): (next: string) => string {
  const { reference } = useCodeStudioContent();
  const { persistDraft } = useCodeStudioDraft();
  const { editorPrefs } = useCodeStudioEditor();
  const strict = editorPrefs.strictRecall;
  const ignoreWhitespace = editorPrefs.recallIgnoreWhitespace;

  return useCallback(
    (next: string) => {
      const applied = applyStrictRecall(reference, next, strict, ignoreWhitespace);
      persistDraft(applied);
      return applied;
    },
    [ignoreWhitespace, persistDraft, reference, strict],
  );
}
