/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { Palace } from '@linearbits/rooms-3d/rooms';
import { ROOM_NODE } from './IdeaRoomCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import { cachedRoomPalaces, resetRoomPalacesForTests } from './ideaRoomNode';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { PALACES, ITEMS, ACCESS } = vi.hoisted(() => {
  const room = (id: string, title: string, order: number) => ({
    id,
    title,
    order,
    room: ['Front hall', 'Living room', 'Study'][order - 1],
    floor: 'Ground floor',
    anchor: `${title} anchor`,
    recallCue: `${title}: let the sum say which hand moves.`,
  });
  return {
    ACCESS: { open: false },
    PALACES: [
      {
        id: 'algorithms-house',
        name: 'Algorithms House',
        rooms: [
          room('two-pointers', 'Two Pointers', 1),
          room('sliding-window', 'Sliding Window', 2),
          room('prefix-sum', 'Prefix Sum', 3),
        ],
      },
    ],
    ITEMS: {
      'two-sum-sorted': {
        id: 'two-sum-sorted',
        kind: 'problem',
        title: 'Two Sum II',
        tags: ['two-pointers'],
        topicId: 'searching',
        courseId: 'arrays',
      },
    } as Record<string, Record<string, unknown>>,
  };
});

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => ({ state: ACCESS.open ? 'open' : 'locked' }),
}));

vi.mock('@linearbits/rooms-3d/rooms', () => ({ PALACES }));

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = {
    items: Object.values(ITEMS),
    getItem: (id: string) => ITEMS[id],
    getTopic: () => undefined,
    getCourse: () => undefined,
  };
  return { ...actual, useCatalogItem: (id: string) => ITEMS[id], getLiveCatalog: () => catalog };
});

const RoomBadge = ROOM_NODE.Badge!;

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'note-room-1',
    title: 'Two Pointers',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'mint',
    kind: 'room',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: 'two-pointers',
    palaceId: 'algorithms-house',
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
    ...overrides,
  };
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    env?: Partial<IdeaNodeEnv>;
    editing?: boolean;
  } = {},
) {
  const note = makeNote(options.note);
  const board = {
    canEdit: true,
    notes: [note],
    links: [],
    voterId: '',
    updateNote: vi.fn(),
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...options.board,
  } as unknown as IdeaBoardApi;
  const env: IdeaNodeEnv = {
    runtime,
    board: () => board,
    selfName: () => 'Ada',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(() => 'new-id'),
    addLinkedMany: vi.fn(() => []),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
    ...options.env,
  };
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing: vi.fn(),
    selected: true,
    far: false,
  };
  const actions = ROOM_NODE.actions!(props);
  const action = (id: string): IdeaNodeAction => {
    const found = actions.find((item) => item.id === id);
    if (!found) throw new Error(`missing action ${id}`);
    return found;
  };
  return { note, board, env, props, actions, action };
}

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
  ACCESS.open = false;
  resetRoomPalacesForTests(PALACES as unknown as readonly Palace[], runtime);
});
afterEach(() => {
  resetRoomPalacesForTests(undefined, runtime);
  vi.restoreAllMocks();
});

describe('ROOM_NODE body', () => {
  it('keeps a paid room painting hidden until the viewer can open its problem', () => {
    const { props } = setup({
      note: { referenceId: 'prep-arrays-two-sum', palaceId: '', meta: { roomId: 'problem' } },
    });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(view.container.querySelector('img')).toBeNull();
    ACCESS.open = true;
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(view.container.querySelector('img')).toBeTruthy();
  });

  it('renders a static, draggable view: art, real locus, cue and the notes hint', () => {
    const { props } = setup();
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );

    expect(screen.getByAltText('Two Pointers scene').getAttribute('src')).toContain('two-pointers');
    expect(screen.getByText('Front hall · Ground floor · Locus 1 of 3')).toBeTruthy();
    expect(screen.getByText('Two Pointers: let the sum say which hand moves.')).toBeTruthy();
    expect(screen.getByText('Double-click or press Enter to add mnemonics and pegs')).toBeTruthy();
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('.nodrag')).toBeNull();
    // The only control is the small expand button on the art.
    expect(
      [...container.querySelectorAll('button, a')].map((el) => el.getAttribute('aria-label')),
    ).toEqual(['Expand Two Pointers art']);
  });

  it('loads the palace lazily and badges the palace', async () => {
    resetRoomPalacesForTests(undefined, runtime);
    const { props } = setup();
    render(
      <>
        <RoomBadge {...props} />
        <ROOM_NODE.Body {...props} />
      </>,
    );
    expect(await screen.findByText('Algorithms House')).toBeTruthy();
    expect(await screen.findByText('Front hall · Ground floor · Locus 1 of 3')).toBeTruthy();
  });

  it('leaves the palace chunk and the art alone until the card is seen up close', async () => {
    resetRoomPalacesForTests(undefined, runtime);
    const { props } = setup();
    const view = render(
      <>
        <RoomBadge {...props} />
        <ROOM_NODE.Body {...props} onStage={false} />
      </>,
    );
    await act(async () => {});
    expect(cachedRoomPalaces(runtime)).toBeNull();
    expect(view.container.querySelector('img')).toBeNull();

    view.rerender(
      <>
        <RoomBadge {...props} />
        <ROOM_NODE.Body {...props} onStage />
      </>,
    );
    expect(await screen.findByText('Front hall · Ground floor · Locus 1 of 3')).toBeTruthy();
    expect(screen.getByText('Algorithms House')).toBeTruthy();
    expect(view.container.querySelector('img')).toBeTruthy();
    // Panning away keeps what was loaded.
    view.rerender(
      <>
        <RoomBadge {...props} />
        <ROOM_NODE.Body {...props} onStage={false} />
      </>,
    );
    expect(view.container.querySelector('img')).toBeTruthy();
  });

  it('shows an approved problem painting with its cue, and degrades when the art fails', () => {
    const { props } = setup({
      note: { referenceId: 'two-sum-sorted', palaceId: '', title: 'Two Sum II room' },
    });
    render(
      <>
        <RoomBadge {...props} />
        <ROOM_NODE.Body {...props} />
      </>,
    );
    expect(screen.getByText('Problem room')).toBeTruthy();
    expect(screen.getByText('sum too big, right steps in')).toBeTruthy();
    const art = screen.getByAltText('Two Sum II room scene');
    expect(art.getAttribute('src')).toContain('two-sum-sorted');
    fireEvent.error(art);
    expect(screen.getByText('Scene art unavailable')).toBeTruthy();
  });

  it('never fakes loci for a room it cannot place', () => {
    const { props } = setup({ note: { referenceId: 'mystery', palaceId: '' } });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByText(/loci|Locus/)).toBeNull();
  });

  it('expands the art in a lightbox that Escape closes', () => {
    const { props } = setup();
    render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand Two Pointers art' }));
    const dialog = screen.getByRole('dialog', { name: 'Two Pointers scene' });
    expect(dialog.textContent).toContain('let the sum say');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps Tab inside the lightbox and hides it when a recall drill starts', () => {
    const { props } = setup();
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand Two Pointers art' }));
    const close = screen.getByRole('button', { name: 'Close scene' });
    expect(document.activeElement).toBe(close);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(tab);
    });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);

    const drilled = { ...props.note, meta: { recall: true, recallAt: 9 } };
    view.rerender(<ROOM_NODE.Body {...props} note={drilled} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    // Ending the drill does not pop the scene back open.
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adopts a peer edit to the mnemonic notes while editing', () => {
    const { props, board } = setup({ editing: true, note: { body: 'Peg 1' } });
    const view = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    const field = screen.getByRole('textbox', { name: 'Mnemonic notes' }) as HTMLTextAreaElement;
    expect(field.maxLength).toBe(4000);
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} note={{ ...props.note, body: 'Peg 1\nPeg 2' }} />
      </RuntimeProvider>,
    );
    expect(field.value).toBe('Peg 1\nPeg 2');
    fireEvent.change(field, { target: { value: 'Peg 1\nPeg 2\nPeg 3' } });
    expect(board.updateNote).toHaveBeenLastCalledWith('note-room-1', {
      body: 'Peg 1\nPeg 2\nPeg 3',
    });
  });

  it('edits mnemonic notes only in edit mode', () => {
    const { props, board } = setup({ editing: true });
    render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    const field = screen.getByRole('textbox', { name: 'Mnemonic notes' });
    fireEvent.change(field, { target: { value: 'Peg 1: brass handles' } });
    expect(board.updateNote).toHaveBeenCalledWith('note-room-1', { body: 'Peg 1: brass handles' });
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });
    expect(props.setEditing).toHaveBeenCalledWith(false);
  });

  it('keeps editing through a window blur and leaves when focus leaves the card', () => {
    const { props } = setup({ editing: true });
    render(
      <article>
        <ROOM_NODE.Body {...props} />
      </article>,
    );
    const field = screen.getByRole('textbox', { name: 'Mnemonic notes' });
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    fireEvent.blur(field);
    expect(props.setEditing).not.toHaveBeenCalled();
    hasFocus.mockRestore();
    const outside = document.createElement('button');
    document.body.append(outside);
    fireEvent.blur(field, { relatedTarget: outside });
    expect(props.setEditing).toHaveBeenCalledWith(false);
    outside.remove();
  });

  it('hides art, cue and notes during a recall drill until revealed', () => {
    const { props, board } = setup({
      note: { body: 'secret peg', meta: { recall: true, recallAt: 5 } },
    });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('group', { name: 'Recall drill' })).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByText('secret peg')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reveal/ }));
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-room-1', { recall: null, recallAt: null });
  });

  it('keeps the art, place and cue from a candidate whose host hides hints', () => {
    const { props, actions } = setup({
      note: { body: 'our peg' },
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: true, hideHints: true, hideSolutions: false }),
      },
    });
    const { container } = render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Pattern hidden')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByText(/Front hall/)).toBeNull();
    expect(screen.queryByText(/let the sum say/)).toBeNull();
    expect(screen.getByText('our peg')).toBeTruthy();
    expect(actions.find((item) => item.id === 'expand')?.disabled).toBe(true);
    expect(actions.some((item) => item.id === 'copy-cue')).toBe(false);
  });

  it('shares nothing that names the room with a candidate whose host hides hints', () => {
    const { note, env, actions } = setup({
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: true, hideHints: true, hideSolutions: false }),
      },
    });
    for (const id of ['quiz', 'sprint', 'agenda', 'enter'])
      expect(actions.some((item) => item.id === id)).toBe(false);
    expect(ROOM_NODE.href!(note, env)).toBeNull();
    // The host (and anyone without the policy) keeps them.
    const host = setup({ env: { role: () => 'host' } });
    for (const id of ['quiz', 'sprint', 'agenda', 'enter'])
      expect(host.actions.some((item) => item.id === id)).toBe(true);
  });

  it('lets a read-only viewer peek without ending the drill for everyone', () => {
    const { props, board } = setup({
      note: { body: 'secret peg', meta: { recall: true, recallAt: 5 } },
      board: { canEdit: false },
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Reveal/ }));
    expect(board.setNoteMeta).not.toHaveBeenCalled();
    expect(screen.getByText('secret peg')).toBeTruthy();
  });
});

describe('ROOM_NODE features', () => {
  it('enters the room in the Rooms Studio', () => {
    const { note, action } = setup();
    expect(ROOM_NODE.href!(note)).toBe(
      '/learn/memory/worlds/algorithms-house?chamber=two-pointers',
    );
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    action('enter').run();
    expect(open).toHaveBeenCalledWith(
      '/learn/memory/worlds/algorithms-house?chamber=two-pointers',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('offers no way into the Rooms Studio while rooms_studio is off', () => {
    const { note, env, actions } = setup({ env: { roomsStudioEnabled: () => false } });
    expect(ROOM_NODE.href!(note, env)).toBeNull();
    expect(actions.some((item) => item.id === 'enter')).toBe(false);
  });

  it('has no canvas actions and keeps at most three primaries', () => {
    const standalone = setup();
    expect(standalone.actions.some((item) => item.id === 'send-canvas')).toBe(false);
    expect(standalone.actions.filter((item) => item.primary).map((item) => item.id)).toEqual([
      'recall',
      'peg',
      'sprint',
    ]);
    expect(standalone.actions.length).toBeGreaterThanOrEqual(10);
  });

  it('starts a recall drill and a two-minute recall sprint', () => {
    const { action, board, env } = setup();
    action('recall').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-room-1',
      expect.objectContaining({ recall: true }),
    );
    action('sprint').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      { intents: [{ type: 'timebox', name: 'Recall: Two Pointers', minutes: 2, start: true }] },
      expect.stringContaining('2 min'),
    );
  });

  it('adds numbered peg cards tagged peg', () => {
    const peg = makeNote({ id: 'peg-1', kind: 'idea', tags: ['peg'] });
    const { action, env } = setup({
      board: {
        notes: [makeNote(), peg],
        links: [{ id: 'l1', source: 'note-room-1', target: 'peg-1' }],
      },
    });
    action('peg').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-room-1',
      { kind: 'idea', title: 'Peg 2', tags: ['peg'] },
      { side: 'bottom', label: 'peg' },
    );
  });

  it('quizzes the room with its real cue against sibling rooms', () => {
    const { action, env } = setup();
    action('quiz').run();
    const [request] = vi.mocked(env.sendToToolkit).mock.calls[0]!;
    expect(request.open).toBe('polls');
    const intent = request.intents[0]!;
    expect(intent).toMatchObject({ type: 'poll', kind: 'custom' });
    expect(intent.type === 'poll' && intent.question).toContain('let the sum say which hand moves');
    expect(intent.type === 'poll' && intent.options).toEqual(
      expect.arrayContaining(['Two Pointers', 'Sliding Window', 'Prefix Sum']),
    );
  });

  it('links the practice problem the scene maps to', () => {
    const { action, env } = setup();
    expect(action('practice').label).toBe('Practice: Two Sum II');
    action('practice').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-room-1',
      { kind: 'problem', title: 'Two Sum II', referenceId: 'two-sum-sorted', color: 'sky' },
      { side: 'left', label: 'practice' },
    );
  });

  it('opens the lightbox from the menu', () => {
    const { props, action } = setup();
    render(
      <RuntimeProvider runtime={runtime}>
        <ROOM_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    act(() => action('expand').run());
    expect(screen.getByRole('dialog', { name: 'Two Pointers scene' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close scene' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables editing features for read-only viewers', () => {
    const { action } = setup({ board: { canEdit: false } });
    for (const id of ['notes', 'recall', 'peg', 'practice']) expect(action(id).disabled).toBe(true);
    for (const id of ['sprint', 'quiz', 'agenda', 'enter', 'copy-cue'])
      expect(action(id).disabled).toBeFalsy();
  });

  it('summarises cue, locus and notes for export', () => {
    const { note } = setup({ note: { body: 'brass handles' } });
    expect(ROOM_NODE.summary!(note, runtime)).toBe(
      'Cue: Two Pointers: let the sum say which hand moves.\nFront hall · Ground floor · Locus 1 of 3\nbrass handles',
    );
  });

  it('keeps the cue and notes out of the outline and exports during a recall drill', () => {
    const { note } = setup({ note: { body: 'brass handles', meta: { recall: true } } });
    const summary = ROOM_NODE.summary!(note, runtime);
    expect(summary).not.toContain('let the sum say');
    expect(summary).not.toContain('brass handles');
    expect(summary).toMatch(/Recall drill/);
  });
});

describe('ROOM_NODE settings', () => {
  const Settings = ROOM_NODE.Settings!;

  it('starts and ends the recall drill as one undo step each', () => {
    const { props, board } = setup();
    const view = render(<Settings {...props} />);
    const toggle = screen.getByRole('switch', { name: 'Recall drill' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-room-1', {
      recall: true,
      recallAt: expect.any(Number),
    });
    view.unmount();

    const running = setup({ note: { meta: { recall: true, recallAt: Date.now() - 120_000 } } });
    render(<Settings {...running.props} />);
    expect(screen.getByText(/started 2m ago/)).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Recall drill' }));
    expect(running.board.setNoteMeta).toHaveBeenCalledWith('note-room-1', {
      recall: null,
      recallAt: null,
    });
  });

  it('ignores a drill start stamp no date can hold', () => {
    const { props } = setup({ note: { meta: { recall: true, recallAt: 1e20 } } });
    render(<Settings {...props} />);
    expect(screen.getByText('Hiding the scene, cue and notes')).toBeTruthy();
  });

  it('is read-only for viewers who cannot edit', () => {
    const { props } = setup({ board: { canEdit: false } });
    render(<Settings {...props} />);
    expect(
      (screen.getByRole('switch', { name: 'Recall drill' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
