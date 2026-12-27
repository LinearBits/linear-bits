/** @vitest-environment happy-dom */
import { chordHint } from '@/lib/utils/keyboard';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { menuItem } from './boardMenuTestUtils';
import type { ComponentProps } from 'react';
import type { IdeaLink, IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import { IdeaSectionFrame } from './IdeaSectionFrame';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const copy = vi.hoisted(() => vi.fn(async (_text: string) => true));
vi.mock('../interviewControls', () => ({ copyTextToClipboard: copy }));
// Card kinds are rebuilt elsewhere; the frame only needs sizes, labels and icons.
vi.mock('./ideaNodeKinds', async () => {
  const { Lightbulb } = await import('lucide-react');
  const labels: Record<string, string> = { whiteboard: 'Sketch' };
  return {
    cardSummary: (note: IdeaNote) => note.body,
    nodeDefaultSize: () => ({ width: 200, height: 100 }),
    storedNoteSize: (note: Pick<IdeaNote, 'kind' | 'width' | 'height'>) => ({
      width: note.width ?? 200,
      height: note.height ?? 100,
    }),
    nodeKind: (kind: string) => ({
      kind,
      label: labels[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1),
      icon: Lightbulb,
    }),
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
    sectionId: 's1',
    author: 'Host',
    createdAt: 0,
    ...patch,
  };
}

const SECTION: IdeaSection = {
  id: 's1',
  title: 'Retro',
  label: '',
  description: '',
  color: 'sky',
  x: 0,
  y: 0,
  width: 500,
  height: 400,
  collapsed: false,
  createdAt: 0,
};

/** Scattered on purpose: reading order is b, c (top row) then a. */
const NOTES = [
  card('a', { x: 300, y: 250, status: 'done', votes: ['u1'] }),
  card('b', { x: 10, y: 70, status: 'working', votes: ['u1', 'u2', 'u3'] }),
  card('c', { x: 150, y: 72 }),
  card('elsewhere', { sectionId: 'other', votes: ['u1', 'u2', 'u3', 'u4'] }),
];

function makeBoard(patch: Partial<IdeaBoardApi> = {}) {
  return {
    canEdit: true,
    voterId: 'me',
    notes: NOTES,
    sections: [SECTION],
    links: [],
    noteRoom: () => 600 - NOTES.length,
    checkpoint: vi.fn(),
    addSection: vi.fn(() => 'copy'),
    updateSection: vi.fn(),
    removeSection: vi.fn(),
    addNote: vi.fn((_point: unknown, _section: unknown, preset: IdeaNote) => `${preset.id}2`),
    moveNotes: vi.fn(),
    updateNote: vi.fn(),
    updateNoteBlocks: vi.fn(),
    addLink: vi.fn(),
    toggleVote: vi.fn(),
    ...patch,
  } as unknown as IdeaBoardApi;
}

function makeEnv() {
  return {
    sendToToolkit: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
    openTool: vi.fn(),
  } as unknown as IdeaNodeEnv;
}

type Props = ComponentProps<typeof IdeaSectionFrame>;

function renderFrame(overrides: Partial<Props> = {}) {
  const props: Props = {
    section: SECTION,
    board: makeBoard(),
    env: makeEnv(),
    draft: undefined,
    selected: true,
    dragging: false,
    onSelect: vi.fn(),
    onDrag: vi.fn(),
    onResize: vi.fn(),
    onAddNote: vi.fn(),
    onSelectNotes: vi.fn(),
    ...overrides,
  };
  render(<IdeaSectionFrame {...props} />);
  return props;
}

function openMore() {
  fireEvent.click(screen.getByRole('button', { name: 'More actions for section Retro' }));
  return screen.getByRole('menu', { name: 'Retro actions' });
}

function openArrange() {
  fireEvent.click(screen.getByRole('button', { name: 'Arrange cards in Retro' }));
  return screen.getByRole('menu', { name: 'Arrange cards in Retro' });
}

beforeEach(() => {
  copy.mockResolvedValue(true);
});

describe('IdeaSectionFrame', () => {
  it('shows a static title that renames on double-click, F2 or the overflow', () => {
    const { board } = renderFrame({ selected: false });
    expect(screen.queryByLabelText('Section title')).toBeNull();
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Retro' }));
    const input = screen.getByLabelText('Section title') as HTMLInputElement;
    expect(input.value).toBe('Retro');
    // Typing stays local: one write (and one undo step) on Enter, not one per key.
    fireEvent.change(input, { target: { value: 'Retro b' } });
    fireEvent.change(input, { target: { value: 'Retro board' } });
    expect(board.updateSection).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByLabelText('Section title')).toBeNull();
    expect(board.updateSection).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { title: 'Retro board' });
    expect(vi.mocked(board.checkpoint).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(board.updateSection).mock.invocationCallOrder[0]!,
    );

    fireEvent.keyDown(screen.getByRole('region', { name: 'Section: Retro' }), { key: 'F2' });
    expect(screen.getByLabelText('Section title')).toBeTruthy();
  });

  it('renames on blur and saves on Escape too (undo reverts)', () => {
    const { board } = renderFrame({ selected: false });
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Retro' }));
    let input = screen.getByLabelText('Section title');
    fireEvent.change(input, { target: { value: 'Went well' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByLabelText('Section title')).toBeNull();
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { title: 'Went well' });

    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Retro' }));
    input = screen.getByLabelText('Section title');
    fireEvent.change(input, { target: { value: 'Ideas' } });
    fireEvent.blur(input);
    expect(board.updateSection).toHaveBeenCalledTimes(2);
    expect(board.updateSection).toHaveBeenLastCalledWith('s1', { title: 'Ideas' });
  });

  it('uses precomputed members instead of scanning the board', () => {
    renderFrame({ selected: false, members: [NOTES[0]!] });
    // Only card A (done, one vote) counts.
    expect(screen.getByText('1/1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Top voted in Retro: A, 1 vote' })).toBeTruthy();
  });

  it('renames from the overflow menu', () => {
    renderFrame();
    fireEvent.click(menuItem(openMore(), /Rename/));
    expect(screen.getByLabelText('Section title')).toBeTruthy();
  });

  it('drags from the header but not from its controls', () => {
    const { onDrag } = renderFrame({ selected: false });
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Retro' }));
    expect(onDrag).toHaveBeenCalledWith(expect.anything(), 's1', 0, 0);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Collapse section Retro' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add note to Retro' }));
    expect(onDrag).toHaveBeenCalledTimes(1);
  });

  it('shows card count, progress, status and the top-voted card', () => {
    const { onSelectNotes, env } = renderFrame({ selected: false });
    expect(screen.getByText('1/3')).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Retro progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('3');
    expect(bar.getAttribute('aria-valuetext')).toBe('1 of 3 done');
    expect(screen.getByRole('img', { name: 'Section status: in progress' })).toBeTruthy();
    // The card in another section has more votes but does not count.
    fireEvent.click(screen.getByRole('button', { name: 'Top voted in Retro: B, 3 votes' }));
    expect(onSelectNotes).toHaveBeenCalledWith(['b']);
    expect(env.reveal).toHaveBeenCalledWith('b');
  });

  it('tidies member cards into a grid as one undo step', () => {
    const { board, env } = renderFrame();
    fireEvent.click(menuItem(openArrange(), 'Tidy up'));
    expect(board.moveNotes).toHaveBeenCalledWith([
      { id: 'b', x: 24, y: 60 },
      { id: 'c', x: 244, y: 60 },
      { id: 'a', x: 24, y: 180 },
    ]);
    const checkpoint = vi.mocked(board.checkpoint).mock.invocationCallOrder[0]!;
    expect(checkpoint).toBeLessThan(vi.mocked(board.moveNotes).mock.invocationCallOrder[0]!);
    // 180 + 100 + 24 fits the 400px frame: no resize.
    expect(board.updateSection).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith('Cards tidied into a grid');
  });

  it('timeboxes the section in the stage timer for its planned time', () => {
    const { env } = renderFrame();
    expect(screen.getByText('≈ 15 min')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Timebox 15 min' }));
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      { intents: [{ type: 'timebox', name: 'Retro', minutes: 15, start: true }] },
      'Timer running: 15 min on “Retro”',
    );
  });

  it('plans time from card minutes, five a card by default', () => {
    const notes = [
      card('a', { meta: { minutes: 12 } }),
      card('b'),
      card('c', { meta: { minutes: 0 } }),
    ];
    renderFrame({ board: makeBoard({ notes }) });
    expect(screen.getByText('≈ 17 min')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Timebox 17 min' })).toBeTruthy();
  });

  it('summarises the card kinds in the header', () => {
    const notes = [card('a'), card('b', { kind: 'code' }), card('c', { x: 300 })];
    renderFrame({ selected: false, board: makeBoard({ notes }) });
    expect(screen.getByRole('img', { name: 'Cards by kind: 2 Idea, 1 Code' })).toBeTruthy();
  });

  it('shows the phase tag and edits it inline: Enter and Esc both save', () => {
    const { board } = renderFrame({ section: { ...SECTION, label: 'Input data' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit phase tag Input data' }));
    const input = screen.getByLabelText('Phase tag') as HTMLInputElement;
    expect(input.value).toBe('Input data');
    fireEvent.change(input, { target: { value: 'Load ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { label: 'Load' });
    expect(screen.queryByLabelText('Phase tag')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit phase tag Input data' }));
    fireEvent.change(screen.getByLabelText('Phase tag'), { target: { value: 'Load data' } });
    fireEvent.keyDown(screen.getByLabelText('Phase tag'), { key: 'Escape' });
    expect(board.updateSection).toHaveBeenCalledTimes(2);
    expect(board.updateSection).toHaveBeenLastCalledWith('s1', { label: 'Load data' });
    expect(screen.queryByLabelText('Phase tag')).toBeNull();
  });

  it('adds a tag from the empty "+ tag" button or the overflow, saving on blur', () => {
    const { board } = renderFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Add phase tag' }));
    const input = screen.getByLabelText('Phase tag');
    fireEvent.change(input, { target: { value: 'Coding' } });
    fireEvent.blur(input);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { label: 'Coding' });

    fireEvent.click(menuItem(openMore(), 'Edit phase tag'));
    expect(screen.getByLabelText('Phase tag')).toBeTruthy();
  });

  it('applies phase presets: tag, colour and a default description', () => {
    const { board } = renderFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Phase presets' }));
    const menu = screen.getByRole('menu', { name: 'Phase presets for Retro' });
    expect(
      within(menu)
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual(['Interview', 'Workflow', 'Retro', 'Study']);
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Input data' }));
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s1', {
      label: 'Input data',
      color: 'sky',
      description: expect.stringContaining('sources'),
    });
    expect(screen.queryByRole('menu', { name: 'Phase presets for Retro' })).toBeNull();
  });

  it('marks the current phase, keeps a written description and clears the tag', () => {
    const section = { ...SECTION, label: 'Went well', description: 'Ours' };
    const { board } = renderFrame({ section });
    fireEvent.click(screen.getByRole('button', { name: 'Phase presets' }));
    const menu = screen.getByRole('menu', { name: 'Phase presets for Retro' });
    const current = within(menu).getByRole('menuitemradio', { name: 'Went well' });
    expect(current.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'To improve' }));
    expect(board.updateSection).toHaveBeenLastCalledWith('s1', {
      label: 'To improve',
      color: 'rose',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Phase presets' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear phase tag' }));
    expect(board.updateSection).toHaveBeenLastCalledWith('s1', { label: '' });
  });

  it('renders the description with bold and code, no HTML', () => {
    const description = 'Read **stores** with `SELECT *` <img src=x>';
    renderFrame({ selected: false, section: { ...SECTION, description } });
    const paragraph = document.querySelector('.idea-section__desc')!;
    expect(paragraph.querySelector('strong')?.textContent).toBe('stores');
    expect(paragraph.querySelector('code')?.textContent).toBe('SELECT *');
    expect(paragraph.querySelector('img')).toBeNull();
    expect(paragraph.textContent).toBe('Read stores with SELECT * <img src=x>');
  });

  it('edits the description on double-click: ⌘⏎, Esc and blur save', () => {
    const section = { ...SECTION, description: 'Old' };
    const { board } = renderFrame({ selected: false, section });
    fireEvent.doubleClick(screen.getByText('Old'));
    const area = screen.getByLabelText('Section description') as HTMLTextAreaElement;
    expect(area.value).toBe('Old');
    fireEvent.change(area, { target: { value: 'New **plan**\n' } });
    fireEvent.keyDown(area, { key: 'Enter', metaKey: true });
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { description: 'New **plan**' });
    expect(screen.queryByLabelText('Section description')).toBeNull();
    // A plain Enter is a new line, not a save; Esc saves.
    fireEvent.doubleClick(screen.getByText('Old'));
    fireEvent.keyDown(screen.getByLabelText('Section description'), { key: 'Enter' });
    expect(screen.getByLabelText('Section description')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Section description'), { target: { value: 'Esc' } });
    fireEvent.keyDown(screen.getByLabelText('Section description'), { key: 'Escape' });
    expect(board.updateSection).toHaveBeenLastCalledWith('s1', { description: 'Esc' });
    // The heading still renames.
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Retro' }));
    expect(screen.getByLabelText('Section title')).toBeTruthy();
  });

  it('offers "Add a description" when selected and saves it on blur', () => {
    const { board } = renderFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Add a description' }));
    const area = screen.getByLabelText('Section description');
    fireEvent.change(area, { target: { value: 'Warm up first' } });
    fireEvent.blur(area);
    expect(board.updateSection).toHaveBeenCalledWith('s1', { description: 'Warm up first' });

    fireEvent.click(menuItem(openMore(), 'Edit description'));
    expect(screen.getByLabelText('Section description')).toBeTruthy();
  });

  it('runs the section through the optional runner callback', () => {
    const onRunSection = vi.fn();
    renderFrame({ onRunSection });
    fireEvent.click(screen.getByRole('button', { name: 'Run section' }));
    expect(onRunSection).toHaveBeenCalledWith('s1');
    fireEvent.click(menuItem(openMore(), 'Run section'));
    expect(onRunSection).toHaveBeenCalledTimes(2);
  });

  it('hides Run section without a runner', () => {
    renderFrame();
    expect(screen.queryByRole('button', { name: 'Run section' })).toBeNull();
  });

  it('duplicates the frame, its cards and their links as one undo step', () => {
    const style = {
      path: 'bezier',
      color: 'accent',
      dash: 'solid',
      marker: 'end',
      animated: false,
      weight: null,
      relation: 'leads',
    } as const;
    const links: IdeaLink[] = [
      { id: 'l1', source: 'b', target: 'c', label: 'then', ...style },
      { id: 'l2', source: 'a', target: 'elsewhere', label: '', ...style },
    ];
    const notes = NOTES.map((note) =>
      note.id === 'c' ? { ...note, blocksJson: '[{"id":"x"}]' } : note,
    );
    const board = makeBoard({ notes, links });
    const section = { ...SECTION, label: 'Input data', description: 'Load it' };
    const { env, onSelect } = renderFrame({ board, section });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));

    const checkpoint = vi.mocked(board.checkpoint).mock.invocationCallOrder[0]!;
    expect(checkpoint).toBeLessThan(vi.mocked(board.addSection).mock.invocationCallOrder[0]!);
    expect(board.addSection).toHaveBeenCalledWith({ x: 560, y: 0 });
    expect(board.updateSection).toHaveBeenCalledWith('copy', {
      title: 'Retro (copy)',
      color: 'sky',
      label: 'Input data',
      description: 'Load it',
      width: 500,
      height: 400,
    });
    expect(
      vi
        .mocked(board.addNote)
        .mock.calls.map(([point, id, preset]) => [point, id, (preset as IdeaNote).id]),
    ).toEqual([
      [{ x: 860, y: 250 }, 'copy', 'a'],
      [{ x: 570, y: 70 }, 'copy', 'b'],
      [{ x: 710, y: 72 }, 'copy', 'c'],
    ]);
    expect(board.updateNote).toHaveBeenCalledWith('a2', {
      title: 'A',
      status: 'done',
      assignee: '',
      priority: false,
    });
    expect(board.updateNoteBlocks).toHaveBeenCalledTimes(1);
    expect(board.updateNoteBlocks).toHaveBeenCalledWith('c2', '[{"id":"x"}]');
    expect(board.addLink).toHaveBeenCalledTimes(1);
    expect(board.addLink).toHaveBeenCalledWith('b2', 'c2', style, 'then');
    expect(onSelect).toHaveBeenLastCalledWith('copy');
    expect(env.notify).toHaveBeenCalledWith('Duplicated “Retro” with 3 cards');
  });

  it('duplicates inside one board transaction', () => {
    let inside = false;
    const writes: boolean[] = [];
    const doc = {
      transact: vi.fn((fn: () => unknown) => {
        inside = true;
        try {
          return fn();
        } finally {
          inside = false;
        }
      }),
    };
    const track = (value: unknown) =>
      vi.fn(() => {
        writes.push(inside);
        return value;
      });
    const board = makeBoard({
      transact: vi.fn((fn: (active: typeof doc) => unknown) => fn(doc)),
      addSection: track('copy'),
      updateSection: track(undefined),
      addNote: vi.fn((_point: unknown, _section: unknown, preset: IdeaNote) => {
        writes.push(inside);
        return `${preset.id}2`;
      }),
      updateNote: track(undefined),
    } as unknown as Partial<IdeaBoardApi>);
    const { env } = renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    expect(board.transact).toHaveBeenCalledTimes(1);
    expect(doc.transact).toHaveBeenCalledTimes(1);
    expect(writes.length).toBeGreaterThan(5);
    expect(writes.every(Boolean)).toBe(true);
    expect(env.notify).toHaveBeenCalledWith('Duplicated “Retro” with 3 cards');
  });

  it("keeps a private card's copy (and a private frame's) in this browser's layer, unpinned and unowned", () => {
    const notes = NOTES.map((note) =>
      note.id === 'b'
        ? { ...note, visibility: 'private' as const, meta: { owner: 'guest-1', pin: 5, tone: 'x' } }
        : note,
    );
    const board = makeBoard({ notes });
    renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    const calls = vi.mocked(board.addNote).mock.calls;
    const shared = calls.find(([, , preset]) => (preset as IdeaNote).id === 'a')!;
    const own = calls.find(([, , preset]) => (preset as IdeaNote).id === 'b')!;
    expect(shared).toHaveLength(3);
    expect(own[3]).toEqual({ like: 'b' });
    expect((own[2] as IdeaNote).meta).toEqual({ tone: 'x' });
    expect(board.addSection).toHaveBeenCalledWith({ x: 560, y: 0 });

    cleanup();
    const privateBoard = makeBoard();
    renderFrame({ board: privateBoard, section: { ...SECTION, visibility: 'host' } });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    expect(privateBoard.addSection).toHaveBeenCalledWith({ x: 560, y: 0 }, { like: 's1' });
  });

  it('refuses to duplicate past the board limits', () => {
    // Sections on every page count, as the document counts them.
    const allSections = Array.from({ length: 120 }, (_, index) => ({
      ...SECTION,
      id: `s${index + 1}`,
    }));
    const board = makeBoard({ allSections });
    const { env } = renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    expect(board.addSection).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith('A board holds up to 120 sections');
  });

  it('refuses a copy whose cards the board has no room for, cards on other pages included', () => {
    const board = makeBoard({ noteRoom: () => 2 });
    const { env } = renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    expect(board.addSection).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith(
      'Not enough room for 3 cards: the board takes 2 more (up to 600)',
    );
  });

  it('says the board is full when it takes no more cards', () => {
    const board = makeBoard({ noteRoom: () => 0 });
    const { env } = renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Duplicate section'));
    expect(board.addSection).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith(
      'The board is full: it holds up to 600 cards across its pages',
    );
  });

  it('folds the other sections to focus this one', () => {
    const other = { ...SECTION, id: 's2', title: 'Other', x: 900 };
    const board = makeBoard({ sections: [SECTION, other] });
    const { env } = renderFrame({ board });
    fireEvent.click(menuItem(openMore(), 'Fold other sections'));
    expect(board.updateSection).toHaveBeenCalledTimes(1);
    expect(board.updateSection).toHaveBeenCalledWith('s2', { collapsed: true });
    expect(env.notify).toHaveBeenCalledWith('Folded 1 other section');
  });

  it('goes compact on narrow frames', () => {
    renderFrame({ selected: false, section: { ...SECTION, width: 400 } });
    expect(screen.getByRole('region').getAttribute('data-size')).toBe('compact');
  });

  it('adds a card by kind, from the header and by double-clicking the frame', () => {
    const { onAddNote } = renderFrame();
    fireEvent.click(screen.getByRole('button', { name: 'Add a card to Retro' }));
    const menu = screen.getByRole('menu', { name: 'Card types for Retro' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Idea', 'Question', 'Decision', 'Code', 'Sketch', 'Image']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Code' }));
    expect(onAddNote).toHaveBeenLastCalledWith(SECTION, {
      kind: 'code',
      title: 'Code solution',
      color: 'sky',
      language: 'java',
    });
    expect(screen.queryByRole('menu', { name: 'Card types for Retro' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Add note to Retro' }));
    expect(onAddNote).toHaveBeenLastCalledWith(SECTION);

    fireEvent.doubleClick(screen.getByRole('region', { name: 'Section: Retro' }));
    expect(onAddNote).toHaveBeenLastCalledWith(SECTION, { kind: 'idea', title: 'Note' });
  });

  it('fits the frame to its cards without moving the cards', () => {
    const { board } = renderFrame();
    fireEvent.click(menuItem(openArrange(), 'Fit frame to cards'));
    // Cards span x 10–500, y 70–350; inset 24 / 60 / 24 / 24.
    expect(board.updateSection).toHaveBeenCalledWith(
      's1',
      { x: -14, y: 10, width: 538, height: 364 },
      { carryNotes: false },
    );
    expect(board.moveNotes).not.toHaveBeenCalled();
  });

  it('sorts by votes, selects all and sends every card to the agenda', () => {
    const { board, env, onSelectNotes } = renderFrame();
    fireEvent.click(menuItem(openArrange(), 'Sort by votes'));
    expect(vi.mocked(board.moveNotes).mock.calls[0]![0].map((move) => move.id)).toEqual([
      'b',
      'a',
      'c',
    ]);

    fireEvent.click(menuItem(openArrange(), 'Sort by title'));
    expect(
      vi
        .mocked(board.moveNotes)
        .mock.calls.at(-1)![0]
        .map((move) => move.id),
    ).toEqual(['a', 'b', 'c']);

    fireEvent.click(menuItem(openArrange(), 'Select all cards'));
    expect(onSelectNotes).toHaveBeenCalledWith(['b', 'c', 'a']);

    fireEvent.click(menuItem(openMore(), 'Send cards to agenda'));
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      {
        intents: [
          { type: 'note', list: 'agenda', text: 'Retro: B' },
          { type: 'note', list: 'agenda', text: 'Retro: C' },
          { type: 'note', list: 'agenda', text: 'Retro: A' },
        ],
      },
      'Added 3 cards to the agenda',
    );
  });

  it('keeps private and host-only cards out of the agenda, retro and poll', () => {
    const notes = [
      card('a', { x: 300, y: 250 }),
      card('b', { x: 10, y: 70, visibility: 'private', title: 'Reject if no DP' }),
      card('c', { x: 150, y: 72, visibility: 'host' }),
      card('d', { x: 10, y: 250 }),
    ];
    const { env } = renderFrame({ board: makeBoard({ notes }) });
    fireEvent.click(menuItem(openMore(), 'Send cards to agenda'));
    expect(env.sendToToolkit).toHaveBeenLastCalledWith(
      {
        intents: [
          { type: 'note', list: 'agenda', text: 'Retro: D' },
          { type: 'note', list: 'agenda', text: 'Retro: A' },
        ],
      },
      'Added 2 cards to the agenda',
    );
    fireEvent.click(menuItem(openMore(), 'Send cards to retro'));
    expect(JSON.stringify(vi.mocked(env.sendToToolkit).mock.calls.at(-1))).not.toMatch(/DP|"C"/);
    fireEvent.click(menuItem(openMore(), 'Poll: which card?'));
    expect(vi.mocked(env.sendToToolkit).mock.calls.at(-1)![0]).toEqual({
      intents: [expect.objectContaining({ options: ['D', 'A'] })],
      open: 'polls',
    });
  });

  it('copies the section as Markdown', async () => {
    const { env } = renderFrame();
    fireEvent.click(menuItem(openMore(), 'Copy as Markdown'));
    expect(copy).toHaveBeenCalledTimes(1);
    expect(copy.mock.calls[0]![0]).toMatch(/^## Retro\n\n_1\/3 done · 1 in progress_/);
    await waitFor(() => expect(env.notify).toHaveBeenCalledWith('Section copied as Markdown'));
  });

  it('marks every card done, recolours and deletes with an undo notice', () => {
    const { board, env } = renderFrame();
    fireEvent.click(menuItem(openMore(), 'Mark all done'));
    expect(board.updateNote).toHaveBeenCalledTimes(2);
    expect(board.updateNote).toHaveBeenCalledWith('b', { status: 'done' });
    expect(board.updateNote).toHaveBeenCalledWith('c', { status: 'done' });

    fireEvent.click(screen.getByRole('button', { name: 'Section color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set section color to Green' }));
    expect(board.updateSection).toHaveBeenCalledWith('s1', { color: 'mint' });

    fireEvent.click(screen.getByRole('button', { name: 'Delete section Retro' }));
    expect(board.removeSection).toHaveBeenCalledWith('s1');
    expect(env.notify).toHaveBeenLastCalledWith(
      `Section deleted, its cards stay. Undo with ${chordHint('⌘Z')}`,
    );
  });

  it('stays read-only for viewers', () => {
    const board = makeBoard({ canEdit: false });
    const { onAddNote } = renderFrame({
      board,
      section: { ...SECTION, label: 'Coding', description: 'Solve it' },
      onRunSection: vi.fn(),
    });
    expect(screen.getByText('Coding').tagName).toBe('SPAN');
    expect(screen.queryByRole('button', { name: 'Add phase tag' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Phase presets' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Run section' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.doubleClick(screen.getByText('Solve it'));
    expect(screen.queryByLabelText('Section description')).toBeNull();
    fireEvent.doubleClick(screen.getByRole('heading', { name: 'Retro' }));
    expect(screen.queryByLabelText('Section title')).toBeNull();
    expect((menuItem(openArrange(), 'Tidy up') as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Delete section Retro' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.doubleClick(screen.getByRole('region', { name: 'Section: Retro' }));
    expect(onAddNote).not.toHaveBeenCalled();
  });
});
