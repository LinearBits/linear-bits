/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { downloadTextFile } from '@admin/lib/csv';
import { CommunityWorkbench } from './CommunityWorkbench';
import { reactionKeys } from './ReactionsPanel';
import {
  deleteComment,
  fetchComment,
  fetchCommentExport,
  fetchComments,
  fetchCommunityOverview,
  fetchContentReactions,
  fetchOrbitReactions,
  restoreComment,
  type CommunityComment,
} from './communityApi';

const authState = vi.hoisted(() => ({
  profile: {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
}));
vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: authState.profile }),
}));
vi.mock('./communityApi', async () => ({
  ...(await vi.importActual<typeof import('./communityApi')>('./communityApi')),
  fetchCommunityOverview: vi.fn(),
  fetchComments: vi.fn(),
  fetchComment: vi.fn(),
  deleteComment: vi.fn(),
  restoreComment: vi.fn(),
  fetchOrbitReactions: vi.fn(),
  fetchContentReactions: vi.fn(),
  fetchCommentExport: vi.fn(),
}));
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadTextFile: vi.fn(),
}));

const comment = (over: Partial<CommunityComment> = {}): CommunityComment => ({
  id: 'c-1',
  entityType: 'item',
  entityId: 'two-sum',
  profileId: 'p-9',
  authorEmail: 'learner@example.com',
  authorName: 'Lea Learner',
  reaction: 'locks-in',
  body: 'The hash map room finally clicked.',
  createdAt: '2026-10-20T09:00:00Z',
  editedAt: null,
  deletedAt: null,
  deletedByProfileId: null,
  ...over,
});

let location = '';
function LocationProbe() {
  const loc = useLocation();
  location = loc.pathname + loc.search;
  return null;
}

function renderAt(entry = '/community', { withDetail = false } = {}) {
  const workbench = withDetail ? (
    <AdminDetailHost resetKey="t">
      <CommunityWorkbench />
    </AdminDetailHost>
  ) : (
    <CommunityWorkbench />
  );
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ToastProvider>
        {workbench}
        <LocationProbe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(fetchCommunityOverview).mockResolvedValue({
    ok: true,
    data: {
      available: true,
      comments: { total: 12, live: 10, deleted: 2, last7d: 3, last30d: 7 },
      reactions: { orbitTotal: 40, orbitLast7d: 5, contentTotal: 21, contentLast7d: 4 },
      topEntities: [{ entityType: 'item', entityId: 'two-sum', comments: 6, reactions: 9 }],
    },
  });
  vi.mocked(fetchComments).mockResolvedValue({
    ok: true,
    data: { available: true, items: [comment()], total: 1 },
  });
  vi.mocked(fetchComment).mockResolvedValue({
    ok: true,
    data: { ...comment(), thread: [comment(), comment({ id: 'c-2', body: 'Same here.' })] },
  });
  vi.mocked(deleteComment).mockResolvedValue({
    ok: true,
    data: comment({ deletedAt: '2026-10-21T10:00:00Z', deletedByProfileId: 'owner-1' }),
  });
  vi.mocked(restoreComment).mockResolvedValue({ ok: true, data: comment() });
  vi.mocked(fetchOrbitReactions).mockResolvedValue({
    ok: true,
    data: {
      available: true,
      items: [
        {
          entityType: 'memory_room',
          entityId: 'room-7',
          counts: { 'hard-to-picture': 1, 'locks-in': 8 },
          total: 9,
          lastAt: '2026-10-20T09:00:00Z',
        },
      ],
      total: 1,
    },
  });
  vi.mocked(fetchContentReactions).mockResolvedValue({
    ok: true,
    data: {
      available: true,
      items: [
        {
          entityType: 'game',
          entityId: 'bisect',
          counts: { fire: 3 },
          total: 3,
          lastAt: null,
        },
      ],
      total: 1,
    },
  });
  vi.mocked(fetchCommentExport).mockResolvedValue({
    ok: true,
    data: { available: true, csv: 'id,body\nc-1,x' },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  authState.profile = {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  };
});

describe('CommunityWorkbench', () => {
  it('renders the overview tiles and the most-discussed table', async () => {
    renderAt();
    expect(screen.getByRole('heading', { level: 1, name: 'Community' })).toBeTruthy();
    const totals = await screen.findByRole('region', { name: 'Comment totals' });
    expect(within(totals).getByText('12')).toBeTruthy();
    const removedCard = within(totals).getByText('Removed').closest('.admin-stat-card');
    expect(removedCard?.getAttribute('href')).toBe('/admin/community?tab=comments&status=deleted');
    expect(within(removedCard as HTMLElement).getByText('2')).toBeTruthy();
    expect(within(totals).getByRole('img', { name: 'Removed share: 17%' })).toBeTruthy();
    const top = screen.getByRole('region', { name: 'Top entities' });
    expect(within(top).getByRole('link', { name: '6' }).getAttribute('href')).toBe(
      '/admin/community?tab=comments&entity=item&q=two-sum',
    );
    expect(
      within(top)
        .getByRole('link', { name: /two-sum/ })
        .getAttribute('href'),
    ).toBe('/learn/studio?item=two-sum&focus=problem');
  });

  it('says so when the community tables are missing', async () => {
    vi.mocked(fetchCommunityOverview).mockResolvedValue({
      ok: true,
      data: {
        available: false,
        comments: { total: 0, live: 0, deleted: 0, last7d: 0, last30d: 0 },
        reactions: { orbitTotal: 0, orbitLast7d: 0, contentTotal: 0, contentLast7d: 0 },
        topEntities: [],
      },
    });
    renderAt();
    expect(await screen.findByText(/not installed on this environment/)).toBeTruthy();
  });

  it('lists comments from the URL filter and writes status changes back', async () => {
    renderAt('/community?tab=comments&entity=item&page=2');
    await waitFor(() => expect(fetchComments).toHaveBeenCalled());
    const [filters, page] = vi.mocked(fetchComments).mock.calls[0]!;
    expect(filters).toMatchObject({ entityType: 'item', status: 'live' });
    expect(page).toBe(1);

    const table = await screen.findByRole('region', { name: 'Comments' });
    await within(table).findByText('The hash map room finally clicked.');
    expect(within(table).getByRole('link', { name: 'Lea Learner' }).getAttribute('href')).toBe(
      '/admin/users?open=p-9',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Removed' }));
    await waitFor(() =>
      expect(location).toBe('/community?tab=comments&entity=item&status=deleted'),
    );
    await waitFor(() =>
      expect(vi.mocked(fetchComments).mock.calls.at(-1)![0].status).toBe('deleted'),
    );

    fireEvent.change(screen.getByLabelText('Search comments'), { target: { value: 'room' } });
    await waitFor(() => expect(location).toContain('q=room'));

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(location).toBe('/community?tab=comments'));
  });

  it('opens a comment from the row, keeps it in the URL, and removes it with a reason', async () => {
    renderAt('/community?tab=comments');
    fireEvent.click(await screen.findByText('The hash map room finally clicked.'));
    await waitFor(() => expect(location).toBe('/community?tab=comments&open=c-1'));
    const sheet = await screen.findByRole('dialog', { name: /Comment by Lea Learner/ });
    await within(sheet).findByText('Same here.');
    expect(fetchComment).toHaveBeenCalledWith('c-1');

    // The detail is re-read after the removal; the server's thread no longer
    // carries the removed comment.
    const removed = comment({ deletedAt: '2026-10-21T10:00:00Z', deletedByProfileId: 'owner-1' });
    vi.mocked(fetchComment).mockResolvedValue({
      ok: true,
      data: { ...removed, thread: [comment({ id: 'c-2', body: 'Same here.' })] },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove comment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    const confirm = within(dialog).getByRole('button', { name: 'Remove comment' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'spam' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(deleteComment).toHaveBeenCalledWith('c-1', 'spam'));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Remove this comment?' })).toBeNull(),
    );
    expect(await within(sheet).findByRole('button', { name: 'Restore' })).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Remove comment' })).toBeNull();
    // A removed comment is no longer a Live one: it leaves the tab, the sheet stays.
    const table = screen.getByRole('region', { name: 'Comments' });
    expect(within(table).queryByText('The hash map room finally clicked.')).toBeNull();
    expect(screen.getByRole('dialog', { name: /Comment by Lea Learner/ })).toBeTruthy();
    await waitFor(() => expect(fetchComment).toHaveBeenCalledTimes(2));
    // The thread is the server's again: the removed comment has left it.
    const thread = await within(sheet).findByRole('list');
    await waitFor(() => expect(within(thread).getAllByRole('listitem')).toHaveLength(1));
    expect(within(thread).getByText('Same here.')).toBeTruthy();
    expect(
      within(thread)
        .getAllByRole('listitem')
        .some((item) => item.getAttribute('aria-current') === 'true'),
    ).toBe(false);
  });

  it('re-reads the detail after a restore so the comment is back in the thread', async () => {
    const removed = comment({ deletedAt: '2026-10-21T10:00:00Z', deletedByProfileId: 'owner-1' });
    vi.mocked(fetchComments).mockResolvedValue({
      ok: true,
      data: { available: true, items: [removed], total: 1 },
    });
    vi.mocked(fetchComment).mockResolvedValue({
      ok: true,
      data: { ...removed, thread: [comment({ id: 'c-2', body: 'Same here.' })] },
    });
    renderAt('/community?tab=comments&status=deleted&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by Lea Learner/ });
    const before = await within(sheet).findByRole('list');
    expect(within(before).getAllByRole('listitem')).toHaveLength(1);

    vi.mocked(fetchComment).mockResolvedValue({
      ok: true,
      data: { ...comment(), thread: [comment(), comment({ id: 'c-2', body: 'Same here.' })] },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore this comment?' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'fine' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore comment' }));
    await waitFor(() => expect(restoreComment).toHaveBeenCalledWith('c-1', 'fine'));
    await waitFor(() => expect(fetchComment).toHaveBeenCalledTimes(2));
    expect(await within(sheet).findByRole('button', { name: 'Remove comment' })).toBeTruthy();
    // Restored, it is live again and leaves the Removed tab.
    const table = screen.getByRole('region', { name: 'Comments' });
    expect(within(table).queryByText('live')).toBeNull();
    expect(within(table).queryByText('removed')).toBeNull();
    const thread = await within(sheet).findByRole('list');
    await waitFor(() => expect(within(thread).getAllByRole('listitem')).toHaveLength(2));
    const current = within(thread)
      .getAllByRole('listitem')
      .find((item) => item.getAttribute('aria-current') === 'true')!;
    expect(within(current).queryByText('removed')).toBeNull();
  });

  it('keeps a removed comment under All, with its new status', async () => {
    renderAt('/community?tab=comments&status=all&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by Lea Learner/ });
    await within(sheet).findByText('Same here.');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove comment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'spam' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove comment' }));
    await waitFor(() => expect(deleteComment).toHaveBeenCalledWith('c-1', 'spam'));
    const table = screen.getByRole('region', { name: 'Comments' });
    expect(await within(table).findByText('removed')).toBeTruthy();
    expect(within(table).getByText('The hash map room finally clicked.')).toBeTruthy();
  });

  it('offers Remove and Restore to the legacy support role, which may edit but not delete', async () => {
    authState.profile = { id: 's', is_admin: true, admin_role: 'support' };
    renderAt('/community?tab=comments&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by/ });
    await within(sheet).findByText('Same here.');
    expect(within(sheet).getByRole('button', { name: 'Remove comment' })).toBeTruthy();

    const removed = comment({ deletedAt: '2026-10-21T10:00:00Z', deletedByProfileId: 'owner-1' });
    vi.mocked(fetchComments).mockResolvedValue({
      ok: true,
      data: { available: true, items: [removed], total: 1 },
    });
    vi.mocked(fetchComment).mockResolvedValue({ ok: true, data: { ...removed, thread: [] } });
    cleanup();
    renderAt('/community?tab=comments&status=deleted&open=c-1');
    const reopened = await screen.findByRole('dialog', { name: /Comment by/ });
    expect(await within(reopened).findByRole('button', { name: 'Restore' })).toBeTruthy();
  });

  it('commits the profile filter only as a full id and hints otherwise', async () => {
    renderAt('/community?tab=comments');
    await waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(1));
    const input = screen.getByLabelText('Profile id');
    fireEvent.change(input, { target: { value: '3f2a9b1c' } });
    expect(await screen.findByText('Enter a full profile id')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(location).toBe('/community?tab=comments');
    expect(fetchComments).toHaveBeenCalledTimes(1);

    const full = '3f2a9b1c-6d4e-4f8a-9c1d-7b2e5a6f8d90';
    fireEvent.change(input, { target: { value: ` ${full.toUpperCase()} ` } });
    expect(screen.queryByText('Enter a full profile id')).toBeNull();
    await waitFor(() =>
      expect(location).toBe(`/community?tab=comments&profile=${full.toUpperCase()}`),
    );
    await waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(2));
    expect(vi.mocked(fetchComments).mock.calls.at(-1)![0].profileId).toBe(full.toUpperCase());

    fireEvent.change(input, { target: { value: '' } });
    await waitFor(() => expect(location).toBe('/community?tab=comments'));
  });

  it('marks a comment the author removed and offers no Restore for it', async () => {
    const own = comment({
      deletedAt: '2026-10-21T10:00:00Z',
      deletedByProfileId: 'p-9',
      deletedBySelf: true,
    });
    vi.mocked(fetchComments).mockResolvedValue({
      ok: true,
      data: { available: true, items: [own], total: 1 },
    });
    vi.mocked(fetchComment).mockResolvedValue({
      ok: true,
      data: { ...own, thread: [own, comment({ id: 'c-2', body: 'Same here.' })] },
    });
    renderAt('/community?tab=comments&status=deleted&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by Lea Learner/ });
    await within(sheet).findByText('Same here.');
    expect(within(sheet).getByText('Removed by author')).toBeTruthy();
    expect(within(sheet).getByText('by the author')).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Restore' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Remove comment' })).toBeNull();
    expect(within(within(sheet).getByRole('list')).getByText('removed by author')).toBeTruthy();
  });

  it('shows the server refusal inline when a restore is answered 409', async () => {
    const removed = comment({ deletedAt: '2026-10-21T10:00:00Z', deletedByProfileId: 'owner-1' });
    vi.mocked(fetchComment).mockResolvedValue({ ok: true, data: { ...removed, thread: [] } });
    vi.mocked(restoreComment).mockResolvedValue({
      ok: false,
      error: 'author removed this comment',
    });
    renderAt('/community?tab=comments&status=deleted&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by/ });
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Restore' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore this comment?' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'ok' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore comment' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'author removed this comment',
    );
    expect(restoreComment).toHaveBeenCalledWith('c-1', 'ok');
    expect(within(sheet).getByRole('button', { name: 'Restore' })).toBeTruthy();
  });

  it('keeps a thrown moderation error inside the reason dialog', async () => {
    vi.mocked(deleteComment).mockResolvedValue({ ok: false, error: 'already removed' });
    renderAt('/community?tab=comments&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by/ });
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Remove comment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'x' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove comment' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('already removed');
  });

  it('hides moderation and the account link from a view-only grant', async () => {
    authState.profile = { id: 'v', admin_role: 'admin', admin_modules: { community: 'view' } };
    renderAt('/community?tab=comments&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by/ });
    await within(sheet).findByText('Same here.');
    expect(within(sheet).queryByRole('button', { name: 'Remove comment' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Restore' })).toBeNull();
    expect(within(sheet).queryByRole('link', { name: 'Lea Learner' })).toBeNull();
    const table = screen.getByRole('region', { name: 'Comments' });
    expect(within(table).queryByRole('link', { name: 'Lea Learner' })).toBeNull();
  });

  it('exports the current comment filter through the server route', async () => {
    renderAt('/community?tab=comments&status=all&entity=scene');
    fireEvent.click(await screen.findByRole('button', { name: /Export CSV/ }));
    await waitFor(() => expect(downloadTextFile).toHaveBeenCalled());
    expect(vi.mocked(fetchCommentExport).mock.calls[0]![0]).toMatchObject({
      status: 'all',
      entityType: 'scene',
    });
    expect(vi.mocked(downloadTextFile).mock.calls[0]![0]).toBe('id,body\nc-1,x');
    expect(vi.mocked(downloadTextFile).mock.calls[0]![2]).toMatch(/^community-comments-.*\.csv$/);
    expect(screen.queryByRole('button', { name: /Export CSV/ })).toBeTruthy();
  });

  it('writes no file when the export route says the tables are missing', async () => {
    vi.mocked(fetchCommentExport).mockResolvedValue({ ok: true, data: { available: false } });
    renderAt('/community?tab=comments');
    const button = await screen.findByRole('button', { name: /Export CSV/ });
    fireEvent.click(button);
    expect(await screen.findByText('Community tables are not installed')).toBeTruthy();
    expect(downloadTextFile).not.toHaveBeenCalled();
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
  });

  it('disables Export when the comment list reports the tables are missing', async () => {
    vi.mocked(fetchComments).mockResolvedValue({
      ok: true,
      data: { available: false, items: [], total: 0 },
    });
    renderAt('/community?tab=comments');
    expect(await screen.findByText(/Comment tables are not installed/)).toBeTruthy();
    const button = screen.getByRole('button', { name: /Export CSV/ });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
    expect(fetchCommentExport).not.toHaveBeenCalled();
  });

  it('shows orbit reactions as one column per vocabulary word, then content reactions', async () => {
    renderAt('/community?tab=reactions');
    const orbit = await screen.findByRole('region', { name: 'Orbit shell reactions' });
    await within(orbit).findByText('room-7');
    const headers = within(orbit)
      .getAllByRole('columnheader')
      .map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Entity', 'locks-in', 'hard-to-picture', 'Total', 'Last']);
    expect(vi.mocked(fetchOrbitReactions).mock.calls[0]![0]).toMatchObject({ sort: 'total' });

    fireEvent.click(screen.getByRole('tab', { name: 'Content reactions' }));
    await waitFor(() => expect(location).toBe('/community?tab=reactions&view=content'));
    const content = await screen.findByRole('region', { name: 'Content reactions' });
    await within(content).findByText('bisect');
    expect(within(content).getByRole('columnheader', { name: 'fire' })).toBeTruthy();
    expect(within(content).queryByRole('link', { name: /bisect/ })).toBeNull();
    // Content reactions sort too: the server's route takes the same `sort`.
    fireEvent.change(screen.getByLabelText('Sort'), { target: { value: 'recent' } });
    await waitFor(() =>
      expect(vi.mocked(fetchContentReactions).mock.calls.at(-1)![0]).toMatchObject({
        sort: 'recent',
      }),
    );
  });

  it('opens a reaction row in the details sidebar with its breakdown', async () => {
    renderAt('/community?tab=reactions', { withDetail: true });
    const orbit = await screen.findByRole('region', { name: 'Orbit shell reactions' });
    fireEvent.click(await within(orbit).findByText('9'));
    const sidebar = await screen.findByRole('complementary', { name: 'Memory room · room-7' });
    expect(within(sidebar).getByText('Breakdown')).toBeTruthy();
    expect(within(sidebar).getByText('89%')).toBeTruthy();
    expect(within(sidebar).getByRole('link', { name: 'Comments' }).getAttribute('href')).toBe(
      '/admin/community?tab=comments&entity=memory_room&q=room-7',
    );
  });

  it('opens a most-discussed entity in the details sidebar', async () => {
    renderAt('/community', { withDetail: true });
    const top = await screen.findByRole('region', { name: 'Top entities' });
    fireEvent.click(within(top).getByText('9'));
    const sidebar = await screen.findByRole('complementary', { name: 'Problem · two-sum' });
    expect(within(sidebar).getByText('Engagement')).toBeTruthy();
    expect(within(sidebar).getByRole('link', { name: 'Reactions' }).getAttribute('href')).toBe(
      '/admin/community?tab=reactions&entity=item&q=two-sum',
    );
  });

  it('drops the orbit sort and entity filter when switching to content reactions', async () => {
    renderAt('/community?tab=reactions&sort=recent&entity=item&q=room');
    await screen.findByRole('region', { name: 'Orbit shell reactions' });
    expect(vi.mocked(fetchOrbitReactions).mock.calls[0]![0]).toMatchObject({
      sort: 'recent',
      entityType: 'item',
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Content reactions' }));
    await waitFor(() => expect(location).toBe('/community?tab=reactions&q=room&view=content'));
    await waitFor(() => expect(fetchContentReactions).toHaveBeenCalled());
    expect(vi.mocked(fetchContentReactions).mock.calls.at(-1)![0]).toMatchObject({
      entityType: '',
      q: 'room',
    });
    // The sort starts again from most reactions on the new source.
    expect(vi.mocked(fetchContentReactions).mock.calls.at(-1)![0]).toMatchObject({
      sort: 'total',
    });
    // Back on orbit shells the default sort applies, not the one from before.
    fireEvent.click(screen.getByRole('tab', { name: 'Orbit shells' }));
    await waitFor(() => expect(location).toBe('/community?tab=reactions&q=room'));
    expect(vi.mocked(fetchOrbitReactions).mock.calls.at(-1)![0]).toMatchObject({ sort: 'total' });
  });

  it('shows a retryable error on the comment list', async () => {
    vi.mocked(fetchComments).mockResolvedValue({ ok: false, error: 'boom' });
    renderAt('/community?tab=comments');
    expect(await screen.findByText('boom')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(2));
  });

  it('preserves an incomplete profileId draft when q debounces and enables Clear for pending drafts', async () => {
    renderAt('/community?tab=comments');
    await waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(1));

    const profileInput = screen.getByLabelText('Profile id') as HTMLInputElement;
    const searchInput = screen.getByLabelText('Search comments') as HTMLInputElement;
    const clearBtn = screen.getByRole('button', { name: 'Clear' }) as HTMLButtonElement;
    expect(clearBtn.disabled).toBe(true);

    // Type a partial UUID in profileId — Clear should immediately enable even before URL commit
    fireEvent.change(profileInput, { target: { value: '3f2a9b1c' } });
    expect(clearBtn.disabled).toBe(false);

    // Type a search query; when q commits after debounce, profileInput must not be wiped
    fireEvent.change(searchInput, { target: { value: 'hash' } });
    await waitFor(() => expect(location).toBe('/community?tab=comments&q=hash'));
    expect(profileInput.value).toBe('3f2a9b1c');

    // Clicking Clear resets both drafts and the URL
    fireEvent.click(clearBtn);
    await waitFor(() => expect(location).toBe('/community?tab=comments'));
    expect(profileInput.value).toBe('');
    expect(searchInput.value).toBe('');
  });

  it('clamps page when removing the last comment on a later page', async () => {
    vi.mocked(fetchComments).mockResolvedValue({
      ok: true,
      data: { available: true, items: [comment()], total: 51 },
    });
    renderAt('/community?tab=comments&page=2&open=c-1');
    const sheet = await screen.findByRole('dialog', { name: /Comment by Lea Learner/ });
    await within(sheet).findByText('Same here.');

    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove comment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove this comment?' });
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'spam' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove comment' }));

    await waitFor(() => expect(deleteComment).toHaveBeenCalledWith('c-1', 'spam'));
    await waitFor(() => expect(location).toBe('/community?tab=comments&open=c-1'));
  });
});

describe('reactionKeys', () => {
  it('orders known vocabulary first and the rest alphabetically', () => {
    const rows = [
      {
        entityType: 'item',
        entityId: 'a',
        counts: { zeta: 1, 'locks-in': 2 },
        total: 3,
        lastAt: null,
      },
      {
        entityType: 'item',
        entityId: 'b',
        counts: { alpha: 1, 'over-the-top': 1 },
        total: 2,
        lastAt: null,
      },
    ];
    expect(reactionKeys(rows, ['locks-in', 'over-the-top', 'hard-to-picture'])).toEqual([
      'locks-in',
      'over-the-top',
      'alpha',
      'zeta',
    ]);
  });
});
