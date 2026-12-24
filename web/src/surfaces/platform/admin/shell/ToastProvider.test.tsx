/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast as useSharedToast } from '@linearbits/sdk/ui';
import { ToastProvider, useToast, type ToastVariant } from './ToastProvider';

function Trigger({ message, variant }: { message: string; variant: ToastVariant }) {
  const { toast } = useToast();
  return (
    <button tabIndex={0} type="button" onClick={() => toast(message, variant)}>
      Fire {variant}
    </button>
  );
}

function renderToasts() {
  return render(
    <ToastProvider>
      <Trigger message="Saved" variant="good" />
      <Trigger message="Working" variant="info" />
      <Trigger message="duplicate key value violates unique constraint" variant="bad" />
    </ToastProvider>,
  );
}

describe('ToastProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // Failures never expire, so a burst of them stacked off the top of the screen.
  it('keeps only the newest few toasts on screen', () => {
    renderToasts();
    const fire = screen.getByRole('button', { name: 'Fire bad' });
    for (let i = 0; i < 6; i += 1) fireEvent.click(fire);
    expect(screen.getAllByRole('button', { name: 'Dismiss' })).toHaveLength(4);
  });

  it('cancels only its own expiry timers when unmounted', () => {
    const unrelated = vi.fn();
    setTimeout(unrelated, 5000);
    const view = renderToasts();
    fireEvent.click(screen.getByRole('button', { name: 'Fire good' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fire info' }));
    expect(vi.getTimerCount()).toBe(3);

    view.unmount();

    expect(vi.getTimerCount()).toBe(1);
    act(() => vi.advanceTimersByTime(5000));
    expect(unrelated).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the Undo a shared panel offers, and closes once it is used', () => {
    const undo = vi.fn();
    function Archive() {
      const shared = useSharedToast();
      return (
        <button
          tabIndex={0}
          type="button"
          onClick={() => shared.push('Archived', 'good', { label: 'Undo', onClick: undo })}
        >
          Archive
        </button>
      );
    }
    render(
      <ToastProvider>
        <Archive />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    act(() => vi.advanceTimersByTime(6000));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByText('Archived')).toBeNull();
  });

  it('cancels a timed toast when dismissed manually', () => {
    renderToasts();
    const pending = vi.getTimerCount();
    fireEvent.click(screen.getByRole('button', { name: 'Fire good' }));
    expect(vi.getTimerCount()).toBe(pending + 1);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(vi.getTimerCount()).toBe(pending);
    expect(screen.getByRole('status').textContent).toBe('');
  });

  // A live region has to exist before its content changes: a node that arrives
  // already carrying `role="status"` is announced unreliably, and this is the
  // only feedback channel every mutation in the console has.
  it('mutates a live region that is mounted before any message fires', () => {
    renderToasts();
    const region = screen.getByRole('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Fire good' }));

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(region.textContent).toContain('Saved');
  });

  // The server's own message surfaces nowhere else, and four seconds is not
  // long enough to read a constraint violation, let alone copy it.
  it('expires a success but keeps a failure until it is dismissed', () => {
    renderToasts();
    const region = screen.getByRole('status');

    fireEvent.click(screen.getByRole('button', { name: 'Fire good' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fire bad' }));
    act(() => vi.advanceTimersByTime(5000));

    expect(region.textContent).not.toContain('Saved');
    expect(region.textContent).toContain('duplicate key value violates unique constraint');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(region.textContent).toBe('');
  });
});
