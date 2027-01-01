// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveExternalProductUrl } from '@/lib/navigation/appRoute';
import { AppLauncherSlot } from './AppLauncherSlot';

describe('Core AppLauncherSlot', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('resolves external product URLs only when VITE_ISOLATED_PRODUCT_SHELLS is true', () => {
    expect(resolveExternalProductUrl('/learn/map')).toBeNull();

    vi.stubEnv('VITE_ISOLATED_PRODUCT_SHELLS', 'true');
    vi.stubEnv('VITE_LEARN_APP_URL', 'https://learn.linearbits.com');
    vi.stubEnv('VITE_ERP_APP_URL', 'https://erp.linearbits.com/');
    vi.stubEnv('VITE_JOBS_APP_URL', 'https://jobs.linearbits.com');

    expect(resolveExternalProductUrl('/learn/map?tab=1#top')).toBe(
      'https://learn.linearbits.com/learn/map?tab=1#top',
    );
    expect(resolveExternalProductUrl('/courses/algo')).toBe(
      'https://learn.linearbits.com/courses/algo',
    );
    expect(resolveExternalProductUrl('/erp/finance')).toBe(
      'https://erp.linearbits.com/erp/finance',
    );
    expect(resolveExternalProductUrl('/accept-invite/tok')).toBe(
      'https://erp.linearbits.com/accept-invite/tok',
    );
    expect(resolveExternalProductUrl('/jobs/postings')).toBe(
      'https://jobs.linearbits.com/jobs/postings',
    );
    expect(resolveExternalProductUrl('/r/room-1')).toBe('https://jobs.linearbits.com/r/room-1');
    expect(resolveExternalProductUrl('/pricing')).toBeNull();
    expect(resolveExternalProductUrl('/profile')).toBeNull();
  });

  it('opens switcher, fetches /api/config/apps, and invokes onOpen without importing ERP', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          apps: [
            { id: 'learn', label: 'Learn', href: '/learn', enabled: true },
            { id: 'erp', label: 'Linear ERP', href: '/erp', enabled: true },
            { id: 'jobs', label: 'Jobs', href: '/jobs', enabled: false },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const onOpen = vi.fn();
    render(<AppLauncherSlot onOpen={onOpen} />);

    fireEvent.click(screen.getByRole('button', { name: 'Open app switcher' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apps switcher' });
    expect(dialog).toBeTruthy();
    expect(dialog.parentElement).toBe(document.body);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Linear ERP' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Jobs' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Linear ERP' }));
    expect(onOpen).toHaveBeenCalledWith('/erp');
  });
});
