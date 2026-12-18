/**
 * BlockEditor - Rich Block-Based Editor Component
 *
 * A Notion-like block editor with support for various content types.
 *
 * @module components/editor/BlockEditor
 */

import React, {
  forwardRef,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useImperativeHandle,
  useId,
} from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';

import { BLOCK_TYPES } from './constants';
import { blockRegistry } from './blockRegistry';
import { generateBlockId, createBlock, blocksEqual, findBlockElement } from './utils';
import SlashMenu from './SlashMenu';
import CommentPopover from './CommentPopover';
import FloatingToolbar from './Toolbar';
import EditorStatusBar from './EditorStatusBar';
import Block from './Block';
import { INLINE_PURIFY, placeCaretAtTextOffset } from './EditableContent';
import { readFileAsDataUrl } from './local';
import type { Block as BlockType, BlockProps } from './types';
import './BlockEditor.css';
import './plugins/register';
import { useSlashMenu } from './hooks/useSlashMenu';
import { useBlockDragDrop } from './hooks/useBlockDragDrop';
import { useBlockEditorOverlays } from './hooks/useBlockEditorOverlays';
import { useBlockKeyDown } from './hooks/useBlockKeyDown';
import { revokeEmbedBlob } from './plugins/embedFrame';
import { usePendingEditorChange } from './internal/editorLifecycle';
import {
  HISTORY_COALESCE_MS,
  HISTORY_LIMIT,
  addsInlineUpload,
  editKey,
  editsText,
  insertPastedHtml,
  keepComments,
  pastedTextHtml,
  sameOutline,
} from './internal/blockEditorDom';

const DEFAULT_VALUE: BlockType[] = [];

type BlockHandlers = Required<
  Pick<
    BlockProps,
    | 'onFocus'
    | 'onKeyDown'
    | 'onInput'
    | 'onUpdate'
    | 'onRemove'
    | 'onDuplicate'
    | 'onAddComment'
    | 'onAdd'
    | 'onImageUpload'
  >
>;

interface BlockEditorProps {
  value?: BlockType[];
  /**
   * Saves the blocks. Return `false` when the host cannot keep them (a note's
   * size cap): the editor then drops the change and shows the saved blocks
   * again, so what is on screen is always what is saved.
   */
  onChange?: (blocks: BlockType[], baseBlocks: BlockType[]) => boolean | void;
  className?: string;
  isDark?: boolean;
  readOnly?: boolean;
  flushOnBlur?: boolean;
  compact?: boolean;
  hideStatusBar?: boolean;
  autoFocus?: boolean;
  /** Offers the slash-menu blocks registered for this scope (e.g. article blocks) as well. */
  scope?: string;
  /**
   * The block types this host can save. The slash menu and "Turn into" offer
   * only these; blocks already in the value still render.
   */
  allowedTypes?: readonly string[];
}

export interface BlockEditorHandle {
  /** Saves an edit still inside the typing debounce now, before the host saves or edits. */
  flush: () => void;
}

// --- Main Editor Component ---
export default forwardRef<BlockEditorHandle, BlockEditorProps>(function BlockEditor(
  {
    value = DEFAULT_VALUE,
    onChange,
    className = '',
    isDark = false,
    readOnly = false,
    flushOnBlur = false,
    compact = false,
    hideStatusBar = false,
    autoFocus = false,
    scope,
    allowedTypes,
  },
  ref,
) {
  const lastValueRef = useRef<BlockType[]>(value);
  const pendingBaseRef = useRef<BlockType[] | null>(null);
  // `before` is the blocks state when the sync was scheduled; the first render
  // past it applied the sync, even if an edit landed in the same commit.
  const externalSyncRef = useRef<{ synced: BlockType[]; before: BlockType[] } | null>(null);

  const getInitialBlocks = useCallback(() => {
    if (value && value.length > 0) {
      return value.map((block) => ({
        ...block,
        id: block.id || generateBlockId(),
      }));
    }
    return [createBlock()];
  }, [value]);

  const [blocks, setBlocks] = useState<BlockType[]>(getInitialBlocks);
  // Undo history: the blocks before each step, newest last. Typing undoes here
  // too, so ⌘Z after deleting, merging, converting or moving a block brings it
  // back even when text was typed since.
  const historyRef = useRef<{ undo: BlockType[][]; redo: BlockType[][] }>({ undo: [], redo: [] });
  const recordedRef = useRef(blocks);
  const lastEditRef = useRef<{ key: string; at: number } | null>(null);
  // The next commit replaces the blocks without an edit (a host value, an undo
  // step, a refused change): it is not itself an undo step.
  const historyResetRef = useRef(false);
  const clearHistory = useCallback(() => {
    historyRef.current = { undo: [], redo: [] };
    historyResetRef.current = true;
  }, []);
  const {
    mountedRef,
    onChangeRef,
    flush: flushPendingChange,
    schedule,
    cancel,
    stopTimer,
    deferIncoming,
    resyncTick,
  } = usePendingEditorChange(150, readOnly, onChange, (pending: BlockType[], save, mounted) => {
    const base = pendingBaseRef.current ?? lastValueRef.current;
    lastValueRef.current = pending;
    pendingBaseRef.current = null;
    if (save?.(pending, base) === false) {
      lastValueRef.current = base;
      if (mounted) {
        clearHistory();
        setBlocks(base);
      }
    }
  });
  useImperativeHandle(ref, () => ({ flush: flushPendingChange }), [flushPendingChange]);
  // The blocks on screen, for the upload path that must save before it renders.
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const slashListId = useId();

  const focusRafRef = useRef<number | null>(null);
  const scheduleFocusFrame = useCallback((fn: () => void) => {
    if (focusRafRef.current !== null) cancelAnimationFrame(focusRafRef.current);
    focusRafRef.current = requestAnimationFrame(() => {
      focusRafRef.current = null;
      if (!mountedRef.current) return;
      fn();
    });
  }, []);

  useEffect(
    () => () => {
      if (focusRafRef.current !== null) {
        cancelAnimationFrame(focusRafRef.current);
        focusRafRef.current = null;
      }
    },
    [],
  );

  /** `at`: true for the end of the block, a number for that many characters of text in. */
  const focusBlock = useCallback(
    (id: string | null, at: boolean | number = false) => {
      if (!id) return;
      scheduleFocusFrame(() => {
        const el = findBlockElement(editorRef.current, id);
        if (el) {
          el.focus({ preventScroll: true });
          if (typeof at === 'number') {
            placeCaretAtTextOffset(el, at);
          } else if (at) {
            const range = document.createRange();
            const sel = window.getSelection();
            range.selectNodeContents(el);
            range.collapse(false);
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          }
        }
      });
    },
    [scheduleFocusFrame],
  );

  useEffect(() => {
    if (!autoFocus || readOnly) return;
    const firstId = blocksRef.current[0]?.id;
    if (firstId) focusBlock(firstId, true);
  }, [autoFocus, readOnly, focusBlock]);

  const updateBlock = useCallback((id: string, updates: Partial<BlockType>) => {
    // An upload read that finishes after the note closed would save a stale copy over later edits.
    if (readOnlyRef.current || !mountedRef.current) return;
    const save = onChangeRef.current;
    const current = blocksRef.current;
    if (
      save &&
      addsInlineUpload(
        current.find((b) => b.id === id),
        updates.props,
      )
    ) {
      const next = current.map((b) => (b.id === id ? { ...b, ...keepComments(b, updates) } : b));
      // Refused (too big for the note): never inserted, and edits keep saving.
      if (save(next, pendingBaseRef.current ?? lastValueRef.current) === false) return;
      cancel();
      lastValueRef.current = next;
      pendingBaseRef.current = null;
      blocksRef.current = next;
      setBlocks(next);
      return;
    }
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...keepComments(b, updates) } : b)));
  }, []);

  const duplicateBlock = useCallback((id: string) => {
    if (readOnlyRef.current) return;
    setBlocks((prev) => {
      const index = prev.findIndex((b) => b.id === id);
      if (index === -1) return prev;
      const blockToDuplicate = prev[index];
      if (!blockToDuplicate) return prev;
      const clonedProps = blockToDuplicate.props
        ? typeof structuredClone === 'function'
          ? structuredClone(blockToDuplicate.props)
          : (JSON.parse(JSON.stringify(blockToDuplicate.props)) as Record<string, unknown>)
        : undefined;
      const duplicateProps = blockRegistry.get(blockToDuplicate.type)?.duplicateProps;
      const newBlock: BlockType = {
        ...blockToDuplicate,
        id: generateBlockId(),
        ...(clonedProps
          ? { props: duplicateProps ? duplicateProps(clonedProps) : clonedProps }
          : {}),
      };
      const newBlocks = [...prev];
      newBlocks.splice(index + 1, 0, newBlock);
      return newBlocks;
    });
  }, []);

  const addBlock = useCallback(
    (
      afterId: string,
      type = BLOCK_TYPES.PARAGRAPH,
      content = '',
      props: Record<string, unknown> = {},
    ) => {
      if (readOnlyRef.current) return null;
      const newBlock = createBlock(type, content, props);
      setBlocks((prev) => {
        const index = prev.findIndex((b) => b.id === afterId);
        const newBlocks = [...prev];
        newBlocks.splice(index + 1, 0, newBlock);
        return newBlocks;
      });
      return newBlock.id;
    },
    [],
  );

  const removeBlock = useCallback(
    (id: string, caretAt?: number) => {
      if (readOnlyRef.current) return;
      // Side effects stay out of the updater: React may run it twice or throw a render away.
      const current = blocksRef.current;
      const index = current.findIndex((b) => b.id === id);
      setBlocks((prev) => {
        if (prev.length <= 1) {
          return prev.map((b) =>
            b.id === id ? { ...b, type: BLOCK_TYPES.PARAGRAPH, content: '', props: {} } : b,
          );
        }
        return prev.filter((b) => b.id !== id);
      });
      if (index === -1) return;
      revokeEmbedBlob(current[index]?.props?.url);
      if (current.length > 1) {
        const previous = index > 0 ? current[index - 1] : current[1];
        if (previous) focusBlock(previous.id, index > 0 ? (caretAt ?? true) : false);
      }
    },
    [focusBlock],
  );

  // Hook calls
  const { slashMenu, setSlashMenu, slashMenuPosition, applySlashCommand } = useSlashMenu(
    updateBlock,
    setBlocks,
    focusBlock,
    editorRef,
    scope,
    allowedTypes,
  );

  const { handleDragEnd } = useBlockDragDrop(setBlocks);

  const {
    showToolbar,
    setShowToolbar,
    toolbarPosition,
    commentBlockId,
    setCommentBlockId,
    commentPosition,
  } = useBlockEditorOverlays(editorRef, blocks);

  // Sync from parent value to internal blocks
  useEffect(() => {
    // If the editor is used in uncontrolled mode, do not sync from parent
    if (value === DEFAULT_VALUE) {
      return;
    }

    if (value !== lastValueRef.current && !blocksEqual(value, lastValueRef.current)) {
      if (value.length === 0) {
        cancel();
        pendingBaseRef.current = null;
      } else if (deferIncoming()) {
        return;
      }
      lastValueRef.current = value;
      const newBlocks = value.length
        ? value.map((block) => ({
            ...block,
            id: block.id || generateBlockId(),
          }))
        : [createBlock()];
      externalSyncRef.current = { synced: newBlocks, before: blocksRef.current };
      // Undoing past a host value would write the old blocks back over it.
      clearHistory();
      setBlocks(newBlocks);
    }
  }, [value, resyncTick, clearHistory, cancel, deferIncoming]);

  useLayoutEffect(() => {
    const prev = recordedRef.current;
    recordedRef.current = blocks;
    if (prev === blocks) return;
    if (historyResetRef.current) {
      historyResetRef.current = false;
      lastEditRef.current = null;
      return;
    }
    const key = editKey(prev, blocks);
    if (key === undefined) return;
    const now = Date.now();
    const last = lastEditRef.current;
    lastEditRef.current = key === null ? null : { key, at: now };
    if (key !== null && last?.key === key && now - last.at < HISTORY_COALESCE_MS) return;
    const history = historyRef.current;
    history.undo.push(prev);
    if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
    history.redo.length = 0;
  }, [blocks]);

  const stepHistory = useCallback(
    (redo: boolean) => {
      if (readOnlyRef.current) return;
      const history = historyRef.current;
      const snapshot = (redo ? history.redo : history.undo).pop();
      if (!snapshot) return;
      const current = blocksRef.current;
      (redo ? history.undo : history.redo).push(current);
      historyResetRef.current = true;
      setBlocks(snapshot);
      const changed =
        snapshot.find((block, i) => current[i] !== block) ?? snapshot[snapshot.length - 1];
      if (changed) focusBlock(changed.id, true);
    },
    [focusBlock],
  );

  // The browser's own undo (Edit menu, context menu) knows only the text it
  // typed: route it to the editor's history. Fields in a block keep their own.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const onBeforeInput = (event: InputEvent) => {
      if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
      if (!(event.target instanceof HTMLElement) || !event.target.isContentEditable) return;
      event.preventDefault();
      stepHistory(event.inputType === 'historyRedo');
    };
    el.addEventListener('beforeinput', onBeforeInput);
    return () => el.removeEventListener('beforeinput', onBeforeInput);
  }, [stepHistory]);

  // Report changes to parent with debouncing
  useEffect(() => {
    if (readOnly) {
      // Turning read-only (a host save in flight) saves the last keystrokes.
      flushPendingChange();
      return;
    }
    const sync = externalSyncRef.current;
    if (sync) {
      if (blocks === sync.before) return;
      externalSyncRef.current = null;
      if (blocks === sync.synced || blocksEqual(blocks, sync.synced)) return;
    }
    if (
      onChangeRef.current &&
      blocks !== lastValueRef.current &&
      !blocksEqual(blocks, lastValueRef.current)
    ) {
      pendingBaseRef.current ??= lastValueRef.current;
      schedule(blocks);
    } else {
      pendingBaseRef.current = null;
      cancel();
    }
    return stopTimer;
  }, [blocks, readOnly, flushPendingChange, cancel, schedule, stopTimer, onChangeRef]);

  // Event Handlers
  const handleKeyDown = useBlockKeyDown({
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
  });

  const handleInput = useCallback(
    (e: React.FormEvent<HTMLElement>, block: BlockType) => {
      if (readOnly) return;
      const html = DOMPurify.sanitize(e.currentTarget.innerHTML, INLINE_PURIFY);
      // All text deleted leaves the browser's `<br>`: saved as empty, the placeholder shows again.
      const content = /^<br\s*\/?>$/i.test(html) ? '' : html;
      updateBlock(block.id, { content });
    },
    [updateBlock, readOnly],
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, blockId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be uploaded again if needed
    e.target.value = '';

    try {
      const file_url = await readFileAsDataUrl(file);
      if (!mountedRef.current || readOnlyRef.current) return;
      const existingProps = blocksRef.current.find((b) => b.id === blockId)?.props;
      updateBlock(blockId, { props: { ...existingProps, url: file_url } });
    } catch (error) {
      console.error('Image upload failed', error);
    }
  };

  // Each block's handlers keep their identity across renders and reach the
  // latest editor state through this ref, so a keystroke re-renders only the
  // block it changed instead of every block in the note.
  const blockActionsRef = useRef({ handleKeyDown, handleInput, handleImageUpload });
  blockActionsRef.current = { handleKeyDown, handleInput, handleImageUpload };
  const blockHandlersRef = useRef(new Map<string, BlockHandlers>());
  const handlersFor = (id: string): BlockHandlers => {
    const cached = blockHandlersRef.current.get(id);
    if (cached) return cached;
    const current = () => blocksRef.current.find((b) => b.id === id);
    const handlers: BlockHandlers = {
      onFocus: () => setActiveBlockId(id),
      onKeyDown: (e) => {
        const block = current();
        if (block) blockActionsRef.current.handleKeyDown(e, block);
      },
      onInput: (e) => {
        const block = current();
        if (block) blockActionsRef.current.handleInput(e, block);
      },
      onUpdate: (updates) => {
        const block = current();
        updateBlock(id, updates);
        if (block && updates.type && updates.type !== block.type) focusBlock(id);
      },
      onRemove: () => removeBlock(id),
      onDuplicate: () => duplicateBlock(id),
      onAddComment: () => setCommentBlockId(id),
      onAdd: (type) => focusBlock(addBlock(id, type)),
      onImageUpload: (e) => {
        void blockActionsRef.current.handleImageUpload(e, id);
      },
    };
    blockHandlersRef.current.set(id, handlers);
    return handlers;
  };
  useEffect(() => {
    const cache = blockHandlersRef.current;
    if (cache.size <= blocks.length) return;
    const ids = new Set(blocks.map((b) => b.id));
    for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
  }, [blocks]);
  // List numbering (and an article's stop numbers) read only the order and
  // types of the blocks: they get an array that changes with those alone.
  const outlineRef = useRef(blocks);
  if (outlineRef.current !== blocks && !sameOutline(outlineRef.current, blocks)) {
    outlineRef.current = blocks;
  }

  const portalHost =
    typeof document !== 'undefined' ? (document.fullscreenElement ?? document.body) : null;
  const overlays = (
    <div className={isDark ? 'dark' : ''}>
      {showToolbar && !readOnly && toolbarPosition && (
        <FloatingToolbar position={toolbarPosition} onClose={() => setShowToolbar(false)} />
      )}

      {slashMenu.open && (
        <div className="block-editor-slash-menu">
          <SlashMenu
            id={slashListId}
            owner={() => findBlockElement(editorRef.current, slashMenu.blockId)}
            isOpen={slashMenu.open}
            filter={slashMenu.filter}
            selectedIndex={slashMenu.index}
            position={slashMenuPosition}
            onSelect={applySlashCommand}
            onIndexChange={(i) => setSlashMenu((prev) => ({ ...prev, index: i }))}
            scope={scope}
            allowedTypes={allowedTypes}
          />
        </div>
      )}

      {commentBlockId &&
        commentPosition &&
        (() => {
          const block = blocks.find((b) => b.id === commentBlockId);
          if (!block) return null;
          return (
            <CommentPopover
              block={block}
              position={commentPosition}
              readOnly={readOnly}
              onUpdate={(updates) => updateBlock(block.id, updates)}
              onClose={(returnFocus) => {
                setCommentBlockId(null);
                if (returnFocus) focusBlock(block.id, true);
              }}
            />
          );
        })()}
    </div>
  );

  return (
    <div className={`h-full ${isDark ? 'dark' : ''}`}>
      <div className="flex flex-col h-full block-editor-root">
        <div
          ref={editorRef}
          // Each block is its own textbox, beside buttons and fields: the editor only groups them.
          role="group"
          aria-label="Block editor"
          dir="auto"
          tabIndex={readOnly ? -1 : 0}
          className={`relative flex-1 overflow-y-auto outline-none transition-shadow ${
            compact
              ? 'pl-8 pr-3 py-2'
              : 'pl-10 pr-4 py-3 focus:ring-2 focus:ring-blue-500/20 focus:ring-inset rounded-lg'
          } ${className}`}
          onBlurCapture={(event) => {
            const next = event.relatedTarget as Element | null;
            if (
              !flushOnBlur ||
              readOnly ||
              event.currentTarget.contains(next) ||
              next?.closest?.(
                '[data-slash-menu], [data-block-floating-toolbar], [data-block-comment-popover], .block-editor-context-menu',
              )
            )
              return;
            flushPendingChange();
          }}
          onKeyDownCapture={(event) => {
            if (!readOnly) {
              const key = event.key.toLowerCase();
              const undo = (event.metaKey || event.ctrlKey) && !event.altKey && key === 'z';
              const redo =
                (undo && event.shiftKey) ||
                (event.ctrlKey && !event.metaKey && !event.altKey && key === 'y');
              const target = event.target;
              const inField =
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target instanceof HTMLSelectElement;
              if ((undo || redo) && !inField && !event.nativeEvent.isComposing) {
                event.preventDefault();
                stepHistory(redo);
              }
              return;
            }
            const navKeys = new Set([
              'Tab',
              'Escape',
              'ArrowUp',
              'ArrowDown',
              'ArrowLeft',
              'ArrowRight',
              'Home',
              'End',
              'PageUp',
              'PageDown',
            ]);
            if (navKeys.has(event.key)) return;
            if ((event.metaKey || event.ctrlKey) && (event.key === 'c' || event.key === 'a')) {
              return;
            }
            // Only typing is stopped: Enter and Space still press a block's
            // buttons, links and toggles.
            if (!editsText(event.target)) return;
            event.preventDefault();
          }}
          onBeforeInputCapture={(event) => {
            if (readOnly) event.preventDefault();
          }}
          onPasteCapture={(event) => {
            if (readOnly) event.preventDefault();
          }}
          onPaste={(event) => {
            if (readOnly || event.defaultPrevented) return;
            const target =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>('[id^="editor-block-"][contenteditable="true"]')
                : null;
            const block = target && blocks.find((b) => target.id === `editor-block-${b.id}`);
            if (!target || !block) return;
            const text = event.clipboardData.getData('text/plain');
            const html = event.clipboardData.getData('text/html');
            if (text && (block.type === BLOCK_TYPES.CODE || /[\r\n]/.test(text))) {
              event.preventDefault();
              insertPastedHtml(target, pastedTextHtml(text));
              return;
            }
            // A one-line rich paste keeps its bold and links, cleaned first: the
            // browser's own paste left styled spans, <font> or <img> the block
            // can't keep, and taking them out again threw the caret to the start.
            if (!html || block.type === BLOCK_TYPES.CODE) return;
            event.preventDefault();
            insertPastedHtml(
              target,
              DOMPurify.sanitize(html, INLINE_PURIFY) || pastedTextHtml(text),
            );
          }}
          onClick={(e) => {
            if (readOnly) return;
            if (e.target === editorRef.current) {
              if (blocks.length === 0) {
                const newBlock = createBlock();
                setBlocks([newBlock]);
                scheduleFocusFrame(() => focusBlock(newBlock.id));
              } else {
                const last = blocks[blocks.length - 1];
                if (last) focusBlock(last.id, true);
              }
            }
          }}
        >
          <DragDropContext
            onDragEnd={(result) => {
              if (!readOnly) handleDragEnd(result);
            }}
          >
            <Droppable droppableId="blocks">
              {(provided) => (
                <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-0.5">
                  {blocks.map((block, index) => (
                    <Draggable
                      key={block.id}
                      draggableId={block.id}
                      index={index}
                      isDragDisabled={readOnly}
                      // The handle is the grip button inside it.
                      disableInteractiveElementBlocking
                    >
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          style={provided.draggableProps.style as React.CSSProperties}
                          className={`transition-all duration-150 ${snapshot.isDragging ? 'opacity-60 bg-blue-50/80 dark:bg-blue-900/20 rounded-lg ring-2 ring-blue-400/50 shadow-xl z-50 scale-[1.01]' : ''}`}
                        >
                          <Block
                            block={block}
                            blocks={outlineRef.current}
                            blockIndex={index}
                            allowedTypes={allowedTypes}
                            scope={scope}
                            readOnly={readOnly}
                            isDark={isDark}
                            isActive={activeBlockId === block.id}
                            {...(!readOnly && provided.dragHandleProps
                              ? { dragHandleProps: provided.dragHandleProps }
                              : {})}
                            {...handlersFor(block.id)}
                          />
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>

          {portalHost ? createPortal(overlays, portalHost) : overlays}
        </div>
        {!hideStatusBar && !compact ? <EditorStatusBar blocks={blocks} isDark={isDark} /> : null}
      </div>
    </div>
  );
});
