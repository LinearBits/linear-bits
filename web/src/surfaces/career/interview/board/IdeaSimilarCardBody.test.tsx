/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SIMILAR_NODE } from './IdeaSimilarCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { ITEMS, index, locked } = vi.hoisted(() => ({
  ITEMS: {
    'two-sum': { id: 'two-sum', kind: 'problem', title: 'Two Sum', tags: [] },
  } as Record<string, Record<string, unknown>>,
  index: { ensure: vi.fn(async () => undefined) },
  locked: new Set<string>(),
}));

const NEIGHBOURS = ['three-sum', 'four-sum', 'two-sum-ii', 'lru-cache', 'top-k'].map(
  (itemId, at) => ({
    itemId,
    title: `Problem ${at + 1}`,
    difficulty: 'Medium',
    relation: 'pattern',
    relationLabel: 'Same pattern',
  }),
);

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = { items: Object.values(ITEMS), getItem: (id: string) => ITEMS[id] };
  return { ...actual, useCatalogItem: (id: string) => ITEMS[id], getLiveCatalog: () => catalog };
});
vi.mock('@/content/similarProblems', () => ({
  ensureSimilarProblemsIndex: index.ensure,
  useSimilarProblems: () => [],
}));
vi.mock('@/surfaces/learning/learn/similar/useSimilarDialogNeighbours', () => ({
  useSimilarDialogNeighbours: () => NEIGHBOURS,
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) => ({ locked: locked.has(id) }),
}));

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'similar-1',
    title: 'Similar problems',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'similar',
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

function setup(
  options: {
    board?: Record<string, unknown>;
    env?: Partial<IdeaNodeEnv>;
    note?: Partial<IdeaNote>;
  } = {},
) {
  const note = makeNote(options.note);
  const board = {
    canEdit: true,
    notes: [note],
    links: [],
    voterId: '',
    ...options.board,
  } as unknown as IdeaBoardApi;
  const env = {
    board: () => board,
    select: vi.fn(),
    reveal: vi.fn(),
    addLinked: vi.fn(() => 'new-id'),
    notify: vi.fn(),
    ...options.env,
  } as unknown as IdeaNodeEnv;
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: false,
    setEditing: vi.fn(),
    selected: false,
    far: false,
  };
  return { note, board, env, props };
}

/** Let the index promise and query observer notification settle. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

afterEach(() => {
  index.ensure.mockClear();
  locked.clear();
  flagsOff.clear();
});

describe('SIMILAR_NODE body', () => {
  it('loads the kinship index only once the card is seen up close, then keeps its rows', async () => {
    const { props } = setup();
    const view = render(<SIMILAR_NODE.Body {...props} onStage={false} />);
    await settle();
    expect(index.ensure).not.toHaveBeenCalled();
    expect(screen.queryByRole('list')).toBeNull();

    view.rerender(<SIMILAR_NODE.Body {...props} onStage />);
    await settle();
    expect(index.ensure).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText('1 more like this')).toBeTruthy();

    // Zoomed out it shows the count it already has instead of the rows.
    view.rerender(<SIMILAR_NODE.Body {...props} far />);
    expect(screen.getByText('5 similar')).toBeTruthy();
  });

  it('adds a missing problem as a linked card and jumps to one already on the board', async () => {
    const here = makeNote({ id: 'p-2', kind: 'problem', referenceId: 'four-sum' });
    const { props, env } = setup({ board: { notes: [makeNote(), here] } });
    render(<SIMILAR_NODE.Body {...props} />);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Add Problem 1 (Same pattern)' }));
    expect(env.addLinked).toHaveBeenCalledWith(
      'similar-1',
      { kind: 'problem', title: 'Problem 1', referenceId: 'three-sum', color: 'sky' },
      { side: 'bottom', label: 'same pattern' },
    );
    fireEvent.keyDown(screen.getByRole('button', { name: 'Show Problem 2 (Same pattern)' }), {
      key: 'Enter',
    });
    expect(env.select).toHaveBeenCalledWith('p-2');
    expect(env.reveal).toHaveBeenCalledWith('p-2');
  });

  it('keeps read-only viewers to the rows already on the board', async () => {
    const { props, env } = setup({ board: { canEdit: false } });
    render(<SIMILAR_NODE.Body {...props} />);
    await settle();
    const row = screen.getByRole('button', { name: 'Add Problem 1 (Same pattern)' });
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(row.tabIndex).toBe(-1);
    fireEvent.click(row);
    expect(env.addLinked).not.toHaveBeenCalled();
  });

  it('marks a neighbour the viewer cannot open before the click', async () => {
    locked.add('three-sum');
    const { props } = setup();
    render(<SIMILAR_NODE.Body {...props} />);
    await settle();
    expect(
      screen.getByRole('button', { name: 'Add Problem 1 (Same pattern, locked)' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add Problem 2 (Same pattern)' })).toBeTruthy();
  });

  it('drops the app links for a candidate whose host hides solutions', async () => {
    const open = setup();
    const view = render(<SIMILAR_NODE.Body {...open.props} />);
    await settle();
    expect(screen.getAllByRole('link', { name: /study canvas/ })).toHaveLength(4);
    view.unmount();

    const candidate = setup({
      env: {
        role: () => 'guest',
        candidatePolicy: () => ({ codeEditable: true, hideHints: false, hideSolutions: true }),
      },
    });
    render(<SIMILAR_NODE.Body {...candidate.props} />);
    await settle();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('drops the study canvas links while study canvases are switched off', async () => {
    flagsOff.add('study_canvas');
    const { props } = setup();
    render(<SIMILAR_NODE.Body {...props} />);
    await settle();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('link', { name: /study canvas/ })).toBeNull();
    expect(screen.getByText('1 more like this')).toBeTruthy();
  });

  it('keeps its rows but drops the dialog link while similar problems are switched off', async () => {
    flagsOff.add('similar_problems');
    const { props } = setup();
    render(<SIMILAR_NODE.Body {...props} />);
    await settle();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByText('1 more like this')).toBeNull();
    expect(
      SIMILAR_NODE.href?.(props.note, { similarProblemsEnabled: () => false } as never),
    ).toBeNull();
    expect(SIMILAR_NODE.href?.(props.note, props.env)).not.toBeNull();
  });

  it('says so when the card is not tied to a catalog problem', () => {
    const { props } = setup({ note: { referenceId: 'gone' } });
    render(<SIMILAR_NODE.Body {...props} />);
    expect(screen.getByText('Not in this catalog.')).toBeTruthy();
  });
});

describe('SIMILAR_NODE module', () => {
  it('links its header to the full Similar dialog and summarises for export', () => {
    const { note } = setup();
    expect(SIMILAR_NODE.href!(note)).toContain('similar=two-sum');
    expect(SIMILAR_NODE.href!(makeNote({ referenceId: '' }))).toBeNull();
    expect(SIMILAR_NODE.summary!(note)).toBe('Problems like Two Sum');
  });

  it('adds every listed problem not yet on the board in one go', async () => {
    const runtime = createTestRuntime();
    const here = makeNote({ id: 'p-2', kind: 'problem', referenceId: 'four-sum' });
    const addLinkedMany = vi.fn((_from: string, presets: unknown[]) => presets.map(() => 'id'));
    const { props, env } = setup({
      board: { notes: [makeNote(), here] },
      env: { addLinkedMany, runtime },
    });
    render(
      <RuntimeProvider runtime={runtime}>
        <SIMILAR_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await settle();
    SIMILAR_NODE.actions!(props)
      .find((action) => action.id === 'add-all')!
      .run();
    expect(addLinkedMany).toHaveBeenCalledWith(
      'similar-1',
      ['three-sum', 'two-sum-ii', 'lru-cache'].map((referenceId) => ({
        preset: expect.objectContaining({ kind: 'problem', referenceId, color: 'sky' }),
        label: 'same pattern',
      })),
      'bottom',
    );
    expect(env.notify).toHaveBeenCalledWith('Added 3 similar problems');
  });

  it('offers nothing to add once every listed problem is on the board', async () => {
    const runtime = createTestRuntime();
    const all = ['three-sum', 'four-sum', 'two-sum-ii', 'lru-cache'].map((referenceId) =>
      makeNote({ id: `p-${referenceId}`, kind: 'problem', referenceId }),
    );
    const { props } = setup({ board: { notes: [makeNote(), ...all] }, env: { runtime } });
    render(
      <RuntimeProvider runtime={runtime}>
        <SIMILAR_NODE.Body {...props} />
      </RuntimeProvider>,
    );
    await settle();
    expect(SIMILAR_NODE.actions!(props).find((action) => action.id === 'add-all')?.disabled).toBe(
      true,
    );
  });

  it('says so when "Add all" runs before the rows have loaded', () => {
    const { props, env } = setup({ note: { id: 'similar-unseen' } });
    SIMILAR_NODE.actions!(props)
      .find((action) => action.id === 'add-all')!
      .run();
    expect(env.notify).toHaveBeenCalledWith('Similar problems are still loading');
  });

  it('offers a jump to the problem card only when it is on the board', () => {
    const { props } = setup();
    expect(SIMILAR_NODE.actions!(props).find((action) => action.id === 'problem')?.disabled).toBe(
      true,
    );
    const card = makeNote({ id: 'p-1', kind: 'problem', referenceId: 'two-sum' });
    const present = setup({ board: { notes: [makeNote(), card] } });
    const jump = SIMILAR_NODE.actions!(present.props).find((action) => action.id === 'problem')!;
    expect(jump.disabled).toBe(false);
    jump.run();
    expect(present.env.select).toHaveBeenCalledWith('p-1');
  });
});
