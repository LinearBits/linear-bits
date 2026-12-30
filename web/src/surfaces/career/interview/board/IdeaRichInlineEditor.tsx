/**
 * In-place Draft editor for a text card. Loads the editor bundle on first
 * use (the read view never needs it), writes through `board.updateNoteRich`
 * a beat after each keystroke, and leaves edit mode on Escape, ⌘⏎ or a
 * blur that lands outside the card. Its formatting bar docks in the card's
 * selection toolbar (ideaFormatDock) whenever that toolbar is showing.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { draftRawFromPlainText, isDraftRawEmpty } from '@linearbits/draft-editor/raw';
import { IDEA_RICH_LIMIT } from './ideaBoardDocument';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { claimFormatDock, useFormatDock } from './ideaFormatDock';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import { dropTypedStart, typedStartFor } from './ideaTypedStart';

/** `raw` with `text` added at the end of its last block (Draft raw JSON). */
function appendToRaw(raw: string, text: string): string {
  try {
    const parsed = JSON.parse(raw) as { blocks?: { text: string }[] };
    const last = parsed.blocks?.[parsed.blocks.length - 1];
    if (!last) return draftRawFromPlainText(text);
    last.text += text;
    return JSON.stringify(parsed);
  } catch {
    return raw;
  }
}

/**
 * A Draft document too big for a card. The document cuts rich text at the
 * limit, which breaks the JSON and drops the formatting, so the editor keeps
 * such a write to itself instead.
 */
export function richTooLong(raw: string): boolean {
  return raw.length > IDEA_RICH_LIMIT;
}

export const RICH_FULL_NOTICE = 'This note is full: move long text into a Document card';

const DraftNotesEditor = lazy(() =>
  import('@/components/shared/TiptapRichNotesEditor').then((module) => ({
    default: module.TiptapRichNotesEditor,
  })),
);

const WRITE_DELAY_MS = 150;

export function IdeaRichInlineEditor({
  note,
  board,
  env,
  setEditing,
  placeholder,
  autoFocus = true,
}: Pick<IdeaNodeBodyProps, 'note' | 'board' | 'env' | 'setEditing'> & {
  placeholder?: string | undefined;
  /** Off when another field in the card takes the first focus (decision options). */
  autoFocus?: boolean | undefined;
}) {
  const runtime = useAppRuntime();
  // Seeded once: while the card is being edited this editor is the source of
  // truth, so a remote echo of its own write never resets the caret.
  // A typed first key goes to the field that takes the first focus.
  const [typed] = useState(() => (autoFocus ? typedStartFor(note.id, runtime) : ''));
  const [seed] = useState(() => {
    const base = note.rich || draftRawFromPlainText(note.body);
    return typed ? appendToRaw(base, typed) : base;
  });
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ note, board, env, setEditing });
  live.current = { note, board, env, setEditing };
  const rootRef = useRef<HTMLDivElement>(null);
  const warned = useRef(false);
  // What the editor shows, and the document text it last wrote or took in.
  const [shown, setShown] = useState(seed);
  const written = useRef(note.rich);
  const clashed = useRef(false);
  const dock = useFormatDock(note.id);
  const canEdit = board.canEdit;
  // Before paint, so the toolbar is already in its writing layout on the first frame.
  useLayoutEffect(
    () => (canEdit ? claimFormatDock(note.id, runtime) : undefined),
    [note.id, canEdit, runtime],
  );

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const raw = pending.current;
    pending.current = null;
    if (raw === null) return;
    const { note: current, board: api, env: services } = live.current;
    if (richTooLong(raw)) {
      if (!warned.current) services.notify(RICH_FULL_NOTICE);
      warned.current = true;
      return;
    }
    warned.current = false;
    // A teammate changed the card while this edit was being typed: say so,
    // once, since this write replaces their text with this one.
    if (current.rich && current.rich !== written.current && !clashed.current) {
      clashed.current = true;
      services.notify('A teammate edited this card while you typed — your version replaced theirs');
    }
    written.current = raw;
    api.updateNoteRich(current.id, raw);
    // The document keeps `body` when the rich text empties; mirror the blank.
    if (isDraftRawEmpty(raw) && current.body) api.updateNote(current.id, { body: '' });
  }, []);

  const onChange = useCallback(
    (raw: string) => {
      pending.current = raw;
      live.current.env.reportActivity?.('board', live.current.note.id);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, WRITE_DELAY_MS);
    },
    [flush],
  );

  /** Escape / ⌘⏎ hand focus back to the card; a blur leaves it where it went. */
  const exit = useCallback(
    (refocusCard: boolean) => {
      flush();
      live.current.setEditing(false);
      if (refocusCard) focusCard(rootRef.current);
    },
    [flush],
  );
  const exitToCard = useCallback(() => exit(true), [exit]);

  useEffect(() => {
    const checkpoint = live.current.board.checkpoint;
    checkpoint();
    // A typed first key is part of the seed; it still has to reach the document.
    if (typed) {
      pending.current = seed;
      flush();
    }
    // A key parked for this card never outlives its editing session.
    const id = live.current.note.id;
    return () => {
      dropTypedStart(id, runtime);
      flush();
    };
  }, [flush, runtime, typed, seed]);

  // A teammate's edit while this card is open: with nothing typed here still
  // waiting, show it, so this editor's next write starts from their text
  // instead of putting the old text back over it.
  // Only a change the board brought since the last render counts: on mount the
  // note still holds the text a typed first key was just added to.
  const seenRich = useRef(note.rich);
  useEffect(() => {
    const incoming = note.rich;
    if (incoming === seenRich.current) return;
    seenRich.current = incoming;
    if (!incoming || incoming === written.current || pending.current !== null) return;
    written.current = incoming;
    setShown(incoming);
  }, [note.rich]);

  const fallback = useMemo(
    () =>
      note.body.trim() ? (
        <p className="idea-text__body">{note.body}</p>
      ) : (
        <p className="idea-text__body idea-text__body--empty">{placeholder ?? 'Write…'}</p>
      ),
    [note.body, placeholder],
  );

  return (
    <div
      ref={rootRef}
      className="idea-text__editor nodrag"
      data-testid="idea-rich-editor"
      // A press inside the editor places the caret; it must never move the card.
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => {
        // Focus moving to the card's own toolbar (or the pill) keeps editing;
        // leaving the card, or clicking the canvas, finishes it without pulling
        // focus back from wherever it went.
        if (blurLeavesCard(event)) exit(false);
      }}
    >
      <Suspense fallback={fallback}>
        <DraftNotesEditor
          variant="inline"
          autoFocus={autoFocus}
          value={shown}
          onChange={onChange}
          onExit={exitToCard}
          placeholder={placeholder}
          readOnly={!board.canEdit}
          formatBarHost={dock}
        />
      </Suspense>
    </div>
  );
}
