/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useHoverPeek } from './useHoverPeek';

function Harness({ disabled = false }: { disabled?: boolean }) {
  const peek = useHoverPeek({ title: 'Preview', disabled, render: () => <p>Live output</p> });
  return (
    <>
      <button type="button" tabIndex={0} {...peek.anchorProps}>
        Export
      </button>
      {peek.node}
    </>
  );
}

const hover = (pointerType = 'mouse') =>
  fireEvent.pointerEnter(screen.getByRole('button', { name: 'Export' }), { pointerType });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useHoverPeek', () => {
  it('opens after the pointer rests, and describes the button', () => {
    render(<Harness />);
    hover();
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(400));
    expect(screen.getByRole('tooltip').textContent).toContain('Live output');
    expect(screen.getByRole('button', { name: 'Export' }).getAttribute('aria-describedby')).toBe(
      screen.getByRole('tooltip').id,
    );
  });

  it('closes on leave, on press and on Escape', () => {
    render(<Harness />);
    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.pointerLeave(screen.getByRole('button', { name: 'Export' }));
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole('tooltip')).toBeNull();

    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Export' }));
    expect(screen.queryByRole('tooltip')).toBeNull();

    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('stays shut for touch and while disabled', () => {
    const { rerender } = render(<Harness />);
    hover('touch');
    act(() => vi.advanceTimersByTime(400));
    expect(screen.queryByRole('tooltip')).toBeNull();

    rerender(<Harness disabled />);
    hover();
    act(() => vi.advanceTimersByTime(400));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('stays open on a scroll that does not move, and closes when the page does', () => {
    render(<Harness />);
    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.scroll(document);
    expect(screen.getByRole('tooltip')).toBeTruthy();

    const previous = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 40 });
    try {
      fireEvent.scroll(document);
      expect(screen.queryByRole('tooltip')).toBeNull();
    } finally {
      if (previous) Object.defineProperty(window, 'scrollY', previous);
      else Reflect.deleteProperty(window, 'scrollY');
    }
  });

  it('closes when the wheel moves, even before the offset changes', () => {
    render(<Harness />);
    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.wheel(window);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('stays open while the pointer moves onto the preview', () => {
    render(<Harness />);
    hover();
    act(() => vi.advanceTimersByTime(400));
    fireEvent.pointerLeave(screen.getByRole('button', { name: 'Export' }));
    fireEvent.pointerEnter(screen.getByRole('tooltip'));
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByRole('tooltip')).toBeTruthy();
  });
});
