/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@admin/shell/ToastProvider';
import type { MemoryRoomSceneSpec } from '@/surfaces/learning/learn/memory-room/decoder/types';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { MemoryRoomDotsDialog } from './MemoryRoomDotsDialog';
import {
  clearAdminMemoryRoomAnnotations,
  fetchAdminMemoryRoomAnnotations,
  saveAdminMemoryRoomAnnotations,
  type AdminMemoryRoomAnnotation,
} from './memoryRoomsApi';

vi.mock('./memoryRoomsApi', async () => {
  // Only the requests are stubbed: the 3-500 reason rule is the contract this
  // dialog gates Save on, so faking it would stop proving the two agree.
  const actual = await vi.importActual<typeof import('./memoryRoomsApi')>('./memoryRoomsApi');
  return {
    ...actual,
    fetchAdminMemoryRoomAnnotations: vi.fn(),
    saveAdminMemoryRoomAnnotations: vi.fn(),
    clearAdminMemoryRoomAnnotations: vi.fn(),
  };
});

vi.mock('@/surfaces/learning/learn/memory-room/decoder/specDecode', () => ({
  decodeMemoryRoom: vi.fn(),
}));

import { decodeMemoryRoom } from '@/surfaces/learning/learn/memory-room/decoder/specDecode';

/** 400x200 on screen, so one board percent is four pixels across and two down. */
const PLATE_RECT = {
  left: 0,
  top: 0,
  width: 400,
  height: 200,
  right: 400,
  bottom: 200,
  x: 0,
  y: 0,
  toJSON: () => ({}),
} as DOMRect;

const ROOM: ProblemMemoryRoom = {
  id: 'problem',
  kind: 'problem',
  sceneId: 'problem',
  name: 'Two Sum',
  variant: null,
  blurb: 'Two pointers from both ends.',
  imageLogicalPath: 'memory-scenes/problems/arrays/two-sum.webp',
  imageAssetKey: 'memory-scenes/problems/arrays/two-sum.abc123.webp',
  imageWidth: 1600,
  imageHeight: 800,
  imageUrl: 'https://cdn.example/two-sum.webp',
  gifUrl: null,
  videoUrl: null,
};

function sceneFixture(): MemoryRoomSceneSpec {
  return {
    key: 'two-sum:problem',
    assetPath: ROOM.imageLogicalPath,
    assetKey: ROOM.imageAssetKey,
    title: 'Two Sum',
    roomName: 'Two Sum',
    kindLabel: 'Problem room',
    encoding: 'Two pointers from both ends.',
    grammar: 'v2.0',
    verification: 'authored',
    status: 'verified',
    plateAlignment: 'legacy',
    characters: [],
    facts: [
      { id: 'setting', slot: 'setting', label: 'The hall', value: 'A long sorted hall' },
      { id: 'anchor', slot: 'anchor', label: 'Anchor', value: 'Two pointers' },
    ],
    hotspots: [
      {
        id: 'setting',
        label: 'The hall',
        x: 20,
        y: 28,
        detail: 'A long sorted hall',
        factId: 'setting',
        placement: 'derived',
      },
      {
        id: 'anchor',
        label: 'Anchor',
        x: 50,
        y: 47,
        detail: 'Two pointers',
        factId: 'anchor',
        placement: 'derived',
      },
    ],
  };
}

function annotationFixture(
  patch: Partial<AdminMemoryRoomAnnotation> = {},
): AdminMemoryRoomAnnotation {
  return {
    itemId: 'two-sum',
    roomId: 'problem',
    assetKey: ROOM.imageAssetKey,
    placements: [{ factId: 'setting', x: 10, y: 12 }],
    specGrammar: 'v2.0',
    plateAligned: false,
    note: null,
    version: 4,
    updatedAt: '2026-08-01T00:00:00Z',
    updatedBy: 'admin@example.com',
    ...patch,
  };
}

const onClose = vi.fn();

function renderDialog(props: { canDelete?: boolean } = {}) {
  return render(
    <ToastProvider>
      <MemoryRoomDotsDialog
        itemId="two-sum"
        problemTitle="Two Sum"
        room={ROOM}
        roomLabel="Two Sum"
        canEdit
        canDelete={props.canDelete ?? true}
        onClose={onClose}
      />
    </ToastProvider>,
  );
}

/** The aspect-locked box the dots are positioned inside. */
async function plate(): Promise<HTMLElement> {
  const image = await screen.findByAltText('Two Sum plate');
  return image.parentElement as HTMLElement;
}

async function cue(name: RegExp): Promise<HTMLElement> {
  return screen.findByRole('button', { name });
}

describe('MemoryRoomDotsDialog', () => {
  beforeEach(() => {
    onClose.mockReset();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(PLATE_RECT);
    vi.mocked(decodeMemoryRoom).mockResolvedValue(sceneFixture());
    vi.mocked(fetchAdminMemoryRoomAnnotations).mockResolvedValue([annotationFixture()]);
    vi.mocked(saveAdminMemoryRoomAnnotations).mockResolvedValue({
      ok: true,
      status: 200,
      data: { annotation: annotationFixture({ version: 5 }) },
    });
    vi.mocked(clearAdminMemoryRoomAnnotations).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('draws the plate box at the painting’s own aspect and shows placed vs derived cues', async () => {
    renderDialog();

    // A percentage of the box only means a percentage of the painting when the
    // two share an aspect ratio; anything else letterboxes and offsets the dots.
    expect((await plate()).style.aspectRatio).toBe('1600 / 800');

    expect(await cue(/The hall — placed at 10\.0%, 12\.0%/)).toBeTruthy();
    expect(await cue(/Anchor — derived/)).toBeTruthy();
    expect(screen.getByText(/1 of 2 cues placed on this plate/)).toBeTruthy();
  });

  it('locks placement after a plate image failure and retries the same CDN url', async () => {
    renderDialog();

    fireEvent.error(await screen.findByAltText('Two Sum plate'));
    expect(screen.getByRole('img', { name: 'Two Sum plate unavailable' })).toBeTruthy();
    fireEvent.click(await cue(/^Anchor/));
    expect(
      screen.getByRole('button', { name: 'Place at derived spot' }).hasAttribute('disabled'),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Retry Two Sum plate' }));
    expect(await screen.findByAltText('Two Sum plate')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Place at derived spot' }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('places the armed cue where the plate was clicked, as a rounded percentage', async () => {
    renderDialog();
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(await plate(), { clientX: 100, clientY: 50 });

    // 100/400 across, 50/200 down.
    expect(await cue(/Anchor — placed at 25\.0%, 25\.0%/)).toBeTruthy();
  });

  it('ignores a plate click while no cue is armed', async () => {
    renderDialog();
    fireEvent.click(await plate(), { clientX: 100, clientY: 50 });
    expect(await cue(/Anchor — derived/)).toBeTruthy();
  });

  it('moves an existing dot by dragging it', async () => {
    renderDialog();
    const dot = (await plate()).querySelector('[data-room-dot="setting"]')!;

    fireEvent.pointerDown(dot);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 100 }));
    window.dispatchEvent(new PointerEvent('pointerup'));

    expect(await cue(/The hall — placed at 50\.0%, 50\.0%/)).toBeTruthy();

    // The release ends the drag: a later move must not keep steering the dot.
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 40, clientY: 20 }));
    expect(await cue(/The hall — placed at 50\.0%, 50\.0%/)).toBeTruthy();
  });

  it('places and nudges with the keyboard alone', async () => {
    renderDialog();
    const anchor = await cue(/^Anchor/);
    fireEvent.click(anchor);

    // No mouse anywhere: the derived spot is the starting point, then arrows.
    fireEvent.click(screen.getByRole('button', { name: /Place at derived spot/ }));
    expect(await cue(/Anchor — placed at 50\.0%, 47\.0%/)).toBeTruthy();

    fireEvent.keyDown(anchor, { key: 'ArrowRight' });
    expect(await cue(/Anchor — placed at 51\.0%, 47\.0%/)).toBeTruthy();

    fireEvent.keyDown(await cue(/^Anchor/), { key: 'ArrowUp', shiftKey: true });
    expect(await cue(/Anchor — placed at 51\.0%, 46\.9%/)).toBeTruthy();
  });

  it('treats a nudge on an unplaced cue as authoring it from the derived spot', async () => {
    renderDialog();
    const anchor = await cue(/^Anchor/);
    fireEvent.click(anchor);
    fireEvent.keyDown(anchor, { key: 'ArrowDown' });
    expect(await cue(/Anchor — placed at 50\.0%, 48\.0%/)).toBeTruthy();
  });

  it('saves against the current plate revision and the version it read', async () => {
    renderDialog();
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(await screen.findByRole('button', { name: /Place at derived spot/ }));
    fireEvent.click(
      screen.getByText('Plate matches the spec').closest('label')!.querySelector('input')!,
    );
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Read the anchor off the plate' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save dots for Two Sum' }));

    await waitFor(() =>
      expect(saveAdminMemoryRoomAnnotations).toHaveBeenCalledWith('two-sum', 'problem', {
        assetKey: ROOM.imageAssetKey,
        placements: [
          { factId: 'setting', x: 10, y: 12 },
          { factId: 'anchor', x: 50, y: 47 },
        ],
        specGrammar: 'v2.0',
        plateAligned: true,
        note: null,
        reason: 'Read the anchor off the plate',
        expectedVersion: 4,
      }),
    );
  });

  it('refuses to save without a reason in the audited 3-500 range', async () => {
    renderDialog();
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(await screen.findByRole('button', { name: /Place at derived spot/ }));

    const save = screen.getByRole('button', { name: 'Save dots for Two Sum' });
    expect(save.hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Operation reason'), { target: { value: 'ok' } });
    expect(save.hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Operation reason'), { target: { value: 'checked' } });
    expect(save.hasAttribute('disabled')).toBe(false);
  });

  it('withholds the aligned claim until every cue has a dot', async () => {
    renderDialog();
    const aligned = (await screen.findByText('Plate matches the spec'))
      .closest('label')!
      .querySelector('input')!;
    expect(aligned.hasAttribute('disabled')).toBe(true);

    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(screen.getByRole('button', { name: /Place at derived spot/ }));
    expect(aligned.hasAttribute('disabled')).toBe(false);

    // Taking a dot away un-claims it rather than leaving a half-placed plate
    // marked as matching the spec.
    fireEvent.click(aligned);
    expect(aligned.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Remove dot' }));
    expect(aligned.checked).toBe(false);
  });

  it('tells the operator to reload on a 409 instead of clobbering the other save', async () => {
    vi.mocked(saveAdminMemoryRoomAnnotations).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'version conflict',
    });
    renderDialog();
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(await screen.findByRole('button', { name: /Place at derived spot/ }));
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Read the anchor off the plate' },
    });
    const save = screen.getByRole('button', { name: 'Save dots for Two Sum' });
    fireEvent.click(save);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'reload to see their placements',
    );
    expect(save.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Reload placements/ })).toBeTruthy();
  });

  it('clears every placement only behind a confirmation', async () => {
    renderDialog();
    fireEvent.change(await screen.findByLabelText('Operation reason'), {
      target: { value: 'Plate was re-rendered' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Clear dots/ }));

    const confirm = screen.getAllByRole('dialog').at(-1)!;
    expect(within(confirm).getByText(/Nobody can regenerate them/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Clear dots' }));

    await waitFor(() =>
      expect(clearAdminMemoryRoomAnnotations).toHaveBeenCalledWith(
        'two-sum',
        'problem',
        'Plate was re-rendered',
      ),
    );
    expect(await cue(/The hall — derived/)).toBeTruthy();
  });

  it('opens a cue on its derived plate coordinate when hotspot.id is not the fact id', async () => {
    const scene = sceneFixture();
    const remapped = {
      ...scene,
      hotspots: scene.hotspots.map((hotspot) =>
        hotspot.factId === 'setting' ? { ...hotspot, id: 'room' } : hotspot,
      ),
    };
    vi.mocked(decodeMemoryRoom).mockResolvedValue(remapped);
    vi.mocked(fetchAdminMemoryRoomAnnotations).mockResolvedValue([]);
    renderDialog();

    fireEvent.click(await cue(/^The hall/));
    expect(screen.getByText(/20\.0%, 28\.0%/)).toBeTruthy();
  });

  it('hides the destructive action from an operator without delete', async () => {
    renderDialog({ canDelete: false });
    await screen.findByAltText('Two Sum plate');
    expect(screen.queryByRole('button', { name: /Clear dots/ })).toBeNull();
  });

  it('will not save a plate emptied of its dots without delete access', async () => {
    renderDialog({ canDelete: false });
    fireEvent.click(await cue(/^The hall/));
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Wrong spot' },
    });
    const save = screen.getByRole('button', { name: 'Save dots for Two Sum' });
    expect(screen.queryByText('Clearing every dot needs delete access.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Remove dot' }));
    expect(save.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Clearing every dot needs delete access.')).toBeTruthy();

    // Any dot left on the plate is an edit, not a clear.
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(screen.getByRole('button', { name: /Place at derived spot/ }));
    expect(save.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText('Clearing every dot needs delete access.')).toBeNull();
  });

  it('lets an operator with delete access save a plate emptied of its dots', async () => {
    renderDialog();
    fireEvent.click(await cue(/^The hall/));
    fireEvent.click(screen.getByRole('button', { name: 'Remove dot' }));
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Wrong spot' },
    });
    expect(
      screen.getByRole('button', { name: 'Save dots for Two Sum' }).hasAttribute('disabled'),
    ).toBe(false);
    expect(screen.queryByText('Clearing every dot needs delete access.')).toBeNull();
  });

  it('asks before the footer Close discards unsaved placements', async () => {
    renderDialog();
    fireEvent.click(await cue(/^Anchor/));
    fireEvent.click(await screen.findByRole('button', { name: /Place at derived spot/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).not.toHaveBeenCalled();
    const confirm = screen.getAllByRole('dialog').at(-1)!;
    expect(within(confirm).getByText(/Discard unsaved/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Discard and close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
