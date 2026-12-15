/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeedbackPrompt } from '@linearbits/shared/feedback/FeedbackPrompt';
import { onOpenFeedback, type OpenFeedbackOptions } from '@linearbits/shared/feedback/feedbackBus';

const TARGET = { type: 'problem', id: 'two-sum', label: 'Two Sum' };

let unsubscribe: (() => void) | null = null;

function listen() {
  const listener = vi.fn<(options: OpenFeedbackOptions) => void>();
  act(() => {
    unsubscribe = onOpenFeedback(listener);
  });
  return listener;
}

afterEach(() => {
  cleanup();
  unsubscribe?.();
  unsubscribe = null;
});

describe('FeedbackPrompt', () => {
  it('renders nothing while no feedback launcher is listening', () => {
    const { container } = render(<FeedbackPrompt target={TARGET} />);
    expect(container.innerHTML).toBe('');
  });

  it('appears once the lazy host starts listening, and leaves when it goes', () => {
    render(<FeedbackPrompt target={TARGET} />);
    expect(screen.queryByRole('group', { name: 'Was this helpful?' })).toBeNull();
    listen();
    expect(screen.getByRole('group', { name: 'Was this helpful?' })).toBeTruthy();
    act(() => {
      unsubscribe?.();
      unsubscribe = null;
    });
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('opens praise about the target on a thumbs-up', () => {
    const listener = listen();
    render(<FeedbackPrompt target={TARGET} prompt="Was this problem clear?" />);
    const yes = screen.getByRole('button', { name: /Yes/ });
    fireEvent.click(yes);
    expect(listener).toHaveBeenCalledWith({
      kind: 'praise',
      target: TARGET,
      extra: { feedbackPrompt: 'up' },
    });
    expect(yes.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens an improvement on a thumbs-down, or the caller’s kind', () => {
    const listener = listen();
    const { rerender } = render(<FeedbackPrompt target={TARGET} />);
    fireEvent.click(screen.getByRole('button', { name: /No/ }));
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'improvement', target: TARGET }),
    );
    rerender(<FeedbackPrompt target={TARGET} kind="question" />);
    fireEvent.click(screen.getByRole('button', { name: /No/ }));
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'question' }));
  });

  it('files a bug about the target from "Report a problem"', () => {
    const listener = listen();
    render(<FeedbackPrompt target={TARGET} />);
    fireEvent.click(screen.getByRole('button', { name: 'Report a problem' }));
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bug', target: TARGET }));
  });

  it('drops a malformed target instead of sending one the server would discard', () => {
    const listener = listen();
    render(<FeedbackPrompt target={{ type: 'Bad Type', id: 'x' }} />);
    fireEvent.click(screen.getByRole('button', { name: /Yes/ }));
    expect(listener.mock.calls[0]?.[0].target).toBeUndefined();
  });
});
