/**
 * @vitest-environment happy-dom
 *
 * Saving always POSTed a new canvas, so a learner who opened a saved board and
 * hit Save again piled up a duplicate row per save instead of updating the one
 * they were working on.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { SAVED_CANVASES_WIDGET } from './SavedCanvasesWidget';
import { listCanvasesResult } from './sync/canvasStore';

const mocks = vi.hoisted(() => ({
  items: [
    {
      id: 'c1',
      title: 'Board',
      roomCode: null,
      updatedAt: '2026-01-01T00:00:00Z',
      archivedAt: null,
    },
  ],
  create: vi.fn(async () => ({ ok: true, status: 200, data: { id: 'new-1' } })),
  update: vi.fn(async (id: string, _doc: unknown, _patch?: { title?: string }) => ({
    ok: true,
    status: 200,
    data: { id },
  })),
  apply: vi.fn(),
  fetch: vi.fn(async (id: string) => ({
    ok: true,
    status: 200,
    data: { id, title: 'Board', roomCode: null, updatedAt: '', doc: {}, ownerProfileId: null },
  })),
  remove: vi.fn(async () => ({ ok: true, status: 200, data: { ok: true } })),
  archive: vi.fn(async (id: string, archived: boolean) => ({
    ok: true,
    status: 200,
    data: { id, archivedAt: archived ? '2026-11-02T00:00:00Z' : null },
  })),
}));

vi.mock('./sync/canvasStore', () => ({
  CANVAS_LIST_PAGE: 2,
  createCanvasResult: mocks.create,
  updateCanvasResult: mocks.update,
  deleteCanvasResult: mocks.remove,
  fetchCanvasResult: mocks.fetch,
  setCanvasArchivedResult: mocks.archive,
  listCanvasesResult: vi.fn(async () => ({ ok: true, items: mocks.items })),
}));

vi.mock('@/platform', () => ({ isPlatformConfigured: () => true }));

const auth = vi.hoisted(() => ({
  userId: 'acct-1' as string | null,
  loading: false,
  isAnonymous: false,
  ensureSignedInAccount: async () => 'acct-1',
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

const access = vi.hoisted(() => ({
  canMark: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => true),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

const board = vi.hoisted(() => ({ key: 'arrays:learn|two-sum' }));

vi.mock('@/store/workspace', () => ({
  useWorkspaceCanvasProject: () => ({
    boardKey: board.key,
    getProjectState: () => ({ nodes: [] }),
    applyProjectState: mocks.apply,
  }),
}));

vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
}));

const Body = SAVED_CANVASES_WIDGET.Body;

function allowPro() {
  access.canMark = true;
  access.needsSignIn = false;
  access.pending = false;
  access.planUnresolved = false;
  access.requireAccount.mockReset().mockReturnValue(true);
}

describe('SavedCanvasesWidget save path', () => {
  beforeEach(() => {
    auth.userId = 'acct-1';
    auth.loading = false;
    auth.isAnonymous = false;
    allowPro();
    mocks.create.mockClear();
    mocks.update.mockClear();
    mocks.fetch.mockClear();
    mocks.apply.mockClear();
    vi.mocked(listCanvasesResult).mockClear();
  });

  it('does not list canvases until a session exists', async () => {
    auth.userId = null;
    access.canMark = false;
    access.needsSignIn = true;
    render(<Body />);
    expect(await screen.findByText('Sign in to save canvases to your account.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(listCanvasesResult).not.toHaveBeenCalled();
  });

  it('loads older canvases past a full page and stops at the last one', async () => {
    const page = [
      {
        id: 'c2',
        title: 'Newest',
        roomCode: null,
        updatedAt: '2026-01-03T00:00:00Z',
        archivedAt: null,
      },
      {
        id: 'c3',
        title: 'Middle',
        roomCode: null,
        updatedAt: '2026-01-02T00:00:00Z',
        archivedAt: null,
      },
    ];
    vi.mocked(listCanvasesResult)
      .mockResolvedValueOnce({ ok: true, items: page })
      .mockResolvedValueOnce({ ok: true, items: mocks.items });
    render(<Body />);
    const search = await screen.findByRole('searchbox', { name: 'Search loaded canvases' });
    fireEvent.change(search, { target: { value: ' Board ' } });
    expect(screen.getByText('No matching titles on the pages loaded so far.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load older canvases' }));
    expect(await screen.findByText('Board')).toBeTruthy();
    expect(screen.queryByText('Newest')).toBeNull();
    expect(screen.getByText('1 shown · 3 loaded')).toBeTruthy();
    expect(listCanvasesResult).toHaveBeenLastCalledWith(page[1]);
    expect(screen.queryByRole('button', { name: 'Load older canvases' })).toBeNull();
  });

  it('sorts loaded rows without changing the pagination cursor or leaving delete armed', async () => {
    const older = {
      ...mocks.items[0]!,
      id: 'c2',
      title: 'Alpha',
      updatedAt: '2025-01-01T00:00:00Z',
    };
    vi.mocked(listCanvasesResult)
      .mockResolvedValueOnce({ ok: true, items: [...mocks.items, older] })
      .mockResolvedValueOnce({ ok: true, items: [] });
    render(<Body />);
    const sort = await screen.findByRole('combobox', { name: 'Sort loaded canvases' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete canvas' })[0]!);
    fireEvent.change(sort, { target: { value: 'title' } });
    expect(screen.getAllByRole('group')[0]?.getAttribute('aria-label')).toBe('Alpha');
    expect(screen.queryByRole('button', { name: /Confirm delete/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Load older canvases' }));
    expect(listCanvasesResult).toHaveBeenLastCalledWith(older);
  });

  it('saves on Enter from the title once and marks the current canvas', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Open now')).toBeTruthy();
    const input = screen.getByRole('textbox', { name: 'Canvas title' });
    fireEvent.keyDown(input, { key: 'Enter', repeat: true });
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
  });

  it('does not list canvases while entitlements are still settling', () => {
    access.pending = true;
    render(<Body />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(listCanvasesResult).not.toHaveBeenCalled();
  });

  it('does not list canvases while auth is still settling', () => {
    auth.loading = true;
    render(<Body />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(listCanvasesResult).not.toHaveBeenCalled();
  });

  it('does not list canvases for a guest session', async () => {
    auth.isAnonymous = true;
    access.canMark = false;
    access.needsSignIn = true;
    render(<Body />);
    expect(await screen.findByText('Sign in to save canvases to your account.')).toBeTruthy();
    expect(listCanvasesResult).not.toHaveBeenCalled();
  });

  it('shows a Free member the Pro prompt and writes nothing on Save', async () => {
    access.canMark = false;
    access.requireAccount.mockReturnValue(false);
    render(<Body />);
    expect(await screen.findByText('Saved canvases are part of Pro.')).toBeTruthy();
    expect(listCanvasesResult).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Get Pro' }));
    expect(access.requireAccount).toHaveBeenCalledTimes(1);
    // Save keeps its own icon and wears the small Pro lock.
    const save = screen.getByRole('button', { name: 'Save current canvas (locked)' });
    expect(save.querySelector('.lucide-save')).toBeTruthy();
    expect(save.querySelector('[data-pro-lock]')).toBeTruthy();
    fireEvent.click(save);
    expect(access.requireAccount).toHaveBeenCalledTimes(2);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('lists canvases for a Pro member', async () => {
    render(<Body />);
    expect(await screen.findByText('Board')).toBeTruthy();
    expect(listCanvasesResult).toHaveBeenCalled();
    const save = screen.getByRole('button', { name: 'Save current canvas' });
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('updates the open canvas instead of creating a duplicate', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    await waitFor(() => expect(mocks.apply).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith('c1', { nodes: [] }, {});
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('still opens the canvas when the list refreshes while it is being fetched', async () => {
    let finishFetch = () => {};
    const fetched = new Promise<void>((resolve) => (finishFetch = resolve));
    const fetchCanvas = mocks.fetch.getMockImplementation()!;
    mocks.fetch.mockImplementationOnce(async (id: string) => {
      await fetched;
      return fetchCanvas(id);
    });
    const view = render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledWith('c1'));

    // Entitlements settle again mid-open: the list is read afresh.
    access.pending = true;
    view.rerender(<Body />);
    access.pending = false;
    view.rerender(<Body />);
    await waitFor(() => expect(listCanvasesResult).toHaveBeenCalledTimes(2));
    await screen.findByText('Board');

    finishFetch();
    await waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith('c1', { nodes: [] }, {});
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('keeps a canvas opened while a save was in flight as the open one', async () => {
    const items = mocks.items;
    mocks.items = [
      ...items,
      {
        id: 'c2',
        title: 'Other',
        roomCode: null,
        updatedAt: '2026-01-02T00:00:00Z',
        archivedAt: null,
      },
    ];
    try {
      render(<Body />);
      await screen.findByText('Other');
      const [openFirst, openSecond] = screen.getAllByRole('button', { name: /open/i });
      fireEvent.click(openFirst!);
      await waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(1));

      let finishSave = () => {};
      const held = new Promise<void>((resolve) => (finishSave = resolve));
      mocks.update.mockImplementationOnce(async (id: string) => {
        await held;
        return { ok: true, status: 200, data: { id } };
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
      fireEvent.click(openSecond!);
      await waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(2));
      finishSave();
      await waitFor(() =>
        expect(
          (screen.getByRole('button', { name: 'Save current canvas' }) as HTMLButtonElement)
            .disabled,
        ).toBe(false),
      );

      // The board shows c2 now: the next save must not write it over c1.
      fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
      await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2));
      expect(mocks.update).toHaveBeenLastCalledWith('c2', { nodes: [] }, {});
    } finally {
      mocks.items = items;
    }
  });

  it('does not treat a canvas the live room refused to open as the open one', async () => {
    mocks.apply.mockReturnValueOnce(false);
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    expect(await screen.findByText('Leave the live session to open a saved canvas.')).toBeTruthy();
    // Saving now must not write the room's board over the canvas that was refused.
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('creates a canvas when nothing is open', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('saves a new row when the open canvas no longer exists', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    await waitFor(() => expect(mocks.apply).toHaveBeenCalled());
    mocks.update.mockResolvedValueOnce({ ok: false, status: 404, error: 'not found' } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save current canvas' })).toHaveProperty(
        'disabled',
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save current canvas' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2));
    expect(mocks.update).toHaveBeenLastCalledWith('new-1', { nodes: [] }, {});
  });
});

describe('SavedCanvasesWidget delete path', () => {
  beforeEach(() => {
    auth.userId = 'acct-1';
    auth.loading = false;
    auth.isAnonymous = false;
    allowPro();
    mocks.remove.mockClear();
    // Only Date is faked so the arm dead time can be stepped over; waitFor and
    // findBy* still need real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('deletes only after the row is confirmed', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Delete canvas' }));
    expect(mocks.remove).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + 500);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Board' }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(1));
  });

  it('does not delete when the trash icon is double clicked', async () => {
    render(<Body />);
    await screen.findByText('Board');
    const trash = screen.getByRole('button', { name: 'Delete canvas' });
    fireEvent.click(trash);
    fireEvent.click(trash);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm delete Board' })).toBeTruthy();
  });

  it('does not delete on a browser-recognized slow double click', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Delete canvas' }), { detail: 1 });
    vi.setSystemTime(Date.now() + 500);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Board' }), { detail: 2 });

    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm delete Board' })).toBeTruthy();
  });

  it('ignores a second confirm click while the delete is in flight', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Delete canvas' }));
    vi.setSystemTime(Date.now() + 500);
    const confirm = screen.getByRole('button', { name: 'Confirm delete Board' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(1));
  });
});

describe('SavedCanvasesWidget archive', () => {
  const rows = [
    {
      id: 'c1',
      title: 'Board',
      roomCode: null,
      updatedAt: '2026-01-02T00:00:00Z',
      archivedAt: null,
    },
    {
      id: 'c2',
      title: 'Old sketch',
      roomCode: null,
      updatedAt: '2026-01-01T00:00:00Z',
      archivedAt: '2026-10-01T00:00:00Z',
    },
  ];

  beforeEach(() => {
    auth.userId = 'acct-1';
    auth.loading = false;
    auth.isAnonymous = false;
    allowPro();
    mocks.archive.mockClear();
    mocks.remove.mockClear();
    vi.mocked(listCanvasesResult).mockResolvedValueOnce({ ok: true, items: rows });
  });

  it('narrows archived and current titles without arming a destructive action', async () => {
    render(<Body />);
    const search = await screen.findByRole('searchbox', { name: 'Search loaded canvases' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete canvas' }));
    fireEvent.change(search, { target: { value: ' SKETCH ' } });
    expect(screen.queryByText('Board')).toBeNull();
    fireEvent.click(screen.getByTestId('saved-canvases-filter-archived'));
    expect(screen.getByText('Old sketch')).toBeTruthy();
    fireEvent.click(screen.getByTestId('saved-canvases-filter-archived'));
    fireEvent.click(screen.getByRole('button', { name: 'Show all titles' }));
    expect(document.activeElement).toBe(search);
    expect(screen.getByText('Board')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete canvas' })).toBeTruthy();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('resets title search and loaded rows when the owner changes directly', async () => {
    const { rerender } = render(<Body />);
    const search = await screen.findByRole('searchbox');
    fireEvent.change(search, { target: { value: 'board' } });
    vi.mocked(listCanvasesResult).mockResolvedValueOnce({
      ok: true,
      items: [{ ...rows[0]!, title: 'New owner' }],
    });
    auth.userId = 'acct-2';
    rerender(<Body />);
    expect(await screen.findByText('New owner')).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('');
    expect(screen.queryByText('Board')).toBeNull();
  });

  it('keeps archived canvases out of the working list and shows them under Archived', async () => {
    render(<Body />);
    expect(await screen.findByText('Board')).toBeTruthy();
    expect(screen.queryByText('Old sketch')).toBeNull();
    const filter = screen.getByTestId('saved-canvases-filter-archived');
    expect(filter.textContent).toContain('1');
    expect(filter.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(filter);
    expect(screen.getByText('Old sketch')).toBeTruthy();
    expect(screen.queryByText('Board')).toBeNull();
    expect(filter.getAttribute('aria-pressed')).toBe('true');
  });

  it('archives a canvas without deleting it', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Archive Board' }));
    await waitFor(() => expect(mocks.archive).toHaveBeenCalledWith('c1', true));
    await waitFor(() => expect(screen.queryByText('Board')).toBeNull());
    // Both rows fill the (mocked) page, so older pages may still be unloaded.
    expect(screen.getByText('Every canvas loaded so far is archived.')).toBeTruthy();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.getByTestId('saved-canvases-filter-archived').textContent).toContain('2');
  });

  it('restores an archived canvas back into the working list', async () => {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByTestId('saved-canvases-filter-archived'));
    fireEvent.click(screen.getByRole('button', { name: 'Restore Old sketch' }));
    await waitFor(() => expect(mocks.archive).toHaveBeenCalledWith('c2', false));
    await waitFor(() => expect(screen.queryByText('Old sketch')).toBeNull());
    // The pill stays while it is selected, so the learner is not stranded.
    expect(screen.getByText('No archived canvases on the pages loaded so far.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('saved-canvases-filter-archived'));
    expect(screen.getByText('Old sketch')).toBeTruthy();
    // Unloaded pages may hold archived canvases, so the pill stays as "0+".
    expect(screen.getByTestId('saved-canvases-filter-archived').textContent).toContain('0+');
  });

  it('hides the Archived pill when nothing is archived', async () => {
    vi.mocked(listCanvasesResult)
      .mockReset()
      .mockResolvedValue({ ok: true, items: [rows[0]!] });
    render(<Body />);
    await screen.findByText('Board');
    expect(screen.queryByTestId('saved-canvases-filter-archived')).toBeNull();
  });

  it('keeps the row in place and reports a failed archive', async () => {
    mocks.archive.mockResolvedValueOnce({ ok: false, status: 500, error: undefined } as never);
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: 'Archive Board' }));
    expect(await screen.findByText('Canvas could not be archived.')).toBeTruthy();
    expect(screen.getByText('Board')).toBeTruthy();
  });
});

// Two tabs (or a stale tab and another device) saving the same canvas used to
// be last-write-wins, and Save kept writing to the last opened canvas even
// after the learner moved to an unrelated board.
describe('SavedCanvasesWidget versioned save', () => {
  const opened = {
    id: 'c1',
    title: 'Board',
    roomCode: null,
    updatedAt: '2026-11-03T09:00:00.123456Z',
    doc: { nodes: [] },
    ownerProfileId: null,
  };

  beforeEach(() => {
    auth.userId = 'acct-1';
    auth.loading = false;
    allowPro();
    board.key = 'arrays:learn|two-sum';
    mocks.create.mockClear();
    mocks.update.mockClear();
    mocks.apply.mockClear();
    mocks.fetch.mockReset().mockResolvedValue({ ok: true, status: 200, data: opened });
  });

  async function openBoard() {
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    await waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(1));
  }

  const saveButton = () => screen.getByRole('button', { name: 'Save current canvas' });

  it('saves against the opened version and offers reload or keep mine on a conflict', async () => {
    await openBoard();
    mocks.update.mockResolvedValueOnce({ ok: false, status: 409, error: 'stale' } as never);
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith(
      'c1',
      { nodes: [] },
      { expectedUpdatedAt: '2026-11-03T09:00:00.123456Z' },
    );
    expect(await screen.findByText(/was saved somewhere else/)).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();

    mocks.update.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'c1', updatedAt: '2026-11-03T10:05:00Z' },
    } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2));
    expect(mocks.update).toHaveBeenLastCalledWith('c1', { nodes: [] }, {});
    await waitFor(() => expect(screen.queryByText(/was saved somewhere else/)).toBeNull());

    // The next save builds on the version that overwrite produced.
    await waitFor(() => expect(saveButton()).toHaveProperty('disabled', false));
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(3));
    expect(mocks.update).toHaveBeenLastCalledWith(
      'c1',
      { nodes: [] },
      { expectedUpdatedAt: '2026-11-03T10:05:00Z' },
    );
  });

  it('reloads the saved copy instead of overwriting it', async () => {
    await openBoard();
    mocks.update.mockResolvedValueOnce({ ok: false, status: 409, error: 'stale' } as never);
    fireEvent.click(saveButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Reload saved' }));
    await waitFor(() => expect(mocks.apply).toHaveBeenCalledTimes(2));
    expect(mocks.update).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText(/was saved somewhere else/)).toBeNull());
  });

  it('does not save another board over the canvas opened earlier', async () => {
    await openBoard();
    expect(screen.getByText('Save updates “Board”')).toBeTruthy();
    board.key = 'graphs:learn|clone-graph';
    // The server keeps 200 characters; the field stops there instead of a
    // silent truncation on save.
    expect((screen.getByLabelText('Canvas title') as HTMLInputElement).maxLength).toBe(200);
    fireEvent.change(screen.getByLabelText('Canvas title'), { target: { value: 'Graph' } });
    await waitFor(() => expect(screen.queryByText('Save updates “Board”')).toBeNull());
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('saves as a new canvas on request', async () => {
    await openBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Save as new' }));
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('refuses to open a canvas whose stored doc is null', async () => {
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...opened, doc: null },
    } as never);
    render(<Body />);
    await screen.findByText('Board');
    fireEvent.click(screen.getByRole('button', { name: /open/i }));
    expect(await screen.findByText('Canvas could not be opened.')).toBeTruthy();
    expect(mocks.apply).not.toHaveBeenCalled();
  });
});
