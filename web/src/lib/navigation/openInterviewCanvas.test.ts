/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openInterviewCanvasTab } from '@/lib/navigation/openInterviewCanvas';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('openInterviewCanvasTab', () => {
  it('keeps this tab where it is when the new tab opens, and cuts its opener', () => {
    const tab = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);

    openInterviewCanvasTab();

    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[2]).toBeUndefined();
    expect(assign).not.toHaveBeenCalled();
    expect(tab.opener).toBeNull();
  });

  it('falls back to this tab when the popup is blocked', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);

    openInterviewCanvasTab();

    expect(assign).toHaveBeenCalledTimes(1);
  });
});
