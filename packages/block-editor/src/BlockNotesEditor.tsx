import { forwardRef, useMemo, useRef } from 'react';
import BlockEditor, { type BlockEditorHandle } from './BlockEditor';
import { blocksFromJson } from './serialize';
import type { Block } from './types';

export type { BlockEditorHandle };

export interface BlockNotesEditorProps {
  value: string;
  /** Return `false` to refuse the change (see BlockEditor `onChange`). */
  onChange: (json: string, baseJson?: string) => boolean | void;
  readOnly?: boolean;
  isDark?: boolean;
  flushOnBlur?: boolean;
  /** Compact card layout (tighter padding, transparent surface, hidden status bar). */
  compact?: boolean;
  hideStatusBar?: boolean;
  autoFocus?: boolean;
  /** Also offer the slash-menu blocks registered for this scope. */
  scope?: string;
  /** The block types this host can save (see BlockEditor `allowedTypes`). */
  allowedTypes?: readonly string[];
}

export const BlockNotesEditor = forwardRef<BlockEditorHandle, BlockNotesEditorProps>(
  function BlockNotesEditor(
    {
      value,
      onChange,
      readOnly = false,
      isDark = false,
      flushOnBlur = false,
      compact = false,
      hideStatusBar = false,
      autoFocus = false,
      scope,
      allowedTypes,
    },
    ref,
  ) {
    const emittedRef = useRef<{ json: string; blocks: Block[] } | null>(null);
    const blocks = useMemo(() => {
      const emitted = emittedRef.current;
      if (emitted && emitted.json === value) return emitted.blocks;
      return blocksFromJson(value);
    }, [value]);
    return (
      <BlockEditor
        ref={ref}
        value={blocks}
        readOnly={readOnly}
        isDark={isDark}
        flushOnBlur={flushOnBlur}
        compact={compact}
        hideStatusBar={hideStatusBar}
        autoFocus={autoFocus}
        {...(scope ? { scope } : {})}
        {...(allowedTypes ? { allowedTypes } : {})}
        onChange={(nextBlocks, baseBlocks) => {
          const json = JSON.stringify(nextBlocks);
          const needsBase = onChange.length >= 2 || 'mock' in onChange;
          const result = needsBase ? onChange(json, JSON.stringify(baseBlocks)) : onChange(json);
          if (result === false) {
            emittedRef.current = null;
            return false;
          }
          emittedRef.current = { json, blocks: nextBlocks };
          return result;
        }}
      />
    );
  },
);
