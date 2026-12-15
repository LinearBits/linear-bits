// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PegRehearsal } from './PegRehearsal';
import { pegById } from './pegs';

const items = ['z', 'a', 'm'].map((id) => ({
  symbol: pegById(id)!.symbol,
  option: pegById(id)!.options[0]!,
}));
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
describe('guided sequence rehearsal', () => {
  it('plays in order at the selected pace, stops at the end and replays', () => {
    render(<PegRehearsal items={items} />);
    fireEvent.change(screen.getByLabelText('Seconds per picture'), { target: { value: '2' } });
    fireEvent.click(screen.getByText('Play sequence'));
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('A: Anchor');
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('M: Moon lamp');
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByText('Sequence complete')).toBeTruthy();
    fireEvent.click(screen.getByText('Replay sequence'));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Z: Zigzag bridge');
  });
  it('conceals answers until revealed, then hides the next one', () => {
    render(<PegRehearsal items={items} />);
    fireEvent.click(screen.getByLabelText('Picture-only recall'));
    expect(screen.queryByText('Zigzag bridge')).toBeNull();
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Picture 1');
    fireEvent.click(screen.getByText('Reveal answer'));
    expect(screen.getByText('Zigzag bridge')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next picture'));
    expect(screen.queryByText('Anchor')).toBeNull();
  });
  it('stacks repeated letters as distinct cards', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const book = ['b', 'o', 'o', 'k'].map((id) => ({
      symbol: pegById(id)!.symbol,
      option: pegById(id)!.options[0]!,
    }));
    render(<PegRehearsal items={book} />);
    expect(document.querySelectorAll('.peg-rehearsal-deck__back')).toHaveLength(3);
    fireEvent.click(screen.getByLabelText('Next picture'));
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^O: /);
    expect(document.querySelectorAll('.peg-rehearsal-deck__back')).toHaveLength(2);
    expect(error.mock.calls.some(([message]) => String(message).includes('same key'))).toBe(false);
    error.mockRestore();
  });
  it('pauses when the parent panel is hidden or a manual step is used', () => {
    const { rerender } = render(<PegRehearsal items={items} />);
    fireEvent.click(screen.getByText('Play sequence'));
    rerender(<PegRehearsal items={items} active={false} />);
    act(() => vi.advanceTimersByTime(20000));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Z: Zigzag bridge');
    expect(document.querySelectorAll('.peg-plate')).toHaveLength(0);
    rerender(<PegRehearsal items={items} active />);
    expect(document.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Play sequence'));
    fireEvent.click(screen.getByLabelText('Next picture'));
    act(() => vi.advanceTimersByTime(20000));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('A: Anchor');
  });
  it('keeps keyboard focus on Next and Previous at either end of the deck', () => {
    render(<PegRehearsal items={items} />);
    const next = screen.getByLabelText('Next picture');
    next.focus();
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('M: Moon lamp');
    // `disabled` would drop the focus to <body> on the last picture.
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('M: Moon lamp');

    const previous = screen.getByLabelText('Previous picture');
    previous.focus();
    fireEvent.click(previous);
    fireEvent.click(previous);
    expect(previous.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(previous);
  });
  it('clamps to the last picture when the sequence shrinks under it', () => {
    const { rerender } = render(<PegRehearsal items={items} />);
    fireEvent.click(screen.getByLabelText('Next picture'));
    fireEvent.click(screen.getByLabelText('Next picture'));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('M: Moon lamp');
    rerender(<PegRehearsal items={items.slice(0, 1)} />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Z: Zigzag bridge');
  });
});
