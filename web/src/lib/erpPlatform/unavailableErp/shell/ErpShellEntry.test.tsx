// @vitest-environment happy-dom
import { render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExtensionAccessProvider } from '@/lib/extensions/access';
import {
  resetAppSidebarPrefsForTests,
  setAppSidebarBehavior,
  useAppSidebarBehavior,
} from '@/store/user-prefs/appSidebarPrefs';
import { AppLauncherEntry, ErpSidebarEntry } from './ErpShellEntry';

afterEach(() => {
  localStorage.clear();
  resetAppSidebarPrefsForTests();
});

describe('Community workspace sidebar', () => {
  it('supports Supabase 3-mode Sidebar control and auto-collapses pinned mode on immersive pages', () => {
    setAppSidebarBehavior('open');
    function Sidebar({ defaultCollapsed = false }) {
      const fallbackBehavior = useAppSidebarBehavior();
      return (
        <ErpSidebarEntry defaultCollapsed={defaultCollapsed} fallbackBehavior={fallbackBehavior} />
      );
    }
    const { rerender } = render(<Sidebar />);
    const aside = () => screen.getByRole('complementary', { name: 'Workspace' });
    expect(aside().hasAttribute('data-collapsed')).toBe(false);

    rerender(<Sidebar defaultCollapsed />);
    expect(aside().hasAttribute('data-collapsed')).toBe(true);
    expect(aside().getAttribute('data-behavior')).toBe('expandable');

    // Bottom Supabase Sidebar control switches persisted mode.
    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Collapsed/ }));
    expect(aside().getAttribute('data-behavior')).toBe('closed');

    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Expanded/ }));
    rerender(<Sidebar />);
    expect(aside().hasAttribute('data-collapsed')).toBe(false);
  });
});

describe('Personal & Community AppLauncherEntry', () => {
  it('opens the 9-dots app switcher and launches selected core or module routes', async () => {
    const onOpen = vi.fn();
    render(<AppLauncherEntry onOpen={onOpen} />);

    fireEvent.click(screen.getByRole('button', { name: 'Open app switcher' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apps switcher' });
    expect(dialog).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Learn' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Jobs' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /All Apps & Extensions/i }));
    await waitFor(() => {
      expect(onOpen).toHaveBeenCalledWith('/ext');
    });
  });

  it('filters core apps and modules by ExtensionAccessProvider flags, viewer access, and deduped routes', async () => {
    render(
      <ExtensionAccessProvider
        value={{
          viewer: { signedIn: true, staff: false, adminTier: false, jobs: false },
          isFlagEnabled: (key) => key !== 'interview',
        }}
      >
        <AppLauncherEntry onOpen={vi.fn()} />
      </ExtensionAccessProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open app switcher' }));
    await screen.findByRole('dialog', { name: 'Apps switcher' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Learn' })).toBeTruthy();
    });

    expect(screen.queryByRole('button', { name: 'Jobs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Linear Jobs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Studios & Authoring' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Animation Hub' })).toBeNull();
  });
});
