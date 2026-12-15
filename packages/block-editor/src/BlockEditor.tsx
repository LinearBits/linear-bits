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
import { createAnimationFrameScheduler } from './internal/animationFrameScheduler';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';

import { BLOCK_TYPES, TEXT_BLOCK_TYPES } from './constants';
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
import { revokeEmbedBlob } from './plugins/embedFrame';
import { useOnPageHidden } from './internal/onPageHidden';

const DEFAULT_VALUE: BlockType[] = [];

/** Code text before and after a collapsed caret, `<br>` read as a newline. */
function codeTextAroundCaret(root: HTMLElement): { before: string; after: string } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.startContainer)) return null;
  const read = (range: Range) => {
    const box = document.createElement('div');
    box.appendChild(range.cloneContents());
    box.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    return box.textContent ?? '';
  };
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(caret.startContainer, caret.startOffset);
  const after = document.createRange();
  after.selectNodeContents(root);
  after.setStart(caret.endContainer, caret.endOffset);
  return { before: read(before), after: read(after) };
}

/**
 * A new line inside a code block. The browser's own line break keeps native
 * undo, and at the very end it adds the extra break a trailing newline needs to
 * show as a line. Where that command is missing, insert the text by hand.
 */
function insertCodeLineBreak(root: HTMLElement, atEnd: boolean): void {
  try {
    if (document.execCommand('insertLineBreak')) return;
  } catch {
    // fall through to the manual insert
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const text = document.createTextNode(atEnd ? '\n\n' : '\n');
  range.insertNode(text);
  range.setStart(text, 1);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  root.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Plain text as block markup, each line break kept as a `<br>`. The browser's
 * own paste brings the source's block markup along (a `<div>` per line from an
 * IDE, `<p>`/`<li>` from a page), and a block keeps only inline markup, so
 * every pasted line ran into one.
 */
function pastedTextHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

/** Paste markup the block can keep at the caret. */
function insertPastedHtml(root: HTMLElement, html: string): void {
  try {
    if (document.execCommand('insertHTML', false, html)) return;
  } catch {
    // fall through to the manual insert
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;
  range.deleteContents();
  const fragment = range.createContextualFragment(html);
  const last = fragment.lastChild;
  range.insertNode(fragment);
  if (last) {
    range.setStartAfter(last);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  root.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Cut what follows the caret (after deleting any selection) out of `root` and
 * return it as markup: '' at the very end, null when the caret is elsewhere.
 */
function cutAfterCaret(root: HTMLElement): string | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.startContainer) || !root.contains(caret.endContainer)) return null;
  caret.deleteContents();
  const after = document.createRange();
  after.selectNodeContents(root);
  after.setStart(caret.startContainer, caret.startOffset);
  const box = document.createElement('div');
  box.appendChild(after.extractContents());
  return box.textContent ? box.innerHTML : '';
}

/** The block's text before a collapsed caret, or null when the caret is not in it. */
function textBeforeCaret(root: HTMLElement): string | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.startContainer)) return null;
  const before = caret.cloneRange();
  before.selectNodeContents(root);
  before.setEnd(caret.startContainer, caret.startOffset);
  return before.toString();
}

/**
 * Props a host stores on a block to rebuild its own node on save: a page's hero
 * or FAQ (`pagePluginId`, `pageNodeId`, `preservedPageNode`, `preservedPageData`),
 * a lesson block the editor can't draw (`preservedLessonBlock`).
 */
const HOST_PROP = /^(?:pagePluginId|pageNodeId|preserved[A-Z])/;

/**
 * A type change seeds fresh props for the new type (Turn into, the slash menu,
 * markdown shortcuts, Backspace), and replacing `props` wholesale deleted the
 * block's comments with them. Comments, list indentation and a host's own
 * props belong to the block, not its type.
 */
function keepComments(block: BlockType, updates: Partial<BlockType>): Partial<BlockType> {
  if (updates.type === undefined || updates.type === block.type || !updates.props) return updates;
  const comments = block.props?.comments;
  const indent = block.props?.indent;
  const preserveComments =
    Array.isArray(comments) && comments.length > 0 && !('comments' in updates.props);
  const preserveIndent = typeof indent === 'number' && indent > 0 && !('indent' in updates.props);
  const hostProps = Object.entries(block.props ?? {}).filter(
    ([key, value]) => HOST_PROP.test(key) && value !== undefined && !(key in updates.props!),
  );
  if (!preserveComments && !preserveIndent && hostProps.length === 0) {
    return updates;
  }
  return {
    ...updates,
    props: {
      ...updates.props,
      ...Object.fromEntries(hostProps),
      ...(preserveComments ? { comments } : {}),
      ...(preserveIndent ? { indent } : {}),
    },
  };
}

/**
 * Whether ArrowUp (or ArrowDown) leaves the block: the caret is on its first
 * (or last) line. A `<br>` on that side is another line; a wrapped line is
 * found by comparing the caret's box with the block's.
 */
function caretOnEdgeLine(root: HTMLElement, up: boolean): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return true;
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.startContainer) || !root.contains(caret.endContainer)) return true;
  const side = document.createRange();
  side.selectNodeContents(root);
  if (up) side.setEnd(caret.startContainer, caret.startOffset);
  else side.setStart(caret.endContainer, caret.endOffset);
  const box = document.createElement('div');
  box.appendChild(side.cloneContents());
  // The browser keeps a `<br>` at the end of a block; it draws no line of its own.
  if (!up && box.lastChild?.nodeName === 'BR') box.lastChild.remove();
  if (box.querySelector('br')) return false;
  const rect = caret.getBoundingClientRect();
  if (!rect.height) return true;
  const outer = root.getBoundingClientRect();
  return up ? rect.top - outer.top < rect.height : outer.bottom - rect.bottom < rect.height;
}

/** Puts the caret in a block's line nearest `x`: its last line going up, first going down. */
function placeCaretInBlock(el: HTMLElement, up: boolean, x: number | null): void {
  const selection = window.getSelection();
  if (!selection) return;
  const box = el.getBoundingClientRect();
  const y = up ? box.bottom - 2 : box.top + 2;
  let range: Range | null = null;
  if (x !== null && box.height) {
    const doc = document as unknown as {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node; offset: number } | null;
    };
    if (typeof doc.caretRangeFromPoint === 'function') {
      range = doc.caretRangeFromPoint(x, y);
    } else if (typeof doc.caretPositionFromPoint === 'function') {
      const position = doc.caretPositionFromPoint(x, y);
      if (position) {
        range = document.createRange();
        range.setStart(position.offsetNode, position.offset);
      }
    }
    if (range && !el.contains(range.startContainer)) range = null;
  }
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(!up);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

/** The floating toolbar's height plus a gap above the selection. */
const TOOLBAR_OFFSET = 50;

/** Undo steps kept per editor. */
const HISTORY_LIMIT = 100;
/** Edits to one block closer together than this undo as one step. */
const HISTORY_COALESCE_MS = 1000;

/**
 * What changed from `prev` to `next`: undefined for nothing, a key for an edit
 * inside one block (its text, or its own data), null for a structural change
 * (blocks added, removed, moved, merged or turned into another type).
 */
function editKey(prev: BlockType[], next: BlockType[]): string | null | undefined {
  if (prev.length !== next.length) return null;
  let key: string | undefined;
  for (let i = 0; i < next.length; i += 1) {
    const before = prev[i]!;
    const after = next[i]!;
    if (before === after) continue;
    if (key !== undefined || before.id !== after.id || before.type !== after.type) return null;
    key = `${after.id}:${before.content === after.content ? 'data' : 'text'}`;
  }
  return key;
}

/** Same blocks in the same order, each the same type: what list numbering reads. */
function sameOutline(a: BlockType[], b: BlockType[]): boolean {
  return (
    a.length === b.length &&
    a.every((block, i) => block.id === b[i]!.id && block.type === b[i]!.type)
  );
}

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

/** Input types that take no typed text. */
const NON_TEXT_INPUTS: ReadonlySet<string> = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** A field where keys type text: an editable block, a textarea, a text input. */
function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Drop the empty last line a code block is left by: its break plus the browser's trailing one. */
function withoutEmptyLastCodeLine(html: string, after: string): string {
  let out = html;
  for (let i = after ? 2 : 1; i > 0; i -= 1) out = out.replace(/(?:\n|<br\s*\/?>)$/i, '');
  return out;
}

/**
 * An upload inlined into the note (a `data:` file, image or PDF; gallery
 * images). It is saved at once instead of after the typing debounce, so a host
 * that cannot keep it refuses it before it is ever shown.
 */
function addsInlineUpload(
  previous: BlockType | undefined,
  props: Record<string, unknown> | undefined,
): boolean {
  if (!previous || !props) return false;
  const url = props.url;
  if (typeof url === 'string' && url.startsWith('data:') && url !== previous.props?.url)
    return true;
  return Array.isArray(props.images) && props.images !== previous.props?.images;
}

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
  const onChangeRef = useRef(onChange);
  // Kept from the last editable render: the edit flushed as readOnly turns on was
  // made then, and a host that ignores changes while read-only would drop it.
  if (!readOnly) onChangeRef.current = onChange;
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingBlocksRef = useRef<BlockType[] | null>(null);
  const pendingBaseRef = useRef<BlockType[] | null>(null);
  // `before` is the blocks state when the sync was scheduled; the first render
  // past it applied the sync, even if an edit landed in the same commit.
  const externalSyncRef = useRef<{ synced: BlockType[]; before: BlockType[] } | null>(null);
  // A value from the host that arrived while an edit was pending: looked at
  // again once that edit is flushed or dropped, or it would never show.
  const skippedValueRef = useRef(false);
  const [resyncTick, setResyncTick] = useState(0);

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
  const mountedRef = useRef(true);
  const resyncSkippedValue = useCallback(() => {
    if (!skippedValueRef.current) return;
    skippedValueRef.current = false;
    if (mountedRef.current) setResyncTick((tick) => tick + 1);
  }, []);
  const flushPendingChange = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = null;
    const pending = pendingBlocksRef.current;
    if (!pending) return;
    const base = pendingBaseRef.current ?? lastValueRef.current;
    lastValueRef.current = pending;
    pendingBlocksRef.current = null;
    pendingBaseRef.current = null;
    if (onChangeRef.current?.(pending, base) === false) {
      lastValueRef.current = base;
      if (mountedRef.current) {
        clearHistory();
        setBlocks(base);
      }
    }
    resyncSkippedValue();
  }, [resyncSkippedValue, clearHistory]);
  useImperativeHandle(ref, () => ({ flush: flushPendingChange }), [flushPendingChange]);
  // The blocks on screen, for the upload path that must save before it renders.
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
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
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      lastValueRef.current = next;
      pendingBlocksRef.current = null;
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

  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPosition, setToolbarPosition] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [commentBlockId, setCommentBlockId] = useState<string | null>(null);
  const [commentPosition, setCommentPosition] = useState<{ top: number; left: number } | null>(
    null,
  );

  // Sync from parent value to internal blocks
  useEffect(() => {
    // If the editor is used in uncontrolled mode, do not sync from parent
    if (value === DEFAULT_VALUE) {
      return;
    }

    if (value !== lastValueRef.current && !blocksEqual(value, lastValueRef.current)) {
      if (value.length === 0) {
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        pendingBlocksRef.current = null;
        pendingBaseRef.current = null;
      } else if (pendingBlocksRef.current) {
        skippedValueRef.current = true;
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
  }, [value, resyncTick, clearHistory]);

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
      pendingBlocksRef.current = blocks;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(flushPendingChange, 150);
    } else {
      // Reverted to the saved value inside the debounce window: the cleanup
      // already cancelled the timer, so a pending copy left here would block
      // parent syncs and be written back over the reverted text on unmount.
      pendingBlocksRef.current = null;
      pendingBaseRef.current = null;
      resyncSkippedValue();
    }

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [blocks, readOnly, flushPendingChange, resyncSkippedValue]);

  useEffect(
    () => () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (!readOnlyRef.current) flushPendingChange();
    },
    [flushPendingChange],
  );
  // A reload or tab close never unmounts: save the last keystrokes as the page hides.
  useOnPageHidden(() => {
    if (!readOnlyRef.current) flushPendingChange();
  });

  // Track comment popover position
  const commentFrameRef = useRef<ReturnType<typeof createAnimationFrameScheduler> | null>(null);
  useEffect(() => {
    if (!commentBlockId) {
      setCommentPosition(null);
      return;
    }

    const POPOVER_W = 288; // 72rem approx 288px
    const POPOVER_H = 350;

    const updatePosition = () => {
      const blockElement = findBlockElement(editorRef.current, commentBlockId);
      if (!blockElement) return;
      const rect = blockElement.getBoundingClientRect();
      // Try to show to the right side of the block
      const rawTop = rect.top;
      let rawLeft = rect.right + 16;
      if (rawLeft + POPOVER_W > window.innerWidth) {
        rawLeft = rect.right - POPOVER_W - 16;
      }

      const top = Math.min(rawTop, Math.max(0, window.innerHeight - POPOVER_H - 8));
      const left = Math.max(0, Math.min(rawLeft, window.innerWidth - POPOVER_W - 8));
      setCommentPosition((prev) =>
        prev && prev.top === top && prev.left === left ? prev : { top, left },
      );
    };

    updatePosition();

    const findScrollableParent = (el: Element | null): Element | Window => {
      let current = el;
      while (current) {
        const style = window.getComputedStyle(current);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
          return current;
        }
        current = current.parentElement;
      }
      return window;
    };

    const frame = createAnimationFrameScheduler(updatePosition);
    commentFrameRef.current = frame;
    const scrollParent = findScrollableParent(editorRef.current);
    if (scrollParent && scrollParent !== window) {
      scrollParent.addEventListener('scroll', frame.schedule, { passive: true });
    }
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    window.addEventListener('resize', frame.schedule, { passive: true });

    return () => {
      frame.cancel();
      commentFrameRef.current = null;
      if (scrollParent && scrollParent !== window) {
        scrollParent.removeEventListener('scroll', frame.schedule);
      }
      window.removeEventListener('scroll', frame.schedule, true);
      window.removeEventListener('resize', frame.schedule);
    };
  }, [commentBlockId]);

  // Edits can move the commented block; re-measure without rebuilding the listeners.
  useEffect(() => {
    commentFrameRef.current?.schedule();
  }, [blocks]);

  // Text Selection for Floating Toolbar
  useEffect(() => {
    const handleSelectionChange = () => {
      if (
        document.activeElement instanceof Element &&
        document.activeElement.closest('[data-block-floating-toolbar]')
      ) {
        return;
      }
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        setShowToolbar(false);
        return;
      }

      let node = selection.anchorNode;
      let isInside = false;
      while (node) {
        if (node === editorRef.current) {
          isInside = true;
          break;
        }
        node = node.parentNode;
      }

      if (!isInside) {
        setShowToolbar(false);
        return;
      }

      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      if (rect.width > 0) {
        // Above the selection, or below it where there is no room above.
        const above = rect.top - TOOLBAR_OFFSET;
        const top = above < 8 ? rect.bottom + 8 : above;
        const left = rect.left + rect.width / 2;
        setToolbarPosition((prev) =>
          prev && prev.top === top && prev.left === left ? prev : { top, left },
        );
        setShowToolbar(true);
      }
    };

    // Scrolling moves the selection but fires no selectionchange.
    const frame = createAnimationFrameScheduler(handleSelectionChange);
    document.addEventListener('selectionchange', handleSelectionChange);
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    window.addEventListener('resize', frame.schedule, { passive: true });
    return () => {
      frame.cancel();
      document.removeEventListener('selectionchange', handleSelectionChange);
      window.removeEventListener('scroll', frame.schedule, true);
      window.removeEventListener('resize', frame.schedule);
    };
  }, []);

  // Event Handlers
  const handleKeyDown = useCallback(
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
      readOnly,
      scope,
      allowedTypes,
    ],
  );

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
