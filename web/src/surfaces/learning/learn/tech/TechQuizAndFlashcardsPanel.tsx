import { isEditableTarget } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2Icon,
  HelpCircleIcon,
  LayersIcon,
  RotateCcwIcon,
  SparklesIcon,
  XCircleIcon,
} from 'lucide-react';
import flashcardsData from '@linearbits/encyclopedia/flashcards.json';
import type { TechSkillDef } from '@/content/techSkills.data';
import { buildSkillQuizQuestions } from './techPrepModel';
import { controlOwnsPress } from './practiceKeys';
import { TechProUpgradeBanner } from './TechSkillDrills';
import type { TechPrepController } from './useTechPrepController';

interface EncyclopediaFlashcard {
  readonly id: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly categoryId: string;
  readonly cardType: 'term' | 'decision' | 'pitfall';
  readonly front: string;
  readonly back: string;
}

const ALL_FLASHCARDS: readonly EncyclopediaFlashcard[] = Array.isArray(flashcardsData)
  ? (flashcardsData as readonly EncyclopediaFlashcard[])
  : (((flashcardsData as { cards?: readonly EncyclopediaFlashcard[] }).cards ??
      []) as readonly EncyclopediaFlashcard[]);

function scoreSaveLine({ saveStatus, deviceOnly }: TechPrepController): string {
  if (saveStatus === 'saved') return 'Score synced to your LinearBits learning profile.';
  if (saveStatus === 'loading') return 'Saving your score…';
  if (saveStatus !== 'device') {
    return "Saved on this device. It hasn't reached your account yet.";
  }
  return deviceOnly
    ? 'Saved on this device only, as you chose in settings.'
    : 'Saved on this device. Upgrade to Pro to sync quiz mastery across devices.';
}

export function TechQuizAndFlashcardsPanel({
  skill,
  allSkills,
  controller,
}: {
  skill: TechSkillDef;
  allSkills: readonly TechSkillDef[];
  controller: TechPrepController;
}) {
  const [subMode, setSubMode] = useState<'quiz' | 'flashcards'>('quiz');

  const allQuestions = useMemo(() => buildSkillQuizQuestions(skill, allSkills), [skill, allSkills]);
  const accessibleQuestions = useMemo(
    () =>
      controller.canProDrills ? allQuestions : allQuestions.filter((q) => q.tier === 'starter'),
    [allQuestions, controller.canProDrills],
  );
  const lockedCount = allQuestions.length - accessibleQuestions.length;

  const [qIndex, setQIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const startedAtRef = useRef<number>(Date.now());

  const currentQuestion = accessibleQuestions[qIndex];
  const answered = selectedIdx !== null || gaveUp;

  const chooseOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion || answered) return;
      setSelectedIdx(optionIndex);
      if (optionIndex === currentQuestion.correctIndex) {
        setCorrectCount((c) => c + 1);
      }
    },
    [answered, currentQuestion],
  );

  const markDontKnow = useCallback(() => {
    if (!currentQuestion || answered) return;
    setGaveUp(true);
  }, [answered, currentQuestion]);

  const goNextQuestion = useCallback(() => {
    if (!answered) return;
    if (qIndex + 1 >= accessibleQuestions.length) {
      setFinished(true);
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      controller.logDrillAttempt({
        skillId: skill.id,
        mode: 'quiz',
        score: correctCount,
        total: Math.max(1, accessibleQuestions.length),
        durationSeconds: elapsed,
      });
      return;
    }
    setQIndex((i) => i + 1);
    setSelectedIdx(null);
    setGaveUp(false);
  }, [answered, qIndex, accessibleQuestions.length, controller, skill.id, correctCount]);

  const restartQuiz = () => {
    startedAtRef.current = Date.now();
    setQIndex(0);
    setSelectedIdx(null);
    setGaveUp(false);
    setCorrectCount(0);
    setFinished(false);
  };

  useEffect(() => {
    if (subMode !== 'quiz' || finished || !currentQuestion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!answered && ['1', '2', '3', '4'].includes(event.key)) {
        const idx = Number(event.key) - 1;
        if (idx < currentQuestion.options.length) {
          event.preventDefault();
          chooseOption(idx);
        }
      } else if (!answered && (event.key === 'd' || event.key === 'D')) {
        event.preventDefault();
        markDontKnow();
      } else if (answered && event.key === 'Enter' && !controlOwnsPress(event.target)) {
        event.preventDefault();
        goNextQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subMode, finished, currentQuestion, answered, chooseOption, markDontKnow, goNextQuestion]);

  const skillCards = useMemo(
    () => ALL_FLASHCARDS.filter((c) => c.skillId === skill.id),
    [skill.id],
  );
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedSession, setReviewedSession] = useState(0);
  const [cardType, setCardType] = useState('all');
  const [missed, setMissed] = useState<Set<string>>(() => new Set());
  const [reviewOnly, setReviewOnly] = useState(false);

  const deck = skillCards.filter((card) =>
    reviewOnly ? missed.has(card.id) : cardType === 'all' || card.cardType === cardType,
  );
  const activeCard = deck[cardIdx % deck.length];

  const rateFlashcard = useCallback(
    (rating: 'again' | 'good' | 'easy') => {
      if (!activeCard || !flipped) return;
      setMissed((prev) => {
        const next = new Set(prev);
        if (rating === 'again') next.add(activeCard.id);
        else next.delete(activeCard.id);
        return next;
      });
      setReviewedSession((r) => r + 1);
      setFlipped(false);
      if (!reviewOnly || rating === 'again') setCardIdx((i) => (i + 1) % deck.length);
      controller.logDrillAttempt({
        skillId: skill.id,
        mode: 'flashcard',
        score: rating === 'again' ? 0 : 1,
        total: 1,
        durationSeconds: 10,
      });
    },
    [activeCard, flipped, reviewOnly, deck.length, controller, skill.id],
  );

  useEffect(() => {
    if (subMode !== 'flashcards' || !activeCard) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat ||
        event.isComposing
      )
        return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.code === 'Space' && !controlOwnsPress(event.target)) {
        event.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ['1', '2', '3'].includes(event.key)) {
        event.preventDefault();
        rateFlashcard(event.key === '1' ? 'again' : event.key === '2' ? 'good' : 'easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subMode, activeCard, flipped, rateFlashcard]);

  const stats = controller.statsBySkill[skill.id];

  return (
    <div className="space-y-4">
      <div className="tech-subbar">
        <div
          className="tech-depth-pills"
          role="tablist"
          aria-label="Drill mode"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
        >
          <button
            tabIndex={subMode === 'quiz' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={subMode === 'quiz'}
            className={subMode === 'quiz' ? 'is-active' : undefined}
            onClick={() => setSubMode('quiz')}
          >
            <SparklesIcon className="mr-1 inline h-3 w-3" aria-hidden />
            Keyboard Quiz ({accessibleQuestions.length}
            {lockedCount > 0 && controller.proDrillsLocked ? ` + ${lockedCount} Pro` : ''})
          </button>
          <button
            tabIndex={subMode === 'flashcards' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={subMode === 'flashcards'}
            className={subMode === 'flashcards' ? 'is-active' : undefined}
            onClick={() => setSubMode('flashcards')}
          >
            <LayersIcon className="mr-1 inline h-3 w-3" aria-hidden />
            Flashcards ({skillCards.length})
          </button>
        </div>
        {stats ? (
          <span className="font-mono text-2xs text-ink3">
            Best: {stats.bestScorePct}% · {stats.attemptCount} drill
            {stats.attemptCount === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>

      {subMode === 'quiz' ? (
        accessibleQuestions.length === 0 ? (
          <p className="text-sm text-ink3">
            Not enough structured options to build a quiz for this topic yet.
          </p>
        ) : finished ? (
          <div className="tech-quiz-summary">
            <p className="tech-drill-card__eyebrow">Drill Complete</p>
            <h4 className="mt-1 text-lg font-semibold text-ink">
              You scored {correctCount} / {accessibleQuestions.length} (
              {Math.round((correctCount * 100) / accessibleQuestions.length)}%)
            </h4>
            <p className="mt-1 text-xs text-ink3">{scoreSaveLine(controller)}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button tabIndex={0} type="button" className="tech-primary-btn" onClick={restartQuiz}>
                <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden />
                Retry quiz
              </button>
              <button
                tabIndex={0}
                type="button"
                className="tech-header-action"
                onClick={() => setSubMode('flashcards')}
              >
                Drill {countLabel(skillCards.length, 'flashcard')} →
              </button>
            </div>
            {lockedCount > 0 && controller.proDrillsLocked ? (
              <div className="mt-4">
                <TechProUpgradeBanner
                  title={`${lockedCount} more Senior & Incident quiz questions in Pro`}
                  detail="Unlock pitfall, deep terminology, and production incident mitigation drills for all 160 technologies."
                  signedIn={controller.signedIn}
                />
              </div>
            ) : null}
          </div>
        ) : currentQuestion ? (
          <div className="tech-quiz-stage">
            <div className="tech-quiz-progress">
              <div
                className="tech-quiz-progress__track"
                role="progressbar"
                aria-label="Quiz progress"
                aria-valuemin={0}
                aria-valuemax={accessibleQuestions.length}
                aria-valuenow={qIndex + (answered ? 1 : 0)}
              >
                <div
                  className="tech-quiz-progress__fill"
                  style={{
                    width: `${((qIndex + (answered ? 1 : 0)) / accessibleQuestions.length) * 100}%`,
                  }}
                />
              </div>
              <span className="font-mono text-2xs text-ink3">
                {qIndex + 1} / {accessibleQuestions.length}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="tech-facet">{currentQuestion.category}</span>
              <span className="text-2xs text-ink3">
                Keys: <kbd className="tech-kbd">1</kbd>–<kbd className="tech-kbd">4</kbd> answer ·{' '}
                <kbd className="tech-kbd">D</kbd> skip · <kbd className="tech-kbd">↵</kbd> next
              </span>
            </div>

            <h4 className="tech-quiz-prompt">{currentQuestion.prompt}</h4>

            <div className="tech-quiz-options" role="radiogroup" aria-label="Quiz choices">
              {currentQuestion.options.map((option, idx) => {
                const isCorrect = idx === currentQuestion.correctIndex;
                const isSelected = selectedIdx === idx;
                let toneClass = '';
                if (answered) {
                  if (isCorrect) toneClass = 'is-correct';
                  else if (isSelected) toneClass = 'is-wrong';
                }
                return (
                  <button
                    tabIndex={answered ? -1 : 0}
                    key={`${currentQuestion.id}:${idx}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={answered}
                    className={`tech-quiz-option ${toneClass}`}
                    onClick={() => chooseOption(idx)}
                  >
                    <kbd className="tech-quiz-option__key">{idx + 1}</kbd>
                    <span className="tech-quiz-option__text">{option}</span>
                  </button>
                );
              })}
            </div>

            {!answered ? (
              <div className="mt-3 flex justify-end">
                <button
                  tabIndex={0}
                  type="button"
                  className="tech-header-action"
                  onClick={markDontKnow}
                >
                  <HelpCircleIcon className="h-3.5 w-3.5" aria-hidden />
                  Don&apos;t know — show explanation
                </button>
              </div>
            ) : (
              <div
                className={`tech-quiz-explanation ${
                  selectedIdx === currentQuestion.correctIndex ? 'is-good' : 'is-review'
                }`}
                role="status"
              >
                <div className="flex items-start gap-2">
                  {selectedIdx === currentQuestion.correctIndex ? (
                    <CheckCircle2Icon className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden />
                  ) : (
                    <XCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">
                      {selectedIdx === currentQuestion.correctIndex
                        ? 'Spot on!'
                        : gaveUp
                          ? 'Here is the production reasoning:'
                          : 'Close — review the boundary:'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink2">
                      {currentQuestion.explanation}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    tabIndex={0}
                    type="button"
                    className="tech-primary-btn"
                    onClick={goNextQuestion}
                  >
                    {qIndex + 1 >= accessibleQuestions.length ? 'See score' : 'Next question ↵'}
                  </button>
                </div>
              </div>
            )}

            {lockedCount > 0 && controller.proDrillsLocked ? (
              <div className="mt-4">
                <TechProUpgradeBanner
                  title={`Unlock all ${allQuestions.length} mastery questions for ${skill.name}`}
                  detail="Free learners get starter decision & terminology drills with instant explanations. Pro unlocks full pitfall, incident, and cloud-synced mastery drills."
                  signedIn={controller.signedIn}
                />
              </div>
            ) : null}
          </div>
        ) : null
      ) : (
        <div className="space-y-3">
          {skillCards.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Flashcard type"
                className="tech-filter-select"
                value={cardType}
                disabled={reviewOnly}
                onChange={(event) => {
                  setCardType(event.target.value);
                  setCardIdx(0);
                  setFlipped(false);
                }}
              >
                <option value="all">All types</option>
                {Array.from(new Set(skillCards.map((card) => card.cardType)), (type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <button
                tabIndex={!reviewOnly && missed.size === 0 ? -1 : 0}
                type="button"
                className="tech-chip-btn"
                aria-pressed={reviewOnly}
                disabled={!reviewOnly && missed.size === 0}
                onClick={() => {
                  setReviewOnly(!reviewOnly);
                  setCardIdx(0);
                  setFlipped(false);
                }}
              >
                {reviewOnly ? 'Return to deck' : `Review missed (${missed.size})`}
              </button>
            </div>
          ) : null}
          {activeCard ? (
            <div className="tech-flashcard-stage">
              <div className="flex items-center justify-between text-2xs text-ink3">
                <span className="tech-facet">{activeCard.cardType}</span>
                <span className="font-mono">
                  Card {(cardIdx % deck.length) + 1} of {deck.length} · Session reviewed:{' '}
                  {reviewedSession}
                </span>
              </div>
              <button
                tabIndex={0}
                type="button"
                className={`tech-flashcard ${flipped ? 'is-flipped' : ''}`}
                onClick={() => setFlipped((f) => !f)}
              >
                <span className="tech-flashcard__side-label">
                  {flipped ? 'Answer · Space to flip' : 'Prompt · Click or press Space to reveal'}
                </span>
                <p className="tech-flashcard__body">
                  {flipped ? activeCard.back : activeCard.front}
                </p>
              </button>
              {flipped ? (
                <div className="tech-flashcard__actions">
                  <button
                    tabIndex={0}
                    type="button"
                    className="tech-grade-btn"
                    aria-keyshortcuts="1"
                    onClick={() => rateFlashcard('again')}
                  >
                    Again <kbd aria-hidden="true">1</kbd>
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className="tech-grade-btn"
                    aria-keyshortcuts="2"
                    onClick={() => rateFlashcard('good')}
                  >
                    Good <kbd aria-hidden="true">2</kbd>
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className="tech-primary-btn"
                    aria-keyshortcuts="3"
                    onClick={() => rateFlashcard('easy')}
                  >
                    Mastered <kbd aria-hidden="true">3</kbd>
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <p role="status" className="text-sm text-ink3">
              {reviewOnly
                ? 'All missed cards reviewed.'
                : 'No flashcards generated for this topic yet.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
