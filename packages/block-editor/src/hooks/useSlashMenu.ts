import { useState, useRef, useEffect, useCallback } from 'react';
import type { SlashMenuPosition } from '../types';
import { createAnimationFrameScheduler } from '../internal/animationFrameScheduler';
import { getFilteredMenuItems } from '../slashMenuItems';
import type { SlashMenuItem } from '../slashMenuItems';
import { BLOCK_TYPES, TEXT_BLOCK_TYPES } from '../constants';
import { createBlock, findBlockElement } from '../utils';

const CLOSED = { open: false, filter: '', blockId: null, index: 0 };

/**
 * Type `text` into a block at its caret. The open menu swallows the `/` and the
 * filter typed after it, so leaving without a command must put them back:
 * Escape, Tab, a click elsewhere, or a filter nothing matches (`/usr/bin`, `/2`)
 * used to drop them.
 */
function typeIntoBlock(root: HTMLElement | null, blockId: string | null, text: string): void {
  const el = findBlockElement(root, blockId);
  const selection = window.getSelection();
  if (!el || !selection) return;
  if (selection.rangeCount === 0 || !el.contains(selection.getRangeAt(0).startContainer)) {
    el.focus();
    const end = document.createRange();
    end.selectNodeContents(el);
    end.collapse(false);
    selection.removeAllRanges();
    selection.addRange(end);
  }
  try {
    if (document.execCommand('insertText', false, text)) return;
  } catch {
    // fall through to the manual insert
  }
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Take back `text` an IME just committed before the caret in a block. While the
 * menu is open it is the filter, not the block's text. False when it can't be
 * found right before the caret.
 */
function removeComposedText(
  root: HTMLElement | null,
  blockId: string | null,
  text: string,
): boolean {
  const el = findBlockElement(root, blockId);
  const selection = window.getSelection();
  if (!el || !selection || selection.rangeCount === 0) return false;
  const caret = selection.getRangeAt(0);
  let node: Node | undefined = caret.startContainer;
  let end = caret.startOffset;
  if (node.nodeType !== Node.TEXT_NODE) {
    node = node.childNodes[end - 1];
    end = node?.textContent?.length ?? 0;
  }
  if (!node || !el.contains(node) || node.nodeType !== Node.TEXT_NODE || end < text.length)
    return false;
  if ((node as Text).data.slice(end - text.length, end) !== text) return false;
  const composed = document.createRange();
  composed.setStart(node, end - text.length);
  composed.setEnd(node, end);
  composed.deleteContents();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

export function useSlashMenu(
  updateBlock: (id: string, updates: any) => void,
  setBlocks: React.Dispatch<React.SetStateAction<any[]>>,
  focusBlock: (id: string | null, atEnd?: boolean) => void,
  editorRef: React.RefObject<HTMLDivElement | null>,
  scope?: string,
  allowedTypes?: readonly string[],
) {
  const [slashMenu, setSlashMenu] = useState<{
    open: boolean;
    filter: string;
    blockId: string | null;
    index: number;
  }>({ open: false, filter: '', blockId: null, index: 0 });

  const [slashMenuPosition, setSlashMenuPosition] = useState<SlashMenuPosition | null>(null);

  const slashMenuRef = useRef(slashMenu);
  slashMenuRef.current = slashMenu;
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  // Track slash menu position
  useEffect(() => {
    if (!slashMenu.open || !slashMenu.blockId) {
      setSlashMenuPosition(null);
      return;
    }

    const MENU_W = 320;
    const MENU_H = Math.min(340, Math.max(220, window.innerHeight - 116));

    const updatePosition = () => {
      const blockElement = findBlockElement(editorRef.current, slashMenu.blockId);
      if (!blockElement) return;
      const rect = blockElement.getBoundingClientRect();
      const editorTop = editorRef.current
        ? Math.max(0, editorRef.current.getBoundingClientRect().top)
        : 0;
      const minTop = Math.max(8, editorTop + 4);
      const maxTop = Math.max(minTop, window.innerHeight - MENU_H - 12);
      const rawTop =
        rect.bottom + MENU_H + 8 > window.innerHeight && rect.top - minTop > MENU_H + 8
          ? rect.top - MENU_H - 8
          : rect.bottom + 8;
      const rawLeft = rect.left;
      const top = Math.max(minTop, Math.min(rawTop, maxTop));
      const left = Math.max(8, Math.min(rawLeft, Math.max(8, window.innerWidth - MENU_W - 12)));
      setSlashMenuPosition((prev) =>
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
    const scrollParent = findScrollableParent(editorRef.current);
    if (scrollParent && scrollParent !== window) {
      scrollParent.addEventListener('scroll', frame.schedule, { passive: true });
    }
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    window.addEventListener('resize', frame.schedule, { passive: true });

    return () => {
      frame.cancel();
      if (scrollParent && scrollParent !== window) {
        scrollParent.removeEventListener('scroll', frame.schedule);
      }
      window.removeEventListener('scroll', frame.schedule, true);
      window.removeEventListener('resize', frame.schedule);
    };
  }, [slashMenu.open, slashMenu.blockId, editorRef]);

  const closeKeepingText = useCallback(
    (filter: string) => {
      const current = slashMenuRef.current;
      slashMenuRef.current = CLOSED;
      setSlashMenu(CLOSED);
      typeIntoBlock(editorRef.current, current.blockId, `/${filter}`);
    },
    [editorRef],
  );

  const applySlashCommand = useCallback(
    (item: SlashMenuItem) => {
      const currentSlash = slashMenuRef.current;
      if (!currentSlash.blockId) return;

      if (item.isCommand && item.run) {
        item.run({
          blockId: currentSlash.blockId,
          updateBlock,
          setBlocks,
          editor: editorRef.current,
        });
        setSlashMenu({ open: false, filter: '', blockId: null, index: 0 });
      } else if (item.type) {
        // A copy: every block inserted from the menu shared the plugin's default object.
        const seededProps = item.createInitialData
          ? item.createInitialData()
          : structuredClone(item.props ?? {});
        const blockId = currentSlash.blockId;
        const text = findBlockElement(editorRef.current, blockId)?.textContent ?? '';
        let focusId = blockId;
        if (text.trim() && item.type !== BLOCK_TYPES.CODE && !TEXT_BLOCK_TYPES.has(item.type)) {
          // A divider, table or embed never shows the words already typed:
          // the new block goes below them instead of replacing them.
          const inserted = createBlock(item.type, '', seededProps);
          setBlocks((prev) => {
            const index = prev.findIndex((b) => b.id === blockId);
            if (index === -1) return prev;
            const next = [...prev];
            next.splice(index + 1, 0, inserted);
            return next;
          });
          focusId = inserted.id;
        } else {
          updateBlock(blockId, { type: item.type, props: seededProps });
        }
        setSlashMenu({ open: false, filter: '', blockId: null, index: 0 });
        if (focusTimerRef.current !== null) {
          clearTimeout(focusTimerRef.current);
        }
        focusTimerRef.current = setTimeout(() => {
          focusTimerRef.current = null;
          focusBlock(focusId);
        }, 0);
      } else {
        setSlashMenu({ open: false, filter: '', blockId: null, index: 0 });
      }
    },
    [updateBlock, setBlocks, focusBlock, editorRef],
  );

  // Document-level keydown capture when slash menu is open
  useEffect(() => {
    if (!slashMenu.open) return;

    const handleDocKeyDown = (e: KeyboardEvent) => {
      const current = slashMenuRef.current;
      if (!current.open) return;
      // Keys an IME is composing with (Enter commits a candidate, arrows pick
      // one) are the IME's; the committed text reaches the filter on compositionend.
      if (e.isComposing || e.keyCode === 229) return;

      const filtered = getFilteredMenuItems(current.filter, scope, allowedTypes);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSlashMenu((prev) => ({
          ...prev,
          index: Math.min(prev.index + 1, Math.max(0, filtered.length - 1)),
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSlashMenu((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }));
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const selected = filtered[current.index];
        if (selected) {
          applySlashCommand(selected);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeKeepingText(current.filter);
        focusBlock(current.blockId);
        return;
      }
      // Tab may move focus out of the editor; an open menu would then keep
      // eating the keys typed in the next field.
      if (e.key === 'Tab') {
        closeKeepingText(current.filter);
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        if (current.filter) {
          slashMenuRef.current = { ...current, filter: current.filter.slice(0, -1), index: 0 };
          setSlashMenu(slashMenuRef.current);
        } else {
          setSlashMenu({ open: false, filter: '', blockId: null, index: 0 });
          focusBlock(current.blockId);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        const filter = current.filter + e.key;
        if (getFilteredMenuItems(filter, scope, allowedTypes).length === 0) {
          closeKeepingText(filter);
          return;
        }
        // Read by the next key before this render lands.
        slashMenuRef.current = { ...current, filter, index: 0 };
        setSlashMenu(slashMenuRef.current);
      }
    };

    const handleCompositionEnd = (e: CompositionEvent) => {
      const current = slashMenuRef.current;
      if (!current.open || !e.data) return;
      if (!removeComposedText(editorRef.current, current.blockId, e.data)) {
        closeKeepingText(current.filter);
        return;
      }
      const filter = current.filter + e.data;
      if (getFilteredMenuItems(filter, scope, allowedTypes).length === 0) {
        closeKeepingText(filter);
        return;
      }
      slashMenuRef.current = { ...current, filter, index: 0 };
      setSlashMenu(slashMenuRef.current);
    };

    // Capture: the caret is still in the block, so the text goes back where it
    // was typed before the click moves it.
    const handleDocMouseDown = (e: MouseEvent) => {
      if (!slashMenuRef.current.open) return;
      if ((e.target as Element | null)?.closest?.('.block-editor-slash-menu, [data-slash-menu]'))
        return;
      closeKeepingText(slashMenuRef.current.filter);
    };

    document.addEventListener('keydown', handleDocKeyDown, true);
    document.addEventListener('mousedown', handleDocMouseDown, true);
    document.addEventListener('compositionend', handleCompositionEnd, true);
    return () => {
      document.removeEventListener('keydown', handleDocKeyDown, true);
      document.removeEventListener('mousedown', handleDocMouseDown, true);
      document.removeEventListener('compositionend', handleCompositionEnd, true);
    };
  }, [
    slashMenu.open,
    applySlashCommand,
    focusBlock,
    closeKeepingText,
    scope,
    allowedTypes,
    editorRef,
  ]);

  return {
    slashMenu,
    setSlashMenu,
    slashMenuPosition,
    applySlashCommand,
  };
}
