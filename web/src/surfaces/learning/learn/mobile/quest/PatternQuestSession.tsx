import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  ArrowDownToLineIcon,
  ArrowLeftIcon,
  ArrowUpFromLineIcon,
  CheckIcon,
  ChevronDownIcon,
  Code2Icon,
  EyeIcon,
  HomeIcon,
  ImageIcon as ImageIcon,
  Loader2Icon,
  RotateCcwIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import type { CatalogLockReason } from '@/content/catalogLock';
import { highlightPrompt } from '@/content/patternQuests/highlight';
import { patternQuestExample } from '@/content/patternQuests/examples';
import { PatternQuestIcon } from '@/content/patternQuests/icons';
import type { PatternQuestDef, PatternQuestQuestion } from '@/content/patternQuests/types';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { newQuizRunSeed } from '@/lib/quiz';
import { checkPatternQuestAnswer } from '@/platform/api/contentApi';
import { recordCheckpoint } from '@/store/persistence/assessments';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { cn } from '@/lib/utils/cn';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { drawQuestQuestions, scoreQuest } from './drawQuest';
import { PatternChoiceDiagram } from './PatternChoiceDiagram';
import { patternChoiceSnippet } from './patternChoiceCode';
import { PatternQuestResults } from './PatternQuestResults';
import { patternChoiceRationale } from './patternChoiceReview';
import './pattern-choice-diagram.css';

const AUTO_ADVANCE_DELAY_MS = 4_000;

/** The first choice in `list`, or the one at `choiceIndex`; a review row once judged. */
function choiceButton(list: HTMLElement | null, choiceIndex?: number): HTMLElement | null {
  return (
    list?.querySelector<HTMLElement>(
      choiceIndex === undefined ? '[data-quest-choice]' : `[data-quest-choice="${choiceIndex}"]`,
    ) ?? null
  );
}

/**
 * Where the learner's committed pick for the current question stands. The quest
 * payload carries no answer key, so nothing is right or wrong until the server
 * has judged the pick — `failed` is a check that did not come back, never a miss.
 */
type AnswerState =
  | { status: 'checking'; choiceIndex: number }
  | { status: 'failed'; choiceIndex: number }
  /** The server no longer publishes the version this run was drawn from. */
  | { status: 'changed'; choiceIndex: number }
  | {
      status: 'judged';
      choiceIndex: number;
      correct: boolean;
      correctChoiceId: string;
      explain: string;
    };

function reviewTitle(correct: boolean, isPick: boolean): string {
  if (correct) return 'Correct solution';
  if (isPick) return 'Your choice — why it fails';
  return 'Alternative — why it fails';
}

function QuestToggle({
  checked,
  disabled = false,
  icon,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-2 text-left transition-colors',
        checked ? 'border-accent/35 bg-accentbg/50 text-ink' : 'border-edge bg-panel text-ink3',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-accent">{icon}</span>
        <span className="truncate text-[length:var(--fs-2xs)] font-semibold">{label}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'justify-end bg-accent' : 'justify-start bg-edge',
        )}
      >
        {/* The knob has to read against the track it sits on: `--accent-contrast`
            is ink for an accent fill, and on the `bg-edge` off-track it is
            near-black on a dark border in most alternate dark themes. */}
        <span
          className={cn(
            'h-3 w-3 rounded-full shadow-sm',
            checked ? 'bg-[var(--accent-contrast)]' : 'bg-ink2',
          )}
        />
      </span>
    </button>
  );
}

function PatternChoiceReviewBody({
  choice,
  question,
  showDiagram,
  topicId,
}: {
  choice: PatternQuestQuestion['choices'][number];
  question: PatternQuestQuestion;
  showDiagram: boolean;
  topicId: string;
}) {
  const [view, setView] = useState<'why' | 'code'>('why');
  const snippet = patternChoiceSnippet(topicId, question, choice);

  return (
    <div className="border-t border-edge/60 px-2.5 pb-2.5 pt-2">
      <div
        className="mb-2 inline-flex rounded-full border border-edge bg-panel/80 p-0.5 shadow-theme-sm"
        role="tablist"
        aria-label={`${choice.label} review view`}
      >
        <button
          tabIndex={0}
          type="button"
          role="tab"
          aria-selected={view === 'why'}
          onClick={() => setView('why')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-bold transition-colors',
            view === 'why' ? 'bg-accentbg text-accent shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          {showDiagram ? <ImageIcon className="h-3 w-3" /> : <EyeIcon className="h-3 w-3" />}
          {showDiagram ? 'Visual + why' : 'Explanation'}
        </button>
        <button
          tabIndex={0}
          type="button"
          role="tab"
          aria-selected={view === 'code'}
          onClick={() => setView('code')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-bold transition-colors',
            view === 'code' ? 'bg-accentbg text-accent shadow-sm' : 'text-ink3 hover:text-ink',
          )}
        >
          <Code2Icon className="h-3 w-3" />
          Code
        </button>
      </div>

      <div role="tabpanel" aria-label={`${choice.label} ${view} panel`}>
        {view === 'code' ? (
          <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-inner">
            <div className="flex items-center justify-between border-b border-edge/70 px-3 py-1.5">
              <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-ink3">
                Approach sketch
              </span>
              <span className="rounded-full bg-accentbg px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] font-semibold text-accent">
                {snippet.languageLabel}
              </span>
            </div>
            <HighlightedCode
              code={snippet.code}
              lang={snippet.language}
              gutter
              className="pattern-choice-code max-h-72 overflow-auto rounded-none border-0 p-3 [--node-fs:11px]"
            />
          </div>
        ) : (
          <>
            {showDiagram ? <PatternChoiceDiagram question={question} choice={choice} /> : null}
            <p className="px-1 pb-1 pt-2 text-[length:var(--fs-sm)] leading-snug text-ink2">
              {patternChoiceRationale(question, choice)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function PatternQuestSession({
  quest,
  onExit,
  onHome,
  onRetry,
  onContentChanged,
  onLocked,
}: {
  quest: PatternQuestDef;
  onExit: () => void;
  /** Jump straight back to the mobile browse home. */
  onHome?: () => void;
  onRetry: () => void;
  /** The quest was republished mid-run: load the current one and start over. */
  onContentChanged: () => void;
  /** The server refused to check an answer for this viewer. */
  onLocked: (reason: CatalogLockReason) => void;
}) {
  const { canSave: canSaveProgress } = usePersonalizationAccess();
  const [runSeed] = useState(() => newQuizRunSeed());
  const questions = useMemo(() => drawQuestQuestions(quest, runSeed), [quest, runSeed]);
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const [restartGate, setRestartGate] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [done, setDone] = useState(false);
  const [showExplanations, setShowExplanations] = useState(true);
  const [showDiagrams, setShowDiagrams] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  /** Choice indexes the learner collapsed; new reviews start open. */
  const [collapsedReviews, setCollapsedReviews] = useState<Set<number>>(() => new Set());
  const [resultsTakeFocus, setResultsTakeFocus] = useState(false);

  const drawn: PatternQuestQuestion | undefined = questions[index];
  const picked = answer?.choiceIndex ?? null;
  const verdict = answer?.status === 'judged' ? answer : null;
  // Once judged, the question carries the server's key and explanation, so the
  // review surfaces read it exactly as they read an authored question.
  const question = useMemo<PatternQuestQuestion | undefined>(() => {
    if (!drawn || !verdict) return drawn;
    return {
      ...drawn,
      explain: verdict.explain,
      choices: drawn.choices.map((choice) => ({
        ...choice,
        correct: choice.id === verdict.correctChoiceId,
      })),
    };
  }, [drawn, verdict]);
  const revealed = verdict !== null;
  const answeredCorrectly = verdict?.correct === true;
  const missed = revealed && !answeredCorrectly;
  const checking = answer?.status === 'checking';
  const example = useMemo(
    () => (drawn ? patternQuestExample(quest.topicId, drawn) : null),
    [drawn, quest.topicId],
  );

  // One check is in flight at most. The token is what makes a response stale:
  // leaving the question (or the session) bumps it, so a late verdict for an
  // answer the learner is no longer looking at is dropped.
  const flight = useRef<{ token: number; controller: AbortController | null }>({
    token: 0,
    controller: null,
  });
  useEffect(() => {
    const current = flight.current;
    return () => {
      current.token += 1;
      current.controller?.abort();
      current.controller = null;
    };
  }, []);

  const check = useCallback(
    async (target: PatternQuestQuestion, choiceIndex: number) => {
      const choice = target.choices[choiceIndex];
      if (!choice) return;
      const current = flight.current;
      current.controller?.abort();
      const controller = new AbortController();
      current.controller = controller;
      const token = ++current.token;
      setAnswer({ status: 'checking', choiceIndex });

      const result = choice.id
        ? await checkPatternQuestAnswer(
            quest.id,
            {
              questionId: target.id,
              choiceId: choice.id,
              expectedContentVersion: quest.contentVersion,
            },
            { signal: controller.signal },
          ).catch(() => null)
        : null;
      if (token !== current.token) return;
      current.controller = null;

      if (result?.ok && result.data) {
        const { correct, correctChoiceId, explain, contentVersion } = result.data;
        if (
          contentVersion !== quest.contentVersion ||
          !target.choices.some((offered) => offered.id === correctChoiceId)
        ) {
          setAnswer({ status: 'changed', choiceIndex });
          return;
        }
        // A verdict that contradicts its own key is not one to show.
        if (correct !== (correctChoiceId === choice.id)) {
          setAnswer({ status: 'failed', choiceIndex });
          return;
        }
        setAnswer({ status: 'judged', choiceIndex, correct, correctChoiceId, explain });
        if (correct) setCorrectCount((count) => count + 1);
        return;
      }
      if (result && !result.ok && result.status === 409) {
        setAnswer({ status: 'changed', choiceIndex });
        return;
      }
      setAnswer({ status: 'failed', choiceIndex });
      if (result && !result.ok) {
        if (result.status === 401) onLocked('sign-in');
        else if (result.status === 402 || result.status === 403) onLocked('plan');
      }
    },
    [onLocked, quest.contentVersion, quest.id],
  );

  useEffect(() => {
    setCollapsedReviews(new Set());
  }, [index, picked, attempt]);

  const rootRef = useRef<HTMLDivElement>(null);
  const choicesRef = useRef<HTMLUListElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  // The verdict swaps the picked choice for its review row. If the choice held
  // the keyboard focus, hand it to that row instead of dropping it to <body>.
  const pickHadFocus = useRef(false);
  useLayoutEffect(() => {
    if (!revealed || !pickHadFocus.current) return;
    pickHadFocus.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    choiceButton(choicesRef.current, picked ?? undefined)?.focus();
  }, [revealed, picked]);

  // Next, Continue, Try again and Restart remove the button that was pressed
  // (Next and Restart the whole question). When the session held the keyboard
  // focus, the control that takes its place gets it after the next render.
  const pendingFocus = useRef<(() => HTMLElement | null | undefined) | null>(null);
  const handFocusTo = useCallback((target: () => HTMLElement | null | undefined): boolean => {
    const held = rootRef.current?.contains(document.activeElement) ?? false;
    pendingFocus.current = held ? target : null;
    return held;
  }, []);
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    target()?.focus();
  });

  const finish = useCallback(() => {
    if (canSaveProgress) recordCheckpoint(quest.id, 100, 100);
    setResultsTakeFocus(rootRef.current?.contains(document.activeElement) ?? false);
    setDone(true);
  }, [canSaveProgress, quest.id]);

  const advance = useCallback(() => {
    if (index + 1 >= questions.length) {
      finish();
      return;
    }
    handFocusTo(() => choiceButton(choicesRef.current));
    flight.current.token += 1;
    setIndex((current) => current + 1);
    setAnswer(null);
  }, [finish, handFocusTo, index, questions.length]);

  useEffect(() => {
    if (!autoAdvance || !revealed || missed || restartGate || !answeredCorrectly) return;
    const timer = window.setTimeout(advance, AUTO_ADVANCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [advance, answeredCorrectly, autoAdvance, missed, restartGate, revealed]);

  if (done || !question || !drawn) {
    const pct = scoreQuest(correctCount, questions.length);
    return (
      <PatternQuestResults
        quest={quest}
        pct={pct}
        correctCount={correctCount}
        total={questions.length}
        onRetry={onRetry}
        onBack={onExit}
        {...(onHome ? { onHome } : {})}
        takeFocus={resultsTakeFocus}
      />
    );
  }

  // The first pick is the answer: the question locks while it is checked, and
  // a check that fails is retried for the same pick rather than re-chosen.
  const select = (choiceIndex: number) => {
    if (answer) return;
    void check(drawn, choiceIndex);
  };

  const retryCheck = () => {
    if (answer?.status !== 'failed') return;
    const { choiceIndex } = answer;
    // The pick holds the focus while it is checked again, then its review row.
    pickHadFocus.current = handFocusTo(() => choiceButton(choicesRef.current, choiceIndex));
    void check(drawn, choiceIndex);
  };

  const next = () => {
    if (missed) {
      handFocusTo(() => restartRef.current);
      setRestartGate(true);
      return;
    }
    advance();
  };

  const restart = () => {
    handFocusTo(() => choiceButton(choicesRef.current));
    setIndex(0);
    setCorrectCount(0);
    flight.current.token += 1;
    setAnswer(null);
    setRestartGate(false);
    setAttempt((value) => value + 1);
  };

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-edge px-3 py-2.5">
        <button
          tabIndex={0}
          type="button"
          onClick={onExit}
          className="grid h-8 w-8 place-items-center rounded-full text-ink3 hover:bg-panel2 hover:text-ink"
          aria-label="Back to quest list"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </button>
        {onHome && (
          <button
            tabIndex={0}
            type="button"
            onClick={onHome}
            className="grid h-8 w-8 place-items-center rounded-full text-ink3 hover:bg-panel2 hover:text-ink"
            aria-label="Mobile home"
          >
            <HomeIcon className="h-4 w-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[length:var(--fs)] font-semibold text-ink">{quest.title}</h1>
          <p className="text-[length:var(--fs-2xs)] text-ink3">
            Question {index + 1}/{questions.length} · Attempt {attempt}
          </p>
        </div>
        <span className="rounded-full border border-edge bg-panel2 px-2 py-1 text-[length:var(--fs-2xs)] font-semibold text-ink2">
          {correctCount} in a row
        </span>
      </header>

      <div className="ws-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-3 grid grid-cols-3 gap-1.5" aria-label="Quest controls">
          <QuestToggle
            checked={showExplanations}
            icon={<EyeIcon className="h-3.5 w-3.5" />}
            label="Explain all"
            onChange={() => setShowExplanations((value) => !value)}
          />
          <QuestToggle
            checked={showDiagrams}
            disabled={!showExplanations}
            icon={<ImageIcon className="h-3.5 w-3.5" />}
            label="Visuals"
            onChange={() => setShowDiagrams((value) => !value)}
          />
          <QuestToggle
            checked={autoAdvance}
            icon={<ZapIcon className="h-3.5 w-3.5" />}
            label="Auto next"
            onChange={() => setAutoAdvance((value) => !value)}
          />
        </div>

        <p className="text-[length:var(--fs-lg)] leading-snug text-ink [&_mark]:rounded [&_mark]:bg-accentbg [&_mark]:px-0.5 [&_mark]:font-semibold [&_mark]:text-accent">
          {highlightPrompt(question.prompt, question.highlights)}
        </p>

        {example ? (
          <section className="mt-3 grid grid-cols-2 gap-2" aria-label="Sample input and output">
            <div className="flex min-w-0 items-center gap-2 rounded-xl border border-edge bg-panel/75 px-2.5 py-2 shadow-theme-sm">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accentbg text-accent">
                <ArrowDownToLineIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-ink3">
                  Sample input
                </span>
                <code className="mt-0.5 line-clamp-2 block break-words font-mono text-[length:var(--fs-2xs)] font-semibold leading-snug text-ink">
                  {example.input}
                </code>
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-2 rounded-xl border border-good/25 bg-good/5 px-2.5 py-2 shadow-theme-sm">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-good/15 text-good">
                <ArrowUpFromLineIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[length:var(--fs-2xs)] font-bold uppercase tracking-[0.12em] text-ink3">
                  Expected output
                </span>
                <code className="mt-0.5 line-clamp-2 block break-words font-mono text-[length:var(--fs-2xs)] font-semibold leading-snug text-ink">
                  {example.output}
                </code>
              </span>
            </div>
          </section>
        ) : null}

        <ul ref={choicesRef} className="mt-3 flex flex-col gap-1.5" aria-busy={checking}>
          {question.choices.map((choice, choiceIndex) => {
            const isPick = picked === choiceIndex;
            const showCorrect = revealed && choice.correct;
            const showWrong = revealed && isPick && !choice.correct;
            // Correct pick: only expand the right answer. Mistake: expand every option.
            const showReview = revealed && showExplanations && (missed || choice.correct);
            const reviewOpen = showReview && !collapsedReviews.has(choiceIndex);
            const toggleReview = () => {
              setCollapsedReviews((current) => {
                const next = new Set(current);
                if (next.has(choiceIndex)) next.delete(choiceIndex);
                else next.add(choiceIndex);
                return next;
              });
            };

            if (showReview) {
              return (
                <li key={`${question.id}-${choiceIndex}`}>
                  <article
                    className={cn(
                      'overflow-hidden rounded-xl border',
                      choice.correct && 'border-good bg-good/5',
                      !choice.correct && isPick && 'border-bad bg-bad/5',
                      !choice.correct && !isPick && 'border-edge bg-panel2/45',
                    )}
                    aria-label={`${choice.label} review`}
                  >
                    <button
                      tabIndex={0}
                      type="button"
                      data-quest-choice={choiceIndex}
                      aria-expanded={reviewOpen}
                      onClick={toggleReview}
                      className="flex min-h-[52px] w-full items-center gap-2 px-2 py-1.5 text-left transition-colors active:bg-panel2/40"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-panel2 text-ink2 shadow-inner">
                        <PatternQuestIcon icon={choice.icon} label={choice.label} size={22} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-[length:var(--fs-sm)] font-semibold leading-tight text-ink">
                          {choice.label}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block text-[length:var(--fs-2xs)] font-semibold',
                            choice.correct ? 'text-good' : 'text-bad',
                          )}
                        >
                          {reviewTitle(Boolean(choice.correct), isPick)}
                          {choice.correct ? ' · Use this' : ' · Not for this cue'}
                        </span>
                      </span>
                      {showCorrect ? <CheckIcon className="h-4 w-4 shrink-0 text-good" /> : null}
                      {showWrong ? <XIcon className="h-4 w-4 shrink-0 text-bad" /> : null}
                      <ChevronDownIcon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-transform',
                          choice.correct ? 'text-good' : 'text-ink3',
                          reviewOpen && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                    {reviewOpen ? (
                      <PatternChoiceReviewBody
                        question={question}
                        choice={choice}
                        showDiagram={showDiagrams}
                        topicId={quest.topicId}
                      />
                    ) : null}
                  </article>
                </li>
              );
            }

            return (
              <li key={`${question.id}-${choiceIndex}`}>
                <button
                  type="button"
                  data-quest-choice={choiceIndex}
                  // Locked once picked, but still focusable: the pick keeps the
                  // keyboard focus while it is checked.
                  tabIndex={0}
                  {...keepFocusWhenDisabled(answer !== null, (event) => {
                    pickHadFocus.current = event.currentTarget === document.activeElement;
                    select(choiceIndex);
                  })}
                  className={cn(
                    'flex min-h-[52px] w-full items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-all aria-disabled:cursor-default',
                    showCorrect && 'border-good bg-good/10',
                    showWrong && 'border-bad bg-bad/10',
                    answer === null &&
                      'border-edge bg-panel shadow-theme-sm hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-theme-md active:translate-y-0 active:bg-panel2',
                    answer !== null && !revealed && isPick && 'border-accent/45 bg-accentbg/40',
                    answer !== null &&
                      !showCorrect &&
                      !showWrong &&
                      !(isPick && !revealed) &&
                      'border-edge bg-panel',
                  )}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-panel2 text-ink2 shadow-inner">
                    <PatternQuestIcon icon={choice.icon} label={choice.label} size={22} />
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-[length:var(--fs-sm)] font-semibold leading-tight text-ink">
                    {choice.label}
                  </span>
                  {isPick && checking && (
                    <Loader2Icon
                      className="h-4 w-4 shrink-0 animate-spin text-accent"
                      aria-hidden="true"
                    />
                  )}
                  {showCorrect && <CheckIcon className="h-4 w-4 shrink-0 text-good" />}
                  {showWrong && <XIcon className="h-4 w-4 shrink-0 text-bad" />}
                </button>
              </li>
            );
          })}
        </ul>

        {checking ? (
          <p
            className="mt-4 text-center text-[length:var(--fs-sm)] font-medium text-ink3"
            role="status"
          >
            Checking your answer…
          </p>
        ) : null}

        {answer?.status === 'failed' ? (
          <div className="mt-4 rounded-2xl border border-edge bg-panel2/60 px-3 py-3" role="alert">
            <div className="flex items-start gap-2">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink2" />
              <div>
                <p className="font-semibold text-ink">We couldn’t check that answer.</p>
                <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                  Nothing was marked wrong and your pick is kept. Check your connection and try
                  again.
                </p>
              </div>
            </div>
            <button
              tabIndex={0}
              type="button"
              onClick={retryCheck}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
            >
              <RotateCcwIcon className="h-4 w-4" />
              Try again
            </button>
          </div>
        ) : null}

        {answer?.status === 'changed' ? (
          <div className="mt-4 rounded-2xl border border-edge bg-panel2/60 px-3 py-3" role="alert">
            <div className="flex items-start gap-2">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink2" />
              <div>
                <p className="font-semibold text-ink">This quest was updated.</p>
                <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                  Your run was on an earlier version, so this answer was not checked. Start again
                  with the latest questions.
                </p>
              </div>
            </div>
            <button
              tabIndex={0}
              type="button"
              onClick={onContentChanged}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
            >
              <RotateCcwIcon className="h-4 w-4" />
              Load updated quest
            </button>
          </div>
        ) : null}

        {revealed ? (
          <div
            className={cn(
              'mt-4 rounded-2xl border px-3 py-3',
              missed ? 'border-bad/40 bg-bad/5' : 'border-good/40 bg-good/5',
            )}
          >
            {missed ? (
              restartGate ? (
                <div role="alert">
                  <div className="flex items-start gap-2">
                    <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                    <div>
                      <p className="font-semibold text-ink">You cannot go to the next question.</p>
                      <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                        This drill builds recall through a perfect sequence. Restart at question 1
                        and repeat the same questions in the same order.
                      </p>
                    </div>
                  </div>
                  <button
                    tabIndex={0}
                    ref={restartRef}
                    type="button"
                    onClick={restart}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                  >
                    <RotateCcwIcon className="h-4 w-4" />
                    Restart from question 1
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-[length:var(--fs-sm)] font-semibold text-ink">
                    {showExplanations
                      ? 'Review every approach before continuing.'
                      : 'Turn on Explain all to review every approach.'}
                  </p>
                  <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                    {showExplanations
                      ? 'The correct solution and every wrong option open above — tap a row to collapse it.'
                      : 'The restart rule still applies to this attempt.'}
                  </p>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={next}
                    className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                  >
                    {/* Not "Next": a perfect run cannot advance past a miss, so
                        this acknowledges the review and surfaces the restart
                        rule. It named the one thing it cannot do. */}
                    Continue
                  </button>
                </>
              )
            ) : (
              <>
                <p className="text-[length:var(--fs-sm)] leading-snug text-ink2">
                  {showExplanations
                    ? 'The correct solution opens above — tap to collapse. Miss once and every alternative opens with why it fails.'
                    : question.explain}
                </p>
                {autoAdvance ? (
                  <p
                    className="mt-3 rounded-xl border border-accent/25 bg-accentbg/45 px-3 py-2 text-center text-[length:var(--fs-xs)] font-semibold text-ink2"
                    aria-live="polite"
                  >
                    Auto next is on · advancing after 4 seconds
                  </p>
                ) : (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={next}
                    className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                  >
                    {index + 1 >= questions.length ? 'Finish perfect run' : 'Next'}
                  </button>
                )}
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
