// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@linearbits/shared/browser/clipboard', () => ({
  writeClipboardText: vi.fn(async () => {}),
}));

import { JsonBlock } from './JsonBlock';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('JsonBlock copy', () => {
  it('keeps "Copied" for the full window after a second click, with no timer left on unmount', async () => {
    vi.useFakeTimers();
    const { unmount } = render(<JsonBlock value={{ a: 1 }} />);
    const button = () => screen.getByRole('button');
    await act(async () => fireEvent.click(button()));
    await act(async () => vi.advanceTimersByTime(1000));
    await act(async () => fireEvent.click(button()));
    await act(async () => vi.advanceTimersByTime(1000));
    expect(button().getAttribute('aria-label')).toBe('Copied JSON');
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
