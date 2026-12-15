import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Landmark, X } from 'lucide-react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { track, type BlindspotQuestionId } from '@/lib/analytics/track';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import {
  problemRoom,
  problemRoomLine,
  requireMemoryTopic,
  topicGuideLine,
} from '@/lib/memory/memoryLanguage';
import './blindspotQuiz.css';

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
    category: 'Two Pointers & Binary Invariants',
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
    category: 'Sliding Window & Frame Boundaries',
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
        text: 'Left pointer contracts to minimize length while preserving the invariant',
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
    category: 'Monotonic Stack & Order Invariants',
    topicId: 'monotonic-stack',
    question:
      'In Daily Temperatures, when maintaining a monotonic decreasing stack of indices, when do you stop popping for temperature T[i]?',
    options: [
      {
        label: 'A',
        text: 'When the stack is empty or stack top temperature is strictly greater than T[i]',
        correct: true,
      },
      { label: 'B', text: 'When the stack top temperature is equal to T[i]', correct: false },
      { label: 'C', text: 'After popping exactly one element', correct: false },
      { label: 'D', text: 'When stack size drops below 2', correct: false },
    ],
    explanation:
      'To maintain strict decreasing order, any stack element <= current temperature is popped because the current temperature represents its nearest warmer day.',
  },
  {
    id: 'prefix-sum',
    category: 'Prefix Sum & Cumulative Maps',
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
    category: 'Cycle Detection & Fast/Slow Walkers',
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

export function BlindspotQuiz() {
  useSeoRoute('blindspot-test');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  const question = BLINDSPOT_QUESTIONS[currentIndex] ?? BLINDSPOT_QUESTIONS[0]!;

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

    track('blindspot_quiz_answer', {
      question: question.id,
      outcome: isCorrect ? 'correct' : 'wrong',
    });
  };

  const handleNext = useCallback(() => {
    stepped.current = true;
    if (currentIndex + 1 < BLINDSPOT_QUESTIONS.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setHasAnswered(false);
    } else {
      setQuizFinished(true);
      track('blindspot_quiz_complete', { score: String(answers.filter(Boolean).length) });
    }
  }, [currentIndex, answers]);

  const handleRestart = () => {
    stepped.current = true;
    setCurrentIndex(0);
    setSelectedOption(null);
    setHasAnswered(false);
    setAnswers([]);
    setQuizFinished(false);
  };

  const correctCount = answers.filter(Boolean).length;
  const scorePercent = Math.round((correctCount / BLINDSPOT_QUESTIONS.length) * 100);

  return (
    <div className="blindspot-page">
      <header className="blindspot-header">
        <div className="blindspot-header__wrap">
          <span className="blindspot-badge">Diagnostic Assessment</span>
          <h1 className="blindspot-title">Algorithm Recall Blindspot Diagnostic</h1>
          <p className="blindspot-subtitle">
            Evaluate your spatial invariant retention under interview-style pressure.
          </p>
        </div>
      </header>

      <div className="blindspot-container">
        {!quizFinished ? (
          <div
            className="blindspot-card"
            onKeyDown={(e) => {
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
              aria-valuenow={Math.round(((currentIndex + 1) / BLINDSPOT_QUESTIONS.length) * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="blindspot-progress-fill"
                style={{ width: `${((currentIndex + 1) / BLINDSPOT_QUESTIONS.length) * 100}%` }}
              />
            </div>

            <div className="blindspot-card__meta">
              <span className="blindspot-card__step">
                Question {currentIndex + 1} of {BLINDSPOT_QUESTIONS.length}
              </span>
              <span className="blindspot-card__category">{question.category}</span>
            </div>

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
                        <Check className="size-5 shrink-0" aria-hidden />
                        <span className="sr-only">Correct answer</span>
                      </>
                    ) : statusClass === 'is-wrong' ? (
                      <>
                        <X className="size-5 shrink-0" aria-hidden />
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
                  <Landmark className="blindspot-room-icon" aria-hidden />
                  <strong>{question.roomName} Memory Cue:</strong> {question.spatialCue}
                </div>
                <div className="blindspot-feedback__explanation">
                  <strong>Why:</strong> {question.explanation}
                </div>
                <button
                  ref={nextRef}
                  type="button"
                  className="blindspot-next-btn"
                  onClick={handleNext}
                >
                  <span>
                    {currentIndex + 1 < BLINDSPOT_QUESTIONS.length
                      ? 'Next Question'
                      : 'View Recall Diagnostic Report'}
                  </span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="blindspot-report">
            <div className="blindspot-report__hero">
              <div className="blindspot-score-gauge">
                <span className="blindspot-score-num">{scorePercent}%</span>
                <span className="blindspot-score-lbl">Retention Score</span>
              </div>
              <h2 ref={reportTitleRef} tabIndex={-1} className="blindspot-report__title">
                {scorePercent >= 80
                  ? 'Strong Spatial Foundations · Minor Invariant Drift'
                  : scorePercent >= 60
                    ? 'Moderate Decay Vulnerability Under Pressure'
                    : 'High Risk: Critical Invariant Blanking Detected'}
              </h2>
              <p className="blindspot-report__summary">
                {scorePercent >= 80
                  ? 'You possess strong structural algorithm intuition. However, cognitive decay curves show an average 40% retention drop within 14 days without spatial memory palace reinforcement.'
                  : 'Your answers indicate that when syntax and problem context change, core invariant rules (boundary contraction, stack pops, hash offsets) risk being forgotten during live technical interviews.'}
              </p>
            </div>

            <div className="blindspot-breakdown">
              <h3 className="blindspot-breakdown__heading">Pattern Diagnostic Breakdown</h3>
              <div className="blindspot-breakdown__grid">
                {BLINDSPOT_QUESTIONS.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`blindspot-item ${answers[idx] ? 'is-pass' : 'is-fail'}`}
                  >
                    <div className="blindspot-item__header">
                      <span className="blindspot-item__status">
                        {answers[idx] ? '✓ Intact' : '✗ Blindspot'}
                      </span>
                      <span className="blindspot-item__cat">{q.category}</span>
                    </div>
                    <div className="blindspot-item__room">{q.roomName}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="blindspot-cta-card">
              <h3>Eliminate Algorithmic Blindspots Before Your Interview</h3>
              <p>
                LinearBits gives every pattern a memory room you can walk notes-away, then brings it
                back on a spaced review schedule.
              </p>
              <div className="blindspot-cta-actions">
                <CtaLink
                  href="/start?pace=sprint&ref=blindspot_test"
                  className="blindspot-cta-primary"
                  ariaLabel="Start 14-Day Sprint with Memory Rooms"
                >
                  <span>Start 14-Day Sprint with Memory Rooms</span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </CtaLink>
                <button type="button" className="blindspot-cta-restart" onClick={handleRestart}>
                  Retake Diagnostic
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
