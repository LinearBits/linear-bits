// @ts-nocheck
import React from 'react';
import { QuoteIcon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';
import { EditableContent } from '../../EditableContent';
import type { BlockComponentProps } from '../../types';

const QuoteRenderer = ({ block, onFocus, onKeyDown, onInput }: BlockComponentProps) => {
  // The bar and tint sit on a wrapper: the editor strips borders and backgrounds
  // from every editable block.
  return (
    <div
      className="border-s-[3px] border-blue-500 ps-3.5 py-1.5 my-1.5 bg-slate-50/70 dark:bg-slate-800/30 rounded-e-md"
      dir="auto"
    >
      <EditableContent
        id={`editor-block-${block.id}`}
        className="w-full outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400/75 dark:empty:before:text-slate-500 cursor-text italic text-[15px] leading-[1.6] text-slate-600 dark:text-slate-400"
        content={block.content || ''}
        placeholder="Quote"
        onKeyDown={onKeyDown}
        onInput={onInput}
        onFocus={onFocus}
      />
    </div>
  );
};

export const QuotePlugin: BlockPlugin = {
  type: BLOCK_TYPES.QUOTE,
  label: 'Quote',
  desc: 'Capture a quote.',
  icon: QuoteIcon,
  category: 'Basic',
  Renderer: QuoteRenderer,
};
