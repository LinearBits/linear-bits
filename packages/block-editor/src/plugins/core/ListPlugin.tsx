// @ts-nocheck
import React, { useMemo } from 'react';
import { ListIcon, ListOrderedIcon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';
import { EditableContent } from '../../EditableContent';
import type { BlockProps, Block as BlockType } from '../../types';

const numberedCountersCache = new WeakMap<BlockType[], number[]>();

function getNumberedListCounters(blocks: BlockType[]): number[] {
  const cached = numberedCountersCache.get(blocks);
  if (cached) return cached;
  const counters = new Array<number>(blocks.length).fill(0);
  let count = 0;
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].type === BLOCK_TYPES.NUMBERED_LIST) {
      count++;
      counters[i] = count;
    } else {
      count = 0;
    }
  }
  numberedCountersCache.set(blocks, counters);
  return counters;
}

const BulletListRenderer = ({ block, onFocus, onKeyDown, onInput }: BlockProps) => {
  return (
    <div className="relative ps-5" dir="auto">
      <span
        className="absolute start-1.5 top-[9px] w-1.5 h-1.5 bg-slate-500 dark:bg-slate-400 rounded-full shadow-sm"
        contentEditable={false}
      />
      <EditableContent
        id={`editor-block-${block.id}`}
        className="w-full outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400/75 dark:empty:before:text-slate-500 cursor-text text-[14.5px] leading-[1.6]"
        content={block.content || ''}
        placeholder="List item..."
        onKeyDown={onKeyDown}
        onInput={onInput}
        onFocus={onFocus}
      />
    </div>
  );
};

const NumberedListRenderer = ({
  block,
  onFocus,
  onKeyDown,
  onInput,
  blocks = [],
  blockIndex = 0,
}: BlockProps) => {
  const numberedListCounters = useMemo(() => getNumberedListCounters(blocks), [blocks]);
  const numberedIndex = numberedListCounters[blockIndex] || 0;

  return (
    <div className="relative ps-6" dir="auto">
      <span
        className="absolute start-0 top-0 text-[14.5px] leading-[1.6] font-semibold text-slate-500 dark:text-slate-400 w-5 text-right select-none"
        contentEditable={false}
      >
        {numberedIndex}.
      </span>
      <EditableContent
        id={`editor-block-${block.id}`}
        className="w-full outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400/75 dark:empty:before:text-slate-500 cursor-text text-[14.5px] leading-[1.6]"
        content={block.content || ''}
        placeholder="List item..."
        onKeyDown={onKeyDown}
        onInput={onInput}
        onFocus={onFocus}
      />
    </div>
  );
};

export const BulletListPlugin: BlockPlugin = {
  type: BLOCK_TYPES.BULLET_LIST,
  label: 'Bulleted list',
  desc: 'Create a simple bulleted list.',
  icon: ListIcon,
  category: 'Lists',
  Renderer: BulletListRenderer,
};

export const NumberedListPlugin: BlockPlugin = {
  type: BLOCK_TYPES.NUMBERED_LIST,
  label: 'Numbered list',
  desc: 'Create a list with numbering.',
  icon: ListOrderedIcon,
  category: 'Lists',
  Renderer: NumberedListRenderer,
};
