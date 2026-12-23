/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InterviewSummary } from '@/platform/api/interviewApi';

const mocks = vi.hoisted(() => ({
  auth: { userId: 'u1' as string | null, isAnonymous: false, profile: null },
  list: vi.fn(),
  remove: vi.fn(),
  purge: vi.fn(),
  ensureSignedIn: async (): Promise<string | null> => mocks.auth.userId,
}));

vi.mock('@/platform', () => ({ isPlatformConfigured: () => true }));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ ...mocks.auth, ensureSignedInAccount: mocks.ensureSignedIn }),
}));
vi.mock('@/platform/api/interviewApi', () => ({
  listInterviewSessionsResult: (...args: unknown[]) => mocks.list(...args),
  deleteInterviewSession: (...args: unknown[]) => mocks.remove(...args),
  setInterviewSessionArchived: vi.fn(),
}));
vi.mock('../console/recording/recordingLibrary', () => ({
  deleteTakesForSession: (...args: unknown[]) => mocks.purge(...args),
}));

import { useInterviewSessions } from './useInterviewSessions';
import { InterviewSessionRow } from './InterviewSessionRow';

const row = (id: string, overrides: Partial<InterviewSummary> = {}) =>
  ({
    id,
    title: `Room ${id}`,
    status: 'ended',
    roomCode: null,
    updatedAt: '2026-01-01',
    ...overrides,
  }) as InterviewSummary;

beforeEach(() => {
  mocks.auth = { userId: 'u1', isAnonymous: false, profile: null };
  mocks.list.mockReset();
  mocks.remove.mockReset().mockResolvedValue({ ok: true, status: 200, data: null });
  mocks.purge.mockReset().mockResolvedValue(true);
});
afterEach(cleanup);

describe('useInterviewSessions', () => {
  it('keeps the rows on screen when the refill after a delete fails, and purges its takes', async () => {
    mocks.list.mockResolvedValueOnce({ ok: true, items: [row('a'), row('b')], total: 2 });
    const { result } = renderHook(() => useInterviewSessions());
    await vi.waitFor(() => expect(result.current.items).toHaveLength(2));

    mocks.list.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    await act(async () => {
      await result.current.removeSession(row('a'));
    });
    await vi.waitFor(() => expect(result.current.loadError).not.toBeNull());

    expect(result.current.status).toBe('ready');
    expect(result.current.items.map((r) => r.id)).toEqual(['b']);
    await vi.waitFor(() => expect(mocks.purge).toHaveBeenCalledWith('a', expect.anything()));
  });

  it('refills the view on screen when the user switched views while a delete was out', async () => {
    mocks.list.mockImplementation(async (options: { archived?: boolean }) =>
      options.archived
        ? { ok: true, items: [row('z', { archivedAt: '2026-01-02' })], total: 1 }
        : { ok: true, items: [row('a'), row('b')], total: 2 },
    );
    const { result } = renderHook(() => useInterviewSessions());
    await vi.waitFor(() => expect(result.current.items).toHaveLength(2));

    let finish: (value: unknown) => void = () => {};
    mocks.remove.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    let removing: Promise<void> = Promise.resolve();
    act(() => {
      removing = result.current.removeSession(row('a'));
    });
    act(() => result.current.setArchivedView(true));
    await vi.waitFor(() => expect(result.current.items.map((r) => r.id)).toEqual(['z']));

    await act(async () => {
      finish({ ok: true, status: 200, data: null });
      await removing;
    });
    // The refill reads the archived view now on screen, not the working list
    // of the click — which left the page on its loading skeleton for good.
    await vi.waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ archived: true })),
    );
    await vi.waitFor(() => expect(result.current.windowReady).toBe(true));
    expect(result.current.items.map((r) => r.id)).toEqual(['z']);
  });

  it("drops the previous account's rows as soon as the account changes", async () => {
    mocks.list.mockResolvedValueOnce({ ok: true, items: [row('a')], total: 1 });
    const { result, rerender } = renderHook(() => useInterviewSessions());
    await vi.waitFor(() => expect(result.current.items).toHaveLength(1));

    mocks.list.mockReturnValueOnce(new Promise(() => undefined));
    mocks.auth = { ...mocks.auth, userId: 'u2' };
    rerender();

    expect(result.current.items).toHaveLength(0);
    expect(result.current.total).toBe(0);
  });
});

describe('InterviewSessionRow archive', () => {
  const props = {
    confirming: false,
    deleting: false,
    deletingAny: false,
    onOpen: vi.fn(),
    onStartDelete: vi.fn(),
    onConfirmDelete: vi.fn(),
    onCancelDelete: vi.fn(),
  };

  it('asks before archiving a live room, and archives others at once', () => {
    const onToggleArchive = vi.fn();
    const live = row('live', { status: 'active', roomCode: 'ROOM1' });
    const view = render(
      <InterviewSessionRow {...props} session={live} onToggleArchive={onToggleArchive} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archive Room live' }));
    expect(onToggleArchive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm archive Room live' }));
    expect(onToggleArchive).toHaveBeenCalledWith(live);
    view.unmount();

    const ended = row('done');
    render(<InterviewSessionRow {...props} session={ended} onToggleArchive={onToggleArchive} />);
    fireEvent.click(screen.getByRole('button', { name: 'Archive Room done' }));
    expect(onToggleArchive).toHaveBeenLastCalledWith(ended);
  });
});
