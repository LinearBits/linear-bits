import type { ReactNode } from 'react';
import { DraftRawView } from '@linearbits/draft-editor/DraftRawView';
import type { IdeaNote } from './ideaBoardDocument';
import { textAlignOf, textSizeOf } from './ideaTextHelpers';

/**
 * Carries the card's text size and alignment to the read view and the inline
 * editor alike. `display: contents`, so the body's own layout is untouched.
 */
export function TextFrame({ note, children }: { note: IdeaNote; children: ReactNode }) {
  const size = textSizeOf(note);
  const align = textAlignOf(note);
  return (
    <div
      className="idea-text-frame"
      data-size={size === 'md' ? undefined : size}
      data-align={align === 'center' ? 'center' : undefined}
    >
      {children}
    </div>
  );
}

/**
 * The read view: formatted Draft content when the card has it, else the plain
 * body. Far out, the plain mirror is enough (CSS shows the title only).
 */
export function TextPreview({
  note,
  placeholder,
  far = false,
  className = 'idea-text__body',
}: {
  note: IdeaNote;
  placeholder: string;
  far?: boolean;
  className?: string;
}) {
  const empty = <p className={`${className} idea-text__body--empty`}>{placeholder}</p>;
  if (note.rich && !far)
    return (
      <DraftRawView raw={note.rich} className={`${className} idea-text__rich`} empty={empty} />
    );
  return note.body.trim() ? <p className={className}>{note.body}</p> : empty;
}
