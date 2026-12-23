/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette, openAdminCommandPalette, recordHitPath } from './CommandPalette';
import { AdminNavigationGuard } from './navigationGuard';
import { useUnsavedChangesWarning } from './forms/adminFormUi';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: vi.fn(),
  signOut: vi.fn(),
  toggleTheme: vi.fn(),
  profile: {
    id: 'admin-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.search,
}));

vi.mock('./adminAuth', () => ({
  useAuth: () => ({
    profile: mocks.profile,
    signOut: mocks.signOut,
  }),
}));

vi.mock('./useTheme', () => ({
  useTheme: () => ({ dark: false, toggle: mocks.toggleTheme }),
}));

async function flushSearch(ms = 181) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

function openPalette() {
  render(
    <MemoryRouter>
      <button tabIndex={0} type="button">
        Palette launcher
      </button>
      <CommandPalette />
    </MemoryRouter>,
  );
  const launcher = screen.getByRole('button', { name: 'Palette launcher' });
  launcher.focus();
  fireEvent.keyDown(window, { key: 'k', metaKey: true });
  return {
    launcher,
    input: screen.getByRole('combobox', { name: 'Search admin' }),
  };
}

describe('CommandPalette', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.navigate.mockReset();
    mocks.search.mockReset();
    mocks.signOut.mockReset();
    mocks.toggleTheme.mockReset();
    localStorage.clear();
    mocks.profile = {
      id: 'admin-1',
      email: 'admin@linearbits.com',
      is_admin: true,
      admin_role: 'owner',
    };
    document.body.style.overflow = 'auto';
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    document.body.style.overflow = '';
  });

  it('uses an accessible combobox and restores focus and scrolling when closed', () => {
    const { input, launcher } = openPalette();
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    const listbox = screen.getByRole('listbox', { name: 'Command results' });
    const firstOption = screen.getByRole('option', { name: /^Home/ });
    const close = screen.getByRole('button', { name: 'Close command palette' });

    expect(document.activeElement).toBe(input);
    expect(document.body.style.overflow).toBe('hidden');
    expect(input.getAttribute('aria-controls')).toBe(listbox.id);
    expect(input.getAttribute('aria-activedescendant')).toBe(firstOption.id);
    expect(firstOption.getAttribute('aria-selected')).toBe('true');
    expect(firstOption.querySelector('.lucide-house')).toBeTruthy();
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toContain(
      'Command palette',
    );

    fireEvent.keyDown(input, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab' });
    expect(document.activeElement).toBe(input);

    fireEvent.click(close);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(launcher);
    expect(document.body.style.overflow).toBe('auto');
  });

  // Search buttons used to fake a ⌘K keydown, which the palette reads as a
  // toggle — so clicking Search with the palette already open closed it.
  it('opens from the shared event and stays open when it fires again', () => {
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => openAdminCommandPalette());
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();

    act(() => openAdminCommandPalette());
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
  });

  it('supports arrow-key selection and Enter navigation', () => {
    const { input } = openPalette();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(
      screen.getByRole('option', { name: /Operations overview/ }).getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(mocks.navigate).toHaveBeenCalledWith('/admin/overview');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // The list keys were handled for the whole dialog, so Enter on a focused
  // Close button jumped to the highlighted result instead of closing.
  it('leaves Enter on the close button to the button', () => {
    openPalette();
    const close = screen.getByRole('button', { name: 'Close command palette' });
    close.focus();

    fireEvent.keyDown(close, { key: 'Enter' });

    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('does not open a result on the Enter that commits an IME composition', () => {
    const { input } = openPalette();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });

    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
  });

  it('searches and clicks registry-independent navigation destinations', () => {
    const { input } = openPalette();

    expect(screen.getByRole('option', { name: /^Home/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Operations overview/ })).toBeTruthy();

    fireEvent.change(input, { target: { value: 'all modules' } });
    expect(screen.queryByRole('option', { name: /Operations overview/ })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: /^Home/ }));

    expect(mocks.navigate).toHaveBeenCalledWith('/admin');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('limits support operators to authorized navigation without global record search', async () => {
    mocks.profile = {
      id: 'support-1',
      is_admin: false,
      admin_role: 'support',
    };

    const { input } = openPalette();

    expect(screen.getByRole('option', { name: /^Home/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Operations overview/ })).toBeNull();
    expect(input.getAttribute('placeholder')).toBe('Jump to an available page or module…');

    fireEvent.change(input, { target: { value: 'private record' } });
    await act(async () => vi.advanceTimersByTimeAsync(181));

    expect(mocks.search).not.toHaveBeenCalled();
    expect(screen.getByText('No matching pages or modules.')).toBeTruthy();
  });

  it('retries a failed lookup and returns to commands without closing the palette', async () => {
    mocks.search
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Temporarily offline' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          results: [
            {
              resource: 'profiles',
              resourceLabel: 'Users',
              icon: 'Users',
              id: 'one',
              label: 'Louise Example',
            },
          ],
        },
      });
    const { input } = openPalette();
    fireEvent.change(input, { target: { value: 'Louise Example' } });
    await flushSearch();
    expect(screen.queryByText('No matching pages, modules, or records.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry search' }));
    await flushSearch();
    expect(mocks.search).toHaveBeenCalledTimes(2);
    expect(mocks.search).toHaveBeenLastCalledWith('/api/admin/search?q=Louise%20Example', {
      signal: expect.any(AbortSignal),
    });
    expect(screen.getByRole('option', { name: /Louise Example/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.queryByText('Louise Example')).toBeNull();
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('option', { name: /^Home/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('clears stale hits and announces loading and failed searches', async () => {
    mocks.search
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          results: [
            {
              resource: 'profiles',
              resourceLabel: 'Users',
              icon: 'Users',
              id: 'profile-1',
              label: 'Ada Lovelace',
            },
          ],
        },
      })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Search offline' });
    const { input } = openPalette();

    fireEvent.change(input, { target: { value: 'ada' } });
    expect(screen.getByRole('status').textContent).toContain('Searching records for ada');
    await flushSearch();
    expect(screen.getByRole('option', { name: /Ada Lovelace/ })).toBeTruthy();

    fireEvent.change(input, { target: { value: 'broken' } });
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    expect(screen.getByRole('listbox').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status').textContent).toContain('Searching records for broken');
    await flushSearch();

    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    expect(screen.getByText(/Record search unavailable/).parentElement?.textContent).toContain(
      'Search offline',
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Record search failed: Search offline',
    );
    expect(screen.getByRole('listbox').querySelectorAll('[role="option"]')).toHaveLength(0);
  });

  // A ⌘K jump unmounts the module in place, so `beforeunload` never fires and
  // the edits were gone with no prompt.
  it('asks before jumping away from a module with unsaved changes', () => {
    function DirtyModule() {
      useUnsavedChangesWarning(true);
      return <p>Editing</p>;
    }
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <DirtyModule />
          <CommandPalette />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );
    act(() => openAdminCommandPalette());
    fireEvent.click(screen.getByRole('option', { name: /^Home/ }));

    expect(mocks.navigate).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/admin');
  });

  it('closes on Escape and restores the invoking control', () => {
    const { launcher } = openPalette();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(launcher);
    expect(document.body.style.overflow).toBe('auto');
  });

  it('lists recent modules and commands when the query is empty', () => {
    localStorage.setItem(
      'linear-pad.admin.launcher.v2.admin-1',
      JSON.stringify({ favorites: [], recent: ['users'], sort: 'recommended' }),
    );
    openPalette();

    const recent = screen
      .getAllByRole('option')
      .find((option) => option.textContent?.includes('Recent'));
    expect(recent?.textContent).toContain('Accounts');
    for (const name of [
      /Open audit log/,
      /Toggle theme/,
      /Keyboard shortcuts/,
      /Back to LinearBits/,
      /Sign out/,
    ]) {
      expect(screen.getByRole('option', { name })).toBeTruthy();
    }
  });

  it('runs commands from the palette', () => {
    const { input } = openPalette();

    fireEvent.change(input, { target: { value: 'theme' } });
    fireEvent.click(screen.getByRole('option', { name: /Toggle theme/ }));
    expect(mocks.toggleTheme).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => openAdminCommandPalette());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'audit' } });
    fireEvent.click(screen.getByRole('option', { name: /Open audit log/ }));
    expect(mocks.navigate).toHaveBeenCalledWith('/admin/audit');

    act(() => openAdminCommandPalette());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'sign out' } });
    fireEvent.click(screen.getByRole('option', { name: /Sign out/ }));
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('hides the audit command from operators without the Database grant', () => {
    mocks.profile = { id: 'support-1', is_admin: false, admin_role: 'support' };
    openPalette();

    expect(screen.queryByRole('option', { name: /Open audit log/ })).toBeNull();
    expect(screen.getByRole('option', { name: /Toggle theme/ })).toBeTruthy();
  });

  it('asks before signing out from the palette with unsaved changes', () => {
    function DirtyModule() {
      useUnsavedChangesWarning(true);
      return <p>Editing</p>;
    }
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <DirtyModule />
          <CommandPalette />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );
    act(() => openAdminCommandPalette());
    fireEvent.click(screen.getByRole('option', { name: /Sign out/ }));

    expect(mocks.signOut).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('opens record hits in the module that owns them when it reads ?open=', async () => {
    mocks.search.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        results: [
          {
            resource: 'profiles',
            resourceLabel: 'Profiles',
            icon: 'Users',
            id: 'profile-1',
            label: 'Ada Lovelace',
          },
        ],
      },
    });
    const { input } = openPalette();
    fireEvent.change(input, { target: { value: 'ada' } });
    await flushSearch();
    fireEvent.click(screen.getByRole('option', { name: /Ada Lovelace/ }));

    expect(mocks.navigate).toHaveBeenCalledWith('/admin/users?open=profile-1');
  });

  it('routes record hits by owning module and falls back to the explorer', () => {
    const owner = {
      id: 'admin-1',
      email: 'admin@linearbits.com',
      is_admin: true,
      admin_role: 'owner',
    } as never;
    expect(recordHitPath(owner, { resource: 'product_feedback', id: 'f 1' })).toBe(
      '/admin/feedback?open=f%201',
    );
    expect(recordHitPath(owner, { resource: 'interview_sessions', id: 's1' })).toBe(
      '/admin/interview?open=s1',
    );
    expect(recordHitPath(owner, { resource: 'problems', id: 'two-sum' })).toBe(
      '/admin/data?resource=problems&open=two-sum',
    );
    const editor = { id: 'editor-1', is_admin: false, admin_role: 'editor' } as never;
    expect(recordHitPath(editor, { resource: 'profiles', id: 'p1' })).toBe(
      '/admin/data?resource=profiles&open=p1',
    );
  });
});
