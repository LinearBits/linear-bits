import { useCallback, useMemo, useRef } from 'react';
import type { JSONContent } from '@tiptap/core';
import { TiptapBlockEditor } from './TiptapBlockEditor';
import { draftRawToTiptapDoc, tiptapDocToDraftRaw } from './tiptapDraftCompat';

export interface TiptapRichNotesEditorProps {
  /** Serialized Draft.js raw JSON (`DraftRaw`). */
  value: string;
  onChange: (rawJson: string) => void;
  readOnly?: boolean | undefined;
  variant?: 'full' | 'inline' | undefined;
  autoFocus?: boolean | undefined;
  placeholder?: string | undefined;
  onExit?: (() => void) | undefined;
  formatBarHost?: HTMLElement | null | undefined;
}

/**
 * Drop-in MIT replacement for `DraftNotesEditor` backed by `@tiptap/react`
 * with Notion-style slash commands and full DraftRaw JSON persistence parity.
 */
export function TiptapRichNotesEditor({
  value,
  onChange,
  readOnly = false,
  variant = 'full',
  autoFocus = false,
  placeholder,
  onExit,
  formatBarHost,
}: TiptapRichNotesEditorProps) {
  const lastEmittedRef = useRef<string>(value);
  const externalDoc = useMemo<JSONContent | undefined>(() => {
    if (value === lastEmittedRef.current) return undefined;
    lastEmittedRef.current = value;
    return draftRawToTiptapDoc(value);
  }, [value]);

  const handleChange = useCallback(
    (doc: JSONContent) => {
      const nextRaw = tiptapDocToDraftRaw(doc);
      if (nextRaw === lastEmittedRef.current) return;
      lastEmittedRef.current = nextRaw;
      onChange(nextRaw);
    },
    [onChange],
  );

  return (
    <TiptapBlockEditor
      initialContent={value}
      externalDoc={externalDoc}
      variant={variant}
      autoFocus={autoFocus}
      readOnly={readOnly}
      placeholder={placeholder}
      ariaLabel={variant === 'inline' ? 'Inline card note editor' : 'Rich notes editor'}
      formatBarHost={formatBarHost}
      onExit={onExit}
      onChange={handleChange}
    />
  );
}
