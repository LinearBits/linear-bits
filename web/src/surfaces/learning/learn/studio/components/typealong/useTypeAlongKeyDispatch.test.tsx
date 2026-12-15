/**
 * @vitest-environment happy-dom
 */
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/surfaces/collaboration/canvas', () => ({ useCanvasActionsOptional: () => null }));
vi.mock('./TypeAlongPacer', () => ({ TypeAlongPacer: () => null }));
vi.mock('./TypeAlongMinimap', () => ({ TypeAlongMinimap: () => null }));
vi.mock('./TypeAlongSectionProgress', () => ({ TypeAlongSectionProgress: () => null }));
vi.mock('./TypeAlongSummary', () => ({ TypeAlongSummary: () => null }));

import { defaultPrefs } from '@/store/typealong/typeAlongStats';
import {
  disposeSession,
  ensureSession,
  getPrefs,
  getSession,
  patchPrefs,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { TypeAlongSurface } from './TypeAlongSurface';
import {
  ENTER_NEXT_GRACE_MS,
  useTypeAlongKeyDispatch,
  useTypeAlongTextDispatch,
} from './useTypeAlongKeyDispatch';
import { useTypeAlongPaneSession } from './useTypeAlongPaneSession';

const SILENT = {
  click: () => {},
  error: () => {},
  combo: () => {},
  lineDone: () => {},
  finish: () => {},
};

function inputsFor(reference: string): TaSessionInputs {
  return {
    reference,
    lang: 'go',
    itemId: 'add',
    langIdx: 0,
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
  };
}

type KeyModifiers = Partial<{
  metaKey: boolean;
  altKey: boolean;
  code: string;
  repeat: boolean;
  nativeEvent: { isComposing: boolean };
}>;

function keyEvent(key: string, modifiers: KeyModifiers = {}) {
  return {
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    ...modifiers,
    preventDefault: vi.fn(),
    getModifierState: () => false,
  } as unknown as ReactKeyboardEvent<HTMLDivElement>;
}

function snapshot(id: string) {
  const session = getSession(id)!;
  return {
    cursor: session.state.cursor,
    mistakes: session.state.mistakes,
    combo: session.state.combo,
    done: session.state.done,
    scored: session.scored,
  };
}

/** Both sessions are seeded here — the pane hook only drives the one it is given. */
function mountBoth(reference: string, onNext?: { pane: () => void; surface: () => void }) {
  const inputs = inputsFor(reference);
  ensureSession('surface', inputs);
  ensureSession('pane', inputs);
  render(<TypeAlongSurface sessionId="surface" onNext={onNext?.surface} />);
  const pane = renderHook(() =>
    useTypeAlongPaneSession({
      sessionId: 'pane',
      enableStudioMaximize: false,
      onNext: onNext?.pane,
      prefs: getPrefs(),
      sound: SILENT,
      surfaceRef: { current: null },
    }),
  );
  const surface = screen.getByRole('textbox', { name: /type the code/i });
  const press = (key: string, modifiers?: Partial<{ metaKey: boolean }>) => {
    fireEvent.keyDown(surface, { key, ...modifiers });
    act(() => {
      pane.result.current.handleKeyDown(keyEvent(key, modifiers));
    });
  };
  return { press };
}

afterEach(() => {
  cleanup();
  disposeSession('surface');
  disposeSession('pane');
  patchPrefs(defaultPrefs());
});

describe('type-along key dispatch', () => {
  it('announces a single typo as "1 mistake" when the solution completes', () => {
    ensureSession('announce', inputsFor('ab'));
    const announce = vi.fn();
    const dispatch = renderHook(() =>
      useTypeAlongKeyDispatch({
        sessionId: 'announce',
        prefs: getPrefs(),
        sound: SILENT,
        announce,
      }),
    );
    act(() => {
      for (const key of ['a', 'x', 'b']) dispatch.result.current(keyEvent(key));
    });
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/, 1 mistake\.$/));
    disposeSession('announce');
  });

  it('drives the pane and the surface to the same state for one key sequence', () => {
    patchPrefs(defaultPrefs());
    const { press } = mountBoth('func add(a, b int) int {\n\treturn a + b\n}\n');

    for (const key of ['f', 'u', 'x', 'n', 'c', 'a', 'd', 'd', '(', 'a', ',', 'b']) {
      press(key);
    }

    expect(snapshot('pane')).toEqual(snapshot('surface'));
    expect(snapshot('pane').cursor).toBeGreaterThan(0);
    expect(snapshot('pane').mistakes).toBeGreaterThanOrEqual(1);
  });

  it('applies the shared edge rules on both surfaces', () => {
    const onNext = { pane: vi.fn(), surface: vi.fn() };
    patchPrefs({ ...defaultPrefs(), zen: true });
    const { press } = mountBoth('a\n', onNext);

    press('a', { metaKey: true });
    expect(snapshot('surface').cursor).toBe(0);
    expect(snapshot('pane').cursor).toBe(0);

    press('Escape');
    expect(getPrefs().zen).toBe(false);

    press('a');
    expect(snapshot('surface').done).toBe(true);
    expect(snapshot('pane')).toEqual(snapshot('surface'));
    expect(getSession('pane')?.summary).toBeTruthy();

    const later = performance.now() + ENTER_NEXT_GRACE_MS;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    press('Enter');
    expect(onNext.surface).toHaveBeenCalledTimes(1);
    expect(onNext.pane).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  function mountDispatch(reference: string, onNext?: () => void) {
    ensureSession('keys', inputsFor(reference));
    return renderHook(() =>
      useTypeAlongKeyDispatch({
        sessionId: 'keys',
        prefs: getPrefs(),
        sound: SILENT,
        onNext,
        announce: () => {},
      }),
    );
  }

  it('types macOS Option-composed glyphs but keeps Alt chords out', () => {
    const dispatch = mountDispatch('{@}');
    act(() => {
      // Windows/Linux Alt+F: the physical key's own letter is a chord.
      dispatch.result.current(keyEvent('f', { altKey: true, code: 'KeyF' }));
    });
    expect(getSession('keys')!.state.cursor).toBe(0);
    expect(getSession('keys')!.state.mistakes).toBe(0);
    act(() => {
      // German Mac: Option+8 → `{`, Option+L → `@`, Option+9 → `}`.
      dispatch.result.current(keyEvent('{', { altKey: true, code: 'Digit8' }));
      dispatch.result.current(keyEvent('@', { altKey: true, code: 'KeyL' }));
      dispatch.result.current(keyEvent('}', { altKey: true, code: 'Digit9' }));
    });
    expect(getSession('keys')!.state.done).toBe(true);
    expect(getSession('keys')!.state.mistakes).toBe(0);
    disposeSession('keys');
  });

  it('leaves a composing key to the input sink', () => {
    const dispatch = mountDispatch('ab');
    const e = keyEvent('a', { nativeEvent: { isComposing: true } });
    act(() => dispatch.result.current(e));
    expect(getSession('keys')!.state.cursor).toBe(0);
    expect(e.preventDefault).not.toHaveBeenCalled();
    disposeSession('keys');
  });

  it('ignores a stray or held Enter right after the last glyph', () => {
    const onNext = vi.fn();
    const dispatch = mountDispatch('a', onNext);
    act(() => dispatch.result.current(keyEvent('a')));
    expect(getSession('keys')!.summary).toBeTruthy();

    act(() => dispatch.result.current(keyEvent('Enter')));
    expect(onNext).not.toHaveBeenCalled();

    const later = performance.now() + ENTER_NEXT_GRACE_MS;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    act(() => dispatch.result.current(keyEvent('Enter', { repeat: true })));
    expect(onNext).not.toHaveBeenCalled();
    act(() => dispatch.result.current(keyEvent('Enter')));
    expect(onNext).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
    disposeSession('keys');
  });

  it('leaves Enter and Space on the Copy button to the button instead of the run', () => {
    ensureSession('surface', inputsFor('ab'));
    render(<TypeAlongSurface sessionId="surface" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    fireEvent.keyDown(surface, { key: 'a' });
    const before = snapshot('surface');
    const copy = screen.getByRole('button', { name: 'Copy code' });
    // Not cancelled, so the browser still turns the key into the button's click.
    expect(fireEvent.keyDown(copy, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(copy, { key: ' ' })).toBe(true);
    expect(snapshot('surface')).toEqual(before);
    fireEvent.keyDown(surface, { key: 'b' });
    expect(snapshot('surface').done).toBe(true);
  });

  it('keeps typing when Tab has moved focus onto the Copy button', () => {
    ensureSession('surface', inputsFor('ab'));
    render(<TypeAlongSurface sessionId="surface" />);
    const copy = screen.getByRole('button', { name: 'Copy code' });
    fireEvent.keyDown(copy, { key: 'a' });
    fireEvent.keyDown(copy, { key: 'b' });
    expect(snapshot('surface').done).toBe(true);
  });

  it('feeds text from the input sink glyph by glyph', () => {
    ensureSession('text', inputsFor('a{\n}'));
    const text = renderHook(() =>
      useTypeAlongTextDispatch({
        sessionId: 'text',
        prefs: getPrefs(),
        sound: SILENT,
        announce: () => {},
      }),
    );
    act(() => text.result.current('a{\r\n}'));
    expect(getSession('text')!.state.done).toBe(true);
    expect(getSession('text')!.state.mistakes).toBe(0);
    disposeSession('text');
  });

  it('routes soft-keyboard, dead-key and composed text through the hidden sink', () => {
    ensureSession('surface', inputsFor("x='~'"));
    render(<TypeAlongSurface sessionId="surface" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    const sink = screen.getByTestId('tal-input-sink') as HTMLTextAreaElement;
    expect(sink.getAttribute('aria-hidden')).toBe('true');

    // Android sends `Unidentified` keydowns; the glyph arrives as input.
    fireEvent.keyDown(sink, { key: 'Unidentified' });
    sink.value = 'x=';
    fireEvent.input(sink);
    expect(getSession('surface')!.state.cursor).toBe(2);
    expect(sink.value).toBe('');

    // A dead key on the surface hands focus to the sink for the composition.
    surface.focus();
    fireEvent.keyDown(surface, { key: 'Dead', code: 'Quote' });
    expect(document.activeElement).toBe(sink);
    fireEvent.compositionStart(sink);
    sink.value = "'";
    fireEvent.input(sink);
    expect(getSession('surface')!.state.cursor).toBe(2);
    fireEvent.compositionEnd(sink);
    expect(getSession('surface')!.state.cursor).toBe(3);
    // The desktop keyboard goes back to the labelled surface.
    expect(document.activeElement).toBe(surface);

    fireEvent.compositionStart(sink);
    sink.value = "~'";
    fireEvent.compositionEnd(sink);
    expect(getSession('surface')!.state.done).toBe(true);
    expect(getSession('surface')!.state.mistakes).toBe(0);
  });

  it('hands focus to the sink on a touch device so the soft keyboard opens', () => {
    const matchMedia = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation(
        (query: string) => ({ matches: query === '(pointer: coarse)' }) as MediaQueryList,
      );
    ensureSession('surface', inputsFor('a'));
    render(<TypeAlongSurface sessionId="surface" />);
    screen.getByRole('textbox', { name: /type the code/i }).focus();
    expect(document.activeElement).toBe(screen.getByTestId('tal-input-sink'));
    matchMedia.mockRestore();
  });
});
