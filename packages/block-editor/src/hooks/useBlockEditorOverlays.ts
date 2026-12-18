/**
 * Tracks floating selection toolbar and comment popover positioning inside BlockEditor.
 */

import { useState, useRef, useEffect } from 'react';
import type React from 'react';
import { createAnimationFrameScheduler } from '../internal/animationFrameScheduler';
import { TOOLBAR_OFFSET } from '../internal/blockEditorDom';
import { findBlockElement } from '../utils';
import type { Block as BlockType } from '../types';

export interface OverlayPosition {
  top: number;
  left: number;
}

export function useBlockEditorOverlays(
  editorRef: React.RefObject<HTMLDivElement | null>,
  blocks: BlockType[],
) {
  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPosition, setToolbarPosition] = useState<OverlayPosition | null>(null);
  const [commentBlockId, setCommentBlockId] = useState<string | null>(null);
  const [commentPosition, setCommentPosition] = useState<OverlayPosition | null>(null);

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
  }, [commentBlockId, editorRef]);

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
  }, [editorRef]);

  return {
    showToolbar,
    setShowToolbar,
    toolbarPosition,
    commentBlockId,
    setCommentBlockId,
    commentPosition,
  };
}
