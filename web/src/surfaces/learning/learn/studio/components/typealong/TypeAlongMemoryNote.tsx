import { memo } from 'react';
import type { MemoryRoomNote } from './memoryRoomNotes';
import { inferCodeRole } from './doodleCodeNotes';
import { CODE_ROLE_LABEL, CodeRoleGlyph } from '../../notebook/scribble/spec/CodeRoleGlyph';

/** A note's `why` with its `[[tone|words]]` and `**words**` markup drawn. */
export function NoteText({ text }: { text: string }) {
  const parts = text.split(/(\[\[[a-z]+\|[^\]]+\]\]|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        const tone = /^\[\[([a-z]+)\|([^\]]+)\]\]$/.exec(part);
        if (tone) {
          return (
            <mark key={i} className="tal-xp__mark" data-tone={tone[1]}>
              {tone[2]}
            </mark>
          );
        }
        const bold = /^\*\*([^*]+)\*\*$/.exec(part);
        return bold ? <strong key={i}>{bold[1]}</strong> : part;
      })}
    </>
  );
}

/**
 * A line note over the code: the line's role glyph, its words and its why.
 * Memoized: the surface rebuilds every note element on each keystroke, while
 * the note objects themselves are stable.
 */
export const TypeAlongMemoryNote = memo(function TypeAlongMemoryNote({
  note,
}: {
  note: MemoryRoomNote;
}) {
  const role = note.role ?? inferCodeRole(note.title);
  return (
    <div
      className="tal-memory-note"
      data-memory-cue={note.cue}
      data-code-role={role}
      data-tone={note.cue === 'doodle' ? note.tone : undefined}
      role="note"
    >
      <CodeRoleGlyph role={role} className="tal-memory-note__glyph" />
      <span className="tal-memory-note__copy">
        <small>{CODE_ROLE_LABEL[role]}</small>
        <strong>{note.title}</strong>
        {note.detail && (
          <span>
            <NoteText text={note.detail} />
          </span>
        )}
      </span>
    </div>
  );
});
