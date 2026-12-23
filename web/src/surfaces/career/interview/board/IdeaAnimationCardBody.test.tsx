/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { ANIMATION_NODE } from './IdeaAnimationCardBody';
import { STUDIO_ACTION_IDS } from './ideaBoardViewer';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { ITEMS, access, PLUGIN, recordWorkspaceFrames, vizRenders } = vi.hoisted(() => {
  const PLUGIN = {
    id: 'two-sum',
    meta: { title: 'Two Sum', timeComplexity: 'O(n)' },
    inputs: [
      { id: 'small', label: 'Small', value: [2, 7] },
      { id: 'big', label: 'Big', value: [1, 2, 3] },
    ],
    record: () => [],
    View: () => null,
  };
  return {
    PLUGIN,
    vizRenders: { count: 0 },
    ITEMS: {
      'two-sum': {
        id: 'two-sum',
        kind: 'problem',
        title: 'Two Sum',
        difficulty: 'Easy',
        tags: [],
        status: 'todo',
        prereqs: [],
        learningObjectives: [],
        courseId: 'arrays',
        topicId: 'searching',
      },
    } as Record<string, Record<string, unknown>>,
    access: { current: { read: true, reason: null as string | null } },
    recordWorkspaceFrames: vi.fn((_plugin: unknown, input: unknown) => ({
      frames: (Array.isArray(input) ? input : []).map((_value, index) => ({
        move: { caption: `Step ${index} of ${(input as unknown[]).length}` },
      })),
      runtimeError: null,
    })),
  };
});

vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = { items: Object.values(ITEMS), getItem: (id: string) => ITEMS[id] };
  return { ...actual, useCatalogItem: (id: string) => ITEMS[id], getLiveCatalog: () => catalog };
});
vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: (item: { id: string }) =>
    item.id === 'two-sum'
      ? [
          { id: 'two-sum', title: 'Two Sum' },
          { id: 'two-sum-sorted', title: 'Two Sum', variant: 'Sorted' },
        ]
      : [],
}));
vi.mock('./appEntities/appEntityAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./appEntities/appEntityAccess')>();
  return { ...actual, useAppEntityAccess: () => access.current };
});
vi.mock('@/hooks/useWorkspacePlugin', () => ({
  useWorkspacePlugin: (id: string) => ({
    plugin: id === 'two-sum' || id === 'two-sum-sorted' ? PLUGIN : undefined,
    pluginLoading: false,
    pluginError: id === 'two-sum' || id === 'two-sum-sorted' ? null : 'No such replay',
  }),
}));
vi.mock('@/hooks/useWorkspaceRuntime', () => ({
  recordWorkspaceFrames,
}));
vi.mock('@/lib/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/canvas')>();
  return { ...actual, useInputFrameCounts: () => ({}) };
});
vi.mock('@/surfaces/learning/panels/visualize/VizPanelBody', async () => {
  const { useCanvasStatic } = await import('@/lib/canvas');
  function VizPanelBody() {
    vizRenders.count += 1;
    const canvas = useCanvasStatic();
    return (
      <div data-testid="viz">
        <button tabIndex={0} type="button" onClick={() => canvas.setInputId('big')}>
          viz pick big
        </button>
        <button tabIndex={0} type="button" onClick={() => canvas.setCustomInput([5, 6, 7, 8])}>
          viz custom
        </button>
      </div>
    );
  }
  return { VizPanelBody };
});
vi.mock('@/surfaces/learning/panels/problem/AnimationTransport', () => ({
  AnimationTransport: ({ player }: { player: { next: () => void } }) => (
    <button tabIndex={0} type="button" onClick={player.next}>
      next
    </button>
  ),
}));
vi.mock('@/styles/ensureWorkspaceCss', () => ({
  ensureReactFlowCssLoadedWithRetry: () => Promise.resolve(),
}));

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'note-anim-1',
    title: 'Two Sum · replay',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'lavender',
    kind: 'animation',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: 'two-sum',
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
    ...overrides,
  };
}

function makeBoard(overrides: Record<string, unknown> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    notes: [],
    links: [],
    voterId: '',
    updateNote: vi.fn(),
    setNoteMeta: vi.fn(),
    checkpoint: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi;
}

function makeEnv(board: IdeaBoardApi): IdeaNodeEnv {
  return {
    runtime: createTestRuntime(),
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
  };
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    far?: boolean;
    onStage?: boolean;
  } = {},
) {
  const note = makeNote(options.note);
  const board = makeBoard({ notes: [note], ...options.board });
  const env = makeEnv(board);
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: false,
    setEditing: vi.fn(),
    selected: true,
    far: options.far ?? false,
    ...(options.onStage === undefined ? {} : { onStage: options.onStage }),
  };
  return { note, board, env, props };
}

afterEach(() => {
  access.current = { read: true, reason: null };
});

describe('ANIMATION_NODE body', () => {
  it('plays the replay: example picker, caption, and publishes the step for the room', async () => {
    const { props, board } = setup();
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(await screen.findByTestId('viz')).toBeTruthy();
    expect(screen.getByText('Step 0 of 2')).toBeTruthy();
    expect((screen.getByLabelText('Example input') as HTMLSelectElement).value).toBe('small');
    expect(screen.getByText('O(n)')).toBeTruthy();
    // Nothing is written while the card sits on frame 0.
    expect(board.setNoteMeta).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('next'));
    await screen.findByText('Step 1 of 2');
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-anim-1', { step: 1 }, { untracked: true });

    fireEvent.change(screen.getByLabelText('Example input'), { target: { value: 'big' } });
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-anim-1',
      { input: 'big' },
      { untracked: true },
    );
  });

  it('wires the viz’s own input picker: examples go to the room, a custom input stays local', async () => {
    const { props, board } = setup();
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await screen.findByTestId('viz');
    fireEvent.click(screen.getByText('viz pick big'));
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-anim-1',
      { input: 'big' },
      { untracked: true },
    );
    await screen.findByText('Step 0 of 3');
    vi.mocked(board.setNoteMeta).mockClear();
    fireEvent.click(screen.getByText('viz custom'));
    expect(await screen.findByText('Step 0 of 4')).toBeTruthy();
    fireEvent.click(screen.getByText('next'));
    await screen.findByText('Step 1 of 4');
    // Exploring a custom walk never moves the room.
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('follows the step the room is on without writing its own frame 0 back', async () => {
    const { props, board } = setup({ note: { meta: { step: 1, input: 'big' } } });
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(await screen.findByText('Step 1 of 3')).toBeTruthy();
    expect(board.setNoteMeta).not.toHaveBeenCalledWith(
      'note-anim-1',
      expect.objectContaining({ step: 0 }),
      expect.anything(),
    );
  });

  it('follows the room back to the frame it last wrote itself', async () => {
    const { props, note } = setup();
    const view = render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await screen.findByTestId('viz');
    fireEvent.click(screen.getByText('next'));
    await screen.findByText('Step 1 of 2');
    const at = (step: number) => ({ ...props, note: { ...note, meta: { step } } });
    // Our own write echoes back, then a teammate goes to 0 and returns to 1.
    view.rerender(
      <RuntimeProvider runtime={at(1).env.runtime!}>
        <ANIMATION_NODE.Body {...at(1)} />
      </RuntimeProvider>,
    );
    view.rerender(
      <RuntimeProvider runtime={at(0).env.runtime!}>
        <ANIMATION_NODE.Body {...at(0)} />
      </RuntimeProvider>,
    );
    await screen.findByText('Step 0 of 2');
    view.rerender(
      <RuntimeProvider runtime={at(1).env.runtime!}>
        <ANIMATION_NODE.Body {...at(1)} />
      </RuntimeProvider>,
    );
    expect(await screen.findByText('Step 1 of 2')).toBeTruthy();
  });

  it('keeps the viz still when the board changes around an unchanged card', async () => {
    const { props } = setup();
    const view = render(<ANIMATION_NODE.Body {...props} revision={1} />);
    await screen.findByTestId('viz');
    const before = vizRenders.count;
    view.rerender(<ANIMATION_NODE.Body {...props} revision={2} />);
    view.rerender(<ANIMATION_NODE.Body {...props} revision={3} />);
    expect(vizRenders.count).toBe(before);
  });

  it('a read-only viewer steps locally and never writes', async () => {
    const { props, board } = setup({ board: { canEdit: false } });
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await screen.findByTestId('viz');
    fireEvent.click(screen.getByText('next'));
    await screen.findByText('Step 1 of 2');
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('shows a lock instead of the stage when the problem is walled, and a label when far', () => {
    access.current = { read: false, reason: 'plan' };
    const locked = setup();
    const { unmount } = render(
      <RuntimeProvider runtime={locked.props.env.runtime!}>
        <ANIMATION_NODE.Body {...locked.props} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('This replay is part of Pro.')).toBeTruthy();
    expect(screen.queryByTestId('viz')).toBeNull();
    unmount();

    access.current = { read: true, reason: null };
    const far = setup({ far: true, note: { meta: { animation: 'two-sum-sorted' } } });
    render(
      <RuntimeProvider runtime={far.props.env.runtime!}>
        <ANIMATION_NODE.Body {...far.props} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Sorted')).toBeTruthy();
    expect(screen.queryByTestId('viz')).toBeNull();
  });

  it('says so for a card whose problem left the catalog', () => {
    const { props } = setup({ note: { referenceId: 'gone' } });
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(screen.getByText('Not in this catalog.')).toBeTruthy();
  });

  it('does not record a walk for a card off the canvas', () => {
    recordWorkspaceFrames.mockClear();
    const { props } = setup({ onStage: false });
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    expect(recordWorkspaceFrames).not.toHaveBeenCalled();
    expect(screen.queryByTestId('viz')).toBeNull();
    expect(screen.getByText('Two Sum')).toBeTruthy();
  });
});

describe('ANIMATION_NODE features', () => {
  it('drives the live player from the toolbar and switches replay variants', async () => {
    const { props, board } = setup();
    render(
      <RuntimeProvider runtime={props.env.runtime!}>
        <ANIMATION_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await screen.findByTestId('viz');
    const actions = ANIMATION_NODE.actions!(props);
    expect(actions.filter((action) => action.primary).map((action) => action.id)).toEqual([
      'play',
      'step',
      'problem',
    ]);
    act(actions.find((action) => action.id === 'step')!.run);
    expect(screen.getByText('Step 1 of 2')).toBeTruthy();
    act(actions.find((action) => action.id === 'next-input')!.run);
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-anim-1',
      { input: 'big' },
      { untracked: true },
    );
    const variant = actions.find((action) => action.id === 'variant')!;
    expect(variant.label).toBe('Switch replay · Sorted');
    variant.run();
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-anim-1', {
      animation: 'two-sum-sorted',
      step: null,
      input: null,
    });
  });

  it('toolbar actions built before the replay loaded still drive it once it has', async () => {
    const { props } = setup();
    const early = ANIMATION_NODE.actions!(props);
    expect(early.find((action) => action.id === 'play')?.disabled).toBe(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      render(
        <RuntimeProvider runtime={props.env.runtime!}>
          <ANIMATION_NODE.Body {...props} />
        </RuntimeProvider>,
      );
      expect(screen.getByText('Loading replay…')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(0);
      });
      expect(screen.getByText('Step 0 of 2')).toBeTruthy();
      act(early.find((action) => action.id === 'step')!.run);
      expect(screen.getByText('Step 1 of 2')).toBeTruthy();
      act(early.find((action) => action.id === 'restart')!.run);
      expect(screen.getByText('Step 0 of 2')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('turns the transport off far out and on a walled replay, and says so before it loads', async () => {
    const far = setup({ far: true });
    const transport = ['play', 'step', 'restart', 'next-input'];
    for (const action of ANIMATION_NODE.actions!(far.props)) {
      if (transport.includes(action.id)) expect(action.disabled).toBe(true);
    }

    const waiting = setup({ note: { id: 'not-mounted' } });
    ANIMATION_NODE.actions!(waiting.props)
      .find((action) => action.id === 'play')!
      .run();
    expect(waiting.env.notify).toHaveBeenCalledWith('The replay is still loading');

    access.current = { read: false, reason: 'plan' };
    const walled = setup({ note: { id: 'walled' } });
    const { unmount } = render(
      <RuntimeProvider runtime={walled.props.env.runtime!}>
        <ANIMATION_NODE.Body {...walled.props} />
      </RuntimeProvider>,
    );
    expect(
      ANIMATION_NODE.actions!(walled.props).find((action) => action.id === 'play')?.disabled,
    ).toBe(true);
    unmount();
    expect(
      ANIMATION_NODE.actions!(walled.props).find((action) => action.id === 'play')?.disabled,
    ).toBe(false);
  });

  it('adds the problem card beside it, or reveals the one already there', () => {
    const { props, env } = setup();
    ANIMATION_NODE.actions!(props)
      .find((action) => action.id === 'problem')!
      .run();
    expect(env.addLinked).toHaveBeenCalledWith(
      'note-anim-1',
      expect.objectContaining({ kind: 'problem', referenceId: 'two-sum', title: 'Two Sum' }),
      { side: 'left', label: 'problem', direction: 'into' },
    );

    const problem = makeNote({ id: 'p1', kind: 'problem', title: 'Two Sum' });
    const withProblem = setup({ board: { notes: [problem] } });
    ANIMATION_NODE.actions!(withProblem.props)
      .find((action) => action.id === 'problem')!
      .run();
    expect(withProblem.env.select).toHaveBeenCalledWith('p1');
    expect(withProblem.env.reveal).toHaveBeenCalledWith('p1');
  });

  it('links to the full replay in the Studio and keeps the link from candidates who may not see solutions', () => {
    const { props, note } = setup({ note: { meta: { animation: 'two-sum-sorted' } } });
    const href = ANIMATION_NODE.href!(note)!;
    expect(href).toContain('anim=two-sum');
    expect(href).toContain('animv=two-sum-sorted');
    expect(ANIMATION_NODE.actions!(props).some((action) => action.id === 'open-replay')).toBe(true);
    const blind = setup({ note: { meta: { animation: 'two-sum-sorted' } } });
    blind.env.role = () => 'guest';
    blind.env.candidatePolicy = () => ({
      codeEditable: false,
      hideHints: true,
      hideSolutions: true,
    });
    expect(ANIMATION_NODE.actions!(blind.props).some((action) => action.id === 'open-replay')).toBe(
      false,
    );
    expect(ANIMATION_NODE.summary!(note)).toBe('Two Sum replay · Sorted');
  });
});

describe('ANIMATION_NODE settings', () => {
  const Settings = ANIMATION_NODE.Settings!;

  it('switches the replay as one undo step and picks the room’s example', () => {
    const { props, board } = setup();
    render(<Settings {...props} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Replay' }), {
      target: { value: 'two-sum-sorted' },
    });
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith('note-anim-1', {
      animation: 'two-sum-sorted',
      step: null,
      input: null,
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Example input' }), {
      target: { value: 'big' },
    });
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      'note-anim-1',
      { input: 'big' },
      { untracked: true },
    );
  });

  it('disables its controls for read-only viewers and hides the input of a locked replay', () => {
    const guest = setup({ board: { canEdit: false } });
    const { container, unmount } = render(<Settings {...guest.props} />);
    for (const control of container.querySelectorAll('select')) {
      expect((control as HTMLSelectElement).disabled).toBe(true);
    }
    unmount();
    access.current = { read: false, reason: 'plan' };
    const locked = setup();
    render(<Settings {...locked.props} />);
    expect(screen.queryByRole('combobox', { name: 'Example input' })).toBeNull();
  });

  it('names its Studio links so a candidate with hidden solutions loses both', () => {
    const { props } = setup();
    const studio = ANIMATION_NODE.actions!(props)
      .map((action) => action.id)
      .filter((id) => STUDIO_ACTION_IDS.has(id));
    expect(studio.sort()).toEqual(['copy-replay-link', 'open-replay']);
  });
});
