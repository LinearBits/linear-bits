/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import type { EditorView } from '@codemirror/view';
import type { MutableRefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCodeStudioRecallShortcuts } from './useCodeStudioRecallShortcuts';

const pushToast = vi.hoisted(() => vi.fn());
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push: pushToast }) }));

function press(code: string, extra: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    code,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...extra,
  });
  window.dispatchEvent(event);
  return event;
}

function mountShortcuts(draftViewRef: MutableRefObject<EditorView | null>) {
  const persistDraft = vi.fn();
  const setBlind = vi.fn();
  const setEditorPrefs = vi.fn();
  renderHook(() =>
    useCodeStudioRecallShortcuts({
      vim: false,
      persistDraft,
      setBlind,
      fontSize: 14,
      setEditorPrefs,
      draftViewRef,
    }),
  );
  return { persistDraft, setBlind, setEditorPrefs };
}

/** A focused editable standing in for the CodeMirror draft surface. */
function boundEditor(text = 'func solve() {}'): MutableRefObject<EditorView | null> {
  const dom = document.createElement('div');
  const input = document.createElement('textarea');
  dom.append(input);
  document.body.append(dom);
  input.focus();
  const doc: { text: string; toString(): string; readonly length: number } = {
    text,
    toString: () => doc.text,
    get length() {
      return doc.text.length;
    },
  };
  return { current: { dom, state: { doc } } as unknown as EditorView };
}

afterEach(() => {
  document.body.replaceChildren();
  pushToast.mockReset();
});

describe('useCodeStudioRecallShortcuts', () => {
  it('leaves the hard-reload and zoom chords alone when no draft editor is bound', () => {
    // A provider wrapping a whole problem canvas has no draft editor of its
    // own. Its listener used to answer ⌘⇧R from anywhere on the page by
    // clearing (and syncing) the learner's recall draft.
    const note = document.createElement('textarea');
    document.body.append(note);
    note.focus();
    const { persistDraft, setEditorPrefs } = mountShortcuts({ current: null });

    expect(press('KeyR', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(press('Backspace', { altKey: true }).defaultPrevented).toBe(false);
    expect(press('Equal', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(persistDraft).not.toHaveBeenCalled();
    expect(setEditorPrefs).not.toHaveBeenCalled();
  });

  it('never clears on ⌘⇧R, the browser hard reload, even inside the editor', () => {
    const ref = boundEditor();
    const { persistDraft } = mountShortcuts(ref);

    expect(press('KeyR', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(persistDraft).not.toHaveBeenCalled();
  });

  it('offers a one-step Undo that restores the cleared draft', () => {
    const ref = boundEditor('func solve() {}');
    const { persistDraft } = mountShortcuts(ref);

    press('Backspace', { altKey: true });
    expect(persistDraft).toHaveBeenLastCalledWith('');
    const action = pushToast.mock.calls[0]?.[2] as { label: string; onClick: () => void };
    expect(action.label).toBe('Undo');

    // The editor now shows the cleared attempt.
    (ref.current!.state.doc as unknown as { text: string }).text = '';
    action.onClick();
    expect(persistDraft).toHaveBeenLastCalledWith('func solve() {}');
  });

  it('does not undo into the next attempt once the host has moved to another draft', () => {
    const ref = boundEditor('func solveA() {}');
    const firstPersist = vi.fn();
    const props = {
      vim: false,
      persistDraft: firstPersist,
      setBlind: vi.fn(),
      fontSize: 14,
      setEditorPrefs: vi.fn(),
      draftViewRef: ref,
    };
    const { rerender } = renderHook(
      (hookProps: typeof props) => useCodeStudioRecallShortcuts(hookProps),
      { initialProps: props },
    );

    press('Backspace', { altKey: true });
    expect(firstPersist).toHaveBeenLastCalledWith('');
    const action = pushToast.mock.calls[0]?.[2] as { label: string; onClick: () => void };

    // The host stayed mounted and switched to another problem whose draft is
    // empty: same editor view, a new per-draft-key persistDraft.
    const nextPersist = vi.fn();
    rerender({ ...props, persistDraft: nextPersist });
    (ref.current!.state.doc as unknown as { text: string }).text = '';
    action.onClick();

    expect(firstPersist).toHaveBeenCalledTimes(1);
    expect(nextPersist).not.toHaveBeenCalled();
  });

  it('clears the draft only from inside the focused draft editor', () => {
    const ref = boundEditor();
    const { persistDraft } = mountShortcuts(ref);

    expect(press('Backspace', { altKey: true }).defaultPrevented).toBe(true);
    expect(persistDraft).toHaveBeenCalledWith('');

    persistDraft.mockClear();
    (document.activeElement as HTMLElement | null)?.blur();
    expect(press('Backspace', { altKey: true }).defaultPrevented).toBe(false);
    expect(persistDraft).not.toHaveBeenCalled();
  });

  it('still toggles blind mode with nothing focused while an editor is bound', () => {
    const ref = boundEditor();
    (document.activeElement as HTMLElement | null)?.blur();
    const { setBlind } = mountShortcuts(ref);

    press('Backslash');
    expect(setBlind).toHaveBeenCalledTimes(1);
  });
});
