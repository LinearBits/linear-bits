import { useEffect, useRef, useState } from 'react';
import BlockEditor from '@linearbits/block-editor/BlockEditor';
import { blocksFromJson } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import {
  blockEditorJsonToLessonBody,
  LESSON_BLOCK_EDITOR_TYPES,
  lessonBodyToBlockEditorJson,
} from './lesson-editor/lessonAdapter';

function lessonEditorBlocks(lessonBody: string): Block[] {
  return blocksFromJson(lessonBodyToBlockEditorJson(lessonBody));
}

/**
 * The lesson body in the block editor. The editor keeps its own blocks: the
 * lesson format holds no empty paragraph, and rebuilding the blocks from the
 * saved body on every change (with fresh ids) dropped the block being written
 * and the caret. They are rebuilt only when the body changes from elsewhere.
 */
export function LessonBlockBodyEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (lessonBody: string) => void;
}) {
  const [blocks, setBlocks] = useState(() => lessonEditorBlocks(value));
  const emittedRef = useRef(value);

  useEffect(() => {
    if (value === emittedRef.current) return;
    emittedRef.current = value;
    setBlocks(lessonEditorBlocks(value));
  }, [value]);

  return (
    <BlockEditor
      value={blocks}
      allowedTypes={LESSON_BLOCK_EDITOR_TYPES}
      flushOnBlur
      onChange={(next) => {
        const lessonBody = blockEditorJsonToLessonBody(JSON.stringify(next));
        emittedRef.current = lessonBody;
        setBlocks(next);
        onChange(lessonBody);
      }}
    />
  );
}
