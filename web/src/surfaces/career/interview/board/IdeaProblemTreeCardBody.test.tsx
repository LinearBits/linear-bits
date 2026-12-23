/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import * as Y from 'yjs';
import { PROBLEM_TREE_NODE } from './IdeaProblemTreeCardBody';
import { addIdeaNote, readIdeaBoard, type IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { FAMILY_PROBLEMS } from './problemCanvasFamilyIds';
import { TREE_NODE_SIZE, setTreeViewAll, treeNodeId } from './similarityTree';
import { resetLocalTreeViewsForTests } from './similarityTreeView';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const ITEMS = vi.hoisted(
  () =>
    ({
      'two-sum': { id: 'two-sum', title: 'Two Sum', difficulty: 'Easy' },
      'three-sum': { id: 'three-sum', title: '3Sum', difficulty: 'Medium' },
    }) as Record<string, { id: string; title: string; difficulty?: string }>,
);
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const catalog = { items: Object.values(ITEMS), getItem: (id: string) => ITEMS[id] };
  return { ...actual, useCatalogItem: (id: string) => ITEMS[id], getLiveCatalog: () => catalog };
});
const similarIndex = vi.hoisted(() => ({ loads: true }));
vi.mock('@/content/similarProblems', () => ({
  ensureSimilarProblemsIndex: async () => similarIndex.loads,
  similarProblemsFor: () => [],
}));
vi.mock('@/surfaces/learning/learn/similar/useSimilarDialogNeighbours', () => ({
  similarDialogNeighbours: () => [
    { itemId: 'three-sum', title: '3Sum', relation: 'pattern', relationLabel: 'Same pattern' },
    { itemId: 'four-sum', title: '4Sum', relation: 'technique', relationLabel: 'Same technique' },
  ],
}));

afterEach(cleanup);
beforeEach(() => {
  resetLocalTreeViewsForTests();
  similarIndex.loads = true;
});

function setup(itemId: string, canEdit = true) {
  const doc = new Y.Doc();
  const rootId = addIdeaNote(
    doc,
    { x: 0, y: 0 },
    'me',
    null,
    {
      kind: 'problem-tree',
      title: ITEMS[itemId]?.title ?? itemId,
      referenceId: itemId,
      ...TREE_NODE_SIZE,
      meta: { treeRoot: true },
    },
    treeNodeId(itemId),
  )!;
  const notify = vi.fn();
  const board = () =>
    ({
      doc,
      canEdit,
      notes: readIdeaBoard(doc).notes,
      checkpoint: vi.fn(),
      transact: <T,>(fn: (active: Y.Doc) => T) => (canEdit ? fn(doc) : undefined),
    }) as unknown as IdeaBoardApi;
  const env = {
    board,
    notify,
    selfName: () => 'me',
    revealArea: vi.fn(),
  } as unknown as IdeaNodeEnv;
  const props = (id = rootId): IdeaNodeBodyProps => {
    const current = board();
    return {
      note: current.notes.find((note) => note.id === id) as IdeaNote,
      board: current,
      env,
      editing: false,
      setEditing: vi.fn(),
      selected: false,
      far: false,
    };
  };
  return { doc, rootId, notify, props };
}

const Edge = PROBLEM_TREE_NODE.Edge!;
const Badge = PROBLEM_TREE_NODE.Badge!;

const pressed = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.getAttribute('aria-label'));

describe('similarity tree card', () => {
  it('names the main problem and its difficulty', () => {
    const { props } = setup('two-sum');
    render(<Badge {...props()} />);
    expect(screen.getByText('Main')).toBeTruthy();
    expect(screen.getByText('Easy').getAttribute('data-level')).toBe('easy');
  });

  it('switches its own view in the board, and follows the tab switch again after it', () => {
    const { doc, rootId, props } = setup('two-sum');
    const { rerender } = render(<Badge {...props()} />);
    expect(pressed()).toEqual(['Room']);
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(readIdeaBoard(doc).notes.find((note) => note.id === rootId)?.meta.treeView).toBe('code');
    rerender(<Badge {...props()} />);
    expect(pressed()).toEqual(['Code']);
    act(() => setTreeViewAll(doc, 'problem'));
    rerender(<Badge {...props()} />);
    expect(pressed()).toEqual(['Problem']);
  });

  it('lets a viewer who cannot edit switch for themselves only', () => {
    const runtime = createTestRuntime();
    const { doc, rootId, props } = setup('two-sum', false);
    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <Badge {...props()} />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(pressed()).toEqual(['Code']);
    expect(
      readIdeaBoard(doc).notes.find((note) => note.id === rootId)?.meta.treeView,
    ).toBeUndefined();
    rerender(
      <RuntimeProvider runtime={runtime}>
        <Badge {...props()} />
      </RuntimeProvider>,
    );
    expect(pressed()).toEqual(['Code']);
  });

  it('opens the problems like it from its foot, then folds them away', async () => {
    const { doc, rootId, notify, props } = setup('two-sum');
    const { rerender } = render(<Edge {...props()} />);
    const open = screen.getByRole('button', { name: 'Open the problems like Two Sum' });
    expect(open.getAttribute('data-layout')).toBe('vertical');
    fireEvent.click(open);
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Opened 2 similar problems'));
    expect(
      readIdeaBoard(doc).notes.filter((note) => note.meta.treeParent === rootId),
    ).toMatchObject([
      { referenceId: 'three-sum', meta: { treeWhy: 'Same pattern' } },
      { referenceId: 'four-sum', meta: { treeWhy: 'Same technique' } },
    ]);
    rerender(<Edge {...props()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fold the 2 problems under Two Sum' }));
    expect(readIdeaBoard(doc).notes.map((note) => note.id)).toEqual([rootId]);
  });

  it('says so when every problem like it is already in the tree', async () => {
    const { notify, props } = setup('two-sum');
    render(<Edge {...props()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open the problems like Two Sum' }));
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    cleanup();
    render(<Edge {...props(treeNodeId('three-sum'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open the problems like 3Sum' }));
    await waitFor(() =>
      expect(notify).toHaveBeenLastCalledWith('Every problem like this one is already in the tree'),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Every problem like 3Sum is already in the tree' }),
      ).toBeTruthy(),
    );
  });

  // The index chunk failing is not "no similar problems": the learner is told to retry.
  it('asks for a retry when the similar-problems index fails to load, then opens on retry', async () => {
    similarIndex.loads = false;
    const { notify, props } = setup('two-sum');
    render(<Edge {...props()} />);
    const open = screen.getByRole('button', { name: 'Open the problems like Two Sum' });
    fireEvent.click(open);
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('Could not load similar problems — try again'),
    );
    expect(notify).not.toHaveBeenCalledWith('No similar problems for this one yet');

    similarIndex.loads = true;
    fireEvent.click(open);
    await waitFor(() => expect(notify).toHaveBeenLastCalledWith('Opened 2 similar problems'));
  });

  it('opens a curated family canvas on its family', async () => {
    const root = FAMILY_PROBLEMS[0]!;
    const { doc, notify, props } = setup(root.id);
    render(<Edge {...props()} />);
    fireEvent.click(screen.getByRole('button', { name: /Open the problems like/ }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Opened 7 similar problems'));
    expect(
      readIdeaBoard(doc)
        .notes.filter((note) => note.meta.treeWhy === 'Same family')
        .map((note) => note.referenceId),
    ).toEqual(FAMILY_PROBLEMS.slice(1).map((entry) => entry.id));
  });

  it('shows no branch point to a viewer who cannot open one', () => {
    const { props } = setup('two-sum', false);
    const { container } = render(<Edge {...props()} />);
    expect(container.innerHTML).toBe('');
  });
});
