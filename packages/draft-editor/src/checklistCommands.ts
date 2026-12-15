/**
 * Checklist lines inside a Draft document are plain `- [ ] ` / `- [x] `
 * prefixes (the board's cards and the raw helpers read them without the
 * editor). These commands keep the prefix in step while typing.
 */
import './globalShim';
import { EditorState, Modifier, SelectionState } from 'draft-js';

const CHECK_PREFIX = '- [ ] ';
const PREFIX_RE = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?/;

function blockKeysInSelection(state: EditorState): string[] {
  const selection = state.getSelection();
  const content = state.getCurrentContent();
  const keys: string[] = [];
  let key: string | null = selection.getStartKey();
  const end = selection.getEndKey();
  while (key) {
    keys.push(key);
    if (key === end) break;
    key = content.getKeyAfter(key) ?? null;
  }
  return keys;
}

/** Whether every block in the selection already carries a checklist marker. */
export function selectionIsChecklist(state: EditorState): boolean {
  const content = state.getCurrentContent();
  const keys = blockKeysInSelection(state);
  return (
    keys.length > 0 && keys.every((key) => PREFIX_RE.test(content.getBlockForKey(key).getText()))
  );
}

/** Add the `- [ ] ` marker to every selected block, or strip it when all have one. */
export function toggleChecklist(state: EditorState): EditorState {
  const selection = state.getSelection();
  const keys = blockKeysInSelection(state);
  const removing = selectionIsChecklist(state);
  let content = state.getCurrentContent();
  /** How far each changed block's text moved, so the caret stays on the same character. */
  const shift = new Map<string, number>();
  for (const key of keys) {
    const block = content.getBlockForKey(key);
    const text = block.getText();
    if (removing) {
      const match = PREFIX_RE.exec(text);
      if (!match) continue;
      const range = SelectionState.createEmpty(key).merge({
        anchorOffset: 0,
        focusOffset: match[0].length,
      }) as SelectionState;
      content = Modifier.removeRange(content, range, 'backward');
      shift.set(key, -match[0].length);
    } else {
      if (PREFIX_RE.test(text)) continue;
      const start = SelectionState.createEmpty(key);
      content = Modifier.insertText(content, start, CHECK_PREFIX);
      if (block.getType() !== 'unstyled')
        content = Modifier.setBlockType(content, start, 'unstyled');
      shift.set(key, CHECK_PREFIX.length);
    }
  }
  const next = EditorState.push(state, content, removing ? 'remove-range' : 'insert-characters');
  const moved = (key: string, offset: number) => Math.max(0, offset + (shift.get(key) ?? 0));
  return EditorState.forceSelection(
    next,
    selection.merge({
      anchorOffset: moved(selection.getAnchorKey(), selection.getAnchorOffset()),
      focusOffset: moved(selection.getFocusKey(), selection.getFocusOffset()),
      hasFocus: true,
    }) as SelectionState,
  );
}

/**
 * Enter inside a checklist line: continue the list with a fresh unchecked
 * marker, or leave the list when the line holds only the marker. Returns
 * null when the caret is not on a checklist line (let Draft split as usual).
 */
export function continueChecklistOnReturn(state: EditorState): EditorState | null {
  const selection = state.getSelection();
  if (!selection.isCollapsed()) return null;
  const content = state.getCurrentContent();
  const block = content.getBlockForKey(selection.getStartKey());
  const match = PREFIX_RE.exec(block.getText());
  if (!match) return null;
  if (block.getText().trim() === match[0].trim()) {
    const range = SelectionState.createEmpty(block.getKey()).merge({
      anchorOffset: 0,
      focusOffset: block.getLength(),
    }) as SelectionState;
    return EditorState.push(
      state,
      Modifier.removeRange(content, range, 'backward'),
      'remove-range',
    );
  }
  const split = Modifier.splitBlock(content, selection);
  const after = split.getSelectionAfter();
  const withMarker = Modifier.insertText(split, after, CHECK_PREFIX);
  return EditorState.push(state, withMarker, 'split-block');
}
