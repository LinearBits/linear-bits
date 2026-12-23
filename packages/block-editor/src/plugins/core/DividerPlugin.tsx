// @ts-nocheck
import React from 'react';
import { MinusIcon } from 'lucide-react';
import type { BlockPlugin } from '../../blockRegistry';
import { BLOCK_TYPES } from '../../constants';

const DividerRenderer = () => {
  return (
    <div className="py-5" contentEditable={false}>
      <hr className="border-t-2 border-slate-200 dark:border-slate-700/50" />
    </div>
  );
};

export const DividerPlugin: BlockPlugin = {
  type: BLOCK_TYPES.DIVIDER,
  label: 'Divider',
  desc: 'Visually divide blocks.',
  icon: MinusIcon,
  category: 'Basic',
  Renderer: DividerRenderer,
};
