// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppLauncherSlot } from './AppLauncherSlot';

describe('Core AppLauncherSlot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
    expect(await screen.findByRole('dialog', { name: 'Apps switcher' })).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Linear ERP' })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Jobs' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Linear ERP' }));
    expect(onOpen).toHaveBeenCalledWith('/erp');
  });
});
