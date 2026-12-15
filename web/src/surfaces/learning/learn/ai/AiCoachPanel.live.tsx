import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  BookOpenCheck,
  BrainCircuit,
  Bug,
  CalendarDays,
  CheckCircle2,
  Cloud,
  Copy,
  FlaskConical,
  GitCompareArrows,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageCircleQuestion,
  MessageSquareQuote,
  NotebookPen,
  Pin,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Timer,
  Waypoints,
  Workflow,
  X,
} from 'lucide-react';
import type { Item } from '@/content/types';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import {
  createLearningAiRequest,
  requestLearningAi,
  type LearnerAiMode,
  type LearningAiResult,
} from '@/platform/api/learningAi';
import { createScratch } from '@/store/persistence/multiScratchStore';
import { createMistakeJournalEntry } from '@/platform/api/learningMistakeApi';
import { synthesizeMistakePostmortem } from '@/platform/api/mistakePostmortem';
import {
  actionLabel,
  fallbackLabel,
  readableAuditTime,
  safeCitationHref,
} from './aiCoachPresentation';
import { registerCoachHighlights } from '@/store/user-prefs/coachHighlights';
import { SavedGuidance } from './SavedGuidance';
import { setAiCoachOptIn, useAiCoachOptIn } from '@/store/study/aiCoachPreferences';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useRunQuota } from '@/surfaces/learning/learn/premium/useRunQuota';
import { cn } from '@/lib/utils/cn';
import './ai-coach.css';

type AiCoachContext = 'lesson' | 'problem' | 'checkpoint';

interface AiCoachWrongAnswer {
  questionId: string;
  questionNumber: number;
  selectedChoiceIndex: number | null;
}

export interface AiCoachTestEvidence {
  passed: number;
  total: number;
  latest: 'idle' | 'passed' | 'failed' | 'error' | 'unverified';
}

export interface AiCoachPanelProps {
  item: Item;
  context: AiCoachContext;
  wrongAnswers?: readonly AiCoachWrongAnswer[];
  testEvidence?: AiCoachTestEvidence;
  compact?: boolean;
  className?: string;
  /**
   * Show answers inside the coach instead of a popup anchored above it — for a
   * coach that already sits in a floating panel.
   */
  inlineAnswer?: boolean;
}

interface CoachAction {
  mode: Exclude<LearnerAiMode, 'socratic_hint'>;
  label: string;
  icon: typeof Sparkles;
}

const ACTIONS: Record<AiCoachContext, CoachAction[]> = {
  lesson: [
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestion },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheck },
  ],
  problem: [
    { mode: 'test_feedback', label: 'Test feedback', icon: FlaskConical },
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestion },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheck },
  ],
  checkpoint: [
    { mode: 'wrong_answer_explanation', label: 'Explain a miss', icon: Lightbulb },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheck },
  ],
};

const DEEP_DIVE_ACTIONS: (CoachAction & { contexts: readonly AiCoachContext[] })[] = [
  {
    mode: 'concept_explanation',
    label: 'Explain simply',
    icon: BookOpen,
    contexts: ['lesson', 'problem', 'checkpoint'],
  },
  {
    mode: 'worked_example',
    label: 'Walk through an example',
    icon: Workflow,
    contexts: ['lesson', 'problem'],
  },
  { mode: 'invariant_check', label: 'Find the invariant', icon: Waypoints, contexts: ['problem'] },
  { mode: 'edge_case_probe', label: 'Explore edge cases', icon: ScanSearch, contexts: ['problem'] },
  {
    mode: 'complexity_coach',
    label: 'Reason about complexity',
    icon: Timer,
    contexts: ['problem'],
  },
  {
    mode: 'approach_compare',
    label: 'Compare approaches',
    icon: GitCompareArrows,
    contexts: ['problem'],
  },
  { mode: 'debug_strategy', label: 'Plan a debug pass', icon: Bug, contexts: ['problem'] },
  {
    mode: 'recall_drill',
    label: 'Recall drill',
    icon: ListChecks,
    contexts: ['lesson', 'problem', 'checkpoint'],
  },
  {
    mode: 'teach_back',
    label: 'Teach it back',
    icon: MessageSquareQuote,
    contexts: ['lesson', 'problem', 'checkpoint'],
  },
  {
    mode: 'study_plan',
    label: 'Next study steps',
    icon: CalendarDays,
    contexts: ['lesson', 'problem', 'checkpoint'],
  },
];

function wrongAnswerPrompt(answer: AiCoachWrongAnswer | undefined): string | undefined {
  if (!answer) return undefined;
  const questionId = answer.questionId.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 100);
  const selected =
    answer.selectedChoiceIndex == null ? 'none' : String(Math.max(0, answer.selectedChoiceIndex));
  return `Question id ${questionId}; selected option index ${selected}. Explain the misconception without revealing unrelated answers.`;
}

function testPrompt(evidence: AiCoachTestEvidence | undefined): string | undefined {
  if (!evidence) return undefined;
  const total = Math.max(0, Math.round(evidence.total));
  const passed = Math.max(0, Math.min(total, Math.round(evidence.passed)));
  return `Canonical test summary: ${passed} of ${total} passed; latest status ${evidence.latest}. Give test-grounded guidance without requesting or reconstructing source code.`;
}

function promptFor(
  mode: LearnerAiMode,
  answer: AiCoachWrongAnswer | undefined,
  evidence: AiCoachTestEvidence | undefined,
  learnerNote?: string,
): string | undefined {
  const cleanNote = learnerNote?.trim().slice(0, 320) ?? '';
  let base: string | undefined;
  if (mode === 'wrong_answer_explanation') base = wrongAnswerPrompt(answer);
  else if (mode === 'test_feedback' || mode === 'debug_strategy') base = testPrompt(evidence);
  if (!cleanNote) return base;
  return base ? `${base} Learner note: ${cleanNote}` : cleanNote;
}

function usesTestEvidence(mode: LearnerAiMode | undefined): boolean {
  return mode === 'test_feedback' || mode === 'debug_strategy';
}

/** Full coach UI — mounted from AiCoachPanel when `ai_coach` is on. */
export function AiCoachPanelLive({
  item,
  context,
  wrongAnswers = [],
  testEvidence,
  compact = false,
  className,
  inlineAnswer = false,
}: AiCoachPanelProps) {
  const {
    canMark: hasCoachPlan,
    needsSignIn,
    accountScope,
    verifiedAccountId,
    accountBlocked,
    requireAccount,
  } = usePersonalizationAccess({
    source: 'ai-coach',
    title: 'Get more AI Coach replies',
    lede: 'Pro includes more daily coaching replies grounded in your current lesson or problem.',
  });
  const preferenceAccountId = verifiedAccountId;
  const optedIn = useAiCoachOptIn(preferenceAccountId);
  const savedAccountId = verifiedAccountId;
  const {
    aiAllowed: coachTaster,
    loading: quotaLoading,
    errored: quotaErrored,
    ready: quotaReady,
    refresh: refreshQuota,
  } = useRunQuota();
  const canUseCoach = hasCoachPlan || coachTaster;
  const panelId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const [loadingMode, setLoadingMode] = useState<LearnerAiMode | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [response, setResponse] = useState<LearningAiResult | null>(null);
  const [hints, setHints] = useState<LearningAiResult[]>([]);
  // The newest answer of either kind. The audit list describes the request the
  // learner just made; deriving it as "last hint, else response" showed the old
  // hint's provider and quota after a later Quiz me or Review brief.
  const [latest, setLatest] = useState<LearningAiResult | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [wrongIndex, setWrongIndex] = useState(0);
  const [learnerNote, setLearnerNote] = useState('');
  const lastSentNote = useRef('');
  const [answerOpen, setAnswerOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const requestSequence = useRef(0);
  const pendingRequest = useRef<AbortController | null>(null);
  const lastAttempt = useRef<{
    mode: LearnerAiMode;
    trigger: HTMLButtonElement;
    hintLevel?: number;
  } | null>(null);
  const focusedRequest = useRef(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const clearGuidance = useCallback(() => {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    requestSequence.current += 1;
    setLoadingMode(null);
    setRequestError(null);
    setResponse(null);
    setHints([]);
    setLatest(null);
    setAnswerOpen(false);
    lastAttempt.current = null;
  }, []);
  const hasTestEvidence = Boolean(testEvidence && testEvidence.total > 0);
  const clampedWrongIndex =
    wrongAnswers.length === 0 ? 0 : Math.min(wrongIndex, wrongAnswers.length - 1);
  const selectedWrongAnswer = wrongAnswers[clampedWrongIndex];
  const evidenceKey = testEvidence
    ? `${testEvidence.passed}:${testEvidence.total}:${testEvidence.latest}`
    : '';
  const missKey = selectedWrongAnswer
    ? `${selectedWrongAnswer.questionId}:${selectedWrongAnswer.selectedChoiceIndex ?? 'none'}`
    : '';
  const previousEvidenceKey = useRef(evidenceKey);
  const previousMissKey = useRef(missKey);
  const availableActions = useMemo(
    () =>
      ACTIONS[context].filter((action) => {
        if (action.mode === 'wrong_answer_explanation' && wrongAnswers.length === 0) return false;
        if (action.mode === 'test_feedback' && !hasTestEvidence) return false;
        return true;
      }),
    [context, wrongAnswers.length, hasTestEvidence],
  );
  const availableDeepDives = useMemo(
    () => DEEP_DIVE_ACTIONS.filter((action) => action.contexts.includes(context)),
    [context],
  );

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open: answerOpen && !inlineAnswer,
    onClose: () => setAnswerOpen(false),
    align: 'left',
    placement: 'above',
    matchAnchorWidth: true,
    anchorRef: rootRef,
    gap: 8,
  });

  useEffect(() => {
    if (!answerOpen || (!pos && !inlineAnswer) || focusedRequest.current === focusRequest) return;
    panelRef.current?.focus({ preventScroll: inlineAnswer });
    focusedRequest.current = focusRequest;
  }, [answerOpen, focusRequest, inlineAnswer, panelRef, pos]);

  useLayoutEffect(() => {
    clearGuidance();
    setWrongIndex(0);
    // The note is about the item (and account) it was typed on; carrying it
    // over sent it along with the next item's request.
    setLearnerNote('');
    lastSentNote.current = '';
  }, [accountBlocked, accountScope, clearGuidance, context, item.contentVersion, item.id]);

  useLayoutEffect(() => {
    if (!optedIn) clearGuidance();
  }, [clearGuidance, optedIn]);

  useLayoutEffect(() => {
    const evidenceChanged = previousEvidenceKey.current !== evidenceKey;
    const missChanged = previousMissKey.current !== missKey;
    previousEvidenceKey.current = evidenceKey;
    previousMissKey.current = missKey;
    if (!evidenceChanged && !missChanged) return;

    const staleMode = (mode: LearnerAiMode | undefined) =>
      (evidenceChanged && usesTestEvidence(mode)) ||
      (missChanged && mode === 'wrong_answer_explanation');
    const activeStale = Boolean(pendingRequest.current && staleMode(lastAttempt.current?.mode));
    const responseStale = Boolean(response && staleMode(response.mode));
    if (activeStale) {
      pendingRequest.current?.abort();
      pendingRequest.current = null;
      requestSequence.current += 1;
      setLoadingMode(null);
    }
    if (responseStale) setResponse(null);
    if (latest && staleMode(latest.mode)) setLatest(null);
    if (activeStale || responseStale) {
      setRequestError(null);
      setAnswerOpen(false);
      lastAttempt.current = null;
    }
  }, [evidenceKey, latest, missKey, response]);

  useEffect(() => () => pendingRequest.current?.abort(), []);

  useEffect(() => {
    setWrongIndex((current) =>
      wrongAnswers.length === 0 ? 0 : Math.min(current, wrongAnswers.length - 1),
    );
  }, [wrongAnswers.length]);

  const run = async (
    mode: LearnerAiMode,
    trigger: HTMLButtonElement,
    hintLevel?: number,
    forceRefresh = false,
  ) => {
    if (accountBlocked) return;
    const trimmedNote = learnerNote.trim().slice(0, 320);
    if (
      !forceRefresh &&
      mode !== 'socratic_hint' &&
      response?.mode === mode &&
      !response.fallback &&
      lastSentNote.current === trimmedNote
    ) {
      triggerRef.current = trigger;
      setLatest(response);
      setAnswerOpen(true);
      setFocusRequest((current) => current + 1);
      return;
    }
    if (pendingRequest.current || quotaLoading || quotaErrored) return;
    if (!coachTaster && !requireAccount()) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    lastAttempt.current = { mode, trigger, ...(hintLevel === undefined ? {} : { hintLevel }) };
    lastSentNote.current = trimmedNote;
    triggerRef.current = trigger;
    const sequence = ++requestSequence.current;
    setLoadingMode(mode);
    setRequestError(null);
    setAnswerOpen(true);
    setFocusRequest((current) => current + 1);
    try {
      const prompt = promptFor(mode, selectedWrongAnswer, testEvidence, trimmedNote);
      const result = await requestLearningAi(
        createLearningAiRequest(mode, item.id, optedIn, {
          ...(prompt ? { prompt } : {}),
          ...(hintLevel != null ? { hintLevel } : {}),
          ...(forceRefresh ? { forceRefresh: true } : {}),
        }),
        {
          title: item.title,
          learningObjectives: item.learningObjectives,
          skillIds: item.skillIds,
          ...(testEvidence ? { testSummary: testEvidence } : {}),
        },
        { signal: controller.signal },
      );
      if (sequence !== requestSequence.current) return;
      setLatest(result);
      if (!result.fallback && result.historyId) {
        if (savedAccountId) {
          registerCoachHighlights({
            accountId: savedAccountId,
            item,
            historyId: result.historyId,
            text: result.text,
          });
        }
        setHistoryRefresh((current) => current + 1);
      }
      if (mode === 'socratic_hint') {
        setHints((current) => {
          const kept = current.filter((hint) => !hint.fallback);
          // A regenerated hint answers the same rung again: it replaces that
          // rung, or the ladder counted it as the next level and skipped one.
          return forceRefresh && kept.length > 0
            ? [...kept.slice(0, -1), result]
            : [...kept, result];
        });
      } else {
        setResponse(result);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (sequence === requestSequence.current) {
        setRequestError('Guidance could not load. Try the same action again.');
      }
    } finally {
      if (pendingRequest.current === controller) pendingRequest.current = null;
      if (sequence === requestSequence.current) {
        setLoadingMode(null);
        void refreshQuota?.();
      }
    }
  };

  const turnOff = () => {
    clearGuidance();
    setAiCoachOptIn(preferenceAccountId, false);
  };

  if (!optedIn) {
    return (
      <section className={cn('ai-coach ai-coach--off', compact && 'ai-coach--compact', className)}>
        <div className="ai-coach__off-icon" aria-hidden="true">
          <BrainCircuit />
        </div>
        <div className="ai-coach__off-copy">
          <strong>AI Coach is off</strong>
          <span>
            Optional cloud help grounded in published course content. Your code, notes, and
            reflections are never sent. Saved answers remain until you delete them below.
          </span>
        </div>
        <button
          type="button"
          className="ai-coach__enable"
          disabled={accountBlocked || quotaLoading || quotaErrored}
          onClick={() => {
            if (coachTaster || requireAccount()) setAiCoachOptIn(preferenceAccountId, true);
          }}
        >
          Enable
        </button>
        {quotaErrored ? (
          <button type="button" onClick={() => void refreshQuota?.()}>
            Retry availability
          </button>
        ) : null}
        {!needsSignIn && savedAccountId ? (
          <SavedGuidance
            key={`${accountScope}:${item.id}:${item.contentVersion}`}
            accountId={savedAccountId}
            item={item}
            refreshKey={historyRefresh}
          />
        ) : null}
      </section>
    );
  }

  const completedHints = hints.filter((hint) => !hint.fallback).length;
  const hintLevel = Math.min(3, completedHints + 1);
  const hasAnswer = hints.length > 0 || response !== null;
  const retryableFallback =
    latest?.fallback === true &&
    (latest.fallbackReason === 'unavailable' || latest.fallbackReason === 'not_grounded');
  let popoverTitle = 'AI Coach';
  if (loadingMode) popoverTitle = actionLabel(loadingMode);
  else if (latest?.mode === 'socratic_hint' || (!latest && hints.length > 0)) {
    popoverTitle = `Hint ${completedHints + (hints.at(-1)?.fallback ? 1 : 0)}`;
  } else if (latest) popoverTitle = actionLabel(latest.mode);
  else if (response) popoverTitle = actionLabel(response.mode);
  const renderAction = (action: CoachAction) => {
    const Icon = action.icon;
    return (
      <button
        key={action.mode}
        type="button"
        onClick={(event) => void run(action.mode, event.currentTarget)}
        disabled={accountBlocked || loadingMode != null || quotaLoading || quotaErrored}
        aria-expanded={
          answerOpen && (loadingMode === action.mode || response?.mode === action.mode)
        }
        aria-haspopup="dialog"
        {...(answerOpen ? { 'aria-controls': panelId } : {})}
      >
        {loadingMode === action.mode ? (
          <Loader2 className="ai-coach__spin" aria-hidden="true" />
        ) : (
          <Icon aria-hidden="true" />
        )}
        {action.label}
      </button>
    );
  };

  const answerPanel = (
    <div
      ref={panelRef}
      id={panelId}
      role={inlineAnswer ? 'region' : 'dialog'}
      tabIndex={-1}
      aria-label={popoverTitle}
      aria-live="polite"
      aria-busy={loadingMode != null}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setAnswerOpen(false);
        triggerRef.current?.focus();
      }}
      style={inlineAnswer ? undefined : panelStyle}
      className={cn(
        'ai-coach__popover',
        inlineAnswer && 'ai-coach__popover--inline',
        !inlineAnswer && !pos && 'ai-coach__popover--measuring',
        !inlineAnswer && pos && 'ai-coach__popover--visible',
      )}
    >
      <header className="ai-coach__popover-head">
        <div className="ai-coach__popover-title">
          <span className="ai-coach__popover-eyebrow">AI Coach</span>
          <strong>{popoverTitle}</strong>
        </div>
        <button
          type="button"
          className="ai-coach__popover-close"
          aria-label="Close coach response"
          onClick={() => {
            setAnswerOpen(false);
            triggerRef.current?.focus();
          }}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div className="ai-coach__popover-body nowheel">
        {loadingMode && !hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2 className="ai-coach__spin" aria-hidden="true" />
            Grounding guidance in this published item…
          </p>
        ) : null}
        {hints.map((hint, index) => (
          <CoachAnswer key={hint.requestId} result={hint} label={`Hint ${index + 1}`} item={item} />
        ))}
        {response ? (
          <CoachAnswer
            key={response.requestId}
            result={response}
            label={actionLabel(response.mode)}
            item={item}
          />
        ) : null}
        {loadingMode && hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2 className="ai-coach__spin" aria-hidden="true" />
            Updating guidance…
          </p>
        ) : null}
        {requestError ? (
          <p className="ai-coach__empty" role="alert">
            {requestError}
          </p>
        ) : null}
        {!loadingMode && (requestError || retryableFallback) && lastAttempt.current ? (
          <button
            type="button"
            className="ai-coach__retry"
            onClick={() => {
              const attempt = lastAttempt.current;
              if (attempt) void run(attempt.mode, attempt.trigger, attempt.hintLevel);
            }}
          >
            <RotateCcw aria-hidden="true" />
            Retry this guidance
          </button>
        ) : null}
        {!loadingMode && latest && !latest.fallback && lastAttempt.current ? (
          <button
            type="button"
            className="ai-coach__retry"
            onClick={() => {
              const attempt = lastAttempt.current;
              if (attempt) void run(attempt.mode, attempt.trigger, attempt.hintLevel, true);
            }}
          >
            <RotateCcw aria-hidden="true" />
            Generate a new answer · uses a reply
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <section ref={rootRef} className={cn('ai-coach', compact && 'ai-coach--compact', className)}>
      <header className="ai-coach__header">
        <span className="ai-coach__mark" aria-hidden="true">
          <BrainCircuit />
        </span>
        <div>
          <strong>AI Coach</strong>
          <span>
            <Cloud aria-hidden="true" /> Cloud help · sent when asked
          </span>
        </div>
        <button type="button" className="ai-coach__off-button" onClick={turnOff}>
          Turn off
        </button>
      </header>

      {context === 'checkpoint' && wrongAnswers.length > 1 ? (
        <label className="ai-coach__miss-select">
          <span>Explain</span>
          <select
            value={clampedWrongIndex}
            onChange={(event) => {
              clearGuidance();
              setWrongIndex(Number(event.target.value));
            }}
          >
            {wrongAnswers.map((answer, index) => (
              <option key={answer.questionId} value={index}>
                Question {answer.questionNumber}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="ai-coach__actions" aria-label="AI Coach actions">
        {context === 'problem' ? (
          <button
            type="button"
            onClick={(event) => void run('socratic_hint', event.currentTarget, hintLevel)}
            disabled={
              accountBlocked ||
              loadingMode != null ||
              quotaLoading ||
              quotaErrored ||
              completedHints >= 3
            }
            aria-expanded={answerOpen && (loadingMode === 'socratic_hint' || hints.length > 0)}
            aria-haspopup="dialog"
            {...(answerOpen ? { 'aria-controls': panelId } : {})}
          >
            {loadingMode === 'socratic_hint' ? (
              <Loader2 className="ai-coach__spin" aria-hidden="true" />
            ) : (
              <Lightbulb aria-hidden="true" />
            )}
            {completedHints === 0
              ? 'First hint'
              : completedHints < 3
                ? `Next hint · ${hintLevel}/3`
                : 'Hint ladder complete'}
          </button>
        ) : null}
        {availableActions.map(renderAction)}
      </div>

      <details className="ai-coach__deep-dives">
        <summary>More ways to learn</summary>
        <label className="ai-coach__learner-note">
          <span>Your explanation or question (optional, sent only when you click an action)</span>
          <input
            type="text"
            maxLength={320}
            value={learnerNote}
            onChange={(event) => setLearnerNote(event.target.value)}
            placeholder="e.g. Here is how I understand the invariant or edge case…"
          />
        </label>
        <div className="ai-coach__actions">{availableDeepDives.map(renderAction)}</div>
      </details>

      {!answerOpen && hasAnswer ? (
        <button
          type="button"
          className="ai-coach__reopen"
          onClick={(event) => {
            triggerRef.current = event.currentTarget;
            setAnswerOpen(true);
            setFocusRequest((current) => current + 1);
          }}
        >
          View recent guidance
        </button>
      ) : null}

      {quotaErrored ? (
        <div className="ai-coach__availability">
          <p className="ai-coach__empty">AI reply availability is temporarily unavailable.</p>
          <button type="button" onClick={() => void refreshQuota?.()}>
            Retry availability
          </button>
        </div>
      ) : !canUseCoach ? (
        <p className="ai-coach__empty">
          {needsSignIn
            ? 'Sign in to use AI Coach.'
            : quotaLoading || !quotaReady
              ? 'Checking AI reply availability…'
              : 'No AI replies are available right now. Get Pro for more.'}
        </p>
      ) : null}

      {canUseCoach && !loadingMode && !hasAnswer ? (
        <p className="ai-coach__empty">
          Choose a control when you want help. Nothing is sent automatically.
        </p>
      ) : null}

      {answerOpen && inlineAnswer ? answerPanel : null}
      {answerOpen && !inlineAnswer && typeof document !== 'undefined'
        ? createPortal(answerPanel, document.body)
        : null}

      {!needsSignIn && savedAccountId ? (
        <SavedGuidance
          key={`${accountScope}:${item.id}:${item.contentVersion}`}
          accountId={savedAccountId}
          item={item}
          refreshKey={historyRefresh}
        />
      ) : null}

      <details className="ai-coach__disclosure">
        <summary>
          <ShieldCheck aria-hidden="true" />
          Privacy, quota & audit
        </summary>
        <p>
          The server derives your identity and grounds responses from this published item. No full
          source code, raw output, notes, or reflection text is transmitted. A requested explanation
          sends only the stable question id and selected option index; test feedback sends aggregate
          pass counts. Successful answers are saved privately to your account, with a delete option
          above. Static guidance can be reused after access checks; personal feedback stays private.
          AI cannot publish, certify mastery, or grade high-stakes work.
        </p>
        <dl>
          <div>
            <dt>Policy</dt>
            <dd>{latest?.audit.policyVersion ?? 'learning-ai-v1'}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>{latest?.audit.provider ?? 'Not called'}</dd>
          </div>
          <div>
            <dt>Quota</dt>
            <dd>
              {latest?.quotaRemaining == null ? 'Available after request' : latest.quotaRemaining}
            </dd>
          </div>
          <div>
            <dt>Requested</dt>
            <dd>{readableAuditTime(latest?.audit.requestedAt)}</dd>
          </div>
        </dl>
      </details>
    </section>
  );
}

function CoachAnswer({
  result,
  label,
  item,
}: {
  result: LearningAiResult;
  label: string;
  item: Item;
}) {
  const fallback = fallbackLabel(result);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [pinned, setPinned] = useState(false);
  const [savedToScratch, setSavedToScratch] = useState(false);
  const [loggedToJournal, setLoggedToJournal] = useState(false);
  const canCopy = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.writeText);
  return (
    <article className="ai-coach__answer">
      <div className="ai-coach__answer-label">
        <span>
          {result.fallback ? <RotateCcw aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
          {label}
        </span>
        <div className="ai-coach__answer-tools">
          {fallback ? (
            <em>{fallback}</em>
          ) : result.cacheSource ? (
            <em>Reused guidance · no AI call</em>
          ) : (
            <em>Grounded response</em>
          )}
          <button
            type="button"
            aria-label={pinned ? `${label} pinned to board` : `Pin ${label} to board`}
            onClick={() => {
              addToIdeaBoard({ kind: 'problem', id: item.id, title: item.title }, { open: false });
              setPinned(true);
            }}
          >
            <Pin aria-hidden="true" />
            {pinned ? 'Pinned' : 'Pin to board'}
          </button>
          <button
            type="button"
            aria-label={savedToScratch ? `${label} saved to scratch` : `Save ${label} to scratch`}
            onClick={() => {
              createScratch({
                title: `AI Coach · ${label} · ${item.title}`,
                type: 'markdown',
                content: `# ${label} — ${item.title}\n\n${result.text}`,
                problemId: item.id,
                problemTitle: item.title,
                tags: ['ai-coach', result.mode],
              });
              setSavedToScratch(true);
            }}
          >
            <NotebookPen aria-hidden="true" />
            {savedToScratch ? 'Saved' : 'Save to scratch'}
          </button>
          <button
            type="button"
            data-testid="ai-coach-log-mistake-btn"
            aria-label={
              loggedToJournal
                ? `${label} logged to Mistake Journal`
                : `Log ${label} to Mistake Journal`
            }
            onClick={() => {
              if (loggedToJournal) return;
              const synthesized = synthesizeMistakePostmortem({
                title: `${item.title} · ${label}`,
                topic: item.skillIds?.[0] ?? item.courseId ?? '',
                symptom: result.text,
              });
              setLoggedToJournal(true);
              void createMistakeJournalEntry({
                sourceKind: 'problem',
                itemId: item.id,
                title: `${item.title} (${label})`,
                topic: synthesized.topic,
                rootCause: synthesized.rootCause,
                promptExcerpt: result.text.slice(0, 400),
                takeaway: synthesized.takeaway,
                confidence: synthesized.confidence,
              }).catch(() => {});
            }}
          >
            <Bug aria-hidden="true" />
            {loggedToJournal ? 'Logged to journal' : 'Log mistake'}
          </button>
          {canCopy ? (
            <button
              type="button"
              aria-label={copyStatus === 'idle' ? `Copy ${label}` : `${label} ${copyStatus}`}
              onClick={() => {
                const clipboard = navigator.clipboard;
                if (!clipboard) return;
                void clipboard
                  .writeText(result.text)
                  .then(() => setCopyStatus('copied'))
                  .catch(() => setCopyStatus('error'));
              }}
            >
              <Copy aria-hidden="true" />
              {copyStatus === 'copied' ? 'Copied' : copyStatus === 'error' ? 'Copy failed' : 'Copy'}
            </button>
          ) : null}
        </div>
      </div>
      <p>{result.text}</p>
      {result.fallback && result.fallbackReason === 'quota_exceeded' ? (
        <p
          data-testid="ai-coach-cloud-pro-note"
          className="mt-1.5 rounded border border-edge/60 bg-panel2/60 px-2.5 py-1.5 text-2xs text-ink3"
        >
          Showing instant local deterministic guidance · LinearBits Pro includes 20 daily Cloud AI
          Coach replies (or connect your own BYOK key in Profile → Integrations).
        </p>
      ) : null}
      {result.citations.length ? (
        <div className="ai-coach__citations" aria-label="Sources">
          <strong>Sources</strong>
          <ul>
            {result.citations.map((citation) => {
              const href = safeCitationHref(citation.url);
              return (
                <li key={citation.id}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {citation.title}
                    </a>
                  ) : (
                    <span>{citation.title}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
