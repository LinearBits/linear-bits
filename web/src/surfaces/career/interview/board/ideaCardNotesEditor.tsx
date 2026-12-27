/**
 * The notes field a card edits in place (an app item's team notes, a
 * problem's, a memory room's mnemonics). Every keystroke writes the draft;
 * Esc or ⌘⏎ saves and leaves edit mode on the card, and so does focus
 * leaving the card.
 */
import { chordHint } from '@/lib/utils/keyboard';
import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ideaBodyLimit } from './ideaBoardDocument';
import { blurLeavesCard, focusCard, useIdeaNoteDraft } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import { dropTypedStart, typedStartFor } from './ideaTypedStart';

export function IdeaNotesEditor({
  note,
  board,
  setEditing,
  block,
  label,
  placeholder,
}: Pick<IdeaNodeBodyProps, 'note' | 'board' | 'setEditing'> & {
  /** The kind's CSS block (`idea-app`): `__notes-input` and `__hint` style the parts. */
  block: string;
  /** Accessible name, also the hint's lead ("Team notes · {chordHint('⌘⏎')} to finish"). */
  label: string;
  placeholder: string;
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const { draft, change } = useIdeaNoteDraft(
    note.body,
    (body) => board.updateNote(note.id, { body }),
    fieldRef,
  );
  const runtime = useAppRuntime();
  useEffect(() => {
    const field = fieldRef.current;
    // A typed first key (type-to-edit) lands at the end of the notes; read once.
    const typed = typedStartFor(note.id, runtime);
    dropTypedStart(note.id, runtime);
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
    if (field && typed) change((field.value + typed).slice(0, ideaBodyLimit(note.kind)));
  }, [change, note.id, note.kind, runtime]);
  return (
    <div className={`${block} ${block}--editing`}>
      <textarea
        ref={fieldRef}
        className={`${block}__notes-input`}
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={ideaBodyLimit(note.kind)}
        onChange={(event) => change(event.target.value)}
        onBlur={(event) => {
          if (blurLeavesCard(event)) setEditing(false);
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' ||
            (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
          ) {
            event.preventDefault();
            setEditing(false);
            focusCard(event.currentTarget);
          }
        }}
      />
      <small className={`${block}__hint`}>
        {label} · {chordHint('⌘⏎')} to finish
      </small>
    </div>
  );
}
