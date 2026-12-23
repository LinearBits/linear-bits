// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibraryHoverCard } from './LibraryHoverCard';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('LibraryHoverCard', () => {
  it('describes its focusable trigger while the card shows', () => {
    vi.useFakeTimers();
    render(
      <LibraryHoverCard content={<p>Filter the table to Arrays</p>}>
        <button tabIndex={0} type="button">
          Arrays
        </button>
      </LibraryHoverCard>,
    );
    const trigger = screen.getByRole('button', { name: 'Arrays' });
    fireEvent.focus(trigger);
    act(() => {
      vi.runAllTimers();
    });
    const card = screen.getByRole('tooltip');
    expect(trigger.getAttribute('aria-describedby')).toBe(card.id);

    fireEvent.blur(trigger);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger.hasAttribute('aria-describedby')).toBe(false);
  });
});
