// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleDialog } from './overlays';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ConsoleDialog layered Escape (F050)', () => {
  it('ignores Escape during IME composition and removes the document capture listener when empty', () => {
    const addSpy = vi.spyOn(document, 'addEventListener');
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const onClose = vi.fn();

    const { rerender } = render(
      <ConsoleDialog open title="Test dialog" onClose={onClose}>
        Body
      </ConsoleDialog>,
    );

    const keydownAdds = addSpy.mock.calls.filter(
      ([type, , capture]) => type === 'keydown' && capture === true,
    );
    expect(keydownAdds.length).toBeGreaterThanOrEqual(1);

    // Escape during IME composition (isComposing or Safari keyCode 229) must not close.
    const composingEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(composingEvent, 'isComposing', { value: true });
    document.dispatchEvent(composingEvent);

    const safariEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(safariEvent, 'keyCode', { value: 229 });
    document.dispatchEvent(safariEvent);
    expect(onClose).not.toHaveBeenCalled();

    // Real Escape closes the dialog.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Closing the last overlay removes the capture listener cleanly.
    rerender(
      <ConsoleDialog open={false} title="Test dialog" onClose={onClose}>
        Body
      </ConsoleDialog>,
    );
    const keydownRemoves = removeSpy.mock.calls.filter(
      ([type, , capture]) => type === 'keydown' && capture === true,
    );
    expect(keydownRemoves.length).toBeGreaterThanOrEqual(1);
  });
});
