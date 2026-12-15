/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StudioResourcesPage } from './StudioResourcesPage';

function sharedLibrary() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body =
      url.endsWith('/api/admin/youtube/resources') && (init?.method ?? 'GET') === 'GET'
        ? { resources: [], seededAt: '2026-11-01T00:00:00Z', persisted: 'database' }
        : { error: 'missing' };
    return new Response(JSON.stringify(body), {
      status: 'error' in body ? 404 : 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

describe('Studio resource library leave guard', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('hands the host a guard that asks only while the link form holds edits', async () => {
    vi.stubGlobal('fetch', sharedLibrary());
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    let guard: (() => boolean) | null = null;
    const onLeaveGuardChange = vi.fn((next: (() => boolean) | null) => {
      guard = next;
    });
    const view = render(<StudioResourcesPage onLeaveGuardChange={onLeaveGuardChange} />);
    expect(await screen.findByText('Saved in the studio database')).toBeTruthy();

    const ask = () => (guard as (() => boolean) | null)?.();
    expect(ask()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }));
    fireEvent.change(screen.getByLabelText('Resource name'), { target: { value: 'Coverr' } });
    expect(ask()).toBe(false);
    expect(confirm).toHaveBeenCalledWith('Discard your changes to this link?');

    confirm.mockReturnValue(true);
    expect(ask()).toBe(true);

    view.unmount();
    expect(onLeaveGuardChange).toHaveBeenLastCalledWith(null);
  });
});
