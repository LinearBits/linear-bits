/**
 * Small pieces shared by the card bodies: a notes draft that never writes
 * stale text over a peer's edit, the edit-mode exit rules (blur and focus
 * return), and the Tab trap for card lightboxes.
 */
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from 'react';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui';

/** Old caret index → index in `next`, after `prev` became `next` (one edited span). */
function mapCaret(prev: string, next: string, index: number): number {
  let head = 0;
  const shortest = Math.min(prev.length, next.length);
  while (head < shortest && prev[head] === next[head]) head += 1;
  let tail = 0;
  while (tail < shortest - head && prev[prev.length - 1 - tail] === next[next.length - 1 - tail])
    tail += 1;
  if (index <= head) return index;
  if (index >= prev.length - tail) return index + next.length - prev.length;
  return next.length - tail;
}

const MAX_PENDING = 64;

/** Title for a control a viewer who cannot edit sees disabled. */
export const VIEW_ONLY_HINT = 'View only';

/**
 * Hand focus back to the card around `from` when an edit ends, so keyboard
 * navigation (Enter, arrows, Delete) continues from the card, not <body>.
 */
export function focusCard(from: Element | null | undefined): void {
  (from?.closest('[data-note-id]') as HTMLElement | null)?.focus({ preventScroll: true });
}

const PORTALED_CARD_EDITOR_UI =
  '[data-slash-menu], [data-block-floating-toolbar], [data-block-comment-popover], .block-editor-slash-menu, .block-editor-context-menu, [data-radix-popper-content-wrapper], [role="listbox"], [role="menu"], [role="dialog"]';

/**
 * Whether a blur inside a card's edit UI ends the edit: focus left the card's
 * <article>. Moving to the card's own toolbar, a portaled editor menu/popover,
 * or another field keeps editing, and so does a window blur (no next target
 * while the document lost focus).
 */
export function blurLeavesCard(event: FocusEvent<Element>): boolean {
  const next = event.relatedTarget as Node | null;
  if (next instanceof Element && next.closest(PORTALED_CARD_EDITOR_UI)) return false;
  if (!next) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (active instanceof Element && active.closest(PORTALED_CARD_EDITOR_UI)) return false;
    return document.hasFocus();
  }
  return !event.currentTarget.closest('article')?.contains(next);
}

/**
 * Local draft for a notes textarea whose every keystroke writes the whole
 * draft (the document diffs it in). When `body` changes from outside — a peer,
 * undo — the draft adopts it, keeping the caret on the same text, so the next
 * keystroke never replaces the peer's words with stale text. Our own writes
 * echoing back (even late) are recognised and ignored.
 */
export function useIdeaNoteDraft(
  body: string,
  write: (next: string) => void,
  fieldRef: RefObject<HTMLTextAreaElement | HTMLInputElement | null>,
): { draft: string; change: (next: string) => void } {
  const [draft, setDraft] = useState(body);
  const draftRef = useRef(body);
  const pending = useRef<string[]>([]);
  const caret = useRef<[number, number] | null>(null);
  const writeRef = useRef(write);
  writeRef.current = write;

  useLayoutEffect(() => {
    const queue = pending.current;
    const echo = queue.indexOf(body);
    if (echo >= 0) {
      queue.splice(0, echo + 1);
      return;
    }
    queue.length = 0;
    const previous = draftRef.current;
    if (body === previous) return;
    const field = fieldRef.current;
    if (field && field.ownerDocument.activeElement === field) {
      caret.current = [
        mapCaret(previous, body, field.selectionStart ?? previous.length),
        mapCaret(previous, body, field.selectionEnd ?? previous.length),
      ];
    }
    draftRef.current = body;
    setDraft(body);
  }, [body, fieldRef]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    const range = caret.current;
    if (!field || !range || field.value !== draft) return;
    caret.current = null;
    field.setSelectionRange(range[0], range[1]);
  }, [draft, fieldRef]);

  const change = useCallback((next: string) => {
    draftRef.current = next;
    setDraft(next);
    const queue = pending.current;
    queue.push(next);
    if (queue.length > MAX_PENDING) queue.shift();
    writeRef.current(next);
  }, []);

  return { draft, change };
}

/**
 * Keep Tab / Shift+Tab inside a modal `root` (call from a keydown listener).
 * Tab moves on by itself inside it; at either edge it wraps — also from focus
 * resting on something Tab never lands on (`tabindex="-1"`, the panel itself),
 * which used to jump to the first stop from the middle of the dialog.
 */
export function trapDialogTab(event: KeyboardEvent, root: HTMLElement | null): void {
  if (event.key !== 'Tab' || !root) return;
  const items = listFocusables(root);
  if (!items.length) {
    event.preventDefault();
    return;
  }
  const active = root.ownerDocument.activeElement;
  const target = root.contains(active)
    ? tabWrapTarget(items, active, event.shiftKey)
    : event.shiftKey
      ? items[items.length - 1]!
      : items[0]!;
  if (!target) return;
  event.preventDefault();
  target.focus();
}

/**
 * A small per-card choice (which brief view, which example input) the room
 * shares through `meta`. Editors write it for everyone; a viewer who cannot
 * edit picks locally, and snaps back to the room's choice when that changes.
 */
export function useSharedNoteMeta<T extends string | number | boolean>(
  note: { id: string; meta: Record<string, string | number | boolean> },
  board: {
    canEdit: boolean;
    setNoteMeta: (id: string, patch: any, options?: any) => unknown;
  },
  key: string,
  fallback: T,
  valid: (value: unknown) => value is T,
): [T, (next: T) => void] {
  const raw = note.meta[key];
  const shared = valid(raw) ? raw : null;
  const [local, setLocal] = useState<{ at: T | null; value: T } | null>(null);
  const value = local && local.at === shared ? local.value : (shared ?? fallback);
  const set = useCallback(
    (next: T) => {
      setLocal({ at: shared, value: next });
      if (board.canEdit) board.setNoteMeta(note.id, { [key]: next }, { untracked: true });
    },
    [board, key, note.id, shared],
  );
  return [value, set];
}
