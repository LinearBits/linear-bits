import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, CheckIcon, LandmarkIcon, XIcon } from 'lucide-react';
import { BLINDSPOT_QUESTION_IDS, track, type BlindspotQuestionId } from '@/lib/analytics/track';
import { freeRoomEntryHref } from '@/lib/navigation/walkRoomHref';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import {
  problemRoom,
  problemRoomLine,
  requireMemoryTopic,
  topicGuideLine,
} from '@/lib/memory/memoryLanguage';
import {
  EXTENDED_BLINDSPOT_QUESTIONS,
  type ExtendedBlindspotQuestion,
} from './blindspotQuestionBank';
import './blindspotQuiz.css';

const CORE_ANALYTICS_IDS: ReadonlySet<string> = new Set(BLINDSPOT_QUESTION_IDS);
type QuizDeckMode = 'core-5' | 'interview-15' | 'full-25';

type QuizQuestionDef = {
  id: BlindspotQuestionId;
  category: string;
  /** Registry topic: names the hall, and the guide when no problem room is cited. */
  topicId: string;
  /** Problem whose painting the cue describes, when the question is about one. */
  problemRoomId?: string;
  question: string;
  options: { label: string; text: string; correct: boolean }[];
  explanation: string;
};

export type QuizQuestion = QuizQuestionDef & { roomName: string; spatialCue: string };

/** The cue a learner carries back: the problem's room as drawn, else the topic's district. */
function questionCue(def: QuizQuestionDef): Pick<QuizQuestion, 'roomName' | 'spatialCue'> {
  const topic = requireMemoryTopic(def.topicId);
  const room = def.problemRoomId ? problemRoom(def.problemRoomId) : null;
  return {
    roomName: topic.hall ?? topic.label,
    spatialCue: room
      ? `${room.title} room — ${problemRoomLine(room)}. ${room.cue}`
      : `${topicGuideLine(topic)}. ${topic.cue}`,
  };
}

const BLINDSPOT_QUESTION_DEFS: readonly QuizQuestionDef[] = [
  {
    id: 'two-pointers',
    category: 'Two Pointers',
    topicId: 'two-pointers',
    problemRoomId: 'two-sum-sorted',
    question:
      'In Two Sum II (sorted array), if nums[left] + nums[right] > target, what is the provably correct move?',
    options: [
      { label: 'A', text: 'right-- (decrement right pointer to decrease sum)', correct: true },
      {
        label: 'B',
        text: 'left++ (increment left pointer to test next candidate)',
        correct: false,
      },
      { label: 'C', text: 'left++ and right-- simultaneously', correct: false },
      { label: 'D', text: 'Binary search the midpoint between left and right', correct: false },
    ],
    explanation:
      'Since the array is sorted, any pair including nums[right] with indices >= left will also exceed target. Only decrementing right can safely reduce the sum without eliminating potential solutions.',
  },
  {
    id: 'sliding-window',
    category: 'Sliding Window',
    topicId: 'sliding-window',
    problemRoomId: 'minimum-window-substring-core',
    question:
      'In Minimum Window Substring, once the current window satisfies all character requirements, which pointer moves next?',
    options: [
      {
        label: 'A',
        text: 'Right pointer keeps expanding to find further matching chars',
        correct: false,
      },
      {
        label: 'B',
        text: 'Record the window length and move the left pointer right',
        correct: true,
      },
      { label: 'C', text: 'Both pointers reset back to index 0', correct: false },
      {
        label: 'D',
        text: 'Left pointer immediately jumps to right pointer position',
        correct: false,
      },
    ],
    explanation:
      'Once valid, expanding further only increases window length. To find the minimum window, contract left until the invariant breaks, then resume right expansion.',
  },
  {
    id: 'monotonic-stack',
    category: 'Monotonic Stack',
    topicId: 'monotonic-stack',
    question:
      'In Daily Temperatures, scan from left to right. When should you stop popping earlier days from the stack for today’s temperature T[i]?',
    options: [
      {
        label: 'A',
        text: 'When the stack is empty or the temperature at the top is greater than or equal to T[i]',
        correct: true,
      },
      { label: 'B', text: 'When the temperature at the top is lower than T[i]', correct: false },
      { label: 'C', text: 'After popping exactly one element', correct: false },
      { label: 'D', text: 'When stack size drops below 2', correct: false },
    ],
    explanation:
      'Pop only days colder than today. For [70, 70, 71], both 70s stay on the stack until 71 arrives. The first day waits two days and the second waits one.',
  },
  {
    id: 'prefix-sum',
    category: 'Prefix Sum',
    topicId: 'prefix-sum',
    problemRoomId: 'prep-prefix-sum-subarray-sum-equals-k',
    question:
      'In Subarray Sum Equals K, with running prefix sum curr, which key must be queried in the frequency map to count valid subarrays?',
    options: [
      { label: 'A', text: 'curr + k', correct: false },
      { label: 'B', text: 'curr - k', correct: true },
      { label: 'C', text: 'k - curr', correct: false },
      { label: 'D', text: 'curr * k', correct: false },
    ],
    explanation:
      'If prefix[j] - prefix[i] = k, then prefix[i] = prefix[j] - k. Looking up (curr - k) tells us how many previous prefixes allow a subarray ending at current index to sum to k.',
  },
  {
    id: 'cycle-detection',
    category: 'Cycle Detection',
    topicId: 'fast-slow-pointers',
    problemRoomId: 'linked-list-cycle',
    question:
      'Why does fast moving 2 steps and slow moving 1 step guarantee they meet inside a linked list cycle?',
    options: [
      { label: 'A', text: 'Because 2 is the smallest prime number', correct: false },
      {
        label: 'B',
        text: 'The relative distance between them closes by exactly 1 step every iteration',
        correct: true,
      },
      { label: 'C', text: 'Fast pointer prevents stack overflow recursion', correct: false },
      { label: 'D', text: 'Slow pointer automatically records cycle entry points', correct: false },
    ],
    explanation:
      'With relative speed (2 - 1 = 1), the distance between fast and slow decreases by exactly 1 on every step inside the cycle of length C, so fast cannot jump over slow.',
  },
];

export const BLINDSPOT_QUESTIONS: readonly QuizQuestion[] = BLINDSPOT_QUESTION_DEFS.map((def) => ({
  ...def,
  ...questionCue(def),
}));

export function BlindspotQuiz({ embedded = false }: { readonly embedded?: boolean } = {}) {
  const [deckMode, setDeckMode] = useState<QuizDeckMode>('core-5');
  const [questions, setQuestions] =
    useState<readonly (QuizQuestion | ExtendedBlindspotQuestion)[]>(BLINDSPOT_QUESTIONS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  const deckForMode = (
    mode: QuizDeckMode,
  ): readonly (QuizQuestion | ExtendedBlindspotQuestion)[] => {
    if (mode === 'interview-15') {
      return [...BLINDSPOT_QUESTIONS, ...EXTENDED_BLINDSPOT_QUESTIONS.slice(0, 10)];
    }
    if (mode === 'full-25') {
      return [...BLINDSPOT_QUESTIONS, ...EXTENDED_BLINDSPOT_QUESTIONS];
    }
    return BLINDSPOT_QUESTIONS;
  };

  const question = questions[currentIndex] ?? BLINDSPOT_QUESTIONS[0]!;

  // Answering disables the option that held focus, and Next unmounts itself:
  // without moving focus on, a keyboard user is dropped on <body> each step.
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const reportTitleRef = useRef<HTMLHeadingElement>(null);
  const stepped = useRef(false);
  useEffect(() => {
    if (hasAnswered) nextRef.current?.focus();
  }, [hasAnswered]);
  useEffect(() => {
    if (!stepped.current) return;
    stepped.current = false;
    (quizFinished ? reportTitleRef : firstOptionRef).current?.focus();
  }, [currentIndex, quizFinished]);

  const handleSelectOption = (idx: number) => {
    if (hasAnswered) return;
    setSelectedOption(idx);
    setHasAnswered(true);

    const isCorrect = Boolean(question.options[idx]?.correct);
    const newAnswers = [...answers, isCorrect];
    setAnswers(newAnswers);

    if (CORE_ANALYTICS_IDS.has(question.id)) {
      track('blindspot_quiz_answer', {
        question: question.id as BlindspotQuestionId,
        outcome: isCorrect ? 'correct' : 'wrong',
      });
    }
  };

  const handleNext = useCallback(() => {
    stepped.current = true;
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setHasAnswered(false);
    } else {
      setQuizFinished(true);
      track('blindspot_quiz_complete', { score: String(answers.filter(Boolean).length) });
    }
  }, [currentIndex, answers, questions.length]);

  const handleRestart = (nextQuestions: readonly (QuizQuestion | ExtendedBlindspotQuestion)[]) => {
    setQuestions(nextQuestions);
    stepped.current = true;
    setCurrentIndex(0);
    setSelectedOption(null);
    setHasAnswered(false);
    setAnswers([]);
    setQuizFinished(false);
  };

  const correctCount = answers.filter(Boolean).length;
  const missed = questions.filter((_, index) => !answers[index]);
  const scorePercent = Math.round((correctCount / questions.length) * 100);

  return (
    <div className="blindspot-page">
      {!embedded ? (
        <header className="blindspot-header">
          <div className="blindspot-header__wrap">
            <span className="blindspot-badge">Coding interview practice</span>
            <h1 className="blindspot-title">Algorithm Recall Quiz</h1>
            <p className="blindspot-subtitle">
              Choose the next step in five coding problems. Each answer comes with an explanation.
            </p>
          </div>
        </header>
      ) : null}

      <div className="blindspot-container">
        {!quizFinished ? (
          <div
            className="blindspot-card"
            onKeyDown={(e) => {
              if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
              if (!hasAnswered) {
                const key = e.key.toUpperCase();
                const letterIdx = ['A', 'B', 'C', 'D'].indexOf(key);
                const numIdx = ['1', '2', '3', '4'].indexOf(key);
                const idx = letterIdx >= 0 ? letterIdx : numIdx;
                if (idx >= 0 && idx < question.options.length) {
                  e.preventDefault();
                  handleSelectOption(idx);
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                handleNext();
              }
            }}
          >
            <div
              className="blindspot-progress-bar"
              role="progressbar"
              aria-label="Quiz progress"
              aria-valuenow={Math.round(((currentIndex + 1) / questions.length) * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="blindspot-progress-fill"
                style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
              />
            </div>

            <div className="blindspot-card__meta">
              <span className="blindspot-card__step">
                Question {currentIndex + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-2">
                <label className="text-xs text-ink3">
                  <span className="sr-only">Quiz deck size</span>
                  <select
                    aria-label="Quiz deck size"
                    value={deckMode}
                    onChange={(event) => {
                      const nextMode = event.target.value as QuizDeckMode;
                      setDeckMode(nextMode);
                      handleRestart(deckForMode(nextMode));
                    }}
                    className="rounded border border-edge bg-panel px-2 py-0.5 text-xs font-medium text-ink"
                  >
                    <option value="core-5">Core 5</option>
                    <option value="interview-15">Interview 15</option>
                    <option value="full-25">Full 25</option>
                  </select>
                </label>
                <span className="blindspot-card__category">{question.category}</span>
              </div>
            </div>

            <p className="text-xs text-ink2">Choose with A–D or 1–4. Press Enter to continue.</p>
            <h2 id="blindspot-question" className="blindspot-card__q">
              {question.question}
            </h2>

            <div className="blindspot-options" role="group" aria-labelledby="blindspot-question">
              {question.options.map((opt, idx) => {
                let statusClass = '';
                if (hasAnswered) {
                  if (opt.correct) statusClass = 'is-correct';
                  else if (selectedOption === idx) statusClass = 'is-wrong';
                }

                return (
                  <button
                    tabIndex={hasAnswered ? -1 : 0}
                    aria-keyshortcuts={`${opt.label} ${idx + 1}`}
                    key={opt.label}
                    ref={idx === 0 ? firstOptionRef : undefined}
                    type="button"
                    className={`blindspot-option ${selectedOption === idx ? 'is-selected' : ''} ${statusClass}`}
                    onClick={() => handleSelectOption(idx)}
                    disabled={hasAnswered}
                  >
                    <span className="blindspot-option__label">{opt.label}</span>
                    <span className="blindspot-option__text">{opt.text}</span>
                    {statusClass === 'is-correct' ? (
                      <>
                        <CheckIcon className="size-5 shrink-0" aria-hidden />
                        <span className="sr-only">Correct answer</span>
                      </>
                    ) : statusClass === 'is-wrong' ? (
                      <>
                        <XIcon className="size-5 shrink-0" aria-hidden />
                        <span className="sr-only">Incorrect answer</span>
                      </>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {hasAnswered && (
              <div className="blindspot-feedback" aria-live="polite">
                <div className="blindspot-feedback__room">
                  <LandmarkIcon className="blindspot-room-icon" aria-hidden />
                  <strong>{question.roomName} Memory Cue:</strong> {question.spatialCue}
                </div>
                <div className="blindspot-feedback__explanation">
                  <strong>Why:</strong> {question.explanation}
                </div>
                <button
                  tabIndex={0}
                  ref={nextRef}
                  type="button"
                  className="blindspot-next-btn"
                  onClick={handleNext}
                >
                  <span>
                    {currentIndex + 1 < questions.length ? 'Next Question' : 'View results'}
                  </span>
                  <ArrowRightIcon className="size-4 shrink-0" aria-hidden />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="blindspot-report">
            <div className="blindspot-report__hero">
              <div className="blindspot-score-gauge">
                <span className="blindspot-score-num">{scorePercent}%</span>
                <span className="blindspot-score-lbl">Quiz score</span>
              </div>
              <h2 ref={reportTitleRef} tabIndex={-1} className="blindspot-report__title">
                You got {correctCount} of {questions.length} right
              </h2>
              <p className="blindspot-report__summary">
                {correctCount === questions.length
                  ? 'Try explaining each step without looking at the choices.'
                  : 'Start with the topics marked for review. Trace each example by hand, then try the quiz again.'}
              </p>
            </div>

            <div className="blindspot-breakdown">
              <h3 className="blindspot-breakdown__heading">Results by topic</h3>
              <div className="blindspot-breakdown__grid">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`blindspot-item ${answers[idx] ? 'is-pass' : 'is-fail'}`}
                  >
                    <div className="blindspot-item__header">
                      <span className="blindspot-item__status">
                        {answers[idx] ? '✓ Correct' : '✗ Review'}
                      </span>
                      <span className="blindspot-item__cat">{q.category}</span>
                    </div>
                    <div className="blindspot-item__room">{q.roomName}</div>
                    <details className="mt-2 text-start text-sm">
                      <summary className="cursor-pointer text-accent">Review answer</summary>
                      <p className="mt-2 text-ink">{q.question}</p>
                      <p className="my-2 font-medium text-ink">
                        {q.options.find((option) => option.correct)?.text}
                      </p>
                      <p className="text-ink2">{q.explanation}</p>
                    </details>
                  </div>
                ))}
              </div>
            </div>

            <div className="blindspot-cta-card">
              <h3>Practice without the answer choices</h3>
              <p>
                Use the clues in the Two Sum room, then close it and explain how you would find the
                pair.
              </p>
              <div className="blindspot-cta-actions">
                <CtaLink
                  href={freeRoomEntryHref({ ref: 'blindspot_test' })}
                  className="blindspot-cta-primary"
                  ariaLabel="Try the Two Sum room"
                >
                  <span>Try the Two Sum room</span>
                  <ArrowRightIcon className="size-4 shrink-0" aria-hidden />
                </CtaLink>
                {missed.length > 0 && missed.length < questions.length ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="blindspot-cta-restart"
                    onClick={() => handleRestart(missed)}
                  >
                    Retry missed ({missed.length})
                  </button>
                ) : null}
                <button
                  tabIndex={0}
                  type="button"
                  className="blindspot-cta-restart"
                  onClick={() => handleRestart(deckForMode(deckMode))}
                >
                  {questions.length === deckForMode(deckMode).length
                    ? 'Retake quiz'
                    : 'Retake full quiz'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
