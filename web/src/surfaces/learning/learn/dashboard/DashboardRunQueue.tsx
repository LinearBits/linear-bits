import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  CheckIcon,
  FlagIcon,
  GraduationCapIcon,
  SparklesIcon,
  type LucideProps,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { Meter } from '@linearbits/design/components';
import { microCodingLogo } from '@/content/microCodingLogos';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import { usePremiumFeature } from '@/surfaces/learning/learn/premium/premiumFeatures';
import { tokenCostLabel, useTokenPriceSheet, type TokenPriceSheet } from '@/hooks/tokenPriceSheet';
import {
  TOKEN_ACTION_CODE_RUN,
  TOKEN_ACTION_DEBUG_TRACE,
  TOKEN_ACTION_DOJO_SESSION,
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_ACTION_TIMED_ASSESSMENT,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import {
  requestFreePracticeStart,
  useFreePracticeTemplate,
} from '@/surfaces/learning/learn/plans/data/planTemplatesApi';
import { usePlanItemsAccess } from '@/surfaces/learning/learn/plans/planState/usePlanItemsAccess';
import { useWorkspaceNavigation } from '@/store/workspace';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { CityGuideMark } from '@/components/shared/CityGuideMark';
import type { CityGuideBadge } from './city/learnCityDistricts';
import { DashboardPlanPanel } from './DashboardPlanPanel';
import { interviewCountdown, interviewCountdownLabel } from './interviewCountdown';
import type { LearningInsights, LearningProfile } from './learningInsights';

export interface RunQueueStep {
  id: string;
  itemId?: string;
  icon: ComponentType<LucideProps>;
  eyebrow: string;
  /** BigO City guide who owns this step's district, when the item is on the map. */
  guide?: CityGuideBadge;
  title: string;
  detail?: string;
  minutes?: number;
  done?: boolean;
  /** No target to open — the node renders dashed and the CTA is disabled. */
  locked?: boolean;
  cta: { label: string; onClick: () => void } | null;
}

export interface RunQueueLeg {
  id: string;
  kind: 'course' | 'topic';
  title: string;
  completed: number;
  total: number;
  nextItemTitle?: string;
  onContinue?: () => void;
  onMap: () => void;
}

function LegIcon({ legId, kind }: { legId: string; kind: RunQueueLeg['kind'] }) {
  const BrandLogo = microCodingLogo(legId);
  if (BrandLogo) return <BrandLogo aria-hidden="true" />;
  return kind === 'course' ? (
    <GraduationCapIcon aria-hidden="true" />
  ) : (
    <BookOpenIcon aria-hidden="true" />
  );
}

/**
 * Plain-language eyebrows for the mission steps. The mission model's own
 * eyebrows ("Memory repair", "Build range") stay untouched in learningInsights;
 * this surface renames them at render time only.
 */
const STEP_EYEBROWS: Record<string, string> = {
  resume: 'Pick up where you left off',
  'mission-review': 'Review',
  'mission-repair': 'Fix',
  'mission-advance': 'New ground',
};

function stepState(step: RunQueueStep, activeId: string | null): string {
  if (step.done) return 'done';
  if (step.locked) return 'locked';
  return step.id === activeId ? 'active' : 'queued';
}

function stateText(state: string, hasCta: boolean): string {
  if (state === 'done') return 'completed';
  if (state === 'active') return 'up next';
  // A locked step WITH a CTA is withheld, not missing — the click opens the
  // standard sign-in/upgrade path, and the label must not deny that.
  if (state === 'locked') return hasCta ? 'locked — unlock to open' : 'locked — no item available';
  return 'queued';
}

/**
 * Free-plan row: the one plan a non-Pro account can practise end to end.
 *
 * Rendered for anyone without the `plans` entitlement — guests included, since
 * signing in is what turns the row into a full plan. Subscribers never see it:
 * their queue should not advertise a subset of what they already have.
 *
 * The Plans surface performs the start (it is the one place that knows whether
 * the learner already has a copy), so the click records the intent and
 * navigates rather than creating anything here.
 */
const EMPTY_IDS: readonly string[] = [];

/**
 * Detail line for the free-practice row. Learning actions are unpriced since
 * migration 270, so this is only the plan size unless the server prices a
 * problem again; then it names every action the server actually prices.
 */
export function freePracticePriceDetail(sheet: TokenPriceSheet, problemCount: number): string {
  const plan = `Start with this ${problemCount}-problem plan.`;
  const problem = sheet.rows.find((row) => row.actionKey === TOKEN_ACTION_PROBLEM_UNLOCK)?.cost;
  if (!sheet.live || typeof problem !== 'number' || problem <= 0) return plan;
  const priced = (actionKey: string, phrase: (cost: number) => string) => {
    const cost = sheet.rows.find((row) => row.actionKey === actionKey)?.cost;
    return typeof cost === 'number' && cost > 0 ? phrase(cost) : '';
  };
  const prices = [
    `${tokenCostLabel(problem)} ${problem === 1 ? 'opens' : 'open'} a whole problem`,
    priced(
      TOKEN_ACTION_CODE_RUN,
      (cost) => `${tokenCostLabel(cost)} ${cost === 1 ? 'runs' : 'run'} your code`,
    ),
    priced(
      TOKEN_ACTION_DOJO_SESSION,
      (cost) => `${tokenCostLabel(cost)} ${cost === 1 ? 'starts' : 'start'} a Recall Dojo`,
    ),
    priced(
      TOKEN_ACTION_DEBUG_TRACE,
      (cost) => `${tokenCostLabel(cost)} ${cost === 1 ? 'steps' : 'step'} through a debug session`,
    ),
    priced(
      TOKEN_ACTION_TIMED_ASSESSMENT,
      (cost) => `${tokenCostLabel(cost)} ${cost === 1 ? 'starts' : 'start'} a timed assessment`,
    ),
  ].filter((part) => part.length > 0);
  const allowance =
    sheet.allowance > 0
      ? `, and every account gets ${sheet.allowance.toLocaleString('en-US')} tokens a month`
      : '';
  return `${prices.join(', ')}${allowance}. ${plan}`;
}

function FreePracticeRow() {
  const runtime = useAppRuntime();
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const freeSet = useFreeSetConfig();
  const { allowed, resolved } = usePremiumFeature('plans');
  const { template } = useFreePracticeTemplate();
  const { openCount, lockedCount, signInUnlocks } = usePlanItemsAccess(
    template?.itemIds ?? EMPTY_IDS,
  );
  const { enterPlans } = useWorkspaceNavigation();
  // Prices come only from the server; an empty sheet means nothing is priced.
  const sheet = useTokenPriceSheet();

  // `resolved` holds the row back while entitlements settle: flashing a free
  // offer at a paying subscriber is worse than showing it a beat late.
  if (!freeSet.enabled || !resolved || allowed || !template || template.problemCount === 0) {
    return null;
  }

  return (
    <li className="learn-runq__step learn-runq__step--waypoint" data-road="ahead">
      <span className="learn-runq__node learn-runq__node--waypoint" aria-hidden="true">
        <SparklesIcon />
      </span>
      <div className="learn-runq__body">
        <p className="learn-runq__eyebrow">Free practice</p>
        <h3 className="learn-runq__title">{template.title}</h3>
        <p className="learn-runq__detail">
          {lockedCount > 0 && signInUnlocks
            ? // The plan now keeps its locked steps, so name both halves: what
              // opens right now, and what an account adds.
              `${countLabel(openCount, 'problem')} open now — sign in free to unlock the other ${lockedCount} of ${template.problemCount}.`
            : planUnconfirmed
              ? 'We could not confirm your plan just now. Nothing was charged.'
              : freePracticePriceDetail(sheet, template.problemCount)}
        </p>
      </div>
      <button
        tabIndex={0}
        type="button"
        className="learn-runq__jump"
        onClick={() => {
          requestFreePracticeStart(runtime);
          enterPlans();
        }}
      >
        Start the free Practice set
      </button>
    </li>
  );
}

/**
 * The Line: today's session as one ordered, stateful sequence that ends at a
 * visible destination — interview day. Everything here is a verb; readings
 * live on the Board. The connector splits at the active node: solid behind
 * you, dashed road ahead.
 */
/** Scroll target for on-page CTAs that mean "the work is in the queue above". */
const RUN_QUEUE_ID = 'learn-runq';

export function DashboardRunQueue({
  steps,
  legs,
  waypoint,
  daysToInterview,
  hasInterviewDate,
  profile,
  insights,
  weeklyGoal,
  copyState,
  planOpenRequest = 0,
  compact = false,
  onUpdateProfile,
  onWeeklyGoalChange,
  onCopyCoachBrief,
}: {
  steps: RunQueueStep[];
  legs: RunQueueLeg[];
  /** Rehearsal guidance row; present only in the rehearsal/sprint phases. */
  waypoint: { guidance: string; onEnterPlans: () => void } | null;
  daysToInterview: number | null;
  hasInterviewDate: boolean;
  profile: LearningProfile;
  insights: Pick<LearningInsights, 'phase' | 'coachBrief' | 'coachAgenda' | 'todayMinutes'>;
  weeklyGoal: number;
  copyState: 'idle' | 'copied' | 'failed';
  /** Bumped by the header's no-date chip: opens the plan editor and moves focus into it. */
  planOpenRequest?: number;
  compact?: boolean;
  onUpdateProfile: (next: Partial<LearningProfile>) => void;
  onWeeklyGoalChange: (value: number) => void;
  onCopyCoachBrief: () => void;
}) {
  const [planOpen, setPlanOpen] = useState(false);
  const [fullQueueOpen, setFullQueueOpen] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [readyOnly, setReadyOnly] = useState(false);
  const destRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!planOpenRequest) return;
    setPlanOpen(true);
    // Focus lands after the panel has rendered, so the date field exists.
    const timer = window.setTimeout(() => {
      const dest = destRef.current;
      if (dest && typeof dest.scrollIntoView === 'function') {
        dest.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      document
        .getElementById('learn-runq-plan')
        ?.querySelector<HTMLInputElement>('input[type="date"]')
        ?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [planOpenRequest]);
  const doneCount = steps.filter((step) => step.done).length;
  const activeId = steps.find((step) => !step.done && !step.locked)?.id ?? null;
  const activeIndex = steps.findIndex((step) => step.id === activeId);
  const canFilter = doneCount > 0 && doneCount < steps.length;
  const ready = steps.filter((step) => !step.done && !step.locked && step.cta);
  const readyMinutes = ready.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
  const canFilterReady = ready.length > 0 && ready.length < steps.length;
  const filterReady = readyOnly && canFilterReady;
  const queue = steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) =>
      filterReady ? !step.done && !step.locked && step.cta : !canFilter || !hideDone || !step.done,
    );
  const previewSize = Math.max(3, queue.findIndex(({ step }) => step.id === activeId) + 1);
  const visibleCount = compact && !fullQueueOpen && !filterReady ? previewSize : queue.length;
  const moreAvailable =
    compact && !filterReady && (queue.length > previewSize || legs.length > 0 || waypoint != null);
  // Steps at or before the active node sit on the travelled road; everything
  // after it (legs, waypoint, destination included) is the dashed road ahead.
  const road = (index: number): 'behind' | 'ahead' =>
    activeIndex === -1 || index <= activeIndex ? 'behind' : 'ahead';

  const countdown = interviewCountdown(daysToInterview, 'headline');

  const sequence = (
    <ol
      id={RUN_QUEUE_ID}
      className="learn-runq"
      aria-label={`Today, ${doneCount} of ${countLabel(steps.length, 'step')} complete`}
    >
      {queue.slice(0, visibleCount).map(({ step, index }) => {
        const state = stepState(step, activeId);
        const StepIcon = step.icon;
        const active = state === 'active';
        return (
          <li
            key={step.id}
            className="learn-runq__step"
            data-state={state}
            data-road={road(index)}
            {...(active ? { 'aria-current': 'step' } : {})}
          >
            <span className="learn-runq__node" aria-hidden="true">
              {state === 'done' ? <CheckIcon /> : <span>{index + 1}</span>}
            </span>
            <div className="learn-runq__body">
              <div className="learn-runq__eyebrow">
                <StepIcon aria-hidden="true" />
                {STEP_EYEBROWS[step.id] ?? step.eyebrow}
                {step.guide ? (
                  <span className="learn-runq__guide">
                    <CityGuideMark guideId={step.guide.guideId} size="sm" />
                    <b>{step.guide.name}</b> · {step.guide.place}
                  </span>
                ) : null}
                {step.minutes != null ? (
                  <bdi dir="ltr" className="learn-runq__minutes">
                    {step.minutes} min
                  </bdi>
                ) : null}
                <span className="sr-only">, {stateText(state, step.cta !== null)}</span>
              </div>
              <h3 className="learn-runq__title" dir="auto">
                {step.title}
              </h3>
              {step.itemId && (
                <CompanyInterviewTags
                  problem={step.itemId}
                  compact
                  maxVisible={2}
                  className="mt-1.5"
                />
              )}
              {step.detail ? (
                <p className="learn-runq__detail" dir="auto">
                  {step.detail}
                </p>
              ) : null}
            </div>
            {active && step.cta ? (
              <button
                tabIndex={0}
                type="button"
                className="learn-runq__start"
                onClick={step.cta.onClick}
              >
                {step.cta.label} <ArrowRightIcon aria-hidden="true" />
              </button>
            ) : null}
            {!active && step.cta && state !== 'done' ? (
              // Not disabled when locked: a cta on a locked step IS the unlock
              // action (sign-in / upgrade); steps with nothing to open carry
              // cta: null and render no button at all.
              <button
                tabIndex={0}
                type="button"
                className="learn-runq__jump"
                onClick={step.cta.onClick}
              >
                {step.cta.label}
              </button>
            ) : null}
            {state === 'done' && step.cta ? (
              <button
                tabIndex={0}
                type="button"
                className="learn-runq__jump"
                onClick={step.cta.onClick}
              >
                Revisit
              </button>
            ) : null}
          </li>
        );
      })}

      {moreAvailable ? (
        <li className="learn-runq__step learn-runq__step--expand" data-road="ahead">
          <span className="learn-runq__node learn-runq__node--leg" aria-hidden="true">
            ···
          </span>
          <button
            tabIndex={0}
            type="button"
            className="learn-runq__expand"
            aria-expanded={fullQueueOpen}
            onClick={() => setFullQueueOpen((open) => !open)}
          >
            {fullQueueOpen ? 'Show less' : 'See full plan'}
            {!fullQueueOpen ? (
              <span>
                {queue.length > visibleCount
                  ? `${countLabel(queue.length - visibleCount, 'more step')} ${legs.length > 0 ? '· topic and course paths' : ''}`
                  : legs.length
                    ? 'Topic and course paths'
                    : 'Coming up'}
              </span>
            ) : null}
          </button>
        </li>
      ) : null}

      {!filterReady &&
        (!compact || fullQueueOpen ? legs : []).map((leg) => (
          <li
            key={`${leg.kind}:${leg.id}`}
            className="learn-runq__step learn-runq__step--leg"
            data-road="ahead"
          >
            <span className="learn-runq__node learn-runq__node--leg" aria-hidden="true">
              <LegIcon legId={leg.id} kind={leg.kind} />
            </span>
            <div className="learn-runq__body">
              <p className="learn-runq__eyebrow">
                {leg.kind === 'course' ? 'Course' : 'Topic path'}
                <bdi dir="ltr" className="learn-runq__minutes">
                  {leg.completed}/{leg.total}
                </bdi>
                <span className="sr-only">, queued</span>
              </p>
              <h3 className="learn-runq__title">{leg.title}</h3>
              <div className="learn-runq__leg-meter">
                <Meter
                  value={leg.completed}
                  max={leg.total}
                  tone="good"
                  height={7}
                  label={`${leg.title} progress`}
                />
                {leg.nextItemTitle ? (
                  <p className="learn-runq__detail">Next: {leg.nextItemTitle}</p>
                ) : null}
              </div>
            </div>
            <span className="learn-runq__leg-actions">
              {leg.onContinue ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="learn-runq__jump"
                  onClick={leg.onContinue}
                >
                  Continue
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                className="learn-runq__jump learn-runq__jump--quiet"
                onClick={leg.onMap}
              >
                Map
              </button>
            </span>
          </li>
        ))}

      {!filterReady ? <FreePracticeRow /> : null}

      {waypoint && !filterReady && (!compact || fullQueueOpen) ? (
        <li className="learn-runq__step learn-runq__step--waypoint" data-road="ahead">
          <span className="learn-runq__node learn-runq__node--waypoint" aria-hidden="true">
            <FlagIcon />
          </span>
          <div className="learn-runq__body">
            <p className="learn-runq__eyebrow">Coming up</p>
            <p className="learn-runq__detail">{waypoint.guidance}</p>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="learn-runq__jump"
            onClick={waypoint.onEnterPlans}
          >
            Open Practice
          </button>
        </li>
      ) : null}

      <li
        ref={destRef}
        className="learn-runq__step learn-runq__step--destination"
        data-road="ahead"
        data-promoted={hasInterviewDate ? undefined : 'true'}
      >
        <span className="learn-runq__node learn-runq__node--destination" aria-hidden="true" />
        <div className="learn-runq__dest">
          <div className="learn-runq__dest-head">
            <div>
              <p className="learn-runq__eyebrow">Your target</p>
              <p
                className="learn-runq__countdown"
                aria-label={interviewCountdownLabel(daysToInterview)}
              >
                {countdown}
              </p>
              <p className="learn-runq__detail">
                {hasInterviewDate
                  ? insights.phase.label
                  : 'Set a date and the schedule paces itself toward it.'}
              </p>
            </div>
            <button
              tabIndex={0}
              type="button"
              className={
                hasInterviewDate ? 'learn-runq__jump' : 'learn-runq__jump learn-runq__jump--primary'
              }
              aria-expanded={planOpen}
              aria-controls="learn-runq-plan"
              onClick={() => setPlanOpen((open) => !open)}
            >
              {hasInterviewDate ? 'Adjust target' : 'Set your interview date'}
            </button>
          </div>
          {planOpen ? (
            <div id="learn-runq-plan" className="learn-runq__plan">
              <DashboardPlanPanel
                days={daysToInterview}
                profile={profile}
                insights={insights}
                weeklyGoal={weeklyGoal}
                copyState={copyState}
                onUpdateProfile={onUpdateProfile}
                onWeeklyGoalChange={onWeeklyGoalChange}
                onCopyCoachBrief={onCopyCoachBrief}
              />
            </div>
          ) : null}
        </div>
      </li>
    </ol>
  );
  if (!steps.length) return sequence;
  return (
    <>
      <div className="learn-runq-filter">
        <div className="learn-runq-filter__progress">
          <Meter
            value={doneCount}
            max={steps.length}
            height={5}
            tone="good"
            label="Daily practice progress"
          />
          <bdi dir="ltr">
            {doneCount} / {steps.length}
          </bdi>
        </div>
        {readyMinutes > 0 ? (
          <bdi dir="ltr">
            {readyMinutes} min{ready.some((step) => !step.minutes) ? '+' : ''} left
          </bdi>
        ) : null}
        {canFilterReady ? (
          <button
            tabIndex={0}
            type="button"
            aria-controls={RUN_QUEUE_ID}
            aria-pressed={filterReady}
            onClick={() => {
              setReadyOnly(!filterReady);
              setHideDone(false);
            }}
          >
            Ready now ({ready.length})
          </button>
        ) : null}
        {canFilter && !filterReady ? (
          <button
            tabIndex={0}
            type="button"
            aria-controls={RUN_QUEUE_ID}
            aria-pressed={hideDone}
            onClick={() => setHideDone((value) => !value)}
          >
            <CheckIcon aria-hidden size={14} />
            Hide completed
          </button>
        ) : null}
      </div>
      {sequence}
    </>
  );
}
