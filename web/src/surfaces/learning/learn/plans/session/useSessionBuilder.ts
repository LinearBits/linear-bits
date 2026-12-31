import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SessionDraft } from '@linearbits/shared';
import { useAuth } from '@/platform/session/authContext';
import { useCatalog } from '@/content/catalogLive';
import { SESSION_BUDGET_MAX, SESSION_BUDGET_MIN } from '@/domain/learn/sessionGenerator';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { usePlan } from '../PlanContext';
import { generateLocalSession } from '../data/planRepository';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { GenerateSessionParams } from '../data/sessionApi';
import type { PrepPlan } from '../data/prepPlansApi';
import { learnErrors } from '@/lib/errors/learnErrors';
import { reportCrash } from '@/lib/telemetry/crashReporter';

type SessionPhase = 'idle' | 'generating' | 'preview' | 'saving' | 'error';
export type SessionSource = 'api' | 'local';
/** Which step failed — a generate failure hides the draft; a save failure keeps it. */
type SessionErrorKind = import('@/lib/errors/learnErrors').SessionErrorKind;

export const SESSION_BUDGET_PRESETS = [15, 30, 45, 60, 90] as const;
export const SESSION_BUDGET_STEP = 5;
const DEFAULT_BUDGET = 30;

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Local-date stamp for the daily seed, e.g. "2026-07-24". */
export function sessionSeedDate(now: Date): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

/** Plan title for a saved session, e.g. "30-min session · Jul 24". */
export function sessionPlanTitle(budgetMinutes: number, now: Date): string {
  return `${budgetMinutes}-min session · ${MONTH_ABBR[now.getMonth()]} ${now.getDate()}`;
}

export interface SessionBuilderCallbacks {
  /**
   * Fires after "Save as plan" persists the generated session. May be async —
   * the builder awaits it before re-enabling the preview so a slow page-side
   * navigation can't be interrupted by a second click.
   */
  onPlanCreated?: (plan: PrepPlan) => void | Promise<void>;
  /** Fires after "Start now" persists the plan — the page opens the problem body. */
  onStartRun?: (plan: PrepPlan) => void | Promise<void>;
}

export interface SessionBuilderApi {
  phase: SessionPhase;
  /** Minutes, clamped to [15, 120]. */
  budget: number;
  setBudget: (minutes: number) => void;
  /** Selected focus category ids (empty = no focus filter). */
  focus: string[];
  toggleFocus: (categoryId: string) => void;
  clearFocus: () => void;
  draft: SessionDraft | null;
  error: string | null;
  /** Which step the current `error` belongs to (null when there is no error). */
  errorKind: SessionErrorKind | null;
  /** Where the current draft came from — 'local' shows the on-device hint. */
  source: SessionSource;
  generate: () => Promise<void>;
  /** New seed (regen counter bump), same selections. */
  regenerate: () => Promise<void>;
  /** Persist the draft as a plan and hand it to `onStartRun`. */
  startNow: () => Promise<void>;
  /** Persist the draft as a plan and hand it to `onPlanCreated`. */
  saveAsPlan: () => Promise<void>;
  /** Back to the form, keeping budget/focus selections. */
  reset: () => void;
}

/**
 * State machine behind the "Today's session" hero. Generation routes through
 * the plan repository (server generator when entitled); a null/failed cloud
 * response falls back to the client generator so the builder keeps working
 * offline. Seeds are `${profileId|guest}:${yyyy-mm-dd}:${regenCount}` so the
 * same day regenerates the same draft until the user shuffles.
 */
export function useSessionBuilder(callbacks: SessionBuilderCallbacks = {}): SessionBuilderApi {
  const { userId, isAnonymous, identityEpoch } = useAuth();
  const plan = usePlan();
  const repo = plan.repo;
  const audience = useMemo(
    () => ({ userId, isAnonymous, identityEpoch, repo }),
    [userId, isAnonymous, identityEpoch, repo],
  );
  const audienceRef = useRef<object | null>(audience);
  audienceRef.current = audience;
  useEffect(() => {
    audienceRef.current = audience;
    return () => {
      if (audienceRef.current === audience) audienceRef.current = null;
    };
  }, [audience]);
  const { catalog } = useCatalog();
  // Latest-ref so inline callback objects don't churn startNow/saveAsPlan identities.
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  // Review-driven session slots are a signed-in continuity surface; the
  // local generator falls back to its gate mirror, but a React answer here
  // keeps local and cloud generation on the same verdict. While unresolved,
  // keep current behavior (allowed) like every other read gate — an account
  // generating before identity resolves must not silently lose review slots,
  // and the cloud generator re-derives the truth server-side anyway.
  const memorization = useMemorizationEntitlement();
  const memorizationAllowedRef = useRef(memorization.allowed || !memorization.resolved);
  memorizationAllowedRef.current = memorization.allowed || !memorization.resolved;
  // Same ref pattern as the memorization gate: the generator runs inside an
  // async callback, so it needs the latest predicate rather than the one
  // captured when the callback was created.
  const isPracticeBlocked = useIsPracticeBlocked();
  const isPracticeBlockedRef = useRef(isPracticeBlocked);
  isPracticeBlockedRef.current = isPracticeBlocked;

  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [budget, setBudgetState] = useState(DEFAULT_BUDGET);
  const [focus, setFocus] = useState<string[]>([]);
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<SessionErrorKind | null>(null);
  const [source, setSource] = useState<SessionSource>(repo.kind === 'cloud' ? 'api' : 'local');
  const [stateAudience, setStateAudience] = useState(audience);
  // Hide the previous learner's preview during the render before reset takes effect.
  const audienceReady = stateAudience === audience;

  const regenCountRef = useRef(0);
  /** Params of the most recent generate request — the local-generation fallback. */
  const lastParamsRef = useRef<GenerateSessionParams | null>(null);
  /** Server's provenance echo for the current draft (null for local drafts). */
  const serverParamsRef = useRef<GenerateSessionParams | null>(null);
  /** The plan already created for the current draft — reused so a repeat
   *  Start-now/Save-as-plan click delivers the same plan instead of re-creating. */
  const createdRef = useRef<{ draft: SessionDraft; plan: PrepPlan } | null>(null);
  /** Synchronous in-flight latch — blocks a re-create before `create` resolves. */
  const savingRef = useRef<object | null>(null);
  /** Repo + account the builder state belongs to. The cloud repo is one
   *  singleton for every account, so the user id is part of the identity. */
  const identityRef = useRef({ repo, userId });

  useEffect(() => {
    if (audienceReady) return;
    lastParamsRef.current = null;
    serverParamsRef.current = null;
    createdRef.current = null;
    regenCountRef.current = 0;
    savingRef.current = null;
    setPhase('idle');
    setBudgetState(DEFAULT_BUDGET);
    setFocus([]);
    setDraft(null);
    setError(null);
    setErrorKind(null);
    setSource(repo.kind === 'cloud' ? 'api' : 'local');
    setStateAudience(audience);
  }, [audience, audienceReady, repo.kind]);

  const setBudget = useCallback((minutes: number) => {
    setBudgetState(Math.min(SESSION_BUDGET_MAX, Math.max(SESSION_BUDGET_MIN, Math.floor(minutes))));
  }, []);

  const toggleFocus = useCallback((categoryId: string) => {
    setFocus((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId],
    );
  }, []);

  const clearFocus = useCallback(() => setFocus([]), []);

  const runGenerate = useCallback(
    async (regen: number) => {
      if (!audienceReady || audienceRef.current !== audience) return;
      const seed = `${userId ?? 'guest'}:${sessionSeedDate(new Date())}:${regen}`;
      const params: GenerateSessionParams = {
        budgetMinutes: budget,
        ...(focus.length > 0 ? { focusCategories: [...focus] } : {}),
        seed,
      };
      lastParamsRef.current = params;
      setPhase('generating');
      setError(null);
      setErrorKind(null);
      let next: SessionDraft | null = null;
      let serverParams: GenerateSessionParams | null = null;
      let from: SessionSource = repo.kind === 'cloud' ? 'api' : 'local';
      const localOptions = {
        memorizationAllowed: memorizationAllowedRef.current,
        isPracticeBlocked: isPracticeBlockedRef.current,
      };
      try {
        const result = await repo.generate(params, localOptions);
        if (result) {
          next = result.draft;
          serverParams = result.generationParams ?? null;
        }
      } catch {
        next = null;
      }
      if (audienceRef.current !== audience) return;
      if (next == null && repo.kind === 'cloud') {
        // Offline or server error — the client generator keeps the flow alive.
        from = 'local';
        serverParams = null;
        try {
          next = generateLocalSession(params, localOptions);
        } catch {
          next = null;
        }
      }
      // A newer generate superseded this one while awaiting — drop the result.
      if (audienceRef.current !== audience || lastParamsRef.current !== params) return;
      if (next == null) {
        setError(learnErrors.session.generateFailed);
        setErrorKind('generate');
        setPhase('error');
        return;
      }
      // Fresh draft — retire any plan latched to the previous one.
      createdRef.current = null;
      serverParamsRef.current = serverParams;
      setDraft(next);
      setSource(from);
      setPhase('preview');
    },
    [audience, audienceReady, budget, focus, repo, userId],
  );

  const generate = useCallback(() => runGenerate(regenCountRef.current), [runGenerate]);

  const regenerate = useCallback(() => {
    regenCountRef.current += 1;
    return runGenerate(regenCountRef.current);
  }, [runGenerate]);

  const createFromDraft = useCallback(
    async (deliver: (created: PrepPlan) => void | Promise<void>) => {
      if (!audienceReady || audienceRef.current !== audience) return;
      const current = draft;
      if (!current || current.items.length === 0) return;
      if (savingRef.current === audience) return;
      savingRef.current = audience;
      // Reuse the plan for this draft when a failed open is retried.
      const latched = createdRef.current;
      if (latched && latched.draft === current) {
        try {
          setPhase('saving');
          setError(null);
          setErrorKind(null);
          await deliver(latched.plan);
          if (audienceRef.current !== audience) return;
          setPhase('preview');
        } catch (err) {
          if (audienceRef.current !== audience) return;
          reportCrash(err, {
            where: 'session-plan-deliver',
            extra: { items: current.items.length, repo: repo.kind },
          });
          setError(learnErrors.session.openFailed);
          setErrorKind('save');
          setPhase('preview');
        } finally {
          if (savingRef.current === audience) savingRef.current = null;
        }
        return;
      }
      try {
        // The server may draft items the client catalog can't open yet; never
        // create a plan pointing at unopenable items.
        const missingIds = current.items
          .map((item) => item.itemId)
          .filter((itemId) => catalog.getItem(itemId) == null);
        if (missingIds.length > 0) {
          setError(
            `Couldn't save the session. These problems aren't in the catalog: ${missingIds.join(', ')}.`,
          );
          setErrorKind('save');
          setPhase('preview');
          return;
        }
        const resolvedIds = current.items.map((item) => item.itemId);
        // Prefer the server's provenance echo; fall back to the request params.
        const params = serverParamsRef.current ?? lastParamsRef.current;
        setPhase('saving');
        setError(null);
        setErrorKind(null);
        const identity = identityRef.current;
        const created = await repo.create(
          sessionPlanTitle(current.budgetMinutes, new Date()),
          resolvedIds,
          { origin: 'generated', ...(params ? { generationParams: params } : {}) },
        );
        // Signed out or switched accounts mid-create: the builder was reset and
        // the plan is the previous learner's — hand it to nobody.
        if (identityRef.current !== identity) return;
        createdRef.current = { draft: current, plan: created };
        // Stay in 'saving' until the page-side continuation (load → navigate)
        // settles so the preview buttons don't re-enable mid-navigation.
        await deliver(created);
        if (audienceRef.current !== audience) return;
        setPhase('preview');
      } catch (err) {
        if (audienceRef.current !== audience) return;
        // `deliver` runs inside this try, so a throw from the load-then-navigate
        // continuation lands in a catch labelled "save failed" even though the
        // plan was created — an orphaned plan and a wrong message, seen by
        // nothing else. The latch is set only after a successful create, so it
        // separates that client bug from a create failure, which platformClient
        // already reports (5xx/network) or the learner simply retries.
        if (createdRef.current?.draft === current) {
          reportCrash(err, {
            where: 'session-plan-deliver',
            extra: { items: current.items.length, repo: repo.kind },
          });
          setError(learnErrors.session.openFailed);
          setErrorKind('save');
          setPhase('preview');
          return;
        }
        // Save-specific failure: keep the draft on screen so the retry (the same
        // Start-now/Save-as-plan action) re-attempts the save, not a regenerate.
        setError(learnErrors.session.saveFailed);
        setErrorKind('save');
        setPhase('preview');
      } finally {
        if (savingRef.current === audience) savingRef.current = null;
      }
    },
    [audience, audienceReady, draft, repo, catalog],
  );

  const startNow = useCallback(
    () => createFromDraft((created) => callbacksRef.current.onStartRun?.(created)),
    [createFromDraft],
  );

  const saveAsPlan = useCallback(
    () => createFromDraft((created) => callbacksRef.current.onPlanCreated?.(created)),
    [createFromDraft],
  );

  const reset = useCallback(() => {
    if (!audienceReady || audienceRef.current !== audience) return;
    lastParamsRef.current = null;
    serverParamsRef.current = null;
    createdRef.current = null;
    setDraft(null);
    setError(null);
    setErrorKind(null);
    setPhase('idle');
  }, [audience, audienceReady]);

  // A repo or account swap is an identity change (sign-in, sign-out, switch). The
  // draft, its latched plan and any generate still in flight belong to the old
  // learner: reusing the latch handed the new account a plan id it cannot
  // open, and a late generate painted the previous account's seed.
  useEffect(() => {
    const previous = identityRef.current;
    if (previous.repo === repo && previous.userId === userId) return;
    identityRef.current = { repo, userId };
    regenCountRef.current = 0;
    reset();
    setSource(repo.kind === 'cloud' ? 'api' : 'local');
  }, [repo, userId, reset]);

  return {
    phase: audienceReady ? phase : 'idle',
    budget: audienceReady ? budget : DEFAULT_BUDGET,
    setBudget,
    focus: audienceReady ? focus : [],
    toggleFocus,
    clearFocus,
    draft: audienceReady ? draft : null,
    error: audienceReady ? error : null,
    errorKind: audienceReady ? errorKind : null,
    source: audienceReady ? source : repo.kind === 'cloud' ? 'api' : 'local',
    generate,
    regenerate,
    startNow,
    saveAsPlan,
    reset,
  };
}
