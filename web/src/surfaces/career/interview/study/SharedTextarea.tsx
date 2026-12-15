import type { TextareaHTMLAttributes } from 'react';
import { useSharedTextDraft } from './useSharedTextDraft';

type Props = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange' | 'onFocus' | 'onBlur' | 'defaultValue'
> & {
  /** The shared document's current text. */
  value: string;
  /** Receives the draft once it is idle, on blur, and when the field unmounts. */
  onCommit: (next: string) => void;
};

/**
 * A textarea over shared CRDT text that keeps the local caret while
 * teammates type. Owning the draft here (not in the parent) means closing
 * the editor unmounts the field and flushes whatever was still pending.
 */
export function SharedTextarea({ value, onCommit, ...rest }: Props) {
  const draft = useSharedTextDraft(value, onCommit);
  return <textarea {...rest} {...draft} />;
}
