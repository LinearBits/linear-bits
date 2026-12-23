/**
 * Question bank — the curated library plus your own questions, stars, and an
 * “Ask in session” action that logs the question to the shared session notes.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  BookOpenIcon,
  CheckIcon,
  CopyIcon,
  FilterIcon,
  MessageSquarePlusIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
} from 'lucide-react';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { countLabel } from '@/lib/utils/plural';
import type { QuestionCategory } from '@/platform/api/interviewApi';
import {
  QUESTION_LIBRARY,
  type Difficulty,
  type LibraryQuestion,
} from '../console/logic/questionLibrary';
import { NOTES_TOOL } from '../toolkit/notes/notesLogic';
import { newId } from '../toolkit/shared';
import { useToolEmbedded } from '../toolkit/toolEmbedding';
import { TOOLKIT_ICONS } from '../toolkit/toolkitCatalog';
import { useToolkitTool } from '../toolkit/toolkitStore';
import { Btn } from '../toolkit/ui';
import { markQuestionSent, useSendToBoard } from '../useSendToBoard';
import { PinToRailButton } from './PinToRailButton';
import { didToolCardsLand, questionNote, writeToolCardsDrag } from './boardPushEvents';
import { setToolDragImage } from './toolDragImage';
import {
  addCustomQuestion,
  removeCustomQuestion,
  toggleQuestionStar,
  useCustomQuestions,
  useQuestionStars,
} from './questionBankPrefs';

const CATEGORIES: { id: 'all' | QuestionCategory; label: string }[] = [
  { id: 'all', label: 'All Tracks' },
  { id: 'coding', label: 'coding' },
  { id: 'system-design', label: 'system design' },
  { id: 'behavioral', label: 'behavioral' },
];

const difficultyClass = (diff: Difficulty) =>
  diff === 'easy' ? 'is-easy' : diff === 'medium' ? 'is-medium' : diff === 'hard' ? 'is-hard' : '';

interface QuestionCardActions {
  star: (id: string) => void;
  ask: (question: LibraryQuestion) => void;
  push: (question: LibraryQuestion) => void;
  copy: (question: LibraryQuestion) => void;
  remove: (id: string) => void;
  filterTag: (tag: string) => void;
}

/**
 * One question. Memoized: typing in the composer or the search box, or a
 * notes edit elsewhere, re-renders only the cards whose own flags changed.
 */
const QuestionCard = memo(function QuestionCard({
  q,
  starred,
  asked,
  askedFlash,
  copied,
  copyFailed,
  pushed,
  canSend,
  live,
  actions,
}: {
  q: LibraryQuestion;
  starred: boolean;
  asked: boolean;
  askedFlash: boolean;
  copied: boolean;
  copyFailed: boolean;
  /** This card's latest "Add to board" result, while it shows. */
  pushed: { added: boolean; message: string } | null;
  canSend: boolean;
  live: boolean;
  actions: QuestionCardActions;
}) {
  const runtime = useAppRuntime();
  const isCustom = q.id.startsWith('custom-');
  // Your question has no other copy: the first click arms the delete for a few seconds.
  const [deleteArmed, setDeleteArmed] = useState(false);
  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);
  const shortText = q.text.length > 60 ? `${q.text.slice(0, 60)}…` : q.text;
  return (
    <div
      className="interview-question-bank__card"
      draggable={canSend}
      title={canSend ? 'Drag onto the board, or onto a card to connect it' : undefined}
      onDragStart={(event) => {
        if (!writeToolCardsDrag(event.dataTransfer, [questionNote(q.text)])) {
          event.preventDefault();
          return;
        }
        setToolDragImage(event.dataTransfer, q.text);
      }}
      onDragEnd={() => {
        if (didToolCardsLand(runtime)) markQuestionSent(q.text, runtime);
      }}
    >
      <div className="interview-question-bank__card-header">
        <div className="interview-question-bank__card-tags">
          <span className={`interview-question-bank__diff-pill ${difficultyClass(q.difficulty)}`}>
            {q.difficulty}
          </span>
          <span className="interview-question-bank__category-pill">{q.category}</span>
          {isCustom ? <span className="interview-question-bank__category-pill">yours</span> : null}
          {asked ? <span className="tk-tag">Asked</span> : null}
        </div>
        <div className="tk-row" style={{ gap: 4 }}>
          <button
            tabIndex={0}
            type="button"
            className={`interview-question-bank__copy-btn ${starred ? 'is-starred' : ''}`}
            onClick={() => actions.star(q.id)}
            aria-pressed={starred}
            aria-label={starred ? `Unstar question ${q.id}` : `Star question ${q.id}`}
            title={starred ? 'Starred' : 'Star this question'}
          >
            <StarIcon size={14} fill={starred ? 'currentColor' : 'none'} />
          </button>
          <button
            tabIndex={0}
            type="button"
            className={`interview-question-bank__copy-btn ${askedFlash ? 'is-copied' : ''}`}
            onClick={() => actions.ask(q)}
            aria-label={`Ask in session: ${q.id}`}
            title={
              live
                ? 'Log this as asked for everyone in the session'
                : 'Log this as asked in your session notes'
            }
          >
            {askedFlash ? <CheckIcon size={14} /> : <MessageSquarePlusIcon size={14} />}
            <span>{askedFlash ? 'Logged' : 'Ask in session'}</span>
          </button>
          {canSend ? (
            <button
              tabIndex={0}
              type="button"
              className={`interview-question-bank__copy-btn ${pushed?.added ? 'is-copied' : ''}`}
              onClick={() => actions.push(q)}
              aria-label={`Add question to board: ${q.id}`}
              title="Put this question on the board as a card"
            >
              {pushed?.added ? <CheckIcon size={14} /> : <TOOLKIT_ICONS.results size={14} />}
              <span role={pushed ? 'status' : undefined}>
                {pushed ? pushed.message : 'Add to board'}
              </span>
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={`interview-question-bank__copy-btn ${copied ? 'is-copied' : ''}`}
            onClick={() => actions.copy(q)}
            aria-label={`Copy question ${q.id}`}
            title="Copy question prompt"
          >
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            <span role={copyFailed ? 'status' : undefined}>
              {copied ? 'Copied' : copyFailed ? 'Could not copy' : 'Copy'}
            </span>
          </button>
          {isCustom ? (
            <button
              tabIndex={0}
              type="button"
              className="interview-question-bank__copy-btn"
              onClick={() => {
                if (!deleteArmed) {
                  setDeleteArmed(true);
                  return;
                }
                setDeleteArmed(false);
                actions.remove(q.id);
              }}
              onBlur={() => setDeleteArmed(false)}
              aria-label={
                deleteArmed ? `Confirm delete: ${shortText}` : `Delete your question: ${shortText}`
              }
              title={deleteArmed ? 'Click again to delete' : 'Delete your question'}
            >
              <Trash2Icon size={14} />
              {deleteArmed ? <span>Delete?</span> : null}
            </button>
          ) : null}
        </div>
      </div>

      <p className="interview-question-bank__card-text">{q.text}</p>

      {q.tags && q.tags.length > 0 && (
        <div className="interview-question-bank__chips">
          <TagIcon size={12} className="tag-icon" />
          {q.tags.map((tag) => (
            <button
              tabIndex={0}
              type="button"
              key={tag}
              className="interview-question-bank__chip"
              onClick={() => actions.filterTag(tag)}
              title={`Filter by tag: ${tag}`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

export function InterviewQuestionBank() {
  const { state: notes, dispatch: notesDispatch, room } = useToolkitTool(NOTES_TOOL);
  const embedded = useToolEmbedded();
  const { canSend, pushQuestion } = useSendToBoard();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  // One pending timer per flash: a repeat click on the same question restarts
  // it instead of being cleared early by the first click's timer.
  const { copiedKey: copiedId, copy: copyQuestion } = useKeyedCopyFeedback<string>(2000);
  const copyFailed = useKeyedCopyFeedback<string>(2000);
  const { copiedKey: askedFlashId, markCopied: flashAsked } = useKeyedCopyFeedback<string>(1600);
  // One copy of the stars and your questions for every mounted bank, saved as they change.
  const starList = useQuestionStars();
  const stars = useMemo(() => new Set(starList), [starList]);
  const custom = useCustomQuestions();
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [hideAsked, setHideAsked] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [draftCategory, setDraftCategory] = useState<QuestionCategory>('coding');
  const [draftDifficulty, setDraftDifficulty] = useState<Difficulty>('medium');
  const [draftTags, setDraftTags] = useState('');
  const [pushed, setPushed] = useState<{ id: string; added: boolean; message: string } | null>(
    null,
  );
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pushTimer.current !== null) clearTimeout(pushTimer.current);
    },
    [],
  );

  // Through the one "question to board" path: it checks who may add, stamps
  // the timeline and the cue, and says whether the card landed.
  const handlePush = (q: LibraryQuestion) => {
    const { added, message } = pushQuestion(q.text);
    setPushed({ id: q.id, added: added > 0, message });
    if (pushTimer.current !== null) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => setPushed(null), 2400);
  };

  const askedIds = useMemo(
    () => new Set(notes.asked.map((entry) => entry.questionId).filter((id): id is string => !!id)),
    [notes.asked],
  );
  const difficulties: ('all' | Difficulty)[] = ['all', 'easy', 'medium', 'hard'];
  const library = useMemo(() => [...custom, ...QUESTION_LIBRARY], [custom]);

  const filteredQuestions: LibraryQuestion[] = useMemo(() => {
    const qLower = searchQuery.toLowerCase().trim();
    return library.filter((q) => {
      const matchesCategory =
        selectedCategory === 'all' ||
        q.category === selectedCategory ||
        q.focus === selectedCategory;
      const matchesDifficulty = selectedDifficulty === 'all' || q.difficulty === selectedDifficulty;
      const matchesSearch =
        !qLower ||
        q.text.toLowerCase().includes(qLower) ||
        q.tags.some((tag) => tag.toLowerCase().includes(qLower)) ||
        q.id.toLowerCase().includes(qLower);
      const matchesStar = !onlyStarred || stars.has(q.id);
      const matchesAsked = !hideAsked || !askedIds.has(q.id);
      return matchesCategory && matchesDifficulty && matchesSearch && matchesStar && matchesAsked;
    });
  }, [
    library,
    selectedCategory,
    selectedDifficulty,
    searchQuery,
    onlyStarred,
    stars,
    hideAsked,
    askedIds,
  ]);

  const handleCopy = async (question: LibraryQuestion) => {
    if (await copyQuestion(question.id, question.text)) copyFailed.reset();
    else copyFailed.markCopied(question.id);
  };

  const ask = (question: LibraryQuestion) => {
    notesDispatch({ type: 'ask', id: newId(), questionId: question.id, text: question.text });
    flashAsked(question.id);
  };

  const addCustom = () => {
    const text = draftText.trim();
    if (!text) return;
    const question: LibraryQuestion = {
      id: `custom-${newId()}`,
      text,
      category: draftCategory,
      difficulty: draftDifficulty,
      focus:
        draftCategory === 'coding' ||
        draftCategory === 'system-design' ||
        draftCategory === 'behavioral'
          ? draftCategory
          : 'general',
      tags: draftTags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8),
    };
    addCustomQuestion(question);
    setDraftText('');
    setDraftTags('');
    setComposerOpen(false);
  };

  // The cards get one stable set of actions that always run this render's handlers.
  const latest = useRef({ ask, handlePush, handleCopy });
  latest.current = { ask, handlePush, handleCopy };
  const actions = useMemo<QuestionCardActions>(
    () => ({
      star: (id) => toggleQuestionStar(id),
      ask: (question) => latest.current.ask(question),
      push: (question) => latest.current.handlePush(question),
      copy: (question) => void latest.current.handleCopy(question),
      remove: (id) => removeCustomQuestion(id),
      filterTag: (tag) => setSearchQuery(tag),
    }),
    [],
  );

  return (
    <div className="interview-question-bank" role="region" aria-label="Question bank">
      <header className="interview-question-bank__header" data-embedded={embedded || undefined}>
        {embedded ? null : (
          <div className="interview-question-bank__title-group">
            <div className="interview-question-bank__badge">
              <BookOpenIcon size={14} /> Question bank
            </div>
            <h3>Curated technical & behavioral prompts</h3>
            <p>
              Standardized problem set with difficulty tags, topic keywords, stars, your own
              questions, and “Ask in session” logging{room.live ? ' shared with the room' : ''}
            </p>
          </div>
        )}
        <div className="tk-actions">
          <span className="interview-question-bank__stats">
            <span>{countLabel(filteredQuestions.length, 'question')} available</span>
          </span>
          <PinToRailButton tool="questions" />
          <Btn
            variant="primary"
            aria-expanded={composerOpen}
            onClick={() => setComposerOpen((value) => !value)}
          >
            <PlusIcon size={14} /> Add question
          </Btn>
        </div>
      </header>

      {composerOpen ? (
        <div className="tk-card" style={{ marginBottom: 12 }}>
          <h4>Your question</h4>
          <textarea
            className="tk-textarea"
            rows={2}
            placeholder="Write the prompt as you would ask it…"
            aria-label="Question text"
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
          />
          <div className="tk-row">
            <select
              className="tk-select"
              style={{ width: 'auto' }}
              aria-label="Category"
              value={draftCategory}
              onChange={(event) => setDraftCategory(event.target.value as QuestionCategory)}
            >
              <option value="coding">Coding</option>
              <option value="system-design">System design</option>
              <option value="behavioral">Behavioral</option>
            </select>
            <select
              className="tk-select"
              style={{ width: 'auto' }}
              aria-label="Difficulty"
              value={draftDifficulty}
              onChange={(event) => setDraftDifficulty(event.target.value as Difficulty)}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <input
              className="tk-input"
              style={{ flex: 1, minWidth: 160 }}
              placeholder="Tags, comma separated"
              aria-label="Tags"
              value={draftTags}
              onChange={(event) => setDraftTags(event.target.value)}
            />
            <Btn variant="primary" disabled={!draftText.trim()} onClick={addCustom}>
              Save question
            </Btn>
          </div>
        </div>
      ) : null}

      <div className="interview-question-bank__filters">
        <div className="interview-question-bank__search-wrap">
          <SearchIcon size={16} className="interview-question-bank__search-icon" />
          <input
            type="search"
            placeholder="Search problems, keywords (e.g. hash-map, cache, distributed)…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search questions"
          />
        </div>

        <div className="interview-question-bank__filter-group">
          <div
            className="interview-question-bank__pills"
            role="radiogroup"
            aria-label="Filter by category"
          >
            <FilterIcon size={14} className="filter-icon" />
            {CATEGORIES.map((cat) => (
              <button
                tabIndex={0}
                key={cat.id}
                type="button"
                role="radio"
                aria-checked={selectedCategory === cat.id}
                className={`interview-question-bank__pill ${selectedCategory === cat.id ? 'is-active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div
            className="interview-question-bank__pills"
            role="radiogroup"
            aria-label="Filter by difficulty"
          >
            {difficulties.map((diff) => (
              <button
                tabIndex={0}
                key={diff}
                type="button"
                role="radio"
                aria-checked={selectedDifficulty === diff}
                className={`interview-question-bank__pill ${selectedDifficulty === diff ? 'is-active' : ''}`}
                onClick={() => setSelectedDifficulty(diff)}
              >
                {diff.charAt(0).toUpperCase() + diff.slice(1)}
              </button>
            ))}
          </div>

          <div className="interview-question-bank__pills" role="group" aria-label="More filters">
            <button
              tabIndex={0}
              type="button"
              aria-pressed={onlyStarred}
              className={`interview-question-bank__pill ${onlyStarred ? 'is-active' : ''}`}
              onClick={() => setOnlyStarred((value) => !value)}
            >
              <StarIcon size={12} aria-hidden /> Starred
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-pressed={hideAsked}
              className={`interview-question-bank__pill ${hideAsked ? 'is-active' : ''}`}
              onClick={() => setHideAsked((value) => !value)}
            >
              Hide asked
            </button>
          </div>
        </div>
      </div>

      <div className="interview-question-bank__list">
        {filteredQuestions.length === 0 ? (
          <div className="interview-question-bank__empty">
            <p>No questions matched your search criteria.</p>
            <button
              tabIndex={0}
              type="button"
              className="interview-question-bank__reset-btn"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedDifficulty('all');
                setOnlyStarred(false);
                setHideAsked(false);
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredQuestions.map((q) => (
            <QuestionCard
              key={q.id}
              q={q}
              starred={stars.has(q.id)}
              asked={askedIds.has(q.id)}
              askedFlash={askedFlashId === q.id}
              copied={copiedId === q.id}
              copyFailed={copyFailed.copiedKey === q.id}
              pushed={pushed?.id === q.id ? pushed : null}
              canSend={canSend}
              live={room.live}
              actions={actions}
            />
          ))
        )}
      </div>
    </div>
  );
}
