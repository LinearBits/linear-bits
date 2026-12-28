/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Item, Topic } from '@/content/types';
import type { ImageQuizCard, MobileDeck as MobileDeckModel } from './deckModel';

const scheduleReview = vi.hoisted(() => vi.fn());
const recordMobileConceptQuizAnswer = vi.hoisted(() => vi.fn());
const saveMobileSession = vi.hoisted(() => vi.fn());
const personalization = vi.hoisted(() => ({ canMark: true, canSave: true }));
const deckRef = vi.hoisted(() => ({ current: null as MobileDeckModel | null }));
const practiceGate = vi.hoisted(() => ({
  access: { state: 'open' } as { state: 'open' } | { state: 'locked'; reason: 'sign-in' | 'plan' },
  blocked: new Set<string>(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterWorkspace: vi.fn() }),
}));
vi.mock('@/store/study', () => ({
  useSchedulerPort: () => ({ scheduleReview, dueCards: () => [] }),
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: personalization.canMark,
    canSave: personalization.canSave,
  }),
}));
vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: { courses: [], getCourse: () => undefined },
}));
vi.mock('./useSpacedRepetitionDeck', () => ({
  useSpacedRepetitionDeck: () => ({ deck: deckRef.current, loading: false }),
}));
vi.mock('./mobileQuizEvidence', () => ({ recordMobileConceptQuizAnswer }));
const sessionRef = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('../mobileSession', () => ({
  clearMobileSession: vi.fn(),
  loadMobileSession: () => sessionRef.current,
  saveMobileSession,
}));
vi.mock('@linearbits/shared/ui/SwipeHint', () => ({ SwipeHint: () => null }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async () => {
  const { createContext } = await import('react');
  return {
    PracticeAccessContext: createContext(practiceGate.access),
    useCatalogItemAccess: () => practiceGate.access,
    useIsPracticeBlocked: () => (itemId: string) => practiceGate.blocked.has(itemId),
    useCatalogItemVerdict: () => (itemId: string) =>
      practiceGate.blocked.has(itemId)
        ? { locked: true, read: false, practice: false, reason: 'plan' as const }
        : { locked: false, read: true, practice: true },
  };
});
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: () => <div>practice-locked</div>,
}));
vi.mock('./MemorizeCardView', () => ({ MemorizeCardView: () => <div>memorize</div> }));
vi.mock('./CompleteScreen', () => ({ CompleteScreen: () => <div>complete</div> }));
vi.mock('./ReadCardView', () => ({ ReadCardView: () => null }));
vi.mock('./ReassembleCardView', () => ({ ReassembleCardView: () => <div>reassemble</div> }));
vi.mock('./ImageQuizCardView', () => ({
  ImageQuizCardView: ({
    card,
    onAnswered,
    onAdvance,
    onRestartQuiz,
  }: {
    card: ImageQuizCard;
    onAnswered: (correct: boolean) => void;
    onAdvance: () => void;
    onRestartQuiz: () => void;
  }) => (
    <div>
      <div>{`image-quiz:${card.qIndex}`}</div>
      <button tabIndex={0} onClick={() => onAnswered(true)}>
        answer-correct
      </button>
      <button tabIndex={0} onClick={() => onAnswered(false)}>
        answer-wrong
      </button>
      <button tabIndex={0} onClick={onAdvance}>
        advance
      </button>
      <button tabIndex={0} onClick={onRestartQuiz}>
        restart-quiz
      </button>
    </div>
  ),
}));

import { MobileDeck } from './MobileDeck';

const item = {
  id: 'two-sum',
  kind: 'problem',
  title: 'Two Sum',
  tags: [],
  status: 'live',
  prereqs: [],
  courseId: 'arrays',
  topicId: 'arrays-basics',
} as unknown as Item;

const topic: Topic = { id: 'arrays-basics', title: 'Basics', courseId: 'arrays', items: [item] };

const question = { prompt: 'p', choices: [{ label: 'a', correct: true }] };

function quizCard(qIndex: number, qCount: number): ImageQuizCard {
  return {
    kind: 'image-quiz',
    key: `${item.id}:q${qIndex - 1}`,
    imageUrl: '/scene.png',
    prompt: question.prompt,
    choices: question.choices,
    explain: 'explain',
    qIndex,
    qCount,
  } as ImageQuizCard;
}

function renderDeck() {
  deckRef.current = {
    topic,
    blocks: [
      {
        item,
        plugin: { meta: {} },
        tags: [],
        cards: [quizCard(1, 2), quizCard(2, 2)],
        quizCount: 2,
        phase: 'learn',
      },
    ],
    assembly: [],
    totalQuiz: 2,
  } as unknown as MobileDeckModel;
  return render(
    <MobileDeck topic={topic} onExit={vi.fn()} onGoTopic={vi.fn()} headerRight={null} />,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionRef.current = null;
  scheduleReview.mockClear();
  recordMobileConceptQuizAnswer.mockClear();
  saveMobileSession.mockClear();
  personalization.canMark = true;
  personalization.canSave = true;
  practiceGate.access = { state: 'open' };
  practiceGate.blocked.clear();
});

afterEach(() => cleanup());

describe('MobileDeck assembly phase', () => {
  function renderAssemblyDeck() {
    const learnBlock = {
      item,
      plugin: { meta: {} },
      tags: [],
      cards: [{ kind: 'memorize', key: 'two-sum:scene' }],
      quizCount: 0,
      phase: 'learn',
    };
    deckRef.current = {
      topic,
      blocks: [learnBlock],
      assembly: [
        {
          ...learnBlock,
          cards: [{ kind: 'reassemble', key: 'two-sum:asm', pieces: [] }],
          phase: 'assembly',
        },
      ],
      totalQuiz: 0,
    } as unknown as MobileDeckModel;
    return render(
      <MobileDeck topic={topic} startItemId="two-sum" onExit={vi.fn()} onGoTopic={vi.fn()} />,
    );
  }

  it('deals the rebuild after the learning cards', () => {
    renderAssemblyDeck();
    expect(screen.getByText('memorize')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('reassemble')).toBeTruthy();
    expect(screen.getByText(/Final assembly · Rebuild 1 of 1/)).toBeTruthy();
  });

  it('leaves modified arrows to the browser', () => {
    renderAssemblyDeck();
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    fireEvent.keyDown(window, { key: 'ArrowRight', metaKey: true });
    fireEvent.keyDown(window, { key: 'ArrowRight', ctrlKey: true });
    expect(screen.getByText('memorize')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('reassemble')).toBeTruthy();
  });

  it('leaves the arrows to a dialog open above the card', () => {
    renderAssemblyDeck();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('memorize')).toBeTruthy();
    dialog.remove();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('reassemble')).toBeTruthy();
  });

  it('resumes into the saved assembly stage, not the learn stage of the same item', () => {
    // Items appear twice in the stage walk; the session's stage index wins.
    sessionRef.current = {
      topicId: topic.id,
      itemId: 'two-sum',
      pIdx: 1,
      cIdx: 0,
      phase: 'assembly',
      updatedAt: Date.now(),
    };
    renderAssemblyDeck();
    expect(screen.getByText('reassemble')).toBeTruthy();
  });

  it('resumes into the assembly stage after the deck re-sorted under the saved index', () => {
    // Saved at stage 3 (the second rebuild); the reload puts a different
    // problem's rebuild there, so the index no longer holds two-sum.
    const other = { ...item, id: 'valid-anagram', title: 'Valid Anagram' };
    const learn = (entry: Item) => ({
      item: entry,
      plugin: { meta: {} },
      tags: [],
      cards: [{ kind: 'memorize', key: `${entry.id}:scene` }],
      quizCount: 0,
      phase: 'learn',
    });
    const rebuild = (entry: Item) => ({
      ...learn(entry),
      cards: [{ kind: 'reassemble', key: `${entry.id}:asm`, pieces: [] }],
      phase: 'assembly',
    });
    deckRef.current = {
      topic,
      blocks: [learn(item), learn(other)],
      assembly: [rebuild(item), rebuild(other)],
      totalQuiz: 0,
    } as unknown as MobileDeckModel;
    sessionRef.current = {
      topicId: topic.id,
      itemId: 'two-sum',
      pIdx: 3,
      cIdx: 0,
      phase: 'assembly',
      updatedAt: Date.now(),
    };
    render(<MobileDeck topic={topic} startItemId="two-sum" onExit={vi.fn()} onGoTopic={vi.fn()} />);
    expect(screen.getByText('reassemble')).toBeTruthy();
    expect(screen.getByText(/Final assembly · Rebuild 1 of 2/)).toBeTruthy();
  });
});

describe('MobileDeck resume without a tapped problem', () => {
  it('resumes on the saved problem after the deck re-sorted, not the saved position', () => {
    // Reviews re-sort the deck on every load: the problem just studied moves.
    const other = { ...item, id: 'valid-anagram', title: 'Valid Anagram' };
    deckRef.current = {
      topic,
      blocks: [
        {
          item: other,
          plugin: { meta: {} },
          tags: [],
          cards: [{ kind: 'memorize', key: 'valid-anagram:scene' }],
          quizCount: 0,
          phase: 'learn',
        },
        {
          item,
          plugin: { meta: {} },
          tags: [],
          cards: [quizCard(1, 1)],
          quizCount: 1,
          phase: 'learn',
        },
      ],
      assembly: [],
      totalQuiz: 1,
    } as unknown as MobileDeckModel;
    sessionRef.current = {
      topicId: topic.id,
      itemId: 'two-sum',
      pIdx: 0,
      cIdx: 0,
      updatedAt: Date.now(),
    };
    render(<MobileDeck topic={topic} onExit={vi.fn()} onGoTopic={vi.fn()} headerRight={null} />);
    expect(screen.getByText('image-quiz:1')).toBeTruthy();
    expect(screen.queryByText('memorize')).toBeNull();
  });
});

describe('MobileDeck FSRS grading', () => {
  it("keeps a Free learner's reviews and resume point in this browser, not the account", () => {
    personalization.canMark = false;
    renderDeck();
    expect(saveMobileSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ topicId: 'arrays-basics', itemId: 'two-sum', pIdx: 0 }),
    );
    fireEvent.click(screen.getByText('answer-wrong'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith('two-sum', false);
    expect(recordMobileConceptQuizAnswer).not.toHaveBeenCalled();
  });

  it('records the quiz answer to the account for Pro', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    expect(recordMobileConceptQuizAnswer).toHaveBeenCalledWith(item, false);
  });

  it('saves no review or resume point while the viewer cannot save', () => {
    personalization.canMark = false;
    personalization.canSave = false;
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    expect(scheduleReview).not.toHaveBeenCalled();
    expect(recordMobileConceptQuizAnswer).not.toHaveBeenCalled();
    expect(saveMobileSession).not.toHaveBeenCalled();
  });
  it('exposes the current drill as the page heading', () => {
    renderDeck();

    expect(screen.getByRole('heading', { level: 1, name: 'Two Sum' })).toBeTruthy();
  });

  it('withholds an active drill immediately when practice is revoked', () => {
    const rendered = renderDeck();
    expect(screen.getByText('image-quiz:1')).toBeTruthy();

    practiceGate.access = { state: 'locked', reason: 'plan' };
    practiceGate.blocked.add(item.id);
    rendered.rerender(
      <MobileDeck topic={topic} onExit={vi.fn()} onGoTopic={vi.fn()} headerRight={null} />,
    );

    expect(screen.getByTestId('mobile-practice-locked')).toBeTruthy();
    expect(screen.getByText('practice-locked')).toBeTruthy();
    expect(screen.queryByText('image-quiz:1')).toBeNull();
    expect(screen.queryByText('answer-correct')).toBeNull();
    // The readable problem shell and its position stay intact; only the drill
    // is replaced, so revocation does not reshuffle or complete the deck.
    expect(screen.getByRole('heading', { level: 1, name: 'Two Sum' })).toBeTruthy();
    expect(screen.queryByText('complete')).toBeNull();
  });

  it('grades Again once per quiz run on a wrong answer', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith('two-sum', false);

    fireEvent.click(screen.getByText('answer-wrong'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
  });

  it('grades a fresh Again after the quiz run restarts', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    fireEvent.click(screen.getByText('restart-quiz'));
    fireEvent.click(screen.getByText('answer-wrong'));
    expect(scheduleReview).toHaveBeenCalledTimes(2);
    expect(scheduleReview).toHaveBeenNthCalledWith(2, 'two-sum', false);
  });

  it('grades Good only when the last quiz card is answered correctly', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('advance'));
    expect(screen.getByText('image-quiz:2')).toBeTruthy();
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith('two-sum', true);
  });

  it('does not grade Good when an earlier quiz card was skipped unanswered', () => {
    renderDeck();
    fireEvent.click(screen.getByText('advance'));
    expect(screen.getByText('image-quiz:2')).toBeTruthy();
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview).not.toHaveBeenCalled();
  });

  it('does not also grade Good after Again within the same run', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    fireEvent.click(screen.getByText('advance'));
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith('two-sum', false);
  });

  it('grades Good at most once per run when the last card is re-answered', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-correct'));
    fireEvent.click(screen.getByText('advance'));
    fireEvent.click(screen.getByText('answer-correct'));
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith('two-sum', true);
  });

  it('grades Again then Good when a failed run is retried to completion', () => {
    renderDeck();
    fireEvent.click(screen.getByText('answer-wrong'));
    fireEvent.click(screen.getByText('restart-quiz'));
    fireEvent.click(screen.getByText('answer-correct'));
    fireEvent.click(screen.getByText('advance'));
    fireEvent.click(screen.getByText('answer-correct'));
    expect(scheduleReview.mock.calls).toEqual([
      ['two-sum', false],
      ['two-sum', true],
    ]);
  });
});

describe('MobileDeck rebuild', () => {
  it('stays on the same problem when the deck is rebuilt in a new order', () => {
    const other = { ...item, id: 'valid-anagram', title: 'Valid Anagram' } as Item;
    const learn = (entry: Item) => ({
      item: entry,
      plugin: { meta: {} },
      tags: [],
      cards: [{ kind: 'memorize', key: `${entry.id}:scene` }],
      quizCount: 0,
      phase: 'learn',
    });
    const deck = (entries: Item[]) =>
      ({
        topic,
        blocks: entries.map(learn),
        assembly: [],
        totalQuiz: 0,
      }) as unknown as MobileDeckModel;
    deckRef.current = deck([item, other]);
    const view = render(<MobileDeck topic={topic} onExit={vi.fn()} onGoTopic={vi.fn()} />);
    expect(saveMobileSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ itemId: 'two-sum', pIdx: 0 }),
    );

    // A recovered plan read rebuilds the deck in review order.
    deckRef.current = deck([other, item]);
    view.rerender(<MobileDeck topic={topic} onExit={vi.fn()} onGoTopic={vi.fn()} />);
    expect(saveMobileSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ itemId: 'two-sum', pIdx: 1 }),
    );
  });
});
