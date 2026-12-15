/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { onPageHidden } from './onPageHidden';

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
}

describe('onPageHidden', () => {
  it('fires on pagehide as final and on hidden as non-final, then stops after dispose', () => {
    const handler = vi.fn();
    const dispose = onPageHidden(handler);

    window.dispatchEvent(new Event('pagehide'));
    expect(handler).toHaveBeenLastCalledWith({ final: true });

    setVisibility('hidden');
    try {
      document.dispatchEvent(new Event('visibilitychange'));
      expect(handler).toHaveBeenLastCalledWith({ final: false });

      setVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(handler).toHaveBeenCalledTimes(2);

      dispose();
      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
      expect(handler).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});
