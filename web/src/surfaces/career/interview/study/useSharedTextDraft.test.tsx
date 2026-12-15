/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StudyBoardOverview } from './StudyBoardOverview';
import { StudyMemoryDeck } from './StudyMemoryDeck';
import type { StudyBoardApi } from './useStudyBoardDocument';
import type { StudyMemoryCard } from './studyBoardDocument';
import { carryCaret, SHARED_DRAFT_FLUSH_MS } from './useSharedTextDraft';

const AMINA = { id: 'amina', name: 'Amina' };

vi.mock('@/content/catalogStore', () => ({ useLiveCatalog: () => ({ items: [] }) }));

function board(overrides: Record<string, unknown> = {}): StudyBoardApi {
  return {
    brief: '',
    agenda: [],
    problems: [],
    cards: [],
    posts: [],
    ready: true,
    canEdit: true,
    canDiscuss: true,
    updateBrief: vi.fn(),
    addAgendaItem: vi.fn(),
    setAgendaDone: vi.fn(),
    removeAgendaItem: vi.fn(),
    addCard: vi.fn(),
    updateCard: vi.fn(),
    updateCardTags: vi.fn(),
    removeCard: vi.fn(),
    ...overrides,
  } as unknown as StudyBoardApi;
}

function card(front: string, back = 'O(V + E)'): StudyMemoryCard {
  return { id: 'c1', front, back, tags: [], author: 'Amina', createdAt: 1 };
}

function frontField(): HTMLTextAreaElement {
  return screen.getByLabelText(/Front \/ question/) as HTMLTextAreaElement;
}

describe('carryCaret', () => {
  it('moves the caret only for text that changed before it', () => {
    expect(carryCaret('BFS?', 'BFS (graphs)?', 3)).toBe(3);
    expect(carryCaret('BFS?', 'New: BFS?', 4)).toBe(9);
    expect(carryCaret('long text', 'x', 7)).toBe(0);
  });
});

describe('shared text drafts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the local draft and caret while a classmate changes the same card', () => {
    // The mock document echoes every write back, as the Yjs observer does.
    const updateCard = vi.fn((_id: string, _side: string, next: string) => {
      view.rerender(
        <StudyMemoryDeck board={board({ cards: [card(next)], updateCard })} self={AMINA} />,
      );
    });
    const view = render(
      <StudyMemoryDeck
        board={board({ cards: [card('BFS complexity?')], updateCard })}
        self={AMINA}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit card' }));
    const field = frontField();
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'BFS time complexity?' } });
    field.setSelectionRange(8, 8);

    // The teammate's keystroke lands before the debounce flushes.
    view.rerender(
      <StudyMemoryDeck board={board({ cards: [card('Remote cue')], updateCard })} self={AMINA} />,
    );
    expect(frontField().value).toBe('BFS time complexity?');
    expect(frontField().selectionStart).toBe(8);
    expect(updateCard).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(SHARED_DRAFT_FLUSH_MS);
    });
    expect(updateCard).toHaveBeenCalledTimes(1);
    expect(updateCard).toHaveBeenCalledWith('c1', 'front', 'BFS time complexity?');
    expect(frontField().value).toBe('BFS time complexity?');
    expect(frontField().selectionStart).toBe(8);

    // Idle and focused: the next remote change is adopted with the caret carried.
    view.rerender(
      <StudyMemoryDeck
        board={board({ cards: [card('Shared: BFS time complexity?')], updateCard })}
        self={AMINA}
      />,
    );
    expect(frontField().value).toBe('Shared: BFS time complexity?');
    expect(frontField().selectionStart).toBe(16);

    fireEvent.blur(frontField());
    expect(updateCard).toHaveBeenCalledTimes(1);
  });

  it('flushes a pending edit on blur and when the editor closes', () => {
    const state = board({ cards: [card('', '')] });
    render(<StudyMemoryDeck board={state} self={AMINA} />);
    const field = screen.getByLabelText(/Back \/ answer/) as HTMLTextAreaElement;
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Queue each vertex once.' } });
    fireEvent.blur(field);
    expect(state.updateCard).toHaveBeenCalledWith('c1', 'back', 'Queue each vertex once.');

    fireEvent.change(field, { target: { value: 'Queue each vertex once. O(V + E).' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done editing' }));
    expect(state.updateCard).toHaveBeenLastCalledWith(
      'c1',
      'back',
      'Queue each vertex once. O(V + E).',
    );
    expect(state.updateCard).toHaveBeenCalledTimes(2);
  });

  it("debounces the shared brief into one write that keeps a teammate's edit", () => {
    const updateBrief = vi.fn();
    const state = board({ brief: 'Goal: graphs', updateBrief });
    const view = render(<StudyBoardOverview board={state} />);
    const field = screen.getByLabelText('Shared study board brief') as HTMLTextAreaElement;
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: 'Goal: graphs and' } });
    fireEvent.change(field, { target: { value: 'Goal: graphs and heaps' } });
    view.rerender(<StudyBoardOverview board={board({ brief: 'Goal: trees', updateBrief })} />);
    expect(field.value).toBe('Goal: graphs and heaps');
    act(() => {
      vi.advanceTimersByTime(SHARED_DRAFT_FLUSH_MS);
    });
    expect(updateBrief).toHaveBeenCalledTimes(1);
    // The teammate's 'trees' landed while the draft was dirty; only ' and heaps' is ours.
    expect(updateBrief).toHaveBeenCalledWith('Goal: trees and heaps');
    // Once written, the field follows the document again (here: a mock that never echoed).
    expect(field.value).toBe('Goal: trees');

    fireEvent.blur(field);
    view.rerender(<StudyBoardOverview board={board({ brief: 'Goal: heaps', updateBrief })} />);
    expect(field.value).toBe('Goal: heaps');
    expect(updateBrief).toHaveBeenCalledTimes(1);
  });
});
