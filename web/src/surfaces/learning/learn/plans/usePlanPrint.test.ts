// @vitest-environment happy-dom

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push }) }));

import { usePlanPrint } from './usePlanPrint';
import { closePlanPrintPreview, PLAN_PRINT_PREVIEW_ID } from './planPrintPreview';

afterEach(() => {
  closePlanPrintPreview();
  vi.restoreAllMocks();
  push.mockReset();
});

describe('usePlanPrint.reserve', () => {
  it('opens the popup synchronously and closes it on cancel', () => {
    const popup = {
      document: { open: vi.fn(), write: vi.fn(), close: vi.fn() },
      close: vi.fn(),
    };
    const open = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    const { result } = renderHook(() => usePlanPrint());
    const reserved = result.current.reserve();
    expect(open).toHaveBeenCalledOnce();
    expect(popup.document.write).toHaveBeenCalledOnce();
    reserved?.cancel();
    expect(popup.close).toHaveBeenCalledOnce();
  });

  it('opens an in-page preview when the popup is blocked', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const { result } = renderHook(() => usePlanPrint());
    const reserved = result.current.reserve();

    expect(reserved).not.toBeNull();
    expect(push).not.toHaveBeenCalled();
    const frame = document.querySelector<HTMLIFrameElement>(`#${PLAN_PRINT_PREVIEW_ID} iframe`);
    expect(frame?.srcdoc).toContain('Preparing your printable study pack');
    expect(frame?.srcdoc).not.toContain('window.print()');

    reserved?.print('plan', { title: 'Signal Sprint', notes: '', items: [] });
    await waitFor(() => expect(frame?.srcdoc).toContain('Signal Sprint — Study plan'));
    expect(frame?.srcdoc).not.toContain('onclick="window.print()"');
    const download = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === 'Download to print',
    );
    expect(download?.hasAttribute('disabled')).toBe(false);

    reserved?.cancel();
    expect(document.getElementById(PLAN_PRINT_PREVIEW_ID)).toBeNull();
  });

  it('keeps the current page when the browser hands back this window', () => {
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    vi.spyOn(window, 'open').mockReturnValue(window);
    const { result } = renderHook(() => usePlanPrint());
    const reserved = result.current.reserve();

    expect(close).not.toHaveBeenCalled();
    expect(document.getElementById(PLAN_PRINT_PREVIEW_ID)).not.toBeNull();
    reserved?.cancel();
    expect(document.getElementById(PLAN_PRINT_PREVIEW_ID)).toBeNull();
  });

  it('previews in the page when this document is framed', () => {
    const open = vi.spyOn(window, 'open');
    const frame = document.createElement('iframe');
    const descriptor = Object.getOwnPropertyDescriptor(window, 'frameElement');
    Object.defineProperty(window, 'frameElement', { configurable: true, get: () => frame });
    try {
      const { result } = renderHook(() => usePlanPrint());
      const reserved = result.current.reserve();

      expect(open).not.toHaveBeenCalled();
      expect(document.getElementById(PLAN_PRINT_PREVIEW_ID)).not.toBeNull();
      reserved?.cancel();
    } finally {
      if (descriptor) Object.defineProperty(window, 'frameElement', descriptor);
      else Reflect.deleteProperty(window, 'frameElement');
    }
  });
});
