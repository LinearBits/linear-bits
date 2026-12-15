/**
 * The inline (card) editor's formatting shortcuts and block styles, shared by
 * its key handling and the format bar's buttons, so a title's shortcut is the
 * one the editor answers to.
 */
import './globalShim';
import { KeyBindingUtil, RichUtils, type EditorState } from 'draft-js';
import { toggleChecklist } from './checklistCommands';

/** ⌘K: the format bar owns the URL field, so the editor only asks it to open. */
export const LINK_COMMAND = 'dfx-link';
const BLOCK_PREFIX = 'dfx-block:';

export interface BlockStyle {
  type: string;
  label: string;
  /** Key position (`KeyboardEvent.code`) of its ⌘⌥ shortcut. */
  code?: string;
  shortcut?: string;
}

/** Block styles the card read view renders (DraftRawView); lists have their own buttons. */
export const BLOCK_STYLES: readonly BlockStyle[] = [
  { type: 'unstyled', label: 'Text', code: 'Digit0', shortcut: '⌘⌥0' },
  { type: 'header-one', label: 'Heading', code: 'Digit1', shortcut: '⌘⌥1' },
  { type: 'header-two', label: 'Subheading', code: 'Digit2', shortcut: '⌘⌥2' },
  { type: 'blockquote', label: 'Quote' },
  { type: 'code-block', label: 'Code' },
];

export const FORMAT_SHORTCUTS = {
  strike: '⌘⇧X',
  ordered: '⌘⇧7',
  bullets: '⌘⇧8',
  checklist: '⌘⇧9',
  link: '⌘K',
} as const;

interface KeyLike {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  code: string;
  getModifierState?(key: 'AltGraph'): boolean;
}

/** The format command a key press means, or null (Draft's defaults then apply). */
export function formatKeyCommand(event: KeyLike): string | null {
  const mod = KeyBindingUtil.usesMacOSHeuristics() ? event.metaKey : event.ctrlKey;
  if (!mod) return null;
  // AltGr arrives as Ctrl+Alt on Windows: AltGr+0 types `}` on a German layout.
  if (event.getModifierState?.('AltGraph')) return null;
  if (event.altKey) {
    if (event.shiftKey) return null;
    const style = BLOCK_STYLES.find((item) => item.code === event.code);
    return style ? `${BLOCK_PREFIX}${style.type}` : null;
  }
  if (!event.shiftKey) return event.code === 'KeyK' ? LINK_COMMAND : null;
  switch (event.code) {
    case 'KeyX':
      return 'dfx-strike';
    case 'Digit7':
      return 'dfx-ol';
    case 'Digit8':
      return 'dfx-ul';
    case 'Digit9':
      return 'dfx-check';
    default:
      return null;
  }
}

/** The block type at the selection's start. */
export function currentBlockType(state: EditorState): string {
  const selection = state.getSelection();
  return state.getCurrentContent().getBlockForKey(selection.getStartKey())?.getType() ?? 'unstyled';
}

/** The style the block menu shows for `type`: a list or unknown type reads as Text. */
export function blockStyleOf(type: string): BlockStyle {
  return BLOCK_STYLES.find((style) => style.type === type) ?? BLOCK_STYLES[0]!;
}

/** Set the selected blocks to `type`; choosing the style they already have keeps it. */
export function setBlockStyle(state: EditorState, type: string): EditorState {
  if (currentBlockType(state) === type) return state;
  return RichUtils.toggleBlockType(state, type);
}

/** Apply a command from `formatKeyCommand` (not the link one), or null when it is not ours. */
export function applyFormatCommand(state: EditorState, command: string): EditorState | null {
  if (command.startsWith(BLOCK_PREFIX))
    return setBlockStyle(state, command.slice(BLOCK_PREFIX.length));
  switch (command) {
    case 'dfx-strike':
      return RichUtils.toggleInlineStyle(state, 'STRIKETHROUGH');
    case 'dfx-ol':
      return RichUtils.toggleBlockType(state, 'ordered-list-item');
    case 'dfx-ul':
      return RichUtils.toggleBlockType(state, 'unordered-list-item');
    case 'dfx-check':
      return toggleChecklist(state);
    default:
      return null;
  }
}
