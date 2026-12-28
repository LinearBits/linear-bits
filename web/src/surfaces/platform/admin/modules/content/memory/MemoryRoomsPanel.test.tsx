/**
 * @vitest-environment happy-dom
 */
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { ToastProvider } from '@admin/shell/ToastProvider';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { MemoryRoomsPanel } from './MemoryRoomsPanel';
import {
  fetchAdminMemoryRoomOverrides,
  resetAdminMemoryRoomOverrides,
  saveAdminMemoryRoomOverrides,
  setAdminMemoryRoomPublishStatus,
  type AdminMemoryRoomOverride,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';

const permission = vi.hoisted(() => ({ canDelete: true, canEdit: true }));
vi.mock('./ProblemMemoryRoomsBookDownload', () => ({
  ProblemMemoryRoomsBookDownload: () => null,
}));

const dndRenders = vi.hoisted(() => ({ count: 0, drag: null as unknown }));
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  return {
    ...actual,
    DndContext: (props: ComponentProps<typeof actual.DndContext>) => {
      dndRenders.count += 1;
      return (
        <>
          <actual.DndContext {...props} />
          {/* Pointer drags do not run in happy-dom; this replays a drop. */}
          <button
            tabIndex={0}
            type="button"
            hidden
            aria-label="Simulate drop"
            onClick={() => props.onDragEnd?.(dndRenders.drag as never)}
          />
        </>
      );
    },
  };
});

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_resource: string, action: string) =>
    action === 'delete' ? permission.canDelete : permission.canEdit,
}));

vi.mock('./memoryRoomsApi', async () => {
  // Only the requests are stubbed: the status vocabulary (labels, verbs, the
  // hidden derivation) is the contract this panel renders from, so a test that
  // faked it would stop proving the two agree.
  const actual = await vi.importActual<typeof import('./memoryRoomsApi')>('./memoryRoomsApi');
  return {
    ...actual,
    fetchAdminMemoryRoomOverrides: vi.fn(),
    saveAdminMemoryRoomOverrides: vi.fn(),
    setAdminMemoryRoomPublishStatus: vi.fn(),
    resetAdminMemoryRoomOverrides: vi.fn(),
  };
});

function room(overrides: Partial<ProblemMemoryRoom> = {}): ProblemMemoryRoom {
  return {
    id: 'problem',
    kind: 'problem',
    sceneId: 'problem',
    name: 'Two Sum',
    variant: null,
    blurb: '',
    imageLogicalPath: '',
    imageAssetKey: '',
    imageWidth: null,
    imageHeight: null,
    imageUrl: 'https://cdn.example/two-sum.webp',
    gifUrl: null,
    videoUrl: null,
    ...overrides,
  };
}

function roomsFixture(): Record<string, ProblemMemoryRoom[]> {
  return {
    'two-sum': [
      room(),
      room({
        id: 'problem-alt',
        name: 'Two Sum',
        variant: 'Alternate',
        imageUrl: 'https://cdn.example/two-sum-alt.webp',
      }),
    ],
    'move-zeroes': [
      room({ id: 'problem', name: 'Move Zeroes', imageUrl: 'https://cdn.example/mz.webp' }),
    ],
  };
}

const roomsByProblem: Record<string, ProblemMemoryRoom[]> = roomsFixture();

vi.mock('@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms', () => ({
  rawProblemMemoryRoomsFromPublicArt: vi.fn(
    ({ itemId }: { itemId: string }) => roomsByProblem[itemId] ?? [],
  ),
}));

// Stubbed to keep this test on the panel's wiring: the real dialog decodes the
// room spec and fetches every annotation row, which is its own test's subject.
vi.mock('./MemoryRoomDotsDialog', () => ({
  MemoryRoomDotsDialog: ({ itemId, roomLabel }: { itemId: string; roomLabel: string }) => (
    <div role="dialog" aria-label={`Place dots ${itemId} ${roomLabel}`} />
  ),
}));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));

import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';

function catalogFixture() {
  return [
    {
      id: 'arrays',
      title: 'Arrays',
      group: 'core',
      family: 'core',
      problemCount: 2,
      topics: [
        {
          id: 'arrays-basics',
          title: 'Arrays Basics',
          items: [
            { id: 'two-sum', title: 'Two Sum', kind: 'problem' },
            { id: 'move-zeroes', title: 'Move Zeroes', kind: 'problem' },
            { id: 'arrays-intro', title: 'Arrays Intro', kind: 'reading' },
          ],
        },
      ],
    },
  ];
}

function override(
  patch: Partial<AdminMemoryRoomOverride> & { roomId: string },
): AdminMemoryRoomOverride {
  const publishStatus: MemoryRoomPublishStatus = patch.publishStatus ?? 'published';
  return {
    itemId: 'two-sum',
    publishStatus,
    statusNote: null,
    statusChangedAt: '2026-08-01T00:00:00Z',
    hidden: publishStatus !== 'published',
    isDefault: false,
    sortOrder: null,
    version: 3,
    updatedAt: '2026-08-01T00:00:00Z',
    updatedBy: 'admin@example.com',
    ...patch,
  };
}

function overridesFixture(): AdminMemoryRoomOverride[] {
  return [override({ roomId: 'problem-alt' })];
}

function renderPanel() {
  return render(
    <ToastProvider>
      <MemoryRoomsPanel />
    </ToastProvider>,
  );
}

describe('MemoryRoomsPanel', () => {
  beforeEach(() => {
    Object.assign(roomsByProblem, roomsFixture());
    permission.canDelete = true;
    permission.canEdit = true;
    vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalogFixture() as never);
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue(overridesFixture());
    vi.mocked(saveAdminMemoryRoomOverrides).mockResolvedValue({
      ok: true,
      status: 200,
      data: { overrides: overridesFixture() },
    });
    vi.mocked(setAdminMemoryRoomPublishStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        override: override({ roomId: 'problem-alt', publishStatus: 'in_review', version: 4 }),
      },
    });
    vi.mocked(resetAdminMemoryRoomOverrides).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true },
    });
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    vi.clearAllMocks();
  });

  it('loads problems from the catalog and renders each room as a card', async () => {
    renderPanel();

    expect(await screen.findByRole('region', { name: 'Two Sum' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Move Zeroes' })).toBeTruthy();
    // The `arrays-intro` reading item is not a problem — it has no memory
    // rooms to manage and must not get a card of its own.
    expect(screen.queryByRole('region', { name: 'Arrays Intro' })).toBeNull();

    const twoSum = screen.getByRole('region', { name: 'Two Sum' });
    expect(within(twoSum).getByText('2 rooms')).toBeTruthy();
    const primary = within(twoSum).getByAltText('Two Sum');
    expect(primary.getAttribute('src')).toBe('https://cdn.example/two-sum.webp');
    expect(primary.hasAttribute('loading')).toBe(false);
    expect(within(twoSum).getByAltText('Two Sum — Alternate').getAttribute('src')).toBe(
      'https://cdn.example/two-sum-alt.webp',
    );
  });

  it('replaces a failed painting with a placeholder instead of a broken image', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    fireEvent.error(within(twoSum).getByAltText('Two Sum'));
    expect(within(twoSum).queryByAltText('Two Sum')).toBeNull();
    expect(within(twoSum).getByRole('img', { name: 'Two Sum' })).toBeTruthy();

    fireEvent.click(within(twoSum).getByRole('button', { name: 'Retry Two Sum' }));
    expect(within(twoSum).getByAltText('Two Sum')).toBeTruthy();
  });

  it('retries the painting when a later refresh publishes a new url', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    fireEvent.error(within(twoSum).getByAltText('Two Sum'));

    roomsByProblem['two-sum'] = [
      room({ imageUrl: 'https://cdn.example/two-sum-v2.webp' }),
      roomsByProblem['two-sum']![1]!,
    ];
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect((await within(twoSum).findByAltText('Two Sum')).getAttribute('src')).toBe(
      'https://cdn.example/two-sum-v2.webp',
    );
  });

  it('sends a room to review through its own audited transition, not the batch save', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(
      within(twoSum).getByRole('button', {
        name: 'Send to review Two Sum — Alternate for Two Sum',
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/withheld from learners/)).toBeTruthy();

    // A transition is audited like every other admin write: no reason, no move.
    const confirm = within(dialog).getByRole('button', { name: 'Send to review' });
    expect(confirm.hasAttribute('disabled')).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Operation reason'), {
      target: { value: 'Second pass on the art' },
    });
    fireEvent.change(within(dialog).getByLabelText('Status note (optional)'), {
      target: { value: 'Check the beam reads as a pointer' },
    });
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(setAdminMemoryRoomPublishStatus).toHaveBeenCalledWith('two-sum', 'problem-alt', {
        publishStatus: 'in_review',
        statusNote: 'Check the beam reads as a pointer',
        reason: 'Second pass on the art',
        expectedVersion: 3,
      }),
    );
    expect(saveAdminMemoryRoomOverrides).not.toHaveBeenCalled();

    // The card absorbs the transition rather than waiting for a refresh, and
    // the problem stays clean — a lifecycle move is not a pending edit.
    expect(await within(twoSum).findByText('In review')).toBeTruthy();
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
  });

  it('carries the version a transition bumped into the next batch save', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(
      within(twoSum).getByRole('button', {
        name: 'Send to review Two Sum — Alternate for Two Sum',
      }),
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Operation reason'), {
      target: { value: 'Second pass on the art' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to review' }));
    await within(twoSum).findByText('In review');

    fireEvent.click(within(twoSum).getByRole('button', { name: 'Move Two Sum — Alternate up' }));
    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Lead with the alternate painting' },
    });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }));

    await waitFor(() => expect(saveAdminMemoryRoomOverrides).toHaveBeenCalled());
    const [, rooms] = vi.mocked(saveAdminMemoryRoomOverrides).mock.calls[0]!;
    // Version 4, not the 3 the page loaded with: a save echoing the stale one
    // would 409 against the row the transition just rewrote.
    expect(rooms[0]).toMatchObject({
      roomId: 'problem-alt',
      publishStatus: 'in_review',
      expectedVersion: 4,
    });
  });

  it('surfaces a rejected transition in the dialog and leaves the room where it was', async () => {
    vi.mocked(setAdminMemoryRoomPublishStatus).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'memory room overrides changed; reload and try again',
    });
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(
      within(twoSum).getByRole('button', { name: 'Unpublish Two Sum — Alternate for Two Sum' }),
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Operation reason'), {
      target: { value: 'Pull the stale painting' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(within(twoSum).queryByText('Unpublished')).toBeNull();
  });

  it('shows how long a held room has waited and who held it, but not for live rooms', async () => {
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue([
      override({
        roomId: 'problem-alt',
        publishStatus: 'in_review',
        statusNote: 'Check the beam reads as a pointer',
        statusChangedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        updatedBy: 'reviewer@example.com',
      }),
    ]);
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    expect(within(twoSum).getByText(/^3h ago · .+ · reviewer@example\.com$/)).toBeTruthy();
    expect(within(twoSum).getByText('Check the beam reads as a pointer')).toBeTruthy();

    // Move Zeroes has no override — "live since" is not a queue, so a published
    // room grows no provenance line at all.
    const moveZeroes = screen.getByRole('region', { name: 'Move Zeroes' });
    expect(within(moveZeroes).queryByText(/ago/)).toBeNull();
  });

  it("starts a publish from a blank note instead of inheriting the hold's", async () => {
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue([
      override({
        roomId: 'problem-alt',
        publishStatus: 'in_review',
        statusNote: 'Check the beam reads as a pointer',
      }),
    ]);
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(
      within(twoSum).getByRole('button', { name: 'Publish Two Sum — Alternate for Two Sum' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(
      (within(dialog).getByLabelText('Status note (optional)') as HTMLInputElement).value,
    ).toBe('');

    // …while an amend of the hold itself keeps it.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(
      within(twoSum).getByRole('button', { name: 'Unpublish Two Sum — Alternate for Two Sum' }),
    );
    expect(
      (
        within(screen.getByRole('dialog')).getByLabelText(
          'Status note (optional)',
        ) as HTMLInputElement
      ).value,
    ).toBe('Check the beam reads as a pointer');
  });

  it('filters the list down to the rooms waiting at the review desk', async () => {
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue([
      override({ roomId: 'problem-alt', publishStatus: 'in_review' }),
    ]);
    renderPanel();
    expect(await screen.findByRole('region', { name: 'Two Sum' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Move Zeroes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'In review 1' }));

    // Move Zeroes has no override at all — every room it owns is published.
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Move Zeroes' })).toBeNull());
    expect(screen.getByRole('region', { name: 'Two Sum' })).toBeTruthy();
  });

  it('guards refresh, preserves dirty edits on cancel, and supports discarding them', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    const moveUp = { name: 'Move Two Sum — Alternate up' };
    fireEvent.click(within(twoSum).getByRole('button', moveUp));
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Discard unsaved memory-room changes?')).toBeTruthy();
    expect(fetchAdminMemoryRoomOverrides).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    // Still first in the order, so it can no longer move up.
    expect(within(twoSum).getByRole('button', moveUp).hasAttribute('disabled')).toBe(true);

    fireEvent.click(
      within(twoSum).getByRole('button', { name: 'Discard memory room edits for Two Sum' }),
    );
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    expect(within(twoSum).getByRole('button', moveUp).hasAttribute('disabled')).toBe(false);
  });

  it('types a reason into one card without re-rendering the others', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    await screen.findByRole('region', { name: 'Move Zeroes' });
    const settled = dndRenders.count;
    const reason = within(twoSum).getByLabelText('Operation reason');
    const values = ['T', 'Ti', 'Tid', 'Tidy'];
    for (const value of values) fireEvent.change(reason, { target: { value } });
    expect((reason as HTMLInputElement).value).toBe('Tidy');
    expect(dndRenders.count).toBe(settled + values.length);
  });

  it('keeps a drag made while a save is in flight instead of resetting to the saved order', async () => {
    let finishSave: (
      value: Awaited<ReturnType<typeof saveAdminMemoryRoomOverrides>>,
    ) => void = () => {};
    vi.mocked(saveAdminMemoryRoomOverrides).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Move Two Sum — Alternate up' }));
    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Lead with the alternate painting' },
    });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }));
    await waitFor(() => expect(saveAdminMemoryRoomOverrides).toHaveBeenCalledTimes(1));

    // The grip stays live while saving: the operator drags the primary back up.
    dndRenders.drag = { active: { id: 'problem' }, over: { id: 'problem-alt' } };
    fireEvent.click(within(twoSum).getByLabelText('Simulate drop'));
    finishSave({
      ok: true,
      status: 200,
      data: {
        overrides: [
          override({ roomId: 'problem-alt', sortOrder: 0, version: 4 }),
          override({ roomId: 'problem', sortOrder: 1, version: 1 }),
        ],
      },
    });

    await waitFor(() =>
      expect(
        within(twoSum)
          .getByRole('button', { name: 'Save memory rooms for Two Sum' })
          .hasAttribute('disabled'),
      ).toBe(true),
    );
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
    expect((within(twoSum).getByLabelText('Operation reason') as HTMLInputElement).value).toBe('');

    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Primary painting first after all' },
    });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }));
    await waitFor(() => expect(saveAdminMemoryRoomOverrides).toHaveBeenCalledTimes(2));
    const [, rooms] = vi.mocked(saveAdminMemoryRoomOverrides).mock.calls[1]!;
    expect(rooms).toEqual([
      expect.objectContaining({ roomId: 'problem', sortOrder: 0, expectedVersion: 1 }),
      expect.objectContaining({ roomId: 'problem-alt', sortOrder: 1, expectedVersion: 4 }),
    ]);
  });

  it('clears the saving state and keeps the draft when a save request rejects', async () => {
    vi.mocked(saveAdminMemoryRoomOverrides).mockRejectedValueOnce(new Error('network offline'));
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Move Two Sum — Alternate up' }));
    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Test rejected save' },
    });
    const save = within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' });
    fireEvent.click(save);

    expect(await screen.findByText('network offline')).toBeTruthy();
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
  });

  it('setting a room as default saves only that room, disabled unless published', async () => {
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue([
      override({ roomId: 'problem-alt', publishStatus: 'unpublished' }),
    ]);
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    // A room learners cannot see cannot be the cover.
    expect(
      within(twoSum)
        .getByRole('button', { name: 'Set Two Sum — Alternate as default for Two Sum' })
        .hasAttribute('disabled'),
    ).toBe(true);

    const defaultButton = within(twoSum).getByRole('button', {
      name: 'Set Two Sum as default for Two Sum',
    });
    expect(defaultButton.hasAttribute('disabled')).toBe(false);
    fireEvent.click(defaultButton);

    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Prefer the primary painting' },
    });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }));

    await waitFor(() =>
      expect(saveAdminMemoryRoomOverrides).toHaveBeenCalledWith(
        'two-sum',
        [
          {
            roomId: 'problem',
            publishStatus: 'published',
            statusNote: null,
            isDefault: true,
            sortOrder: null,
            expectedVersion: 0,
          },
        ],
        'Prefer the primary painting',
      ),
    );
  });

  it('reordering with the move buttons saves an explicit sortOrder for every affected room', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(within(twoSum).getByRole('button', { name: 'Move Two Sum — Alternate up' }));
    fireEvent.change(within(twoSum).getByLabelText('Operation reason'), {
      target: { value: 'Lead with the alternate painting' },
    });
    fireEvent.click(within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }));

    await waitFor(() =>
      expect(saveAdminMemoryRoomOverrides).toHaveBeenCalledWith(
        'two-sum',
        [
          {
            roomId: 'problem-alt',
            publishStatus: 'published',
            statusNote: null,
            isDefault: false,
            sortOrder: 0,
            expectedVersion: 3,
          },
          {
            roomId: 'problem',
            publishStatus: 'published',
            statusNote: null,
            isDefault: false,
            sortOrder: 1,
            expectedVersion: 0,
          },
        ],
        'Lead with the alternate painting',
      ),
    );
  });

  it('resets a problem after confirmation, clearing its dirty state', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(within(twoSum).getByRole('button', { name: 'Reset memory rooms for Two Sum' }));
    expect(resetAdminMemoryRoomOverrides).not.toHaveBeenCalled();

    const confirm = screen.getByRole('button', { name: 'Reset to defaults' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Operation reason'), {
      target: { value: 'Back to the authored set' },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(resetAdminMemoryRoomOverrides).toHaveBeenCalledWith('two-sum', {
        reason: 'Back to the authored set',
        expectedVersions: { 'problem-alt': 3 },
      }),
    );
    expect(
      within(twoSum).getByRole('button', { name: 'Save memory rooms for Two Sum' }).textContent,
    ).toContain('Rooms saved');
  });

  it('refuses to reset over a change another operator made after this panel loaded', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    vi.mocked(fetchAdminMemoryRoomOverrides).mockResolvedValue([
      override({ roomId: 'problem-alt', publishStatus: 'unpublished', version: 4 }),
    ]);

    fireEvent.click(within(twoSum).getByRole('button', { name: 'Reset memory rooms for Two Sum' }));
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Operation reason'), {
      target: { value: 'Back to the authored set' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/changed since this panel/);
    expect(resetAdminMemoryRoomOverrides).not.toHaveBeenCalled();
  });

  it('hides the reset control from operators without delete access', async () => {
    permission.canDelete = false;
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    expect(
      within(twoSum).queryByRole('button', { name: 'Reset memory rooms for Two Sum' }),
    ).toBeNull();
  });

  it('disables editing controls without content-edit access', async () => {
    permission.canEdit = false;
    permission.canDelete = false;
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });
    expect(
      screen.getByText('Content edit access is required to change memory rooms.'),
    ).toBeTruthy();
    expect(
      within(twoSum)
        .getByRole('button', { name: 'Unpublish Two Sum for Two Sum' })
        .hasAttribute('disabled'),
    ).toBe(true);
    expect(twoSum.querySelector('[aria-roledescription="sortable"]')).toBeNull();
    expect(
      within(twoSum).queryByRole('button', { name: 'Reset memory rooms for Two Sum' }),
    ).toBeNull();
    expect((within(twoSum).getByLabelText('Operation reason') as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
    fireEvent.click(
      within(twoSum).getByRole('button', { name: 'Place dots on Two Sum for Two Sum' }),
    );
    expect(screen.getByRole('dialog', { name: 'Place dots two-sum Two Sum' })).toBeTruthy();
  });

  it('opens the dot placement tool for the plate whose row was clicked', async () => {
    renderPanel();
    const twoSum = await screen.findByRole('region', { name: 'Two Sum' });

    fireEvent.click(
      within(twoSum).getByRole('button', {
        name: 'Place dots on Two Sum — Alternate for Two Sum',
      }),
    );

    expect(
      screen.getByRole('dialog', { name: 'Place dots two-sum Two Sum — Alternate' }),
    ).toBeTruthy();
  });

  it('keeps the previous list visible when a refresh fails', async () => {
    renderPanel();
    expect(await screen.findByRole('region', { name: 'Two Sum' })).toBeTruthy();

    vi.mocked(fetchAdminMemoryRoomOverrides).mockRejectedValueOnce(
      new Error('backend unavailable'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText('Refresh failed: backend unavailable')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Two Sum' })).toBeTruthy();
  });
});
