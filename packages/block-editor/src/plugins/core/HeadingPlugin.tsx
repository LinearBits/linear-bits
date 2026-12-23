// @ts-nocheck
import React from 'react';
import { Heading1Icon, Heading2Icon, Heading3Icon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';
import { EditableContent } from '../../EditableContent';
import type { BlockComponentProps } from '../../types';

const createHeadingRenderer = (level: 1 | 2 | 3) => {
  const styles = {
    1: 'text-2xl font-bold mt-2 mb-1 tracking-tight text-slate-900 dark:text-slate-100 leading-tight',
    2: 'text-xl font-bold mt-1.5 mb-0.5 tracking-tight text-slate-800 dark:text-slate-200 leading-tight',
    3: 'text-base font-bold mt-1 mb-0.5 text-slate-700 dark:text-slate-300 leading-snug',
  };

  return ({ block, onFocus, onKeyDown, onInput }: BlockComponentProps) => (
    <EditableContent
      id={`editor-block-${block.id}`}
      className={`w-full outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-300 dark:empty:before:text-slate-600 cursor-text ${styles[level]}`}
      content={block.content || ''}
      placeholder={`Heading ${level}`}
      onKeyDown={onKeyDown}
      onInput={onInput}
      onFocus={onFocus}
    />
  );
};

export const Heading1Plugin: BlockPlugin = {
  type: BLOCK_TYPES.HEADING_1,
  label: 'Heading 1',
  desc: 'Big section heading.',
  icon: Heading1Icon,
  category: 'Basic',
  Renderer: createHeadingRenderer(1),
};

export const Heading2Plugin: BlockPlugin = {
  type: BLOCK_TYPES.HEADING_2,
  label: 'Heading 2',
  desc: 'Medium section heading.',
  icon: Heading2Icon,
  category: 'Basic',
  Renderer: createHeadingRenderer(2),
};

export const Heading3Plugin: BlockPlugin = {
  type: BLOCK_TYPES.HEADING_3,
  label: 'Heading 3',
  desc: 'Small section heading.',
  icon: Heading3Icon,
  category: 'Basic',
  Renderer: createHeadingRenderer(3),
};
