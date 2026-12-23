import { useEffect, useRef } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { RADIUS_CTRL } from '@linearbits/design/ui/typography';
import {
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGE_LABELS,
  PROGRAMMING_LANGUAGES,
} from '@/lib/programmingLanguage';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import {
  getJobsEnrichmentSummary,
  type JobsEnrichmentSummary,
} from '@/platform/api/jobsSummaryApi';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * One résumé lookup per account session. The select remounts with every
 * problem and canvas, and an account whose summary names no language never
 * writes the preference, so each open used to re-request the summary.
 */
const MAX_ENRICHMENT_LOOKUPS = 8;
const ENRICHMENT_LOOKUPS_TOKEN = createRuntimeToken<
  Map<string, Promise<JobsEnrichmentSummary | null>>
>('shell/globalCodeLanguage/enrichmentLookups');

function enrichmentLookupsOf(
  runtime: AppRuntime,
): Map<string, Promise<JobsEnrichmentSummary | null>> {
  return runtime.get(ENRICHMENT_LOOKUPS_TOKEN, (rt) => {
    const lookups = new Map<string, Promise<JobsEnrichmentSummary | null>>();
    rt.onAccountReset(() => {
      lookups.clear();
    });
    return lookups;
  });
}

function lookupEnrichmentSummary(
  runtime: AppRuntime,
  accountKey: string,
): Promise<JobsEnrichmentSummary | null> {
  const lookups = enrichmentLookupsOf(runtime);
  let lookup = lookups.get(accountKey);
  if (!lookup) {
    if (lookups.size >= MAX_ENRICHMENT_LOOKUPS) {
      const oldestKey = lookups.keys().next().value;
      if (oldestKey !== undefined) lookups.delete(oldestKey);
    }
    lookup = getJobsEnrichmentSummary().catch((error: unknown) => {
      lookups.delete(accountKey);
      throw error;
    });
    lookups.set(accountKey, lookup);
  }
  return lookup;
}

/** Test hook: forget every account's lookup. */
export function resetEnrichmentLookupsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  enrichmentLookupsOf(runtime).clear();
}

/** Compact chrome control that sets the global code-language preference. */
export function GlobalCodeLanguageSelect({
  className,
  ariaLabel = 'Code language',
}: {
  className?: string;
  ariaLabel?: string;
}) {
  const runtime = useAppRuntime();
  const [programmingLanguage, setProgrammingLanguage] = useProgrammingLanguage();
  const auth = useAuthOptional();
  const selectedByUser = useRef(false);

  const hasStoredLanguage = (() => {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE));
    } catch {
      // In private browsing or non-storage environments, skip
      return true;
    }
  })();
  const accountId = auth?.profile?.id;
  const identityEpoch = auth?.identityEpoch;
  const shouldLookup = Boolean(
    accountId && !auth?.loading && !auth?.isAnonymous && !hasStoredLanguage,
  );
  const enrichmentQuery = useAccountQuery(
    shouldLookup
      ? accountQuery<JobsEnrichmentSummary | null>(
          ['jobs', 'enrichment-summary', accountId, identityEpoch],
          () => lookupEnrichmentSummary(runtime, JSON.stringify([accountId, identityEpoch])),
          { staleTime: Infinity },
        )
      : null,
  );

  useEffect(() => {
    const primary = enrichmentQuery.data?.primaryCodingLanguage;
    if (!shouldLookup || !primary || selectedByUser.current) return;
    try {
      if (localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE)) return;
      const normalized = normalizeProgrammingLanguage(primary);
      if (normalized) setProgrammingLanguage(normalized);
    } catch {
      // In private browsing or non-storage environments, skip
    }
  }, [enrichmentQuery.data, setProgrammingLanguage, shouldLookup]);

  return (
    <select
      value={programmingLanguage}
      aria-label={ariaLabel}
      title={ariaLabel}
      onChange={(e) => {
        selectedByUser.current = true;
        setProgrammingLanguage(e.target.value);
      }}
      className={cn(
        'language-dropdown nodrag min-w-0 max-w-full shrink-0 cursor-pointer border border-edge bg-panel2 px-2 py-1 text-ink outline-none',
        'focus:border-accent focus:ring-2 focus:ring-accent/20',
        RADIUS_CTRL,
        chromeText.xs,
        className,
      )}
    >
      {PROGRAMMING_LANGUAGES.map((id) => (
        <option key={id} value={id}>
          {PROGRAMMING_LANGUAGE_LABELS[id]}
        </option>
      ))}
    </select>
  );
}
