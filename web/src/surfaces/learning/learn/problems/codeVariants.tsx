import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { LanguageDropdown } from '@/components/shared/LanguageCardStrip';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import {
  codeVariantApproachLabel,
  codeVariantIdentity,
  isPrimaryChainVariant,
  preferredVariantIndex,
  problemMetadataVariants,
  solutionCodeVariants,
  type CodeVariant,
  type CodeVariantIdentityInput,
} from '@/domain/learn/codeVariants';
export {
  codeVariantApproachLabel,
  codeVariantIdentity,
  codeVariantMethodLabel,
} from '@/domain/learn/codeVariants';
import { usePracticeAllowed } from '@/surfaces/learning/learn/premium/practiceAccess';
import { resolveLanguageMeta, type LanguageMeta } from '@/lib/editor/languageCatalog';
import { normalizeRunLang } from '@/lib/run/runnerTypes';
import { filterRunnerVerifiedVariants } from '@/lib/run/verifiedLanguages';
import {
  invalidateContentProblem,
  type ApiContentProblem,
  type ProblemSolutionsView,
} from '@/platform/api/contentApi';
import {
  getContentBodyCacheEpoch,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { effectivePlanId } from '@/platform';
import { contentProblemQuery } from '@/platform/api/queries/contentQueries';
import { solutionViewQuery } from '@/platform/api/queries/solutionViewQueries';
import {
  invalidateAccountQueries,
  PlatformQueryError,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { usePersonalizationScope } from '@/store/user-prefs/personalizationScope';
import { ProSolutionLanguageGate } from '@/surfaces/learning/learn/premium/ProSolutionLanguageGate';
import { runnerVariantSupportQuery } from './runnerVariantSupportQuery';

/** Human-readable language and method label for duplicate-language variants. */
export function codeVariantDisplayLabel(variant: CodeVariantIdentityInput, index = 0): string {
  const language = resolveLanguageMeta(variant.lang).title;
  return `${language} · ${codeVariantApproachLabel(variant, index)}`;
}

function selectVerifiedSolutionVariants(
  solutions: Parameters<typeof solutionCodeVariants>[0],
  runnerProblemId: string,
  runnerSupportSettled: boolean,
): CodeVariant[] {
  const live = solutionCodeVariants(solutions);
  const verified = filterRunnerVerifiedVariants(runnerProblemId, live);
  if (verified.length > 0 || !runnerSupportSettled) return verified;
  return live;
}

export function useProblemCodeVariants(
  problemId: string,
  _source: { code?: CodeVariant; extraCode?: CodeVariant[] } = {},
  runnerProblemId = problemId,
  catalogItemId = runnerProblemId,
  enabled = true,
  recordedSolutions: ProblemSolutionsView | null = null,
): {
  variants: CodeVariant[];
  proSolutionLanguages: string[];
  problem: ApiContentProblem | null;
  resolved: boolean;
  /** The content read failed (offline / timeout / 5xx) rather than answering empty. */
  unreachable: boolean;
  retry: () => void;
  selectionKey: string;
  selectionReady: boolean;
  runnerSupportSettled?: boolean;
} {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const practiceAllowed = usePracticeAllowed();
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  // A failed billing read fail-closes the effective plan to Free. Putting that
  // in the cache key throws away a solution body the profile is still allowed
  // to see, and the editor reloads mid-problem.
  const billedPlan = entitlements?.effectivePlanId ?? '';
  const profilePlan = effectivePlanId(
    auth?.profile?.plan_id,
    auth?.profile?.subscription_status,
    auth?.profile?.current_period_end,
  );
  // A missing payload fail-closes to Free the same way a failed read does. Either
  // one in the cache key throws away a body the profile is still allowed to see.
  const planUnconfirmed =
    (entitlements?.meError === true || planPayloadUnread(entitlements)) &&
    (billedPlan === '' || billedPlan === 'free');
  const planKey = planUnconfirmed ? profilePlan : billedPlan;
  const statusKey = planUnconfirmed
    ? (auth?.profile?.subscription_status ?? '')
    : (entitlements?.subscriptionStatus ?? '');
  const accessKey = JSON.stringify([
    auth?.userId ?? '',
    auth?.isAnonymous ?? true,
    planKey,
    statusKey,
    entitlements?.isAdmin ?? false,
    practiceAllowed,
  ]);
  const selectionKey = JSON.stringify([auth?.userId ?? '', auth?.isAnonymous ?? true]);
  const [attempt, setAttempt] = useState(0);
  const problemQuery = useMemo(
    () => (problemId ? contentProblemQuery(problemId, catalogItemId, accessKey, attempt) : null),
    [accessKey, attempt, catalogItemId, problemId],
  );
  const problemRead = useAccountQuery(problemQuery, { enabled: enabled && auth?.loading !== true });
  // Keyed by the ids it was loaded for: each problem's runner support lives in its own
  // hash shard, so a support load that settled for the previous problem says nothing here.
  const runnerSupportSettled = useAccountQuery(
    runnerVariantSupportQuery(runnerProblemId, catalogItemId),
  ).isSuccess;
  const problem = problemRead.data ?? null;
  const problemSolutions = problem?.solutions;
  // `/problems/{id}` serves `solutions` directly when unlocked. If an older
  // cached payload or test fixture carries only `solutionMeta` with empty
  // `solutions`, fetch `/solutions` automatically for any open viewer.
  const shouldFetchFallbackSolutions =
    enabled &&
    auth?.loading !== true &&
    practiceAllowed &&
    !recordedSolutions &&
    problem != null &&
    problem.locked !== true &&
    (problemSolutions?.length ?? 0) === 0 &&
    (problem.solutionMeta?.length ?? 0) > 0;
  const fallbackSolutionsRead = useAccountQuery(
    problemId ? solutionViewQuery(problemId, catalogItemId) : null,
    { enabled: shouldFetchFallbackSolutions },
  );
  const problemResolved =
    (problemRead.isSuccess || problemRead.isError) &&
    (!shouldFetchFallbackSolutions ||
      fallbackSolutionsRead.isSuccess ||
      fallbackSolutionsRead.isError);
  const failure = problemRead.error;
  // Status 0 = network/timeout, 5xx = the backend answered broken. Either way the
  // content exists as far as we know; only the read failed.
  const unreachable =
    failure instanceof PlatformQueryError
      ? failure.status === 0 || failure.status >= 500
      : failure !== null;

  const retry = useCallback(() => {
    if (problemId) invalidateContentProblem(problemId);
    setAttempt((current) => current + 1);
  }, [problemId]);

  // A cleared body cache (a grant, a new audience) reads the problem again but
  // keeps the current one on screen until the new answer lands.
  const seenEpoch = useRef(cacheEpoch);
  useEffect(() => {
    if (seenEpoch.current === cacheEpoch) return;
    seenEpoch.current = cacheEpoch;
    if (problemQuery) void invalidateAccountQueries(problemQuery.key);
  }, [cacheEpoch, problemQuery]);

  const activeSolutionsView =
    recordedSolutions ??
    (shouldFetchFallbackSolutions ? (fallbackSolutionsRead.data ?? null) : null);

  const variants = useMemo(() => {
    if (!practiceAllowed || problem?.locked === true || activeSolutionsView?.locked === true) {
      return [];
    }
    const sourceRows = activeSolutionsView
      ? activeSolutionsView.solutions
      : problemSolutions && problemSolutions.length > 0
        ? problemSolutions
        : problemMetadataVariants(problem);
    return selectVerifiedSolutionVariants(sourceRows, runnerProblemId, runnerSupportSettled);
  }, [
    activeSolutionsView,
    practiceAllowed,
    problem,
    problemSolutions,
    runnerProblemId,
    runnerSupportSettled,
  ]);

  const proSolutionLanguages = useMemo(
    () =>
      activeSolutionsView?.proSolutionLanguages ??
      problem?.proSolutionLanguages ??
      EMPTY_PRO_LANGUAGES,
    [activeSolutionsView?.proSolutionLanguages, problem?.proSolutionLanguages],
  );

  return {
    variants,
    proSolutionLanguages,
    problem,
    resolved: problemResolved && runnerSupportSettled,
    unreachable,
    retry,
    selectionKey,
    selectionReady: problemResolved && runnerSupportSettled,
    runnerSupportSettled,
  };
}

const EMPTY_PRO_LANGUAGES: string[] = [];

const temporaryCodeVariantSelections = accountScopedMap<string, string>();

export function useCodeVariantSelection(
  variants: readonly CodeVariant[],
  itemId?: string,
  audienceKey?: string,
  ready = true,
): {
  active: number;
  setActive: Dispatch<SetStateAction<number>>;
} {
  const [preferred, setPreferred] = useProgrammingLanguage();
  const canSave = usePersonalizationScope();
  const identities = useMemo(
    () => variants.map((variant, index) => codeVariantIdentity(variant, index)),
    [variants],
  );
  const signature = identities.join('|');
  const scope = itemId?.trim() || null;
  const storedOverride = useCallback(
    (nextScope: string | null) => {
      if (!nextScope) return null;
      const stored = canSave
        ? readStorageText(STORAGE_KEYS.CODE_VARIANT(nextScope))
        : (temporaryCodeVariantSelections.get(`${audienceKey ?? ''}:${nextScope}`) ?? null);
      return stored && (!ready || identities.length === 0 || identities.includes(stored))
        ? stored
        : null;
    },
    [audienceKey, canSave, identities, ready],
  );
  const [override, setOverride] = useState<string | null>(() => storedOverride(scope));
  const overrideRef = useRef(override);
  overrideRef.current = override;
  const pendingPreferredRef = useRef<string | null>(null);
  const previousScopeRef = useRef(scope);
  const previousAccessRef = useRef({ audienceKey, canSave });
  const initializedPreferredRef = useRef(false);
  const preferredIndex = preferredVariantIndex(variants, preferred);
  const overrideIndex = override === null ? -1 : identities.indexOf(override);
  const active = Math.min(
    overrideIndex >= 0 ? overrideIndex : preferredIndex,
    Math.max(variants.length - 1, 0),
  );

  useEffect(() => {
    if (!ready || identities.length === 0) return;
    setOverride((current) => (current !== null && identities.includes(current) ? current : null));
  }, [identities, ready, signature]);

  useEffect(() => {
    const previous = previousAccessRef.current;
    if (previous.audienceKey === audienceKey && previous.canSave === canSave) return;
    previousAccessRef.current = { audienceKey, canSave };
    if (previous.audienceKey !== audienceKey) {
      if (scope) {
        temporaryCodeVariantSelections.delete(`${previous.audienceKey ?? ''}:${scope}`);
      }
      pendingPreferredRef.current = null;
      if (overrideRef.current !== null) {
        setOverride(null);
        if (scope && canSave) removeStorageValue(STORAGE_KEYS.CODE_VARIANT(scope));
        return;
      }
    }
    // Nothing picked is on screen, so read the store that applies now. A cold
    // load settles from "signed out, visit-only" to the account's saved store,
    // and the method saved there would otherwise be wiped as unset.
    if (overrideRef.current === null) setOverride(storedOverride(scope));
  }, [audienceKey, canSave, scope, storedOverride]);

  useEffect(() => {
    if (previousScopeRef.current === scope) return;
    previousScopeRef.current = scope;
    pendingPreferredRef.current = null;
    setOverride(storedOverride(scope));
  }, [scope, storedOverride]);

  useEffect(() => {
    if (!scope || !ready || identities.length === 0) return;
    if (override && identities.includes(override)) {
      if (canSave) writeStorageText(STORAGE_KEYS.CODE_VARIANT(scope), override);
      else temporaryCodeVariantSelections.set(`${audienceKey ?? ''}:${scope}`, override);
    } else {
      if (canSave) removeStorageValue(STORAGE_KEYS.CODE_VARIANT(scope));
      else temporaryCodeVariantSelections.delete(`${audienceKey ?? ''}:${scope}`);
    }
  }, [audienceKey, canSave, identities, override, ready, scope]);

  useEffect(() => {
    if (!initializedPreferredRef.current) {
      initializedPreferredRef.current = true;
      return;
    }
    if (pendingPreferredRef.current === preferred) {
      pendingPreferredRef.current = null;
      return;
    }
    pendingPreferredRef.current = null;
    setOverride(null);
  }, [preferred]);

  const setActive = useCallback<Dispatch<SetStateAction<number>>>(
    (next) => {
      const index = typeof next === 'function' ? next(active) : next;
      const bounded = Math.min(Math.max(0, index), Math.max(variants.length - 1, 0));
      const language = normalizeProgrammingLanguage(variants[bounded]?.lang);
      const identity = identities[bounded] ?? null;
      setOverride(identity);
      if (scope && identity) {
        if (canSave) writeStorageText(STORAGE_KEYS.CODE_VARIANT(scope), identity);
        else temporaryCodeVariantSelections.set(`${audienceKey ?? ''}:${scope}`, identity);
      }
      if (language) {
        if (language !== preferred) {
          pendingPreferredRef.current = language;
          setPreferred(language);
        }
      }
    },
    [active, audienceKey, canSave, identities, preferred, scope, setPreferred, variants],
  );

  return { active, setActive };
}

interface LanguageVariantMeta {
  lang?: string;
  file?: string;
  approachId?: string;
  approachLabel?: string;
  role?: 'primary' | 'alternative' | 'support';
}

type FileVariantMeta = LanguageVariantMeta;

function metasFromVariants(variants: readonly LanguageVariantMeta[]): LanguageMeta[] {
  const hasAlternateApproach = variants.some((variant) => !isPrimaryChainVariant(variant));
  const languageCounts = new Map<string, number>();
  for (const variant of variants) {
    const language = normalizeRunLang(variant.lang);
    languageCounts.set(language, (languageCounts.get(language) ?? 0) + 1);
  }
  return variants.map((v, i) => {
    const meta = resolveLanguageMeta(v.lang);
    const showApproach =
      hasAlternateApproach || (languageCounts.get(normalizeRunLang(v.lang)) ?? 0) > 1;
    return {
      ...meta,
      id: `${codeVariantIdentity(v, i)}#${i}`,
      ...(showApproach ? { title: codeVariantDisplayLabel(v, i) } : {}),
    };
  });
}

function indexFromMetaId(id: string, fallback: number): number {
  const hash = id.lastIndexOf('#');
  if (hash < 0) return fallback;
  const n = Number(id.slice(hash + 1));
  return Number.isFinite(n) ? n : fallback;
}

/** Body toolbar — grouped language dropdown. */
export function LangTabs({
  variants,
  active,
  onPick,
  proSolutionLanguages = [],
}: {
  variants: readonly LanguageVariantMeta[];
  active: number;
  onPick: (i: number) => void;
  proSolutionLanguages?: readonly string[];
}) {
  const languages = useMemo(() => metasFromVariants(variants), [variants]);
  const value = languages[active]?.id ?? languages[0]?.id ?? '';
  if (variants.length < 2 && proSolutionLanguages.length === 0) return null;

  return (
    <>
      {variants.length > 1 ? (
        <LanguageDropdown
          languages={languages}
          value={value}
          onChange={(id) => onPick(indexFromMetaId(id, active))}
          className="language-tabs max-w-[14rem]"
          ariaLabel={`Solution language · ${languages[active]?.title ?? 'Reference'}`}
        />
      ) : null}
      {proSolutionLanguages.length > 0 ? (
        <ProSolutionLanguageGate languages={proSolutionLanguages} />
      ) : null}
    </>
  );
}

/** Header language control — compact grouped dropdown. */
export function HeaderLangTabs({
  variants,
  active,
  onPick,
  proSolutionLanguages = [],
}: {
  variants: readonly FileVariantMeta[];
  active: number;
  onPick: (i: number) => void;
  proSolutionLanguages?: readonly string[];
}) {
  const languages = useMemo(() => metasFromVariants(variants), [variants]);
  const value = languages[active]?.id ?? languages[0]?.id ?? '';
  if (variants.length < 2 && proSolutionLanguages.length === 0) return null;

  return (
    <>
      {variants.length > 1 ? (
        <LanguageDropdown
          languages={languages}
          value={value}
          onChange={(id) => onPick(indexFromMetaId(id, active))}
          className="header-lang-tabs max-w-[11rem]"
          ariaLabel={`Solution language · ${languages[active]?.title ?? 'Reference'}`}
        />
      ) : null}
      {proSolutionLanguages.length > 0 ? (
        <ProSolutionLanguageGate languages={proSolutionLanguages} />
      ) : null}
    </>
  );
}

export { preferredVariantIndex, solutionCodeVariants, type CodeVariant };
