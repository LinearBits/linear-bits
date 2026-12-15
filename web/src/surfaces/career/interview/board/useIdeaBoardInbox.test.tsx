/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { addToIdeaBoard, IDEA_BOARD_INBOX_KEY } from '@/lib/navigation/ideaBoardInbox';
import {
  peekPendingCanvasAddition,
  setPendingCanvasAddition,
} from '@/store/canvas/pendingProblemDrop';
import {
  appPresetFromDrop,
  entityRefFromPendingAddition,
  useIdeaBoardInbox,
} from './useIdeaBoardInbox';
import type { IdeaNotePreset } from './ideaBoardDocument';

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const items: Record<string, unknown> = {
    'two-sum': { id: 'two-sum', kind: 'problem', title: 'Two Sum', tags: [] },
  };
  const catalog = {
    items: Object.values(items),
    courses: [],
    getItem: (id: string) => items[id],
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return { ...actual, getLiveCatalog: () => catalog };
});

function Board({
  enabled,
  place,
  notify,
  full,
}: {
  enabled: boolean;
  place: (preset: IdeaNotePreset) => string | undefined;
  notify: (message: string) => void;
  full?: () => boolean;
}) {
  useIdeaBoardInbox({ enabled, place, notify, ...(full ? { full } : {}) });
  return null;
}

afterEach(() => localStorage.clear());

describe('useIdeaBoardInbox', () => {
  it('places what waited in the inbox when the board opens', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    addToIdeaBoard({ kind: 'problem', id: 'two-sum' });
    addToIdeaBoard({ kind: 'app', type: 'skill', id: 'kubernetes' });
    const place = vi.fn(() => 'card');
    const notify = vi.fn();
    render(<Board enabled place={place} notify={notify} />);
    await waitFor(() => expect(place).toHaveBeenCalledTimes(2));
    expect(place).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ kind: 'problem', title: 'Two Sum' }),
    );
    expect(place).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ kind: 'app', meta: { entity: 'skill', autoTitle: true } }),
    );
    expect(notify).toHaveBeenLastCalledWith('Added 2 cards from the app');
    expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).toBeNull();
  });

  it('places what the problem page pinned for the canvas, before and while the board is open', async () => {
    setPendingCanvasAddition({ kind: 'animation', id: 'two-sum', title: 'Two Sum Visualizer' });
    const place = vi.fn(() => 'card');
    render(<Board enabled place={place} notify={vi.fn()} />);
    await waitFor(() => expect(place).toHaveBeenCalledTimes(1));
    expect(place).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'animation',
        referenceId: 'two-sum',
        title: 'Two Sum Visualizer',
      }),
    );
    setPendingCanvasAddition({ kind: 'problem', id: 'two-sum' });
    await waitFor(() => expect(place).toHaveBeenCalledTimes(2));
    expect(place).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'problem', title: 'Two Sum' }),
    );
  });

  it('keeps refused requests waiting instead of dropping them', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    addToIdeaBoard({ kind: 'problem', id: 'two-sum' });
    setPendingCanvasAddition({ kind: 'problem', id: 'two-sum' });
    const place = vi.fn(() => undefined);
    const notify = vi.fn();
    const { unmount } = render(<Board enabled place={place} notify={notify} />);
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        'Could not add 2 cards to this board. They wait for a board you can edit.',
      ),
    );
    expect(place).toHaveBeenCalledTimes(2);
    expect(JSON.parse(localStorage.getItem(IDEA_BOARD_INBOX_KEY) ?? '[]')).toHaveLength(1);
    expect(peekPendingCanvasAddition()).toMatchObject({ kind: 'problem', id: 'two-sum' });
    // A refused direct request falls back to the inbox too.
    expect(addToIdeaBoard({ kind: 'app', type: 'game', id: 'pointer-dash' }, { open: false })).toBe(
      'opening',
    );
    unmount();

    const accepting = vi.fn(() => 'card');
    render(<Board enabled place={accepting} notify={vi.fn()} />);
    await waitFor(() => expect(accepting).toHaveBeenCalledTimes(3));
    expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).toBeNull();
    expect(peekPendingCanvasAddition()).toBeNull();
  });

  it('says what it placed and what still waits in one notice', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    addToIdeaBoard({ kind: 'problem', id: 'two-sum' });
    addToIdeaBoard({ kind: 'app', type: 'skill', id: 'kubernetes' });
    const place = vi.fn((preset: IdeaNotePreset) =>
      preset.kind === 'problem' ? 'card' : undefined,
    );
    const notify = vi.fn();
    render(<Board enabled place={place} notify={notify} />);
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      'Added “Two Sum” to the board. One more waits for a board you can edit.',
    );
  });

  it('says the board is full when the cap, not access, refused the requests', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    addToIdeaBoard({ kind: 'problem', id: 'two-sum' });
    addToIdeaBoard({ kind: 'app', type: 'skill', id: 'kubernetes' });
    const notify = vi.fn();
    render(<Board enabled place={() => undefined} notify={notify} full={() => true} />);
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(notify).toHaveBeenLastCalledWith(
      expect.stringMatching(/^The board is full: .*\. 2 cards wait in the inbox\.$/),
    );
  });

  it('maps the old canvas hand-off kinds to board refs', () => {
    expect(entityRefFromPendingAddition(null)).toBeNull();
    expect(
      entityRefFromPendingAddition({ kind: 'scene', id: 'arrays-01', title: ' Arrays ' }),
    ).toEqual({
      kind: 'app',
      type: 'scene',
      id: 'arrays-01',
      title: 'Arrays',
    });
    expect(entityRefFromPendingAddition({ kind: 'bundle', id: 'x' })).toBeNull();
  });

  it('takes later requests directly while open, and none while read-only', () => {
    const place = vi.fn(() => 'card');
    const { rerender, unmount } = render(<Board enabled place={place} notify={vi.fn()} />);
    expect(addToIdeaBoard({ kind: 'app', type: 'game', id: 'pointer-dash' })).toBe('placed');
    rerender(<Board enabled={false} place={place} notify={vi.fn()} />);
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    expect(addToIdeaBoard({ kind: 'app', type: 'game', id: 'pointer-dash' })).toBe('opening');
    unmount();
  });
});

describe('appPresetFromDrop', () => {
  const transfer = (data: Record<string, string>) =>
    ({ getData: (type: string) => data[type] ?? '' }) as unknown as DataTransfer;

  it('reads the first in-app link of a uri-list, else the plain text', () => {
    expect(
      appPresetFromDrop(transfer({ 'text/uri-list': '# comment\r\n/learn/tech/kubernetes' })),
    ).toMatchObject({ kind: 'app', referenceId: 'kubernetes' });
    expect(
      appPresetFromDrop(transfer({ 'text/plain': '/learn/studio?item=two-sum' })),
    ).toMatchObject({ kind: 'problem', referenceId: 'two-sum' });
    expect(appPresetFromDrop(transfer({ 'text/uri-list': 'https://example.com/x' }))).toBeNull();
  });
});
