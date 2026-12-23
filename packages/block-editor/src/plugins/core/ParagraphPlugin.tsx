// @ts-nocheck
import React from 'react';
import { TypeIcon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';
import { EditableContent } from '../../EditableContent';
import type { BlockComponentProps } from '../../types';

const ParagraphRenderer = ({ block, onFocus, onKeyDown, onInput }: BlockComponentProps) => {
  return (
    <EditableContent
      id={`editor-block-${block.id}`}
      className="w-full outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400/75 dark:empty:before:text-slate-500 cursor-text text-[14.5px] leading-[1.6] text-slate-700 dark:text-slate-300"
      content={block.content || ''}
      placeholder="Type '/' for commands or start writing..."
      onKeyDown={onKeyDown}
      onInput={onInput}
      onFocus={onFocus}
    />
  );
};

export const ParagraphPlugin: BlockPlugin = {
  type: BLOCK_TYPES.PARAGRAPH,
  label: 'Text',
  desc: 'Just start writing with plain text.',
  icon: TypeIcon,
  category: 'Basic',
  Renderer: ParagraphRenderer,
  createInitialData: () => ({}),
};
