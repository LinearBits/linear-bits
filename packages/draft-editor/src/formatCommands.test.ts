import { describe, expect, it } from 'vitest';
import { ContentState, EditorState, SelectionState } from 'draft-js';
import {
  LINK_COMMAND,
  applyFormatCommand,
  blockStyleOf,
  currentBlockType,
  formatKeyCommand,
} from './formatCommands';

// ⌘ on macOS, Ctrl elsewhere: set both so the test holds on any platform.
const key = (code: string, extra: { shiftKey?: boolean; altKey?: boolean } = {}) => ({
  metaKey: true,
  ctrlKey: true,
  shiftKey: false,
  altKey: false,
  code,
  ...extra,
});

function selectAll(text: string): EditorState {
  const state = EditorState.createWithContent(ContentState.createFromText(text));
  const content = state.getCurrentContent();
  return EditorState.forceSelection(
    state,
    SelectionState.createEmpty(content.getFirstBlock().getKey()).merge({
      focusKey: content.getLastBlock().getKey(),
      focusOffset: content.getLastBlock().getLength(),
    }) as SelectionState,
  );
}

const types = (state: EditorState) =>
  state
    .getCurrentContent()
    .getBlocksAsArray()
    .map((block) => block.getType());

describe('format commands', () => {
  it('maps the card editor shortcuts by key position', () => {
    expect(formatKeyCommand(key('KeyK'))).toBe(LINK_COMMAND);
    expect(formatKeyCommand(key('KeyX', { shiftKey: true }))).toBe('dfx-strike');
    expect(formatKeyCommand(key('Digit7', { shiftKey: true }))).toBe('dfx-ol');
    expect(formatKeyCommand(key('Digit8', { shiftKey: true }))).toBe('dfx-ul');
    expect(formatKeyCommand(key('Digit9', { shiftKey: true }))).toBe('dfx-check');
    expect(formatKeyCommand(key('Digit1', { altKey: true }))).toBe('dfx-block:header-one');
    expect(formatKeyCommand(key('Digit0', { altKey: true }))).toBe('dfx-block:unstyled');
    // Draft's own bindings (⌘B, ⌘Z…) and plain keys stay Draft's.
    expect(formatKeyCommand(key('KeyB'))).toBeNull();
    expect(formatKeyCommand({ ...key('KeyK'), metaKey: false, ctrlKey: false })).toBeNull();
    expect(formatKeyCommand(key('Digit1', { altKey: true, shiftKey: true }))).toBeNull();
    // AltGr (Ctrl+Alt on Windows) types characters; it is never a shortcut.
    const altGraph = { ...key('Digit0', { altKey: true }), getModifierState: () => true };
    expect(formatKeyCommand(altGraph)).toBeNull();
  });

  it('sets block styles, toggles lists and strikethrough', () => {
    const heading = applyFormatCommand(selectAll('one\ntwo'), 'dfx-block:header-one')!;
    expect(types(heading)).toEqual(['header-one', 'header-one']);
    // Choosing the style the blocks already have keeps it (a menu pick, not a toggle).
    expect(types(applyFormatCommand(heading, 'dfx-block:header-one')!)).toEqual([
      'header-one',
      'header-one',
    ]);
    expect(types(applyFormatCommand(heading, 'dfx-block:unstyled')!)).toEqual([
      'unstyled',
      'unstyled',
    ]);

    const bullets = applyFormatCommand(selectAll('one'), 'dfx-ul')!;
    expect(currentBlockType(bullets)).toBe('unordered-list-item');
    expect(blockStyleOf(currentBlockType(bullets)).label).toBe('Text');

    const struck = applyFormatCommand(selectAll('one'), 'dfx-strike')!;
    expect(
      struck.getCurrentContent().getFirstBlock().getInlineStyleAt(0).has('STRIKETHROUGH'),
    ).toBe(true);
    expect(applyFormatCommand(selectAll('one'), 'bold')).toBeNull();
  });
});
