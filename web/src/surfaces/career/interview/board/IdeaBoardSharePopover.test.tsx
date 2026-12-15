/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  IDEA_NOTE_LIMIT,
  type IdeaLink,
  type IdeaNote,
  type IdeaSection,
} from './ideaBoardDocument';
import { IdeaBoardSharePopover } from './IdeaBoardSharePopover';
import { BOARD_SHARE_TYPE, decodeBoardShare } from './ideaBoardShare';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { copy, download } = vi.hoisted(() => ({
  copy: vi.fn(async (_text: string) => true),
  download: vi.fn(),
}));
vi.mock('../interviewControls', () => ({ copyTextToClipboard: copy }));
vi.mock('../toolkit/shared', () => ({ downloadText: download }));
vi.mock('./ideaNodeKinds', async () => {
  const { Lightbulb } = await import('lucide-react');
  return {
    nodeKind: (kind: string) => ({ kind, label: kind, icon: Lightbulb }),
    cardSummary: (note: { body: string }) => note.body,
  };
});

function card(id: string, patch: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id,
    title: id.toUpperCase(),
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'idea',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...patch,
  };
}

const SECTION: IdeaSection = {
  id: 'sec',
  title: 'Plan',
  color: 'sky',
  x: 0,
  y: 0,
  width: 660,
  height: 460,
  collapsed: false,
  label: '',
  description: '',
  createdAt: 0,
};
const LINK: IdeaLink = {
  id: 'l1',
  source: 'a',
  target: 'b',
  label: '',
  path: 'bezier',
  color: 'accent',
  dash: 'solid',
  marker: 'end',
  animated: false,
  weight: null,
  relation: 'none',
};

function makeBoard(patch: Partial<IdeaBoardApi> = {}) {
  let next = 0;
  return {
    canEdit: true,
    notes: [card('a', { sectionId: 'sec' }), card('b', { x: 400 })],
    sections: [SECTION],
    links: [LINK],
    checkpoint: vi.fn(),
    addSection: vi.fn(() => `new-section-${++next}`),
    updateSection: vi.fn(),
    addNote: vi.fn(() => `new-note-${++next}`),
    updateNote: vi.fn(),
    updateNoteBlocks: vi.fn(),
    addLink: vi.fn(() => `new-link-${++next}`),
    ...patch,
  } as unknown as IdeaBoardApi & {
    addNote: ReturnType<typeof vi.fn>;
    addSection: ReturnType<typeof vi.fn>;
    addLink: ReturnType<typeof vi.fn>;
  };
}

function setup(board = makeBoard(), extra: { onImported?: () => void } = {}) {
  const onClose = vi.fn();
  render(
    <IdeaBoardSharePopover
      open
      onClose={onClose}
      board={board}
      title="Interview Loop"
      getAnchor={() => ({ x: 900, y: 900 })}
      {...extra}
    />,
  );
  return { onClose, board };
}

const status = () => screen.getByRole('status').textContent ?? '';

beforeEach(() => {
  copy.mockClear();
  copy.mockResolvedValue(true);
  download.mockClear();
});

describe('IdeaBoardSharePopover', () => {
  it('copies a share link that decodes back to the board', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Copy share link/ }));
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1));
    const url = copy.mock.calls[0]![0];
    expect(url).toContain('#board=b1');
    await waitFor(() => expect(status()).toMatch(/Link copied · \d+ KB/));
    const shared = await decodeBoardShare(url);
    expect(shared?.title).toBe('Interview Loop');
    expect(shared?.notes.map((note) => note.title)).toEqual(['A', 'B']);
    expect((screen.getByRole('textbox', { name: 'Share link' }) as HTMLInputElement).value).toBe(
      url,
    );
  });

  it('reports a failed copy and keeps the link selectable', async () => {
    copy.mockResolvedValue(false);
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Copy share link/ }));
    await waitFor(() => expect(status()).toMatch(/Could not copy/));
    expect(screen.getByRole('textbox', { name: 'Share link' })).toBeTruthy();
  });

  it('copies Markdown and downloads JSON', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Copy as Markdown/ }));
    await waitFor(() => expect(copy).toHaveBeenCalledTimes(1));
    expect(copy.mock.calls[0]![0]).toContain('# Interview Loop');
    expect(copy.mock.calls[0]![0]).toContain('## Plan');
    await waitFor(() => expect(status()).toBe('Markdown copied'));

    fireEvent.click(screen.getByRole('button', { name: /Download JSON/ }));
    expect(download).toHaveBeenCalledWith(
      'interview-loop.json',
      expect.any(String),
      'application/json',
    );
    expect(JSON.parse(download.mock.calls[0]![1] as string)).toMatchObject({
      type: BOARD_SHARE_TYPE,
      title: 'Interview Loop',
    });
  });

  it('imports a JSON file at the anchor and reports the new ids', async () => {
    const onImported = vi.fn();
    const { board } = setup(makeBoard(), { onImported });
    const file = new File(
      [
        JSON.stringify({
          type: BOARD_SHARE_TYPE,
          version: 1,
          title: 'Other',
          sections: [
            { key: 's1', title: 'Imported', color: 'mint', x: 0, y: 0, width: 400, height: 300 },
          ],
          notes: [
            { key: 'n1', sectionKey: 's1', kind: 'idea', title: 'One', x: 20, y: 60 },
            { key: 'n2', kind: 'idea', title: 'Two', x: 500, y: 60 },
          ],
          links: [{ from: 'n1', to: 'n2', label: 'next' }],
        }),
      ],
      'board.json',
      { type: 'application/json' },
    );
    fireEvent.change(screen.getByLabelText('Board JSON file'), { target: { files: [file] } });
    await waitFor(() => expect(status()).toBe('Imported 2 cards and 1 section'));
    expect(board.addSection).toHaveBeenCalledTimes(1);
    expect(board.addNote).toHaveBeenCalledTimes(2);
    expect(board.addNote.mock.calls[0]![1]).toBe('new-section-1');
    expect(board.addLink).toHaveBeenCalledWith('new-note-2', 'new-note-3', {}, 'next');
    expect(onImported).toHaveBeenCalledWith({
      noteIds: ['new-note-2', 'new-note-3'],
      sectionIds: ['new-section-1'],
    });
  });

  it('refuses files that are not board exports', async () => {
    const { board } = setup();
    const file = new File(['{"hello":"world"}'], 'other.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('Board JSON file'), { target: { files: [file] } });
    await waitFor(() => expect(status()).toBe('That file is not an Ideas board export.'));
    expect(board.addNote).not.toHaveBeenCalled();
  });

  it('disables import without edit access and sharing on an empty board', () => {
    setup(makeBoard({ canEdit: false, notes: [], sections: [], links: [] }));
    for (const name of [/Copy share link/, /Copy as Markdown/, /Download JSON/, /Import JSON/])
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    expect(status()).toBe('Add something to the board to share it.');
  });

  it('needs edit access to import for a comment-only guest', () => {
    setup(makeBoard({ guestAccess: 'comment' }));
    const importButton = screen.getByRole('button', { name: /Import JSON/ }) as HTMLButtonElement;
    expect(importButton.disabled).toBe(true);
    expect(importButton.textContent).toContain('Needs edit access');
  });

  it('says why an import is refused when the whole board is full', async () => {
    const full = Array.from({ length: IDEA_NOTE_LIMIT }, (_, index) => card(`x${index}`));
    const { board } = setup(makeBoard({ allNotes: full }));
    const file = new File(
      [
        JSON.stringify({
          type: BOARD_SHARE_TYPE,
          version: 1,
          sections: [],
          notes: [{ key: 'n1', kind: 'idea', title: 'One', x: 0, y: 0 }],
          links: [],
        }),
      ],
      'board.json',
      { type: 'application/json' },
    );
    fireEvent.change(screen.getByLabelText('Board JSON file'), { target: { files: [file] } });
    await waitFor(() =>
      expect(status()).toBe(
        `Not enough room: this needs 1 card and a board holds up to ${IDEA_NOTE_LIMIT} across its pages.`,
      ),
    );
    expect(board.addNote).not.toHaveBeenCalled();
  });

  it('closes on Escape', () => {
    const { onClose } = setup();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Share board' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
