/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  problemVerifiedAt,
  resetProblemVerificationsForTests,
} from '@/lib/problem/problemVerificationStore';
import { resetMemoryRoomOverridesForTests } from '@/lib/memory/memoryRoomOverrides';
import { ProblemStaffControls } from './ProblemStaffControls';

const identity = vi.hoisted(() => ({
  profile: null as null | {
    email: string;
    admin_role: string;
    admin_modules?: Record<string, string>;
  },
  impersonating: false,
}));

const api = vi.hoisted(() => ({
  fetchStatus: vi.fn(),
  authRequest: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    profile: identity.profile,
    loading: false,
    impersonating: identity.impersonating,
  }),
}));

vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: api.fetchStatus,
  platformAuthRequest: api.authRequest,
}));

const art = vi.hoisted(() => ({
  rooms: [] as { id: string; name: string; variant: string | null; isDefault?: boolean }[],
}));

// Only the art is faked; the learner's override rules stay real.
vi.mock(
  '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms')
    >()),
    rawProblemMemoryRoomsFromPublicArt: () => art.rooms,
  }),
);

afterEach(() => {
  cleanup();
  identity.profile = null;
  identity.impersonating = false;
  api.fetchStatus.mockReset();
  api.authRequest.mockReset();
  art.rooms = [];
  resetProblemVerificationsForTests();
  resetMemoryRoomOverridesForTests();
});

const contentManager = () => {
  identity.profile = {
    email: 'writer@linearbits.com',
    admin_role: 'admin',
    admin_modules: { content: 'manage' },
  };
};

/** The rooms marked Default in the open panel. */
function defaultRooms(): string[] {
  return screen
    .getAllByRole('listitem')
    .filter((row) => row.textContent?.includes('Default'))
    .map((row) => row.querySelector('.problem-staff__room-name')?.textContent ?? '');
}

/** Answer each staff read by path, the way the API would. */
function serveReads(routes: Record<string, unknown>) {
  api.fetchStatus.mockImplementation(async (path: string) => {
    const key = Object.keys(routes).find((prefix) => path.startsWith(prefix));
    return key ? { ok: true, data: routes[key] } : { ok: false, error: `unexpected ${path}` };
  });
}

const deskRow = (roomId: string, publishStatus: string, version: number, isDefault = false) => ({
  itemId: 'two-sum',
  roomId,
  publishStatus,
  hidden: publishStatus !== 'published',
  isDefault,
  sortOrder: null,
  version,
  statusNote: null,
});

const unverified = {
  itemId: 'two-sum',
  verified: false,
  note: '',
  verifiedAt: null,
  verifiedBy: null,
  version: 0,
  updatedAt: null,
};

describe('ProblemStaffControls', () => {
  it('is shown only to Content Studio staff in their own session', async () => {
    const view = render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    expect(screen.queryByRole('button', { name: /Staff controls/ })).toBeNull();

    identity.profile = {
      email: 'writer@example.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    view.rerender(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    expect(screen.queryByRole('button', { name: /Staff controls/ })).toBeNull();

    // A legacy editor reaches Content Studio in the console, not these controls.
    identity.profile = { email: 'editor@linearbits.com', admin_role: 'editor' };
    view.rerender(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    expect(screen.queryByRole('button', { name: /Staff controls/ })).toBeNull();

    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    view.rerender(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    expect(await screen.findByRole('button', { name: 'Staff controls for Two Sum' })).toBeTruthy();

    identity.impersonating = true;
    view.rerender(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    expect(screen.queryByRole('button', { name: /Staff controls/ })).toBeNull();
  });

  it('lets a view-only admin read verification but not change it', async () => {
    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    api.fetchStatus.mockResolvedValue({ ok: true, data: unverified });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    expect(await screen.findByText('Not verified')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark verified' })).toBeNull();
    expect(api.fetchStatus).toHaveBeenCalledWith('/api/admin/problems/two-sum/verification');
  });

  it('marks a problem verified with the CAS version and updates the badge store', async () => {
    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    api.fetchStatus.mockResolvedValue({ ok: true, data: unverified });
    api.authRequest.mockResolvedValue({
      ok: true,
      data: {
        ...unverified,
        verified: true,
        verifiedAt: '2026-10-29T12:00:00Z',
        verifiedBy: 'writer@linearbits.com',
        version: 1,
      },
    });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    fireEvent.change(await screen.findByPlaceholderText('What did you check?'), {
      target: { value: 'Tests and art checked' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Mark verified' }));

    await waitFor(() =>
      expect(screen.getByText(/Verified .* by writer@linearbits.com/)).toBeTruthy(),
    );
    const [path, init] = api.authRequest.mock.calls[0]!;
    expect(path).toBe('/api/admin/problems/two-sum/verification');
    expect(JSON.parse(String(init.body))).toEqual({
      verified: true,
      note: 'Tests and art checked',
      expectedVersion: 0,
    });
    expect(problemVerifiedAt('two-sum')).toBe('2026-10-29T12:00:00Z');
    expect(screen.getByRole('button', { name: 'Remove verification' })).toBeTruthy();
  });

  it('unpublishes a room with its own version once an audit note is written', async () => {
    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    art.rooms = [
      { id: 'problem', name: 'Main hall', variant: null, isDefault: true },
      { id: 'problem-draft', name: 'Draft hall', variant: 'Extended' },
    ];
    serveReads({
      '/api/admin/problems/': unverified,
      '/api/admin/memory-rooms': {
        overrides: [
          deskRow('problem', 'published', 2, true),
          deskRow('problem-draft', 'unpublished', 5),
        ],
      },
    });
    api.authRequest.mockResolvedValue({
      ok: true,
      data: { override: deskRow('problem', 'unpublished', 3) },
    });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));

    const unpublish = await screen.findByRole('button', { name: 'Unpublish Main hall' });
    expect(screen.getByRole('button', { name: 'Publish Draft hall' })).toBeTruthy();
    expect((unpublish as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('Why publish, unpublish, or change access?'), {
      target: { value: 'Painting contradicts the statement' },
    });
    fireEvent.click(unpublish);

    await waitFor(() => expect(api.authRequest).toHaveBeenCalledTimes(1));
    const [path, init] = api.authRequest.mock.calls[0]!;
    expect(path).toBe('/api/admin/memory-rooms/two-sum/problem/status');
    expect(JSON.parse(String(init.body))).toMatchObject({
      publishStatus: 'unpublished',
      reason: 'Painting contradicts the statement',
      expectedVersion: 2,
    });
  });

  it('shows the Free/Pro switch to the platform owner only', async () => {
    const access = {
      problems: [
        { id: 'p-two-sum', isPro: true, effectivePro: true, placements: [{ itemId: 'two-sum' }] },
      ],
    };
    serveReads({ '/api/admin/problems/': unverified, '/api/admin/learn/content-access': access });

    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    const view = render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    await screen.findByText('Not verified');
    expect(screen.queryByRole('region', { name: 'Access' })).toBeNull();
    expect(api.fetchStatus).not.toHaveBeenCalledWith('/api/admin/learn/content-access');
    view.unmount();

    identity.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
    api.authRequest.mockResolvedValue({ ok: true, data: { ok: true } });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    expect(await screen.findByText('Pro for free accounts')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Why publish, unpublish, or change access?'), {
      target: { value: 'Part of the free set' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Make problem free' }));
    await waitFor(() => expect(api.authRequest).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(api.authRequest.mock.calls[0]![1].body))).toEqual({
      problems: [{ problemId: 'p-two-sum', isPro: false }],
      reason: 'Part of the free set',
    });
  });

  it('keeps the review note out of room changes and the room reason out of the review', async () => {
    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    art.rooms = [{ id: 'problem', name: 'Main hall', variant: null }];
    serveReads({
      '/api/admin/problems/': { ...unverified, note: 'Old reviewer note' },
      '/api/admin/memory-rooms': { overrides: [deskRow('problem', 'published', 2)] },
    });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    expect(
      ((await screen.findByPlaceholderText('What did you check?')) as HTMLInputElement).value,
    ).toBe('Old reviewer note');
    // A stored review note must not satisfy the audit reason a room change needs.
    expect(
      ((await screen.findByRole('button', { name: 'Unpublish Main hall' })) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('drops a late response that belongs to the previous problem', async () => {
    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    let releaseFirst: (value: unknown) => void = () => undefined;
    api.fetchStatus.mockImplementation((path: string) =>
      path.includes('/one/')
        ? new Promise((resolve) => {
            releaseFirst = resolve;
          })
        : Promise.resolve({ ok: true, data: { ...unverified, itemId: 'two', note: 'Second' } }),
    );
    const view = render(<ProblemStaffControls itemId="one" title="One" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for One' }));
    view.rerender(<ProblemStaffControls itemId="two" title="Two" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two' }));
    expect(
      ((await screen.findByPlaceholderText('What did you check?')) as HTMLInputElement).value,
    ).toBe('Second');

    releaseFirst({
      ok: true,
      data: { ...unverified, itemId: 'one', verified: true, note: 'First' },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText('Not verified')).toBeTruthy();
    expect((screen.getByPlaceholderText('What did you check?') as HTMLInputElement).value).toBe(
      'Second',
    );
  });

  it('marks the room learners open once the art default is unpublished', async () => {
    contentManager();
    art.rooms = [
      { id: 'plate', name: 'Main hall', variant: null },
      { id: 'cue', name: 'Picture room', variant: 'Visual cue', isDefault: true },
    ];
    serveReads({
      '/api/admin/problems/': unverified,
      '/api/admin/memory-rooms': { overrides: [deskRow('cue', 'unpublished', 4)] },
    });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));

    await screen.findByRole('button', { name: 'Publish Picture room' });
    // Learners skip the hidden default and land on the first room still offered.
    expect(defaultRooms()).toEqual(['Main hall']);
  });

  it('ignores a pin that names a room the art no longer has', async () => {
    contentManager();
    art.rooms = [
      { id: 'plate', name: 'Main hall', variant: null },
      { id: 'cue', name: 'Picture room', variant: 'Visual cue', isDefault: true },
    ];
    serveReads({
      '/api/admin/problems/': unverified,
      '/api/admin/memory-rooms': { overrides: [deskRow('retired', 'published', 1, true)] },
    });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));

    await screen.findByRole('button', { name: 'Unpublish Picture room' });
    expect(defaultRooms()).toEqual(['Picture room · Visual cue']);
  });

  it('reads and writes verification under the curated id on a legacy alias page', async () => {
    contentManager();
    api.fetchStatus.mockResolvedValue({ ok: true, data: { ...unverified, itemId: 'subsets' } });
    render(<ProblemStaffControls itemId="imp-26-subsets" title="Subsets" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Subsets' }));

    await screen.findByText('Not verified');
    expect(api.fetchStatus).toHaveBeenCalledWith('/api/admin/problems/subsets/verification');
  });

  it('re-reads after a conflict so the next try sends the newer version', async () => {
    contentManager();
    api.fetchStatus.mockResolvedValueOnce({ ok: true, data: unverified }).mockResolvedValue({
      ok: true,
      data: { ...unverified, verified: true, verifiedBy: 'other@linearbits.com', version: 1 },
    });
    api.authRequest.mockResolvedValue({ ok: false, status: 409, error: 'version conflict' });
    render(<ProblemStaffControls itemId="two-sum" title="Two Sum" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark verified' }));

    expect((await screen.findByRole('alert')).textContent).toContain('version conflict');
    await screen.findByText(/Verified by other@linearbits.com/);
    expect(api.fetchStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Re-verify' })).toBeTruthy();
  });

  it('keeps clicks and keys inside the panel away from a canvas node around it', async () => {
    contentManager();
    api.fetchStatus.mockResolvedValue({ ok: true, data: unverified });
    const nodeClick = vi.fn();
    const nodeKey = vi.fn();
    render(
      <div onClick={nodeClick} onKeyDown={nodeKey}>
        <ProblemStaffControls itemId="two-sum" title="Two Sum" />
      </div>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Staff controls for Two Sum' }));
    nodeClick.mockClear();
    const note = await screen.findByPlaceholderText('What did you check?');
    fireEvent.click(note);
    fireEvent.keyDown(note, { key: 'ArrowLeft' });

    expect(nodeClick).not.toHaveBeenCalled();
    expect(nodeKey).not.toHaveBeenCalled();
  });
});
