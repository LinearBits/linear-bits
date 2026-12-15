/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { ignoreHeldRunChord } from './editorSetup';

// CodeMirror reads `Mod` as Cmd on a Mac and Ctrl everywhere else.
const MAC = typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);

const mounted: EditorView[] = [];

function mount(extensions: Extension[]) {
  const run = vi.fn(() => true);
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: 'x',
      extensions: [...extensions, Prec.high(keymap.of([{ key: 'Mod-Enter', run }]))],
    }),
  });
  mounted.push(view);
  return { view, run };
}

/** One `keydown` of the run chord, as the OS delivers it: `repeat` is true while it is held. */
function press(view: EditorView, repeat: boolean): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    metaKey: MAC,
    ctrlKey: !MAC,
    repeat,
    bubbles: true,
    cancelable: true,
  });
  view.contentDOM.dispatchEvent(event);
  return event;
}

afterEach(() => {
  for (const view of mounted.splice(0)) {
    view.dom.parentElement?.remove();
    view.destroy();
  }
});

describe('a held run chord', () => {
  it('runs on every auto-repeat of the bare keymap (the control for the guard below)', () => {
    const { view, run } = mount([]);
    press(view, false);
    press(view, true);
    press(view, true);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('runs once per physical press with the guard', () => {
    const { view, run } = mount([ignoreHeldRunChord]);
    press(view, false);
    expect(run).toHaveBeenCalledTimes(1);

    const held = press(view, true);
    press(view, true);
    expect(run).toHaveBeenCalledTimes(1);
    // Swallowed rather than passed on, so the default Mod-Enter (insert a blank
    // line) cannot take the repeat either.
    expect(held.defaultPrevented).toBe(true);

    // Letting go and pressing again is a new, deliberate run.
    press(view, false);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('leaves other repeating keys alone', () => {
    const { view } = mount([ignoreHeldRunChord]);
    const typing = new KeyboardEvent('keydown', {
      key: 'a',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    view.contentDOM.dispatchEvent(typing);
    expect(typing.defaultPrevented).toBe(false);
  });
});
