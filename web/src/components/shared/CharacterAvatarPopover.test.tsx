/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CharacterAvatarPopover } from './CharacterAvatarPopover';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CharacterAvatarPopover', () => {
  it("adds its card to the caller's aria-describedby while open, and gives it back on close", () => {
    vi.useFakeTimers();
    render(
      <>
        <p id="hint">Your guide</p>
        <CharacterAvatarPopover
          name="Ada"
          description="Keeps the index tidy."
          aria-describedby="hint"
          data-testid="face"
        >
          A
        </CharacterAvatarPopover>
      </>,
    );
    const face = screen.getByTestId('face');
    fireEvent.mouseEnter(face);
    act(() => void vi.runAllTimers());
    const tooltip = screen.getByRole('tooltip');
    expect(face.getAttribute('aria-describedby')).toBe(`hint ${tooltip.id}`);

    fireEvent.mouseLeave(face);
    expect(face.getAttribute('aria-describedby')).toBe('hint');
  });
});
