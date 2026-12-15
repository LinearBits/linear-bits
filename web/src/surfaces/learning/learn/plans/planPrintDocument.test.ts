// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { planPrintHostAllowsPopup, writePlanPrintDocument } from './planPrintDocument';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function popupWindow(overrides: Record<string, unknown> = {}): Window {
  const listeners = new Map<string, Array<() => void>>();
  const popup = {
    closed: false,
    location: { href: 'about:blank', replace: vi.fn() },
    document: {
      readyState: 'complete',
      open: vi.fn(),
      write: vi.fn(),
      close: vi.fn(),
      getElementById: vi.fn(() => ({ id: 'linear-print-root' })),
    },
    addEventListener: vi.fn((type: string, listener: () => void) => {
      const bucket = listeners.get(type) ?? [];
      bucket.push(listener);
      listeners.set(type, bucket);
    }),
    removeEventListener: vi.fn(),
    dispatch: (type: string) => {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    ...overrides,
  };
  return popup as unknown as Window;
}

describe('writePlanPrintDocument', () => {
  it('writes the pack into the blank tab without navigating it', () => {
    const popup = popupWindow();
    const replace = popup.location.replace as ReturnType<typeof vi.fn>;

    expect(writePlanPrintDocument(popup, '<body><h1>Study plan</h1></body>')).toBe(true);

    expect(replace).not.toHaveBeenCalled();
    expect(popup.document.write).toHaveBeenCalledOnce();
    expect(popup.document.write).toHaveBeenCalledWith(
      expect.stringContaining('id="linear-print-root"'),
    );
    expect(popup.document.write).toHaveBeenCalledWith(expect.stringContaining('Study plan'));
  });

  it('waits until about:blank finishes loading so that load cannot wipe the pack', () => {
    const popup = popupWindow({
      document: {
        readyState: 'loading',
        open: vi.fn(),
        write: vi.fn(),
        close: vi.fn(),
        getElementById: vi.fn(() => null),
      },
    });

    expect(writePlanPrintDocument(popup, '<body><h1>Study plan</h1></body>')).toBe(true);
    expect(popup.document.write).not.toHaveBeenCalled();

    (popup as unknown as { dispatch: (type: string) => void }).dispatch('load');

    expect(popup.document.write).toHaveBeenCalledOnce();
    expect(popup.document.write).toHaveBeenCalledWith(expect.stringContaining('Study plan'));
    expect(popup.location.replace).not.toHaveBeenCalled();
  });

  it('does not let an earlier blank-tab load overwrite a newer pack', () => {
    const popup = popupWindow({
      document: {
        readyState: 'loading',
        open: vi.fn(),
        write: vi.fn(),
        close: vi.fn(),
        getElementById: vi.fn(() => null),
      },
    });

    writePlanPrintDocument(popup, '<body><h1>Preparing</h1></body>');
    (popup.document as { readyState: string }).readyState = 'complete';
    writePlanPrintDocument(popup, '<body><h1>Study plan</h1></body>');
    (popup as unknown as { dispatch: (type: string) => void }).dispatch('load');

    const writes = (popup.document.write as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0] as string,
    );
    expect(writes.some((html) => html.includes('Study plan'))).toBe(true);
    expect(writes.at(-1)).toContain('Study plan');
    expect(writes.at(-1)).not.toContain('Preparing');
  });

  it('writes the document when the tab cannot be navigated', () => {
    const write = vi.fn();
    const popup = {
      closed: false,
      document: { open: vi.fn(), write, close: vi.fn() },
    } as unknown as Window;

    expect(writePlanPrintDocument(popup, '<body><h1>Study plan</h1></body>')).toBe(true);
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0]?.[0]).toContain('id="linear-print-root"');
    expect(write.mock.calls[0]?.[0]).toContain('Study plan');
  });

  it('refuses to write into the page that opened the pack', () => {
    expect(writePlanPrintDocument(window, '<body><h1>Study plan</h1></body>')).toBe(false);
  });
});

describe('planPrintHostAllowsPopup', () => {
  it('rejects a framed host so window.open cannot replace the page', () => {
    const framed = { self: {}, top: {}, frameElement: null } as unknown as Window;
    expect(planPrintHostAllowsPopup(framed)).toBe(false);
    expect(planPrintHostAllowsPopup(window)).toBe(true);
  });

  it('rejects Cursor’s browser so window.open cannot leave a blank tab', () => {
    const cursor = {
      frameElement: null,
      navigator: { userAgent: 'Mozilla/5.0 Cursor/3.24.18 Chrome/148.0 Electron/42' },
    } as unknown as Window;
    (cursor as unknown as { self: Window; top: Window }).self = cursor;
    (cursor as unknown as { top: Window }).top = cursor;
    expect(planPrintHostAllowsPopup(cursor)).toBe(false);
  });
});
