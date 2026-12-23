import { memo, useEffect, useMemo, useState } from 'react';
import {
  BookOpenTextIcon,
  ChevronRightIcon,
  FlipHorizontal2Icon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual, studyProblemTitlesSlice } from './studyBoardViews';
import { isOwnStudyReaction, type StudyMemoryCard, type StudyReactor } from './studyBoardDocument';
import { plural } from '@/lib/utils/plural';
import { filterStudyCards, rateStudyCard, type StudyQuizProgress } from './studyBoardSelectors';
import { StudyBoardEmpty } from './StudyBoardEmpty';
import { StudyConfirmRemove } from './StudyConfirmRemove';
import { SharedTextarea } from './SharedTextarea';
import { isImeComposing } from '@/lib/utils/keyboard';

interface MemoryCardProps {
  card: StudyMemoryCard;
  board: StudyBoardApi;
  self: StudyReactor;
  problemTitle?: string | undefined;
  highlight?: boolean | undefined;
}

/** A card re-renders when it (or this seat's say) changed, not on every edit to the board. */
const MemoryCard = memo(
  function MemoryCard({ card, board, self, problemTitle, highlight }: MemoryCardProps) {
    const [flipped, setFlipped] = useState(false);
    // Only the author's own blank card opens in edit mode: a teammate adding a
    // card used to sprout an open editor on every peer's deck. Matched by id, so
    // two teammates both named "Guest" are still two people.
    const [editing, setEditing] = useState(
      board.canEdit && !card.front && !card.back && isOwnStudyReaction(card, self),
    );
    const [tagsDraft, setTagsDraft] = useState(card.tags.join(', '));
    const [editingTags, setEditingTags] = useState(false);
    const tags = card.tags.join(', ');
    useEffect(() => {
      if (!editingTags) setTagsDraft(tags);
    }, [editingTags, tags]);

    return (
      <article className="study-memory-card" data-highlight={highlight || undefined}>
        <div className="study-memory-card__meta">
          <span>
            {flipped ? '02 / Recall' : '01 / Cue'}
            {problemTitle ? ` · ${problemTitle}` : ''}
          </span>
          {board.canEdit ? (
            <StudyConfirmRemove
              label="Remove memory card"
              onConfirm={() => board.removeCard(card.id)}
            >
              <Trash2Icon size={14} />
            </StudyConfirmRemove>
          ) : null}
        </div>
        <button
          tabIndex={0}
          type="button"
          className="study-memory-card__face"
          onClick={() => setFlipped((value) => !value)}
          // Named by its content (the cue or the answer) plus "Flip": a fixed
          // label hid the card's text from screen readers.
          title={`Flip to the ${flipped ? 'cue' : 'answer'}`}
        >
          <span>
            {(flipped ? card.back : card.front) ||
              (flipped ? 'Add the answer below' : 'Add a cue below')}
          </span>
          <span className="study-memory-card__flip">
            <FlipHorizontal2Icon size={14} /> Flip
          </span>
        </button>
        {card.tags.length ? (
          <div className="study-memory-card__tags" aria-label="Card topics">
            {card.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        ) : null}
        {board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            className="study-memory-card__edit-toggle"
            onClick={() => setEditing((value) => !value)}
            aria-expanded={editing}
          >
            {editing ? 'Done editing' : 'Edit card'} <ChevronRightIcon size={14} />
          </button>
        ) : null}
        {editing && board.canEdit ? (
          <div className="study-memory-card__fields">
            <label>
              Front / question
              <SharedTextarea
                value={card.front}
                onCommit={(next) => board.updateCard(card.id, 'front', next)}
                maxLength={2000}
                placeholder="What should your group remember?"
              />
            </label>
            <label>
              Back / answer
              <SharedTextarea
                value={card.back}
                onCommit={(next) => board.updateCard(card.id, 'back', next)}
                maxLength={2000}
                placeholder="Explain the answer in your own words…"
              />
            </label>
            <label>
              Tags / comma separated
              <input
                value={tagsDraft}
                onChange={(event) => setTagsDraft(event.target.value)}
                onFocus={() => setEditingTags(true)}
                onBlur={() => {
                  board.updateCardTags(card.id, tagsDraft);
                  setEditingTags(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !isImeComposing(event)) event.currentTarget.blur();
                }}
                maxLength={180}
                placeholder="graphs, arrays, patterns"
                aria-label="Memory card tags"
              />
            </label>
          </div>
        ) : null}
      </article>
    );
  },
  studyBoardViewEqual<MemoryCardProps>(['canEdit']),
);

function DeckQuiz({ cards, onClose }: { cards: StudyMemoryCard[]; onClose: () => void }) {
  const [progress, setProgress] = useState<StudyQuizProgress>({
    index: 0,
    correct: 0,
    revealed: false,
  });
  const card = cards[progress.index];

  return (
    <div className="study-quiz" aria-label="Private memory card practice">
      <div className="study-quiz__top">
        <span>
          Private practice · {Math.min(progress.index + 1, cards.length)} of {cards.length}
        </span>
        <button tabIndex={0} type="button" onClick={onClose} aria-label="Close memory practice">
          <XIcon size={16} />
        </button>
      </div>
      {card ? (
        <>
          <span className="study-quiz__eyebrow">Recall the answer</span>
          <h4>{card.front || 'Untitled cue'}</h4>
          {progress.revealed ? (
            <div className="study-quiz__answer">
              <span>Answer</span>
              <p>{card.back || 'No answer written yet.'}</p>
            </div>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="study-quiz__reveal"
              onClick={() => setProgress({ ...progress, revealed: true })}
            >
              Reveal answer <FlipHorizontal2Icon size={15} />
            </button>
          )}
          {progress.revealed ? (
            <div className="study-quiz__rating">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setProgress(rateStudyCard(progress, false, cards.length))}
              >
                Missed it
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setProgress(rateStudyCard(progress, true, cards.length))}
              >
                I knew it
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="study-quiz__result">
          <SparklesIcon size={24} />
          <h4>Round complete</h4>
          <p>
            You recalled {progress.correct} of {cards.length} {plural(cards.length, 'card')}.
          </p>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setProgress({ index: 0, correct: 0, revealed: false })}
          >
            Practice again
          </button>
        </div>
      )}
    </div>
  );
}

interface StudyMemoryDeckProps {
  board: StudyBoardApi;
  /** Who is reading: their own new blank card opens for editing. */
  self: StudyReactor;
  highlightCardId?: string | undefined;
}

/** Re-renders for the deck, the shelf's titles and this seat's say — not for the rest of the board. */
export const StudyMemoryDeck = memo(
  StudyMemoryDeckView,
  studyBoardViewEqual<StudyMemoryDeckProps>(['cards', studyProblemTitlesSlice, 'canEdit']),
);

function StudyMemoryDeckView({ board, self, highlightCardId }: StudyMemoryDeckProps) {
  const [query, setQuery] = useState('');
  const [practiceCards, setPracticeCards] = useState<StudyMemoryCard[] | null>(null);
  // Bumped on every "Practice N" so the quiz remounts with fresh progress —
  // narrowing the search mid-round used to report "recalled 3 of 2 cards".
  const [practiceRun, setPracticeRun] = useState(0);
  const [fromProblem, setFromProblem] = useState('');
  const selectedProblemId =
    (fromProblem && board.problems.some((item) => item.id === fromProblem)
      ? fromProblem
      : board.problems[0]?.id) ?? '';
  const cards = useMemo(() => filterStudyCards(board.cards, query), [board.cards, query]);
  // One lookup per card, not a scan of the shelf for each of up to 300 cards.
  const titles = useMemo(
    () => new Map(board.problems.map((problem) => [problem.id, problem.title] as const)),
    [board.problems],
  );
  const makeFromProblem = () => {
    const problem = board.problems.find((item) => item.id === selectedProblemId);
    if (!problem) return;
    board.addCard({
      problemId: problem.id,
      front: `How would you explain ${problem.title}?`,
      tags: problem.title,
    });
  };

  return (
    <section className="study-workspace__section" aria-label="Shared memory cards">
      <div className="study-workspace__section-head">
        <div>
          <span>02 / Memory deck</span>
          <h3>Teach it back</h3>
        </div>
        {board.canEdit ? (
          <button tabIndex={0} type="button" onClick={() => board.addCard()}>
            <PlusIcon size={15} /> New card
          </button>
        ) : null}
      </div>
      <p className="study-workspace__hint">
        Write a cue on the front and the idea in your own words on the back. Flip to rehearse.
      </p>
      {board.problems.length && board.canEdit ? (
        <div className="study-memory-from">
          <label>
            <span>From a shelf problem</span>
            <select
              value={selectedProblemId}
              onChange={(event) => setFromProblem(event.target.value)}
              aria-label="Create a memory card from a shared problem"
            >
              {board.problems.map((problem) => (
                <option key={problem.id} value={problem.id}>
                  {problem.title}
                </option>
              ))}
            </select>
          </label>
          <button
            tabIndex={!selectedProblemId ? -1 : 0}
            type="button"
            disabled={!selectedProblemId}
            onClick={makeFromProblem}
          >
            <PlusIcon size={15} /> Make card
          </button>
        </div>
      ) : null}
      {board.cards.length ? (
        <div className="study-memory-tools">
          <label>
            <SearchIcon size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search cards or tags"
              aria-label="Search memory cards"
            />
          </label>
          <button
            tabIndex={!cards.length ? -1 : 0}
            type="button"
            onClick={() => {
              setPracticeRun((run) => run + 1);
              setPracticeCards(cards.map((card) => ({ ...card, tags: [...card.tags] })));
            }}
            disabled={!cards.length}
          >
            <BookOpenTextIcon size={15} /> Practice {cards.length}
          </button>
        </div>
      ) : null}
      {practiceCards?.length ? (
        <DeckQuiz key={practiceRun} cards={practiceCards} onClose={() => setPracticeCards(null)} />
      ) : cards.length ? (
        <div className="study-memory-list">
          {cards.map((card) => (
            <MemoryCard
              key={card.id}
              card={card}
              board={board}
              self={self}
              problemTitle={card.problemId ? titles.get(card.problemId) : undefined}
              highlight={card.id === highlightCardId}
            />
          ))}
        </div>
      ) : board.cards.length ? (
        <p className="study-workspace__hint">No cards match your search.</p>
      ) : (
        <StudyBoardEmpty
          icon={SparklesIcon}
          title="A shared memory deck"
          body="Turn tricky ideas, patterns, and mistakes into cards your whole group can review."
        />
      )}
    </section>
  );
}
