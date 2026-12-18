/**
 * Pure DOM, caret, paste, and history helpers for BlockEditor.
 */

import type { Block as BlockType } from '../types';

/** The floating toolbar's height plus a gap above the selection. */
export const TOOLBAR_OFFSET = 50;

/** Undo steps kept per editor. */
export const HISTORY_LIMIT = 100;

/** Edits to one block closer together than this undo as one step. */
export const HISTORY_COALESCE_MS = 1000;

/** Code text before and after a collapsed caret, `<br>` read as a newline. */
export function codeTextAroundCaret(root: HTMLElement): { before: string; after: string } | null {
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
export function insertCodeLineBreak(root: HTMLElement, atEnd: boolean): void {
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
export function pastedTextHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

/** Paste markup the block can keep at the caret. */
export function insertPastedHtml(root: HTMLElement, html: string): void {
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
export function cutAfterCaret(root: HTMLElement): string | null {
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
export function textBeforeCaret(root: HTMLElement): string | null {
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
export function keepComments(block: BlockType, updates: Partial<BlockType>): Partial<BlockType> {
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
export function caretOnEdgeLine(root: HTMLElement, up: boolean): boolean {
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
export function placeCaretInBlock(el: HTMLElement, up: boolean, x: number | null): void {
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

/**
 * What changed from `prev` to `next`: undefined for nothing, a key for an edit
 * inside one block (its text, or its own data), null for a structural change
 * (blocks added, removed, moved, merged or turned into another type).
 */
export function editKey(prev: BlockType[], next: BlockType[]): string | null | undefined {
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
export function sameOutline(a: BlockType[], b: BlockType[]): boolean {
  return (
    a.length === b.length &&
    a.every((block, i) => block.id === b[i]!.id && block.type === b[i]!.type)
  );
}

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
export function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Drop the empty last line a code block is left by: its break plus the browser's trailing one. */
export function withoutEmptyLastCodeLine(html: string, after: string): string {
  let out = html;
  for (let i = after ? 2 : 1; i > 0; i -= 1) out = out.replace(/(?:\n|<br\s*\/?>)$/i, '');
  return out;
}

/**
 * An upload inlined into the note (a `data:` file, image or PDF; gallery
 * images). It is saved at once instead of after the typing debounce, so a host
 * that cannot keep it refuses it before it is ever shown.
 */
export function addsInlineUpload(
  previous: BlockType | undefined,
  props: Record<string, unknown> | undefined,
): boolean {
  if (!previous || !props) return false;
  const url = props.url;
  if (typeof url === 'string' && url.startsWith('data:') && url !== previous.props?.url)
    return true;
  return Array.isArray(props.images) && props.images !== previous.props?.images;
}
