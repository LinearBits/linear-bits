import React, { useRef, useLayoutEffect, useEffect } from 'react';
import DOMPurify from 'dompurify';
import { INLINE_TAGS } from './inlineTags';

interface EditableContentProps {
  id: string;
  className: string;
  content: string;
  placeholder: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement> | undefined;
  onInput?: React.FormEventHandler<HTMLDivElement> | undefined;
  onFocus?: React.FocusEventHandler<HTMLDivElement> | undefined;
  onBlur?: React.FocusEventHandler<HTMLDivElement> | undefined;
  dir?: string | undefined;
  tagName?: 'div' | 'code' | undefined;
}

/**
 * Only `href` survives: a peer writes this HTML straight into a shared board, and a
 * kept `class` or `data-*` hook (`fixed inset-0 z-50`, `[data-slash-menu]`) drew over the app.
 */
export const INLINE_PURIFY = {
  ALLOWED_TAGS: [...INLINE_TAGS],
  ALLOWED_ATTR: ['href'],
  ALLOW_DATA_ATTR: false,
};

/** A block's markup cut down to what it keeps and draws. */
export function sanitizeInlineHtml(html: string): string {
  return DOMPurify.sanitize(html, INLINE_PURIFY);
}

function isLineBreak(node: Node): boolean {
  return node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'BR';
}

function caretFilterAccept(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE || isLineBreak(node)) {
    return NodeFilter.FILTER_ACCEPT;
  }
  return NodeFilter.FILTER_SKIP;
}

function countContentLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent?.length ?? 0;
  if (isLineBreak(node)) return 1;
  let total = 0;
  for (let child = node.firstChild; child; child = child.nextSibling) {
    total += countContentLength(child);
  }
  return total;
}

/** Characters of text (counting `<br>` as 1) before the caret in `root`, or null elsewhere. */
function caretTextOffset(root: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const caret = selection.getRangeAt(0);
  const { endContainer, endOffset } = caret;
  if (!root.contains(endContainer)) return null;

  if (endContainer === root && endOffset === 0) return 0;

  let offset = 0;
  if (endContainer.nodeType === Node.TEXT_NODE) {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      caretFilterAccept,
    );
    let node = walker.nextNode();
    while (node) {
      if (node === endContainer) return offset + endOffset;
      offset += isLineBreak(node) ? 1 : (node.textContent?.length ?? 0);
      node = walker.nextNode();
    }
    return offset;
  }

  // Element container: walk child slices up to endOffset, adding preceding tree length.
  let targetBefore: Node | null = endContainer.childNodes[endOffset] ?? null;
  if (!targetBefore) {
    // End of element: measure up to after the last descendant of endContainer.
    let probe: Node = endContainer;
    while (probe !== root && !probe.nextSibling && probe.parentNode) {
      probe = probe.parentNode;
    }
    if (probe === root) return countContentLength(root);
    targetBefore = probe.nextSibling;
  }

  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    caretFilterAccept,
  );
  let node = walker.nextNode();
  while (node) {
    if (targetBefore && (node === targetBefore || targetBefore.contains(node))) break;
    if (
      targetBefore &&
      (targetBefore.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    ) {
      break;
    }
    offset += isLineBreak(node) ? 1 : (node.textContent?.length ?? 0);
    node = walker.nextNode();
  }
  return offset;
}

export function placeCaretAtTextOffset(root: HTMLElement, offset: number): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    caretFilterAccept,
  );
  let remaining = Math.max(0, offset);
  let placed = false;
  let node = walker.nextNode();
  while (node) {
    if (isLineBreak(node)) {
      if (remaining === 0) {
        range.setStartBefore(node);
        placed = true;
        break;
      }
      if (remaining === 1) {
        range.setStartAfter(node);
        placed = true;
        break;
      }
      remaining -= 1;
    } else {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) {
        range.setStart(node, remaining);
        placed = true;
        break;
      }
      remaining -= length;
    }
    node = walker.nextNode();
  }
  if (!placed) range.selectNodeContents(root);
  range.collapse(placed);
  selection.removeAllRanges();
  selection.addRange(range);
}

export const EditableContent = ({
  id,
  className,
  content,
  placeholder,
  onKeyDown,
  onInput,
  onFocus,
  onBlur,
  dir = 'auto',
  tagName = 'div',
}: EditableContentProps) => {
  const ref = useRef<HTMLDivElement>(null);
  // Track mounted state to guard against updating unmounted elements
  const mountedRef = useRef(true);
  const isComposingRef = useRef(false);
  const lastEmittedHtmlRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (!mountedRef.current || isComposingRef.current) return;
    if (ref.current) {
      const nextContent = content || '';
      if (
        lastEmittedHtmlRef.current !== null &&
        nextContent === lastEmittedHtmlRef.current &&
        ref.current.innerHTML === nextContent
      ) {
        lastEmittedHtmlRef.current = null;
        return;
      }
      lastEmittedHtmlRef.current = null;
      const sanitized = sanitizeInlineHtml(nextContent);
      if (ref.current.innerHTML !== sanitized) {
        // Markup the block can't keep (a pasted <font> or <img>) is dropped by
        // rewriting the block; put the caret back where it was in the text
        // instead of leaving it at the start.
        const caret = caretTextOffset(ref.current);
        ref.current.innerHTML = sanitized;
        if (caret !== null) placeCaretAtTextOffset(ref.current, caret);
      }
    }
  }, [content]);

  const handleInput: React.FormEventHandler<HTMLDivElement> = (event) => {
    const html = event.currentTarget.innerHTML;
    lastEmittedHtmlRef.current = html.includes('<') ? null : html;
    onInput?.(event);
  };

  // Use 'div' element for most blocks, 'code' for code blocks.
  // We keep the ref typed to HTMLDivElement as a common base; the cast is
  // necessary because React doesn't expose a polymorphic ref type here.
  const Tag = tagName as 'div';

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement | null>}
      id={id}
      className={className}
      contentEditable={true}
      suppressContentEditableWarning={true}
      // Accessibility: screen readers require role + aria-multiline on
      // contentEditable elements that aren't a native <input> or <textarea>.
      role="textbox"
      aria-multiline="true"
      onKeyDown={onKeyDown}
      onInput={handleInput}
      onFocus={onFocus}
      onBlur={onBlur}
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={() => {
        isComposingRef.current = false;
      }}
      data-placeholder={placeholder}
      dir={dir}
    />
  );
};
