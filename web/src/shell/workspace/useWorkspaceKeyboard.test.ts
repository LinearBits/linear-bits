import { describe, expect, it } from 'vitest';
import {
  resolveWorkspaceKeyboardAction,
  type WorkspaceKeyboardSnapshot,
} from './useWorkspaceKeyboard';

describe('resolveWorkspaceKeyboardAction', () => {
  function action(overrides: Partial<WorkspaceKeyboardSnapshot> = {}) {
    return resolveWorkspaceKeyboardAction({
      key: 'ArrowRight',
      mode: 'play',
      present: false,
      helpOpen: false,
      paletteOpen: false,
      ...overrides,
    });
  }

  it('refuses transport keys while a host or instructor drives playback', () => {
    // The transport bars already render read-only in this state. The keyboard
    // did not, so Space and the arrows still drove the frame player and the
    // classroom "instructor drives playback" lock was decoration.
    for (const key of ['ArrowRight', 'ArrowLeft', ' ', 'Home', 'End']) {
      expect(action({ key, playbackReadOnly: true })).toBe('none');
    }
    expect(action({ key: 'ArrowRight', playbackReadOnly: false })).toBe('next-frame');
    expect(action({ key: ' ', playbackReadOnly: false })).toBe('toggle-play');
  });

  it('defers command palette toggle to GlobalSearchHost', () => {
    expect(action({ key: 'k', metaKey: true, editableTarget: true })).toBe('none');
    expect(action({ key: 'k', metaKey: true })).toBe('none');
  });

  it('leaves browser chords (copy, find, history) to the browser', () => {
    expect(action({ key: 'c', metaKey: true })).toBe('none');
    expect(action({ key: 'c', ctrlKey: true })).toBe('none');
    expect(action({ key: 'f', metaKey: true })).toBe('none');
    expect(action({ key: '[', metaKey: true, hasSiblingNav: true })).toBe('none');
    expect(action({ key: 'ArrowLeft', altKey: true })).toBe('none');
    // AltGr (Ctrl+Alt) is how many keyboard layouts type the bracket itself.
    expect(action({ key: '[', ctrlKey: true, altKey: true, hasSiblingNav: true })).toBe(
      'prev-problem',
    );
    expect(action({ key: 'c' })).toBe('toggle-focus-canvas');
  });

  it('closes the topmost overlay before presentation mode', () => {
    expect(action({ key: 'Escape', paletteOpen: true, helpOpen: true, present: true })).toBe(
      'close-palette',
    );
    expect(action({ key: 'Escape', helpOpen: true, present: true })).toBe('close-help');
    expect(action({ key: 'Escape', present: true })).toBe('exit-presentation');
  });

  it('blocks workspace transport while overlays are open', () => {
    expect(action({ key: 'ArrowRight', paletteOpen: true })).toBe('none');
    expect(action({ key: 'ArrowRight', helpOpen: true })).toBe('none');
  });

  it('leaves keyboard input inside modal games to the active game', () => {
    expect(action({ key: 'ArrowRight', modalTarget: true })).toBe('none');
    expect(action({ key: 'F', modalTarget: true })).toBe('none');
    expect(action({ key: '?', modalTarget: true })).toBe('none');
  });

  it('still closes the shortcuts overlay from inside its own modal', () => {
    expect(action({ key: '?', helpOpen: true, modalTarget: true })).toBe('close-help');
    expect(action({ key: 'Escape', helpOpen: true, modalTarget: true })).toBe('close-help');
    // Other keys stay with the modal even while help is open.
    expect(action({ key: 'ArrowRight', helpOpen: true, modalTarget: true })).toBe('none');
  });

  it('routes transport keys outside learn mode only', () => {
    expect(action({ key: 'ArrowRight', mode: 'play' })).toBe('next-frame');
    expect(action({ key: 'ArrowLeft', mode: 'play' })).toBe('prev-frame');
    // Learn mode leaves ← / → for ProblemPagerKeys (problem paging), not frames.
    expect(action({ key: 'ArrowRight', mode: 'learn', hasSiblingNav: true })).toBe('none');
    expect(action({ key: 'ArrowLeft', mode: 'learn', hasSiblingNav: true })).toBe('none');
  });

  it('routes help and presentation shortcuts', () => {
    expect(action({ key: '?' })).toBe('toggle-help');
    expect(action({ key: '?', helpOpen: true })).toBe('close-help');
    expect(action({ key: 'F' })).toBe('toggle-present');
  });

  it('does not enter presentation on hub browse; still exits when already present', () => {
    expect(action({ key: 'F', canEnterPresent: false })).toBe('none');
    expect(action({ key: 'F', canEnterPresent: false, present: true })).toBe('toggle-present');
  });

  it('routes the advertised canvas focus shortcut', () => {
    expect(action({ key: 'C' })).toBe('toggle-focus-canvas');
    expect(action({ key: 'c', editableTarget: true })).toBe('none');
    expect(action({ key: 'C', canEnterPresent: false })).toBe('none');
  });

  it('routes sibling problem navigation when available', () => {
    expect(action({ key: '[', mode: 'learn', hasSiblingNav: true })).toBe('prev-problem');
    expect(action({ key: ']', mode: 'play', hasSiblingNav: true })).toBe('next-problem');
    expect(action({ key: '[', hasSiblingNav: false })).toBe('none');
  });

  it('blocks sibling navigation in editable targets and overlays', () => {
    expect(action({ key: '[', hasSiblingNav: true, editableTarget: true })).toBe('none');
    expect(action({ key: ']', hasSiblingNav: true, paletteOpen: true })).toBe('none');
    expect(action({ key: '[', hasSiblingNav: true, helpOpen: true })).toBe('none');
  });
});
