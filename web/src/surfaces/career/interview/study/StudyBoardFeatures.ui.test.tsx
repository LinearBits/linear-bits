/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SHARED_DRAFT_FLUSH_MS } from './useSharedTextDraft';
import { StudyBoardOverview } from './StudyBoardOverview';
import { StudyProblemShelf } from './StudyProblemShelf';
import { StudyMemoryDeck } from './StudyMemoryDeck';
import { StudyDiscussion } from './StudyDiscussion';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { consumePendingCanvasAddition } from '@/store/canvas';

const updatePayload = vi.hoisted(() => vi.fn());
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const twoSum = {
    id: 'two-sum',
    kind: 'problem' as const,
    title: 'Two Sum',
    difficulty: 'Easy' as const,
    tags: ['arrays', 'hash-map'],
    summary: 'Find two numbers that add to a target.',
  };
  return {
    ...actual,
    useLiveCatalog: () => ({
      ...actual.getLiveCatalog(),
      items: [twoSum],
      getItem: (id: string) => (id === 'two-sum' ? twoSum : undefined),
    }),
  };
});
vi.mock('@/content/similarProblems', () => ({
  useSimilarProblems: () => [],
  similarProblemsFor: () => [],
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    updateSubDocPayload: updatePayload,
    self: { name: 'Amina' },
    players: [{ id: 'leo', name: 'Leo' }],
  }),
}));

function board(overrides: Record<string, unknown> = {}): StudyBoardApi {
  return {
    brief: '',
    agenda: [],
    problems: [],
    cards: [],
    posts: [],
    focusId: '',
    reactions: [],
    ready: true,
    canEdit: true,
    canDiscuss: true,
    reactor: { id: 'amina-seat', name: 'Amina' },
    updateBrief: vi.fn(),
    addAgendaItem: vi.fn(),
    setAgendaDone: vi.fn(),
    removeAgendaItem: vi.fn(),
    addProblem: vi.fn(),
    updateProblem: vi.fn(),
    updateProblemNotes: vi.fn(),
    setFocus: vi.fn(),
    removeProblem: vi.fn(),
    addCard: vi.fn(),
    updateCard: vi.fn(),
    updateCardTags: vi.fn(),
    removeCard: vi.fn(),
    addPost: vi.fn(),
    toggleReaction: vi.fn(),
    ...overrides,
  } as unknown as StudyBoardApi;
}

describe('study board feature controls', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('edits the shared brief and agenda', () => {
    const state = board({
      agenda: [{ id: 'a1', text: 'Solve BFS', done: false, author: 'Amina', createdAt: 1 }],
    });
    render(<StudyBoardOverview board={state} />);
    fireEvent.change(screen.getByLabelText('Shared study board brief'), {
      target: { value: 'Graph patterns' },
    });
    act(() => {
      vi.advanceTimersByTime(SHARED_DRAFT_FLUSH_MS);
    });
    expect(state.updateBrief).toHaveBeenCalledWith('Graph patterns');
    fireEvent.click(screen.getByRole('checkbox'));
    expect(state.setAgendaDone).toHaveBeenCalledWith('a1', true);
    fireEvent.change(screen.getByLabelText('New agenda item'), {
      target: { value: 'Review complexity' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(state.addAgendaItem).toHaveBeenCalledWith('Review complexity');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Solve BFS' }));
    // Shared content asks once before it goes.
    expect(state.removeAgendaItem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm: Remove Solve BFS' }));
    expect(state.removeAgendaItem).toHaveBeenCalledWith('a1');
  });

  it('sets problem status, owner, and focus priority', () => {
    const state = board({
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
        },
      ],
    });
    render(<StudyProblemShelf board={state} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Status for Shortest Path'), {
      target: { value: 'working' },
    });
    expect(state.updateProblem).toHaveBeenCalledWith('bfs', { status: 'working' });
    const owner = screen.getByLabelText('Owner for Shortest Path');
    const listId = owner.getAttribute('list');
    expect(document.getElementById(listId!)?.querySelector('option[value="Leo"]')).not.toBeNull();
    fireEvent.focus(owner);
    fireEvent.change(owner, {
      target: { value: 'Leo Marsh' },
    });
    // Owners commit on blur / Enter so a space mid-name is not trimmed away.
    expect(state.updateProblem).not.toHaveBeenCalledWith('bfs', { assignee: 'Leo' });
    fireEvent.keyDown(owner, { key: 'Enter' });
    fireEvent.blur(owner);
    expect(state.updateProblem).toHaveBeenCalledWith('bfs', { assignee: 'Leo Marsh' });
    fireEvent.click(screen.getByRole('button', { name: 'Mark focus for Shortest Path' }));
    expect(state.updateProblem).toHaveBeenCalledWith('bfs', { priority: 'focus' });
  });

  it('filters the problem shelf and opens the selected discussion', () => {
    const state = board({
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'working',
          assignee: 'Leo',
          priority: 'focus',
        },
        {
          id: 'islands',
          title: 'Number of Islands',
          difficulty: 'Medium',
          author: 'Leo',
          createdAt: 2,
          status: 'queued',
          assignee: '',
          priority: 'normal',
        },
      ],
    });
    const onDiscuss = vi.fn();
    render(<StudyProblemShelf board={state} onDiscuss={onDiscuss} onMakeCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'To do' }));
    expect(screen.getByText('Number of Islands')).toBeDefined();
    expect(screen.queryByText('Shortest Path')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Discuss' }));
    expect(onDiscuss).toHaveBeenCalledWith('islands');
  });

  it('places a shared problem on the board as a problem card', () => {
    const state = board({
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
        },
      ],
    });
    render(<StudyProblemShelf board={state} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Place on board/ }));
    expect(consumePendingCanvasAddition()).toEqual({
      kind: 'problem',
      id: 'bfs',
      position: null,
      title: 'Shortest Path',
      target: 'ideas',
    });
  });

  it('never queues a board card from a seat that cannot add one', () => {
    const state = board({
      canEdit: false,
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
        },
      ],
    });
    render(<StudyProblemShelf board={state} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Place on board/ })).toBeNull();
    expect(consumePendingCanvasAddition()).toBeNull();
  });

  it('searches tagged cards and completes a private quiz', () => {
    const state = board({
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
        },
      ],
      cards: [
        {
          id: 'c1',
          front: 'BFS complexity?',
          back: 'O(V + E)',
          tags: ['graphs'],
          author: 'Amina',
          createdAt: 1,
        },
      ],
    });
    const view = render(<StudyMemoryDeck board={state} self={{ id: 'amina', name: 'Amina' }} />);
    const fromSelect = screen.getByLabelText(
      'Create a memory card from a shared problem',
    ) as HTMLSelectElement;
    expect(fromSelect.value).toBe('bfs');
    expect(Array.from(fromSelect.options).some((opt) => opt.value === '')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Make card/ }));
    expect(state.addCard).toHaveBeenCalledWith({
      problemId: 'bfs',
      front: 'How would you explain Shortest Path?',
      tags: 'Shortest Path',
    });
    fireEvent.change(screen.getByLabelText('Search memory cards'), { target: { value: 'graphs' } });
    expect(screen.getByText('BFS complexity?')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Edit card' }));
    fireEvent.change(screen.getByLabelText('Memory card tags'), {
      target: { value: 'graphs, algorithms' },
    });
    fireEvent.blur(screen.getByLabelText('Memory card tags'));
    expect(state.updateCardTags).toHaveBeenCalledWith('c1', 'graphs, algorithms');
    fireEvent.click(screen.getByRole('button', { name: 'Practice 1' }));
    view.rerender(
      <StudyMemoryDeck board={board({ cards: [] })} self={{ id: 'amina', name: 'Amina' }} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    expect(screen.getByText('O(V + E)')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'I knew it' }));
    expect(screen.getByText('You recalled 1 of 1 card.')).toBeDefined();
  });

  it('shows discussion replies and sends a new reply in the same thread', () => {
    const state = board({
      posts: [
        { id: 'p1', text: 'Why a queue?', author: 'Amina', createdAt: 1, problemId: 'bfs' },
        {
          id: 'p2',
          text: 'It preserves distance order.',
          author: 'Leo',
          createdAt: 2,
          problemId: 'bfs',
          parentId: 'p1',
        },
      ],
    });
    render(
      <StudyDiscussion
        board={state}
        self={{ id: 'amina', name: 'Amina' }}
        onClearContext={vi.fn()}
        onSelectProblem={vi.fn()}
      />,
    );
    expect(screen.getByText('It preserves distance order.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.change(screen.getByLabelText('Write a discussion post'), {
      target: { value: 'That makes sense.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(state.addPost).toHaveBeenCalledWith('That makes sense.', 'bfs', 'p1');
  });

  it('keeps the draft when the board refuses the post, and clears it once posted', () => {
    const addPost = vi.fn().mockReturnValueOnce(undefined).mockReturnValueOnce('post-1');
    render(
      <StudyDiscussion
        board={board({ addPost })}
        self={{ id: 'amina', name: 'Amina' }}
        onClearContext={vi.fn()}
        onSelectProblem={vi.fn()}
      />,
    );
    const box = screen.getByLabelText('Write a discussion post') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'A long thought' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post discussion message' }));
    // The board was full: the toast says so, and the words are still here.
    expect(box.value).toBe('A long thought');
    fireEvent.click(screen.getByRole('button', { name: 'Post discussion message' }));
    expect(box.value).toBe('');
  });

  it('offers to remove only the reader’s own posts, matched by id', () => {
    const state = board({
      canModerate: false,
      removePost: vi.fn(),
      posts: [
        { id: 'p1', text: 'Mine', author: 'Guest', authorId: 'peer-a', createdAt: 1 },
        { id: 'p2', text: 'Theirs', author: 'Guest', authorId: 'peer-b', createdAt: 2 },
      ],
    });
    render(
      <StudyDiscussion
        board={state}
        self={{ id: 'peer-a', name: 'Guest' }}
        onClearContext={vi.fn()}
        onSelectProblem={vi.fn()}
      />,
    );
    const removes = screen.getAllByRole('button', { name: 'Remove discussion post' });
    expect(removes).toHaveLength(1);
    fireEvent.click(removes[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm: Remove discussion post' }));
    expect(state.removePost).toHaveBeenCalledWith('p1');
  });

  it("opens only the reader's own blank card for editing, not a same-named peer's", () => {
    const blank = (id: string, authorId: string) => ({
      id,
      front: '',
      back: '',
      tags: [],
      author: 'Guest',
      authorId,
      createdAt: 1,
    });
    render(
      <StudyMemoryDeck
        board={board({ cards: [blank('c1', 'peer-a'), blank('c2', 'peer-b')] })}
        self={{ id: 'peer-a', name: 'Guest' }}
      />,
    );
    expect(screen.getAllByRole('button', { name: /Done editing/ })).toHaveLength(1);
  });

  it('adds a catalog suggestion and lets a teammate claim the problem', () => {
    const state = board({ brief: 'arrays hash map practice' });
    render(<StudyProblemShelf board={state} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Two Sum/ }));
    expect(state.addProblem).toHaveBeenCalledWith({
      id: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
    });
    const claimed = board({
      problems: [
        {
          id: 'two-sum',
          title: 'Two Sum',
          difficulty: 'Easy',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
          notes: '',
        },
      ],
    });
    render(<StudyProblemShelf board={claimed} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: "I'll take this" }));
    expect(claimed.updateProblem).toHaveBeenCalledWith('two-sum', {
      assignee: 'Amina',
      assigneeId: 'amina-seat',
      status: 'working',
    });
  });

  it("does not take a namesake's claim for this seat's own", () => {
    const problem = {
      id: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
      author: 'Amina',
      createdAt: 1,
      status: 'working',
      assignee: 'Amina',
      priority: 'normal',
      notes: '',
    };
    const other = board({ problems: [{ ...problem, assigneeId: 'other-amina' }] });
    const { unmount } = render(
      <StudyProblemShelf board={other} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />,
    );
    // Same name, another seat: offered to take it, never to release theirs.
    expect(screen.getByRole('button', { name: "I'll take this" })).toBeDefined();
    unmount();

    const own = board({ problems: [{ ...problem, assigneeId: 'amina-seat' }] });
    render(<StudyProblemShelf board={own} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'You have it' }));
    expect(own.updateProblem).toHaveBeenCalledWith('two-sum', {
      assignee: '',
      assigneeId: '',
      status: 'working',
    });
  });

  it('turns shelf problems into agenda steps', () => {
    const state = board({
      problems: [
        {
          id: 'bfs',
          title: 'Shortest Path',
          difficulty: 'Medium',
          author: 'Amina',
          createdAt: 1,
          status: 'queued',
          assignee: '',
          priority: 'normal',
          notes: '',
        },
      ],
    });
    render(<StudyBoardOverview board={state} />);
    fireEvent.click(screen.getByRole('button', { name: /Turn the shelf into an agenda/ }));
    expect(state.addAgendaItem).toHaveBeenCalledWith('Solve Shortest Path');
  });

  it('toggles a discussion reaction', () => {
    const state = board({
      posts: [{ id: 'p1', text: 'Why a queue?', author: 'Amina', createdAt: 1 }],
    });
    render(
      <StudyDiscussion
        board={state}
        self={{ id: 'leo', name: 'Leo' }}
        onClearContext={vi.fn()}
        onSelectProblem={vi.fn()}
      />,
    );
    fireEvent.click(screen.getAllByRole('button', { name: '👍 reaction' })[0]!);
    expect(state.toggleReaction).toHaveBeenCalledWith('p1', '👍');
  });

  it('offers a watching seat no desk controls, so nothing it types is silently dropped', () => {
    const problem = {
      id: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
      author: 'Amina',
      createdAt: 1,
      status: 'queued' as const,
      assignee: '',
      priority: 'normal' as const,
      notes: '',
    };
    const state = board({
      canEdit: false,
      canDiscuss: false,
      brief: 'Graphs today',
      agenda: [{ id: 'a1', text: 'Warm up', done: false, author: 'Amina', createdAt: 1 }],
      problems: [problem],
      cards: [{ id: 'c1', front: 'Cue', back: 'Answer', author: 'Amina', createdAt: 1, tags: [] }],
      posts: [{ id: 'p1', text: 'Why a queue?', author: 'Amina', createdAt: 1 }],
    });
    const overview = render(<StudyBoardOverview board={state} />);
    expect(screen.getByRole('textbox', { name: 'Shared study board brief' })).toHaveProperty(
      'readOnly',
      true,
    );
    expect(screen.getByRole('checkbox')).toHaveProperty('disabled', true);
    expect(screen.queryByRole('textbox', { name: 'New agenda item' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove Warm up/ })).toBeNull();
    overview.unmount();

    const shelf = render(
      <StudyProblemShelf board={state} onDiscuss={vi.fn()} onMakeCard={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /^Add$/ })).toBeNull();
    // The workflow controls sit in one disabled fieldset.
    expect(
      screen.getByRole('combobox', { name: 'Status for Two Sum' }).closest('fieldset')?.disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: /Discuss/ })).toHaveProperty('disabled', false);
    shelf.unmount();

    const deck = render(<StudyMemoryDeck board={state} self={{ id: 'leo', name: 'Leo' }} />);
    expect(screen.queryByRole('button', { name: /New card/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Edit card/ })).toBeNull();
    deck.unmount();

    render(
      <StudyDiscussion
        board={state}
        self={{ id: 'leo', name: 'Leo' }}
        onClearContext={vi.fn()}
        onSelectProblem={vi.fn()}
      />,
    );
    expect(screen.queryByRole('textbox', { name: 'Write a discussion post' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reply' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: '👍 reaction' })[0]!);
    expect(state.toggleReaction).not.toHaveBeenCalled();
  });
});
