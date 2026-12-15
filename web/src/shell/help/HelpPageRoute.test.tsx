/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const bus = vi.hoisted(() => {
  let available = true;
  const listeners = new Set<(available: boolean) => void>();
  return {
    openFeedbackDialog: vi.fn(),
    isFeedbackAvailable: vi.fn(() => available),
    subscribeFeedbackAvailability: vi.fn((listener: (available: boolean) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    setAvailable(next: boolean) {
      available = next;
      for (const listener of listeners) listener(next);
    },
  };
});
vi.mock('@linearbits/shared/feedback/feedbackBus', () => bus);
vi.mock('@/surfaces/marketing/pages/PageView', () => ({
  PageView: ({ slug }: { slug: string }) => <div data-testid="page-view">{slug}</div>,
}));

import { HelpPage, isRefundRequestPath } from './HelpPageRoute';

describe('HelpPage', () => {
  afterEach(() => {
    cleanup();
    bus.setAvailable(true);
    bus.openFeedbackDialog.mockClear();
    window.history.replaceState(null, '', '/');
  });

  it('renders the seeded help page and leaves the feedback dialog closed', () => {
    window.history.replaceState(null, '', '/help');
    const { getByTestId } = render(<HelpPage />);
    expect(getByTestId('page-view').textContent).toBe('help');
    expect(bus.openFeedbackDialog).not.toHaveBeenCalled();
  });

  it('opens the refund request form at /help/refund', () => {
    window.history.replaceState(null, '', '/help/refund');
    render(<HelpPage />);
    expect(bus.openFeedbackDialog).toHaveBeenCalledTimes(1);
    expect(bus.openFeedbackDialog.mock.calls[0]?.[0]).toMatchObject({ kind: 'refund' });
    expect(bus.openFeedbackDialog.mock.calls[0]?.[0]).not.toHaveProperty('message');
  });

  it('waits for the feedback widget before opening a cold refund deep link', () => {
    bus.setAvailable(false);
    window.history.replaceState(null, '', '/help/refund');
    render(<HelpPage />);
    expect(bus.openFeedbackDialog).not.toHaveBeenCalled();

    act(() => bus.setAvailable(true));
    expect(bus.openFeedbackDialog).toHaveBeenCalledTimes(1);
    act(() => bus.setAvailable(true));
    expect(bus.openFeedbackDialog).toHaveBeenCalledTimes(1);
  });

  it('opens the refund form when navigating from Help without remounting', () => {
    window.history.replaceState(null, '', '/help');
    const view = render(<HelpPage />);
    window.history.replaceState(null, '', '/help/refund');
    view.rerender(<HelpPage />);
    expect(bus.openFeedbackDialog).toHaveBeenCalledTimes(1);
  });

  it('recognises only the refund child path', () => {
    expect(isRefundRequestPath('/help/refund')).toBe(true);
    expect(isRefundRequestPath('/help/refund/')).toBe(true);
    expect(isRefundRequestPath('/help')).toBe(false);
    expect(isRefundRequestPath('/help/other')).toBe(false);
  });
});
