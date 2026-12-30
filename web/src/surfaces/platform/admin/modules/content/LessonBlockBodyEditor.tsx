import { useEffect, useRef, useState } from 'react';
import { TiptapBlockNotesEditor } from '@/components/shared/TiptapBlockEditor';
import {
  blockEditorJsonToLessonBody,
  LESSON_BLOCK_EDITOR_TYPES,
  lessonBodyToBlockEditorJson,
  parseLessonBlocks,
} from './lesson-editor/lessonAdapter';

const BLOCK_EDITOR_LESSON_KINDS: ReadonlySet<string> = new Set([
  'heading',
  'prose',
  'callout',
  'code',
  'list',
  'keyPoints',
  'divider',
  'image',
]);

/** Valid lesson block kinds preserved verbatim when using the block-JSON editor. */
export function legacyOnlyLessonBlockKinds(lessonBody: string): string[] {
  const trimmed = lessonBody.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const kinds = new Set<string>();
    for (const block of parseLessonBlocks(parsed)) {
      if (!BLOCK_EDITOR_LESSON_KINDS.has(block.kind)) kinds.add(block.kind);
    }
    return [...kinds];
  } catch {
    return [];
  }
}

/**
 * The lesson body in Tiptap block mode. Keeps its own serialized JSON while
 * typing and rebuilds only when `value` changes externally.
 */
export function LessonBlockBodyEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (lessonBody: string) => void;
}) {
  const [blocksJson, setBlocksJson] = useState(() => lessonBodyToBlockEditorJson(value));
  const emittedRef = useRef(value);

  useEffect(() => {
    if (value === emittedRef.current) return;
    emittedRef.current = value;
    setBlocksJson(lessonBodyToBlockEditorJson(value));
  }, [value]);

  return (
    <TiptapBlockNotesEditor
      value={blocksJson}
      allowedTypes={LESSON_BLOCK_EDITOR_TYPES}
      flushOnBlur
      ariaLabel="Block editor"
      onChange={(nextJson) => {
        const lessonBody = blockEditorJsonToLessonBody(nextJson);
        emittedRef.current = lessonBody;
        setBlocksJson(nextJson);
        onChange(lessonBody);
      }}
    />
  );
}
