// @ts-nocheck
import React from 'react';
import { CheckSquareIcon, CheckIcon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';
import { EditableContent } from '../../EditableContent';
import type { BlockComponentProps } from '../../types';

const CheckboxRenderer = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const isChecked = Boolean(block.props?.checked ?? block.checked);
  return (
    <div className="flex items-start gap-2 group/check py-0.5" contentEditable={false}>
      <button
        tabIndex={0}
        type="button"
        role="checkbox"
        aria-checked={isChecked}
        aria-label={isChecked ? 'Mark as not done' : 'Mark as done'}
        onMouseDown={(e) => e.preventDefault()}
        className={`mt-1 w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${
          isChecked
            ? 'bg-gradient-to-br from-blue-500 to-blue-600 border-blue-500 text-white'
            : 'border-slate-300 dark:border-slate-600 hover:border-blue-400 dark:hover:border-blue-500 bg-white dark:bg-slate-800'
        }`}
        onClick={() => {
          const checked = !Boolean(block.props?.checked ?? block.checked);
          onUpdate({ checked, props: { ...block.props, checked } });
        }}
      >
        {isChecked && <CheckIcon className="w-2.5 h-2.5 font-bold" />}
      </button>
      <EditableContent
        id={`editor-block-${block.id}`}
        className={`flex-1 outline-none text-[14.5px] leading-[1.6] ${
          isChecked
            ? 'line-through text-slate-400 dark:text-slate-500'
            : 'text-slate-700 dark:text-slate-300'
        }`}
        content={block.content || ''}
        placeholder="To-do..."
        onKeyDown={onKeyDown}
        onInput={onInput}
        onFocus={onFocus}
      />
    </div>
  );
};

export const CheckboxPlugin: BlockPlugin = {
  type: BLOCK_TYPES.CHECK_LIST,
  label: 'To-do list',
  desc: 'Track tasks with a to-do list.',
  icon: CheckSquareIcon,
  category: 'Lists',
  Renderer: CheckboxRenderer,
};
