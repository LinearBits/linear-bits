/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast } from './ToastProvider';

function ConsumerComponent() {
  const toast = useToast();
  return (
    <div>
      <button tabIndex={0} onClick={() => toast.push('Default info notification')}>
        Push Info
      </button>
      <button tabIndex={0} onClick={() => toast.push('Success update', 'success')}>
        Push Success
      </button>
      <button tabIndex={0} onClick={() => toast.push('Warning notice', 'warn')}>
        Push Warn
      </button>
      <button tabIndex={0} onClick={() => toast.push('Failure error', 'bad')}>
        Push Error
      </button>
      <button tabIndex={0} onClick={() => toast.push('First')}>
        Push 1
      </button>
      <button tabIndex={0} onClick={() => toast.push('Second')}>
        Push 2
      </button>
      <button tabIndex={0} onClick={() => toast.push('Third')}>
        Push 3
      </button>
      <button tabIndex={0} onClick={() => toast.push('Fourth')}>
        Push 4
      </button>
    </div>
  );
}

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    });
    cleanup();
  });

  it('renders pushed toast with message, dismiss button, and countdown bar', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    expect(screen.getByText('Default info notification')).toBeTruthy();
    expect(screen.getByTestId('toast-item').classList.contains('bg-panel')).toBe(true);
    expect(screen.getByTestId('toast-progress')).toBeTruthy();
    expect(screen.getByLabelText('Dismiss notification')).toBeTruthy();
  });

  it('renders distinct tones and icons: success, warn, error', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Success'));
    fireEvent.click(screen.getByText('Push Warn'));
    fireEvent.click(screen.getByText('Push Error'));

    const items = screen.getAllByTestId('toast-item');
    expect(items).toHaveLength(3);
    expect(items[0]?.getAttribute('data-tone')).toBe('success');
    expect(items[1]?.getAttribute('data-tone')).toBe('warn');
    expect(items[2]?.getAttribute('data-tone')).toBe('bad');
    for (const item of items) expect(item.classList.contains('bg-panel')).toBe(true);
  });

  it('enforces max 3 toasts queue limit, evicting the oldest', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push 1'));
    fireEvent.click(screen.getByText('Push 2'));
    fireEvent.click(screen.getByText('Push 3'));
    expect(screen.getAllByTestId('toast-item')).toHaveLength(3);
    expect(screen.getByText('First')).toBeTruthy();

    fireEvent.click(screen.getByText('Push 4'));
    const items = screen.getAllByTestId('toast-item');
    expect(items).toHaveLength(3);
    // 'First' should have been evicted
    expect(screen.queryByText('First')).toBeNull();
    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.getByText('Third')).toBeTruthy();
    expect(screen.getByText('Fourth')).toBeTruthy();
  });

  it('dismisses toast on close button click', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    expect(screen.getByText('Default info notification')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Dismiss notification'));
    expect(screen.queryByText('Default info notification')).toBeNull();
  });

  it('dismisses toast via horizontal swipe gesture past threshold', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    const item = screen.getByTestId('toast-item');

    // Simulate swipe: pointer down at x=100, move to x=220 (delta = 120 > 80), pointer up
    fireEvent.pointerDown(item, { clientX: 100, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(item, { clientX: 220 });
    fireEvent.pointerUp(item, { clientX: 220 });

    expect(screen.queryByText('Default info notification')).toBeNull();
  });

  it('does not capture a press that starts on the Dismiss button', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    const item = screen.getByTestId('toast-item');
    const capture = vi.fn();
    item.setPointerCapture = capture;

    fireEvent.pointerDown(screen.getByLabelText('Dismiss notification'), {
      clientX: 100,
      button: 0,
      pointerType: 'mouse',
    });
    expect(capture).not.toHaveBeenCalled();
    fireEvent.pointerDown(item, { clientX: 100, button: 0, pointerType: 'mouse' });
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('does not dismiss on small drag below threshold', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    const item = screen.getByTestId('toast-item');

    fireEvent.pointerDown(item, { clientX: 100, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(item, { clientX: 120 }); // delta = 20 < 80
    fireEvent.pointerUp(item, { clientX: 120 });

    expect(screen.getByText('Default info notification')).toBeTruthy();
  });

  it('pauses timer on pointer enter and resumes on pointer leave', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    const container = screen.getByLabelText('Dismiss notification').closest('.ph-no-capture')!;

    // Hover pauses
    fireEvent.pointerEnter(container);
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    // Should still be present because timer was held
    expect(screen.getByText('Default info notification')).toBeTruthy();

    // Leave resumes
    fireEvent.pointerLeave(container);
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.queryByText('Default info notification')).toBeNull();
  });

  it('releases the focus hold when the focused toast is dismissed', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push 1'));
    const dismiss = screen.getByLabelText('Dismiss notification') as HTMLButtonElement;
    act(() => {
      dismiss.focus();
    });
    fireEvent.click(dismiss);
    expect(screen.queryByText('First')).toBeNull();

    fireEvent.click(screen.getByText('Push 2'));
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.queryByText('Second')).toBeNull();
  });

  it('drops the hover hold once the hovered stack is emptied without a pointerleave', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push 1'));
    fireEvent.click(screen.getByText('Push 2'));
    const container = screen
      .getAllByLabelText('Dismiss notification')[0]!
      .closest('.ph-no-capture')!;
    fireEvent.pointerEnter(container);
    fireEvent.click(screen.getByRole('button', { name: /Clear all \(2\)/i }));
    expect(screen.queryAllByTestId('toast-item')).toHaveLength(0);

    fireEvent.click(screen.getByText('Push 3'));
    expect(screen.queryByTestId('toast-paused-indicator')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.queryByText('Third')).toBeNull();
  });

  it('renders and invokes toast action button', () => {
    const handleAction = vi.fn();
    function ActionConsumer() {
      const toast = useToast();
      return (
        <button
          tabIndex={0}
          onClick={() =>
            toast.push('Item deleted', 'info', {
              label: 'Undo',
              onClick: handleAction,
            })
          }
        >
          Push with Action
        </button>
      );
    }

    render(
      <ToastProvider>
        <ActionConsumer />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push with Action'));
    expect(screen.getByText('Item deleted')).toBeTruthy();
    const actionBtn = screen.getByText('Undo');
    expect(actionBtn).toBeTruthy();
    fireEvent.click(actionBtn);
    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Item deleted')).toBeNull();
  });

  it('supports Clear all when multiple toasts are stacked', () => {
    render(
      <ToastProvider>
        <ConsumerComponent />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByText('Push Info'));
    fireEvent.click(screen.getByText('Push Success'));
    const clearAll = screen.getByRole('button', { name: /Clear all \(2\)/i });
    fireEvent.click(clearAll);
    expect(screen.queryAllByTestId('toast-item')).toHaveLength(0);
  });
});
