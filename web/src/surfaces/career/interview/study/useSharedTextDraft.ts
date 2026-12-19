import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { mergeTextEdits } from '@/surfaces/collaboration/collab/protocol/textDiff';

/** Idle time after a keystroke before the draft is written to the shared document. */
export const SHARED_DRAFT_FLUSH_MS = 300;

type SharedTextElement = HTMLTextAreaElement | HTMLInputElement;

/**
 * Where the caret belongs after `next` replaces `previous` under it: text that
 * changed before the caret moves it by the length difference, text after it
 * leaves it alone, and the result is clamped to the new text.
 */
export function carryCaret(previous: string, next: string, caret: number): number {
  let prefix = 0;
  const shortest = Math.min(previous.length, next.length);
  while (prefix < shortest && previous[prefix] === next[prefix]) prefix += 1;
  if (caret <= prefix) return Math.min(caret, next.length);
  return Math.max(0, Math.min(next.length, caret + (next.length - previous.length)));
}

/**
 * A local draft for a text field bound to shared CRDT text. Binding the field
 * straight to the snapshot resets the caret to the end whenever a teammate's
 * keystroke re-renders it. While the field has unflushed edits they win and
 * the snapshot is ignored until they are written (debounced, on blur, and on
 * unmount). The write carries only the local edit, merged onto the snapshot,
 * so what a teammate typed meanwhile is kept. A remote change that lands while
 * the field is focused but idle is adopted with the selection carried across it.
 */
export function useSharedTextDraft<T extends SharedTextElement = HTMLTextAreaElement>(
  value: string,
  commit: (next: string) => void,
  delay = SHARED_DRAFT_FLUSH_MS,
) {
  const ref = useRef<T | null>(null);
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(value);
  const valueRef = useRef(value);
  valueRef.current = value;
  // The snapshot the draft was edited from. Writing the whole draft deleted
  // whatever a teammate typed while it was dirty.
  const baseRef = useRef(value);
  const focused = useRef(false);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const pendingSelection = useRef<[number, number] | null>(null);
  // Bumped after each write so a snapshot that arrived mid-edit is reconciled
  // once the draft is no longer dirty (the field then follows the document).
  const [flushed, setFlushed] = useState(0);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current) return;
    dirty.current = false;
    const merged = mergeTextEdits(baseRef.current, draftRef.current, valueRef.current);
    // Align base and draft to the merged text so concurrent remote edits do not snap back.
    baseRef.current = merged;
    draftRef.current = merged;
    setDraft(merged);
    commitRef.current(merged);
    setFlushed((count) => count + 1);
  }, []);

  useEffect(() => {
    if (dirty.current) return;
    baseRef.current = value;
    if (value === draftRef.current) return;
    const element = ref.current;
    if (focused.current && element) {
      const previous = draftRef.current;
      pendingSelection.current = [
        carryCaret(previous, value, element.selectionStart ?? previous.length),
        carryCaret(previous, value, element.selectionEnd ?? previous.length),
      ];
    }
    draftRef.current = value;
    setDraft(value);
  }, [value, flushed]);

  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    const element = ref.current;
    if (!selection || !element) return;
    pendingSelection.current = null;
    element.setSelectionRange(selection[0], selection[1]);
  }, [draft]);

  // Unmount (for example closing the card editor) must not drop a pending write.
  useEffect(() => flush, [flush]);

  const onChange = useCallback(
    (event: ChangeEvent<T>) => {
      const next = event.target.value;
      draftRef.current = next;
      dirty.current = true;
      setDraft(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush],
  );
  const onFocus = useCallback(() => {
    focused.current = true;
  }, []);
  const onBlur = useCallback(() => {
    focused.current = false;
    flush();
  }, [flush]);

  return { ref, value: draft, onChange, onFocus, onBlur };
}
