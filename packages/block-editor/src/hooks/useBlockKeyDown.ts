/**
 * Keyboard navigation, markdown auto-conversion, Enter splitting, and Backspace
 * merging for BlockEditor blocks.
 */

import { useCallback } from 'react';
import type React from 'react';
import DOMPurify from 'dompurify';
import { BLOCK_TYPES, TEXT_BLOCK_TYPES } from '../constants';
import { blockRegistry } from '../blockRegistry';
import { findBlockElement } from '../utils';
import { INLINE_PURIFY } from '../EditableContent';
import {
  caretOnEdgeLine,
  codeTextAroundCaret,
  cutAfterCaret,
  insertCodeLineBreak,
  placeCaretInBlock,
  textBeforeCaret,
  withoutEmptyLastCodeLine,
} from '../internal/blockEditorDom';
import type { Block as BlockType } from '../types';

export interface UseBlockKeyDownOptions {
  blocks: BlockType[];
  addBlock: (
    afterId: string,
    type?: string,
    content?: string,
    props?: Record<string, unknown>,
  ) => string | null;
  removeBlock: (id: string, caretAt?: number) => void;
  updateBlock: (id: string, updates: Partial<BlockType>) => void;
  focusBlock: (id: string | null, at?: boolean | number) => void;
  setSlashMenu: (state: {
    open: boolean;
    filter: string;
    blockId: string | null;
    index: number;
  }) => void;
  scheduleFocusFrame: (fn: () => void) => void;
  editorRef: React.RefObject<HTMLDivElement | null>;
  readOnly: boolean;
  scope?: string | undefined;
  allowedTypes?: readonly string[] | undefined;
}

export function useBlockKeyDown({
  blocks,
  addBlock,
  removeBlock,
  updateBlock,
  focusBlock,
  setSlashMenu,
  scheduleFocusFrame,
  editorRef,
  readOnly,
  scope,
  allowedTypes,
}: UseBlockKeyDownOptions) {
  return useCallback(
    (e: React.KeyboardEvent<HTMLElement>, block: BlockType) => {
      if (readOnly) return;
      // Keys pressed while an IME composes (Enter commits a candidate, arrows
      // pick one, Space converts) belong to the composition, not the editor.
      // Safari reports the committing Enter after compositionend, as keyCode 229.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      // Code is typed literally: `/`, `- `, `# ` and arrow keys belong to the
      // code (`// comment`, `a / b`, moving between its lines), not the editor.
      const isCode = block.type === BLOCK_TYPES.CODE;
      // 1. Slash command menu trigger — only where a command can start (an
      // empty block, or after a space). Mid-word ("and/or", "10/28",
      // "https://") the slash is text: opening the menu there swallowed it and
      // fed the next keys to the filter, and Enter then converted the block.
      if (e.key === '/' && !isCode) {
        const before = textBeforeCaret(e.currentTarget) ?? e.currentTarget.textContent ?? '';
        if (before === '' || /\s$/.test(before)) {
          e.preventDefault();
          e.stopPropagation();
          setSlashMenu({ open: true, filter: '', blockId: block.id, index: 0 });
          return;
        }
      }

      // 2. Tab indentation for lists
      if (e.key === 'Tab') {
        const listTypes = [
          BLOCK_TYPES.BULLET_LIST,
          BLOCK_TYPES.NUMBERED_LIST,
          BLOCK_TYPES.CHECK_LIST,
        ];
        if (listTypes.includes(block.type)) {
          e.preventDefault();
          const currentIndent = typeof block.props?.indent === 'number' ? block.props.indent : 0;
          if (e.shiftKey) {
            // Outdent
            const newIndent = Math.max(0, currentIndent - 1);
            updateBlock(block.id, {
              props: { ...block.props, indent: newIndent },
            });
          } else {
            // Indent
            const newIndent = Math.min(4, currentIndent + 1); // Max 4 levels
            updateBlock(block.id, {
              props: { ...block.props, indent: newIndent },
            });
          }
          return;
        }
      }

      // 4. Space triggers Markdown auto-conversions — driven by plugin markdownShortcut fields.
      // Only a paragraph converts, on the text before the caret: a heading or
      // callout whose text is `#` stays what it is, and words after the caret stay.
      if (e.key === ' ' && block.type === BLOCK_TYPES.PARAGRAPH) {
        const text = textBeforeCaret(e.currentTarget) ?? e.currentTarget.textContent ?? '';
        const matchedPlugin = blockRegistry.getAll().find((plugin) => {
          if (plugin.scope && plugin.scope !== scope) return false;
          if (allowedTypes && !allowedTypes.includes(plugin.type)) return false;
          const shortcuts = Array.isArray(plugin.markdownShortcut)
            ? plugin.markdownShortcut
            : plugin.markdownShortcut
              ? [plugin.markdownShortcut]
              : [];
          return shortcuts.includes(text);
        });

        if (matchedPlugin) {
          e.preventDefault();
          const tail = cutAfterCaret(e.currentTarget);
          const rest = tail ? DOMPurify.sanitize(tail, INLINE_PURIFY) : '';
          e.currentTarget.innerHTML = '';
          const takesText =
            matchedPlugin.type === BLOCK_TYPES.CODE || TEXT_BLOCK_TYPES.has(matchedPlugin.type);
          updateBlock(block.id, {
            type: matchedPlugin.type,
            content: takesText ? rest : '',
            props: matchedPlugin.props ? structuredClone(matchedPlugin.props) : {},
          });
          // A divider has no text to type in: the caret, and any words after
          // it, go on in a paragraph below.
          focusBlock(takesText ? block.id : addBlock(block.id, BLOCK_TYPES.PARAGRAPH, rest, {}));
          return;
        }
      }

      // 5. Standard navigation and block changes
      if (isCode && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // Inside a block of several lines the arrow moves between its lines;
        // only from the first (or last) line does it go to the next block.
        const up = e.key === 'ArrowUp';
        const idx = blocks.findIndex((b) => b.id === block.id);
        const target = idx === -1 ? undefined : blocks[up ? idx - 1 : idx + 1];
        if (!target || !caretOnEdgeLine(e.currentTarget, up)) return;
        e.preventDefault();
        const selection = window.getSelection();
        const caret =
          selection && selection.rangeCount > 0
            ? selection.getRangeAt(0).getBoundingClientRect()
            : null;
        const x = caret && caret.height ? caret.left : null;
        scheduleFocusFrame(() => {
          const el = findBlockElement(editorRef.current, target.id);
          if (!el) return;
          el.focus({ preventScroll: true });
          placeCaretInBlock(el, up, x);
        });
      } else if (e.key === 'Enter') {
        if (isCode) {
          // Enter is a new line of code. Shift+Enter (or Mod+Enter), or Enter
          // on an empty last line, leaves the block for a new paragraph.
          const root = e.currentTarget;
          const around = codeTextAroundCaret(root);
          const onEmptyLastLine =
            !!around &&
            around.before.endsWith('\n') &&
            (around.after === '' || around.after === '\n');
          e.preventDefault();
          if (!e.shiftKey && !e.metaKey && !e.ctrlKey && !onEmptyLastLine) {
            insertCodeLineBreak(root, !!around && around.after === '');
            return;
          }
          if (around && onEmptyLastLine) {
            updateBlock(block.id, {
              content: DOMPurify.sanitize(
                withoutEmptyLastCodeLine(root.innerHTML, around.after),
                INLINE_PURIFY,
              ),
            });
          }
          focusBlock(addBlock(block.id, BLOCK_TYPES.PARAGRAPH, '', {}));
          return;
        }
        if (!e.shiftKey) {
          e.preventDefault();
          const listTypes = [
            BLOCK_TYPES.NUMBERED_LIST,
            BLOCK_TYPES.BULLET_LIST,
            BLOCK_TYPES.CHECK_LIST,
            BLOCK_TYPES.QUOTE,
          ];
          // The browser leaves a `<br>` in an item whose text was deleted.
          if (listTypes.includes(block.type) && !e.currentTarget.textContent) {
            updateBlock(block.id, { type: BLOCK_TYPES.PARAGRAPH, props: {} });
            focusBlock(block.id);
            return;
          }
          // Continue list/quote format or inherit indent level if appropriate
          const continueType = listTypes.includes(block.type) ? block.type : BLOCK_TYPES.PARAGRAPH;
          const inheritedProps = listTypes.includes(block.type)
            ? { indent: typeof block.props?.indent === 'number' ? block.props.indent : 0 }
            : {};
          // Enter mid-text splits the block: the words after the caret move
          // down instead of staying above a new empty line.
          const sanitize = (html: string) => DOMPurify.sanitize(html, INLINE_PURIFY);
          const tail = cutAfterCaret(e.currentTarget);
          if (tail !== null) {
            updateBlock(block.id, { content: sanitize(e.currentTarget.innerHTML) });
          }
          const moved = tail ? sanitize(tail) : '';
          focusBlock(addBlock(block.id, continueType, moved, inheritedProps));
        }
      } else if (e.key === 'Backspace') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
          const range = sel.getRangeAt(0);
          const preCaretRange = range.cloneRange();
          preCaretRange.selectNodeContents(e.currentTarget);
          preCaretRange.setEnd(range.startContainer, range.startOffset);
          if (preCaretRange.toString().length === 0) {
            e.preventDefault();
            // If block has an indent, reduce the indent first before deleting
            const currentIndent = typeof block.props?.indent === 'number' ? block.props.indent : 0;
            if (currentIndent > 0) {
              updateBlock(block.id, {
                props: { ...block.props, indent: currentIndent - 1 },
              });
              return;
            }

            if (block.type !== BLOCK_TYPES.PARAGRAPH) {
              updateBlock(block.id, { type: BLOCK_TYPES.PARAGRAPH, props: {} });
              focusBlock(block.id);
            } else if (blocks.length > 1) {
              const idx = blocks.findIndex((b) => b.id === block.id);
              const prevBlock = idx > 0 ? blocks[idx - 1] : undefined;
              // Merge only into a block that shows text. With nothing to merge
              // into (the first block, or a divider/table/diagram above), only
              // an empty paragraph goes: this used to delete a whole first
              // paragraph, or hide its text in a block that never draws it.
              if (prevBlock && TEXT_BLOCK_TYPES.has(prevBlock.type)) {
                const parser = new DOMParser();
                const merged = parser.parseFromString(
                  (prevBlock.content || '') + (block.content || ''),
                  'text/html',
                );
                // The caret goes to the join, and the merged block's comments come along.
                const join =
                  parser.parseFromString(prevBlock.content || '', 'text/html').body.textContent
                    ?.length ?? 0;
                const moved = Array.isArray(block.props?.comments) ? block.props.comments : [];
                const kept = Array.isArray(prevBlock.props?.comments)
                  ? prevBlock.props.comments
                  : [];
                updateBlock(prevBlock.id, {
                  content: DOMPurify.sanitize(merged.body.innerHTML, INLINE_PURIFY),
                  ...(moved.length
                    ? { props: { ...prevBlock.props, comments: [...kept, ...moved] } }
                    : {}),
                });
                removeBlock(block.id, join);
              } else if (!e.currentTarget.textContent) {
                removeBlock(block.id);
              }
            }
          }
        }
      }
    },
    [
      blocks,
      addBlock,
      removeBlock,
      updateBlock,
      focusBlock,
      setSlashMenu,
      scheduleFocusFrame,
      editorRef,
      readOnly,
      scope,
      allowedTypes,
    ],
  );
}
