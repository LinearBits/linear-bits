import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMcpToolsPref } from './useMcpToolsPref';
import { createPortal } from 'react-dom';
import {
  BookOpenIcon,
  BookOpenCheckIcon,
  BotIcon,
  BrainCircuitIcon,
  BugIcon,
  CalendarDaysIcon,
  CloudIcon,
  FlaskConicalIcon,
  GitCompareArrowsIcon,
  LightbulbIcon,
  ListChecksIcon,
  Loader2Icon,
  MessageCircleQuestionIcon,
  MessageSquareQuoteIcon,
  RotateCcwIcon,
  ScanSearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TimerIcon,
  WaypointsIcon,
  WorkflowIcon,
  XIcon,
} from 'lucide-react';
import type { Item } from '@/content/types';
import {
  createLearningAiRequest,
  requestLearningAi,
  type LearnerAiMode,
  type LearningAIConfirmedTool,
  type LearningAiResult,
} from '@/platform/api/learningAi';
import {
  actionLabel,
  countCompletedHints,
  mergeSocraticHintResult,
  readableAuditTime,
  toConfirmedTool,
} from './aiCoachPresentation';
import { CoachAnswer } from './CoachAnswer';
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
  /** Show answers inline instead of an anchored popup (for floating panels). */
  inlineAnswer?: boolean;
}

interface CoachAction {
  mode: Exclude<LearnerAiMode, 'socratic_hint'>;
  label: string;
  icon: typeof SparklesIcon;
}

const ACTIONS: Record<AiCoachContext, CoachAction[]> = {
  lesson: [
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestionIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
  problem: [
    { mode: 'test_feedback', label: 'Test feedback', icon: FlaskConicalIcon },
    { mode: 'quiz_me', label: 'Quiz me', icon: MessageCircleQuestionIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
  checkpoint: [
    { mode: 'wrong_answer_explanation', label: 'Explain a miss', icon: LightbulbIcon },
    { mode: 'review_brief', label: 'Review brief', icon: BookOpenCheckIcon },
  ],
};

const ALL_CONTEXTS: readonly AiCoachContext[] = ['lesson', 'problem', 'checkpoint'];
const DEEP_DIVE_ACTIONS: (CoachAction & { contexts: readonly AiCoachContext[] })[] = [
  {
    mode: 'concept_explanation',
    label: 'Explain simply',
    icon: BookOpenIcon,
    contexts: ALL_CONTEXTS,
  },
  {
    mode: 'worked_example',
    label: 'Walk through an example',
    icon: WorkflowIcon,
    contexts: ['lesson', 'problem'],
  },
  {
    mode: 'invariant_check',
    label: 'Find the invariant',
    icon: WaypointsIcon,
    contexts: ['problem'],
  },
  {
    mode: 'edge_case_probe',
    label: 'Explore edge cases',
    icon: ScanSearchIcon,
    contexts: ['problem'],
  },
  {
    mode: 'complexity_coach',
    label: 'Reason about complexity',
    icon: TimerIcon,
    contexts: ['problem'],
  },
  {
    mode: 'approach_compare',
    label: 'Compare approaches',
    icon: GitCompareArrowsIcon,
    contexts: ['problem'],
  },
  { mode: 'debug_strategy', label: 'Plan a debug pass', icon: BugIcon, contexts: ['problem'] },
  { mode: 'recall_drill', label: 'Recall drill', icon: ListChecksIcon, contexts: ALL_CONTEXTS },
  {
    mode: 'teach_back',
    label: 'Teach it back',
    icon: MessageSquareQuoteIcon,
    contexts: ALL_CONTEXTS,
  },
  { mode: 'study_plan', label: 'Next study steps', icon: CalendarDaysIcon, contexts: ALL_CONTEXTS },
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
  // The newest answer of either kind (for the audit list).
  const [latest, setLatest] = useState<LearningAiResult | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [wrongIndex, setWrongIndex] = useState(0);
  const [learnerNote, setLearnerNote] = useState('');
  const [useMcpTools, setUseMcpTools] = useMcpToolsPref();
  const lastSentNote = useRef('');
  const lastSentUseMcpTools = useRef(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const requestSequence = useRef(0);
  const pendingRequest = useRef<AbortController | null>(null);
  const lastAttempt = useRef<{
    mode: LearnerAiMode;
    trigger: HTMLButtonElement | null;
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
    lastSentUseMcpTools.current = false;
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
    trigger: HTMLButtonElement | null,
    hintLevel?: number,
    forceRefresh = false,
    confirmedTool?: LearningAIConfirmedTool,
  ) => {
    if (accountBlocked) return;
    const trimmedNote = learnerNote.trim().slice(0, 320);
    if (
      !confirmedTool &&
      !forceRefresh &&
      mode !== 'socratic_hint' &&
      response?.mode === mode &&
      !response.fallback &&
      lastSentNote.current === trimmedNote &&
      lastSentUseMcpTools.current === useMcpTools
    ) {
      if (trigger) triggerRef.current = trigger;
      setLatest(response);
      setAnswerOpen(true);
      setFocusRequest((current) => current + 1);
      return;
    }
    if (pendingRequest.current || quotaLoading || quotaErrored) return;
    if (!coachTaster && !requireAccount()) return;
    const controller = new AbortController();
    pendingRequest.current = controller;
    if (trigger) triggerRef.current = trigger;
    lastAttempt.current = {
      mode,
      trigger: trigger ?? triggerRef.current,
      ...(hintLevel === undefined ? {} : { hintLevel }),
    };
    lastSentNote.current = trimmedNote;
    lastSentUseMcpTools.current = useMcpTools;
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
          ...(useMcpTools || confirmedTool ? { useTools: true } : {}),
          ...(confirmedTool ? { confirmedTool } : {}),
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
        setHints((current) =>
          mergeSocraticHintResult(current, result, forceRefresh, confirmedTool),
        );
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

  const confirmToolAction = (
    mode: LearnerAiMode,
    tool: { source: string; name: string; arguments?: unknown },
    level?: number,
  ) =>
    void run(
      mode,
      lastAttempt.current?.trigger ?? triggerRef.current,
      level,
      false,
      toConfirmedTool(tool),
    );

  const turnOff = () => {
    clearGuidance();
    setAiCoachOptIn(preferenceAccountId, false);
  };

  if (!optedIn) {
    return (
      <section className={cn('ai-coach ai-coach--off', compact && 'ai-coach--compact', className)}>
        <div className="ai-coach__off-icon" aria-hidden="true">
          <BrainCircuitIcon />
        </div>
        <div className="ai-coach__off-copy">
          <strong>AI Coach is off</strong>
          <span>
            Optional cloud help grounded in published course content. Your code, notes, and
            reflections are never sent. Saved answers remain until you delete them below.
          </span>
        </div>
        <button
          tabIndex={accountBlocked || quotaLoading || quotaErrored ? -1 : 0}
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
          <button tabIndex={0} type="button" onClick={() => void refreshQuota?.()}>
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

  const completedHints = countCompletedHints(hints);
  const hintLevel = Math.min(3, completedHints + 1);
  const hasAnswer = hints.length > 0 || response !== null;
  const retryableFallback =
    latest?.fallback === true &&
    (latest.fallbackReason === 'unavailable' || latest.fallbackReason === 'not_grounded');
  let popoverTitle = 'AI Coach';
  if (loadingMode) popoverTitle = actionLabel(loadingMode);
  else if (latest?.mode === 'socratic_hint' || (!latest && hints.length > 0)) {
    const lastHint = hints.at(-1);
    popoverTitle = `Hint ${Math.min(3, completedHints + (lastHint?.fallback || lastHint?.pendingConfirmation ? 1 : 0))}`;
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
        tabIndex={0}
        {...(answerOpen ? { 'aria-controls': panelId } : {})}
      >
        {loadingMode === action.mode ? (
          <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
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
          tabIndex={0}
          type="button"
          className="ai-coach__popover-close"
          aria-label="Close coach response"
          onClick={() => {
            setAnswerOpen(false);
            triggerRef.current?.focus();
          }}
        >
          <XIcon aria-hidden="true" />
        </button>
      </header>
      <div className="ai-coach__popover-body nowheel">
        {loadingMode && !hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
            Grounding guidance in this published item…
          </p>
        ) : null}
        {hints.map((hint, index) => {
          const hintNumber = Math.min(3, countCompletedHints(hints.slice(0, index)) + 1);
          return (
            <CoachAnswer
              key={hint.requestId}
              result={hint}
              label={`Hint ${hintNumber}`}
              item={item}
              confirmDisabled={loadingMode != null}
              onConfirmTool={(tool) => confirmToolAction(hint.mode, tool, hintNumber)}
            />
          );
        })}
        {response ? (
          <CoachAnswer
            key={response.requestId}
            result={response}
            label={actionLabel(response.mode)}
            item={item}
            confirmDisabled={loadingMode != null}
            onConfirmTool={(tool) =>
              confirmToolAction(response.mode, tool, lastAttempt.current?.hintLevel)
            }
          />
        ) : null}
        {loadingMode && hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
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
            tabIndex={0}
            type="button"
            className="ai-coach__retry"
            onClick={() => {
              const attempt = lastAttempt.current;
              if (attempt) void run(attempt.mode, attempt.trigger, attempt.hintLevel);
            }}
          >
            <RotateCcwIcon aria-hidden="true" />
            Retry this guidance
          </button>
        ) : null}
        {!loadingMode && latest && !latest.fallback && lastAttempt.current ? (
          <button
            tabIndex={0}
            type="button"
            className="ai-coach__retry"
            onClick={() => {
              const attempt = lastAttempt.current;
              if (attempt) void run(attempt.mode, attempt.trigger, attempt.hintLevel, true);
            }}
          >
            <RotateCcwIcon aria-hidden="true" />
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
          <BrainCircuitIcon />
        </span>
        <div>
          <strong>AI Coach</strong>
          <span>
            <CloudIcon aria-hidden="true" /> Cloud help · sent when asked
          </span>
        </div>
        <button tabIndex={0} type="button" className="ai-coach__off-button" onClick={turnOff}>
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
            tabIndex={0}
            {...(answerOpen ? { 'aria-controls': panelId } : {})}
          >
            {loadingMode === 'socratic_hint' ? (
              <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
            ) : (
              <LightbulbIcon aria-hidden="true" />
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

      {!needsSignIn && savedAccountId ? (
        <label
          className="mt-2 flex items-start gap-2 rounded border border-edge/60 bg-panel2/40 px-2.5 py-2 text-2xs text-ink2"
          data-testid="ai-coach-mcp-tools-toggle"
        >
          <input
            type="checkbox"
            checked={useMcpTools}
            onChange={(event) => setUseMcpTools(event.target.checked)}
            className="mt-0.5 accent-amber-600"
          />
          <span>
            <strong className="inline-flex items-center gap-1 font-medium text-ink">
              <BotIcon className="size-3.5" aria-hidden="true" />
              Use LinearBits &amp; connected MCP tools
            </strong>
            <span className="block text-ink3">
              Read-only lookups run automatically; write actions ask for confirmation first.
            </span>
          </span>
        </label>
      ) : null}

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
          tabIndex={0}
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
          <button tabIndex={0} type="button" onClick={() => void refreshQuota?.()}>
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
          <ShieldCheckIcon aria-hidden="true" />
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
