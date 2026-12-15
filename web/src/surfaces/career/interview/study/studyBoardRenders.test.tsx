/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import * as Y from 'yjs';
import { resetLocalStudyBoard } from './localStudyBoardDoc';
import { useStudyBoardDocument, type StudyBoardApi } from './useStudyBoardDocument';
import { StudyProblemShelf } from './StudyProblemShelf';
import { StudyMemoryDeck } from './StudyMemoryDeck';
import { StudyDiscussion } from './StudyDiscussion';

const connection = vi.hoisted(() => ({
  doc: null as Y.Doc | null,
  synced: true,
  status: 'connected' as const,
  mode: 'transport' as const,
  rejoin: false,
  retry: () => {},
  persistenceError: null,
}));
/** Renders per remove control, by its label: one per problem card, memory card and post. */
const renders = vi.hoisted(() => new Map<string, number>());

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => connection,
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>();
  return { ...actual, useCanvasCollabOptional: () => null };
});
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ self: { name: 'Amina' }, players: [] }),
}));
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  return {
    ...actual,
    useLiveCatalog: () => ({ ...actual.getLiveCatalog(), items: [], getItem: () => undefined }),
  };
});
vi.mock('@/content/similarProblems', () => ({
  useSimilarProblems: () => [],
  similarProblemsFor: () => [],
}));
vi.mock('./StudyConfirmRemove', () => ({
  StudyConfirmRemove: ({ label }: { label: string }) => {
    renders.set(label, (renders.get(label) ?? 0) + 1);
    return null;
  },
}));

const noop = () => {};
let api: StudyBoardApi | null = null;

/** The workspace's three list panels on one live board, as the Shared Desk mounts them. */
function Desk() {
  const board = useStudyBoardDocument('Amina', 'amina');
  api = board;
  return (
    <>
      <StudyProblemShelf board={board} onDiscuss={noop} onMakeCard={noop} />
      <StudyMemoryDeck board={board} self={board.reactor} />
      <StudyDiscussion
        board={board}
        self={board.reactor}
        onClearContext={noop}
        onSelectProblem={noop}
      />
    </>
  );
}

const count = (label: string) => renders.get(label) ?? 0;

beforeEach(() => {
  resetLocalStudyBoard();
  renders.clear();
  connection.doc = new Y.Doc();
});
afterEach(() => {
  cleanup();
  connection.doc?.destroy();
  connection.doc = null;
  api = null;
});

describe('study board renders', () => {
  it('an edit re-renders only the entry it touched, not its neighbours or other panels', () => {
    render(<Desk />);
    act(() => {
      api!.addProblem({ id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' });
      api!.addProblem({ id: 'dfs', title: 'Islands', difficulty: 'Medium' });
    });
    let postId: string | undefined;
    act(() => {
      api!.addCard({ front: 'Why a queue?' });
      postId = api!.addPost('Why BFS?', 'bfs');
    });
    expect(postId).toBeTruthy();
    const islands = count('Remove Islands from board');
    const shortest = count('Remove Shortest Path from board');
    const card = count('Remove memory card');
    const post = count('Remove discussion post');
    expect(islands * shortest * card * post).toBeGreaterThan(0);

    // A teammate types a note on one problem.
    act(() => {
      api!.updateProblemNotes('bfs', 'Level by level');
    });
    expect(count('Remove Shortest Path from board')).toBe(shortest + 1);
    expect(count('Remove Islands from board')).toBe(islands);
    expect(count('Remove memory card')).toBe(card);
    expect(count('Remove discussion post')).toBe(post);

    // A reaction lands on the post: the shelf and the deck stay as they were.
    act(() => {
      api!.toggleReaction(postId!, '👍');
    });
    expect(count('Remove discussion post')).toBe(post + 1);
    expect(count('Remove Shortest Path from board')).toBe(shortest + 1);
    expect(count('Remove Islands from board')).toBe(islands);
    expect(count('Remove memory card')).toBe(card);
  });
});
