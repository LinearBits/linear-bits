// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  chooseMemoryRoom,
  resetMemoryRoomChoice,
  resetMemoryRoomChoicesForTests,
} from '@/store/persistence/memoryRoomChoices';
import { ScratchCommentsPanel } from './ScratchCommentsPanel';
import { ScratchRoomsPanel } from './ScratchRoomsPanel';

const ITEM = 'two-sum-sorted';
const TITLE = authoringCatalog.getItem(ITEM)!.title;

const flags = { memory_rooms: true, orbit: true };
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: keyof typeof flags) => flags[key],
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    identityEpoch: 1,
    configured: true,
    isAnonymous: false,
    profile: { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' },
  }),
}));

vi.mock('@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms', () => ({
  problemMemoryRoomsFromPublicArt: ({ itemId }: { itemId: string }) =>
    itemId === 'two-sum-sorted'
      ? [
          { id: 'problem', name: 'Harbor Room', variant: null, imageUrl: '/a.webp' },
          { id: 'array', name: 'Array Room', variant: 'Alternate 1', imageUrl: '/b.webp' },
        ]
      : [],
}));

const listMyOrbitComments = vi.fn();
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  listMyOrbitComments: (...args: unknown[]) => listMyOrbitComments(...args),
}));

function comment(over: Record<string, unknown>) {
  return {
    id: 'c1',
    entityType: 'item',
    entityId: ITEM,
    author: null,
    reaction: null,
    body: 'two pointers, not a map',
    createdAt: new Date().toISOString(),
    editedAt: null,
    mine: true,
    ...over,
  };
}

beforeEach(() => {
  setLiveCatalog(authoringCatalog);
  flags.memory_rooms = true;
  flags.orbit = true;
  listMyOrbitComments.mockReset();
});

afterEach(() => {
  localStorage.clear();
  resetMemoryRoomChoicesForTests();
});

describe('ScratchRoomsPanel', () => {
  it('lists the rooms the learner set and opens one', () => {
    chooseMemoryRoom(ITEM, 'array');
    const onOpenRoom = vi.fn();
    render(<ScratchRoomsPanel onOpenRoom={onOpenRoom} />);

    fireEvent.click(
      screen.getByRole('button', { name: `Open your memory room for ${TITLE}: Array Room` }),
    );
    expect(onOpenRoom).toHaveBeenCalledWith(ITEM);
    expect(screen.getByText('Array Room · Alternate 1')).toBeTruthy();
  });

  it('renders nothing with no pick, a reset pick, an unpublished pick, or the flag off', () => {
    const view = render(<ScratchRoomsPanel onOpenRoom={vi.fn()} />);
    expect(view.container.firstChild).toBeNull();

    chooseMemoryRoom(ITEM, 'array');
    resetMemoryRoomChoice(ITEM);
    view.rerender(<ScratchRoomsPanel onOpenRoom={vi.fn()} />);
    expect(view.container.firstChild).toBeNull();

    chooseMemoryRoom(ITEM, 'gone-room');
    view.rerender(<ScratchRoomsPanel onOpenRoom={vi.fn()} />);
    expect(view.container.firstChild).toBeNull();

    chooseMemoryRoom(ITEM, 'array');
    flags.memory_rooms = false;
    view.rerender(<ScratchRoomsPanel onOpenRoom={vi.fn()} />);
    expect(view.container.firstChild).toBeNull();
  });

  it('explains an empty column when its host gives it one', () => {
    render(<ScratchRoomsPanel onOpenRoom={vi.fn()} showEmpty />);
    expect(screen.getByText(/collects here/)).toBeTruthy();
  });
});

describe('ScratchCommentsPanel', () => {
  it('lists the learner’s own comments and links each to where it was posted', async () => {
    listMyOrbitComments.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        comments: [
          comment({}),
          comment({ id: 'c2', entityType: 'memory_room', body: 'the lighthouse is the pivot' }),
          comment({ id: 'c3', entityType: 'course', entityId: 'arrays', body: 'solid course' }),
        ],
        nextBefore: null,
        nextBeforeId: null,
      },
    });
    const onOpenProblem = vi.fn();
    const onOpenRoom = vi.fn();
    render(<ScratchCommentsPanel ready onOpenProblem={onOpenProblem} onOpenRoom={onOpenRoom} />);

    expect(await screen.findByText('two pointers, not a map')).toBeTruthy();
    const links = screen.getAllByRole('button', { name: TITLE });
    fireEvent.click(links[0]!);
    fireEvent.click(links[1]!);
    expect(onOpenProblem).toHaveBeenCalledWith(ITEM);
    expect(onOpenRoom).toHaveBeenCalledWith(ITEM);
    // A course has no page to open from here: named, not linked.
    expect(screen.getByText('Course')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Course' })).toBeNull();
  });

  it('explains each empty state when it has a pane of its own', async () => {
    listMyOrbitComments.mockResolvedValue({ ok: false, status: 500, error: 'down' });
    const view = render(
      <ScratchCommentsPanel ready onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} showEmpty />,
    );
    expect(await screen.findByText('Your comments could not be loaded right now.')).toBeTruthy();

    listMyOrbitComments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { comments: [], nextBefore: null, nextBeforeId: null },
    });
    view.unmount();
    render(<ScratchCommentsPanel ready onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} showEmpty />);
    expect(await screen.findByText(/Comments you post on problems/)).toBeTruthy();
  });

  it('tells a signed-in learner their comments wait for sync, not to sign in', () => {
    render(
      <ScratchCommentsPanel ready={false} onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} showEmpty />,
    );
    expect(screen.getByText('Your comments load when account sync is back.')).toBeTruthy();
    expect(listMyOrbitComments).not.toHaveBeenCalled();
  });

  it('stays hidden when the read fails, and never reads for a guest or with the flag off', async () => {
    listMyOrbitComments.mockResolvedValue({ ok: false, status: 400, error: 'bad' });
    const view = render(
      <ScratchCommentsPanel ready onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} />,
    );
    await vi.waitFor(() => expect(listMyOrbitComments).toHaveBeenCalledTimes(1));
    expect(view.container.firstChild).toBeNull();

    listMyOrbitComments.mockClear();
    view.rerender(
      <ScratchCommentsPanel ready={false} onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} />,
    );
    flags.orbit = false;
    view.rerender(<ScratchCommentsPanel ready onOpenProblem={vi.fn()} onOpenRoom={vi.fn()} />);
    expect(listMyOrbitComments).not.toHaveBeenCalled();
  });
});
