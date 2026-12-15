/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AdminIdentity } from '@linearbits/shared/permissions';
import { ProblemMemoryRoomsBookDownload } from './ProblemMemoryRoomsBookDownload';

const auth = vi.hoisted(() => ({
  profile: null as AdminIdentity | null,
  impersonating: false,
  loading: false,
  isAnonymous: false,
}));
vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => auth }));
afterEach(() => {
  cleanup();
  auth.profile = null;
  auth.impersonating = false;
  auth.loading = false;
  auth.isAnonymous = false;
});

describe('private book download visibility', () => {
  it.each([
    null,
    {},
    { admin_role: 'support' },
    { admin_role: 'editor' },
    { admin_role: 'admin' },
    { is_admin: true },
    { admin_role: 'admin', admin_modules: { users: 'manage' } },
  ] satisfies (AdminIdentity | null)[])('withholds the private book from %j', (profile) => {
    auth.profile = profile;
    render(<ProblemMemoryRoomsBookDownload />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('Problem Memory Rooms')).toBeNull();
  });

  it.each([
    { email: 'admin@linearbits.com', admin_role: 'owner' },
    { admin_role: 'admin', admin_modules: { content: 'view' } },
  ] satisfies AdminIdentity[])('uses an authenticated API download for %j', (profile) => {
    auth.profile = profile;
    render(<ProblemMemoryRoomsBookDownload />);
    const link = screen.getByRole('link', { name: 'Download Problem Memory Rooms' });
    expect(link.getAttribute('href')).toMatch(/\/api\/admin\/books\/problem-memory-rooms\.pdf$/);
    expect(screen.getByText('By Ahmed Abdelmaaboud · Admin-only PDF')).toBeTruthy();
  });

  it.each(['impersonating', 'loading', 'isAnonymous'] as const)(
    'withholds the book while %s',
    (field) => {
      auth.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
      auth[field] = true;
      render(<ProblemMemoryRoomsBookDownload />);
      expect(screen.queryByRole('link')).toBeNull();
    },
  );
});

describe('private book download probe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stays on the console and explains a 503 instead of opening the JSON error page', async () => {
    auth.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    render(<ProblemMemoryRoomsBookDownload />);
    fireEvent.click(screen.getByRole('link', { name: 'Download Problem Memory Rooms' }));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'The PDF is not available on this server right now.',
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/admin\/books\/problem-memory-rooms\.pdf$/),
      expect.objectContaining({ method: 'HEAD', credentials: 'include' }),
    );
    expect(assign).not.toHaveBeenCalled();
  });

  it('navigates to the download once the server confirms the PDF', async () => {
    auth.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })));
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    render(<ProblemMemoryRoomsBookDownload />);
    fireEvent.click(screen.getByRole('link', { name: 'Download Problem Memory Rooms' }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/admin\/books\/problem-memory-rooms\.pdf$/),
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
