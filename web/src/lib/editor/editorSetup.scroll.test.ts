/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  CURSOR_SCROLL_COLS,
  CURSOR_SCROLL_LINES,
  cursorScrollMarginExtension,
  cursorScrollMargins,
} from './cursorScroll';
import { coreEditorExtensions } from './editorSetup';
import { buildRecallFontTheme } from './recallEditorTheme';

describe('cursor scroll padding while typing', () => {
  it('computes 3-line / 4-column margins from font metrics', () => {
    expect(CURSOR_SCROLL_LINES).toBe(3);
    expect(CURSOR_SCROLL_COLS).toBe(4);
    expect(cursorScrollMargins()).toEqual({ x: 28, y: 54 });
    expect(cursorScrollMargins({ fontPx: 14, lineHeight: 1.65 })).toEqual({
      x: Math.round(14 * 0.6) * CURSOR_SCROLL_COLS,
      y: Math.round(14 * 1.65 * CURSOR_SCROLL_LINES),
    });
  });

  it('wires both axes into the core editor', () => {
    const state = EditorState.create({
      doc: 'a\n'.repeat(40),
      extensions: coreEditorExtensions(null),
    });
    expect(state.facet(EditorView.cursorScrollMargin)).toEqual(cursorScrollMargins());
  });

  it('scales both axes with recall font size and line height', () => {
    const state = EditorState.create({
      doc: 'x',
      extensions: [
        cursorScrollMarginExtension(),
        buildRecallFontTheme(14, 'relaxed'), // last facet value wins
      ],
    });
    expect(state.facet(EditorView.cursorScrollMargin)).toEqual(
      cursorScrollMargins({ fontPx: 14, lineHeight: 1.65 }),
    );
  });

  it('allows scrolling past the end so the last lines can lift off the floor', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: 'only\na\nfew\nlines\n',
        extensions: coreEditorExtensions(null),
      }),
    });
    // scrollPastEnd pads .cm-content so short docs can still scroll the caret up.
    const pad = getComputedStyle(view.contentDOM).paddingBottom;
    expect(Number.parseFloat(pad)).toBeGreaterThan(0);
    view.destroy();
    parent.remove();
  });
});
