/** @vitest-environment happy-dom */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const play = vi.hoisted(() => ({
  prevKey: null as string | null,
  currentKey: 'j' as string | null,
  keyPressCount: 1,
  error: false,
  lastMotionOk: true,
}));

vi.mock('../canvas/VimGameProvider', () => ({ useVimPlay: () => play }));

import { KeyboardHud } from './KeyboardHud';

const pulsing = () => document.querySelector('.dojo-key-feedback__combo--pressed') !== null;

describe('KeyboardHud', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('pulses again when the same key is pressed again', () => {
    vi.useFakeTimers();
    const { rerender } = render(<KeyboardHud />);
    expect(pulsing()).toBe(true);
    act(() => vi.advanceTimersByTime(300));
    expect(pulsing()).toBe(false);
    play.prevKey = 'j';
    play.keyPressCount = 2;
    rerender(<KeyboardHud />);
    expect(pulsing()).toBe(true);
  });
});
