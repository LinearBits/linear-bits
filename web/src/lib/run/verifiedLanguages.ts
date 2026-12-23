import { canonicalItemId } from '@/lib/content/itemAliases';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import {
  isPrimaryChainVariant,
  normalizeRunnerVariantLanguage,
  runnerVariantKey,
  type RunnerVariantIdentity,
} from '@/lib/run/runnerVariantIdentity';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  RUNNER_VARIANT_SUPPORT_SHARD_COUNT,
  runnerVariantSupportShardIndex,
} from '@/lib/run/runnerVariantSupportSharding';
import {
  loadedRunnerVariantSupportShard,
  loadRunnerVariantSupportShard,
  RUNNER_VARIANT_SUPPORT_MANIFEST_VALID,
} from '@/lib/run/runnerVariantSupportShards';

type GeneratedRunnerVariant = {
  variantKey: string;
  sourceSha256: string;
  role: 'primary' | 'alternative';
  /** `full` = suite-native; `quick` = verified per-case fallback for Full Run. */
  runMode: 'quick' | 'full';
  judge: boolean;
};

type GeneratedProblemSupport = {
  contentVersion: string;
  judgeLanguages: readonly string[];
  variants: readonly GeneratedRunnerVariant[];
};

// The generated support table covers every problem, but every caller below only
// ever does a single-key lookup. It is split into hash shards behind a static loader
// table (see runnerVariantSupportShards.ts), so a problem open downloads one small
// chunk instead of the whole catalog's table. Every export below stays synchronous:
// until the shard holding a lookup key resolves, lookups default-deny — the same
// fallback this file already uses for an invalid or stale manifest. Callers that can
// afford to wait await runnerVariantSupportReady(problemId) before their first lookup.

/** A lookup checks the id as given, then its curated catalog id. */
function lookupIds(problemId: string): string[] {
  const curatedId = canonicalItemId(problemId);
  return curatedId === problemId ? [problemId] : [problemId, curatedId];
}

/**
 * Resolves once the shards for these problem ids (and their curated ids) have loaded
 * or failed to — every export here stays synchronous and reads whatever has loaded at
 * call time, so a caller racing the load sees a default-deny, not a stale/torn read.
 * With no ids it loads every shard (tests and whole-catalog tooling).
 */
export async function runnerVariantSupportReady(...problemIds: string[]): Promise<void> {
  const shardIndexes =
    problemIds.length === 0
      ? Array.from({ length: RUNNER_VARIANT_SUPPORT_SHARD_COUNT }, (_, index) => index)
      : [
          ...new Set(
            problemIds
              .filter((id) => id)
              .flatMap(lookupIds)
              .map(runnerVariantSupportShardIndex),
          ),
        ];
  await Promise.all(shardIndexes.map(loadRunnerVariantSupportShard));
}

/** True only when the manifest is valid and every shard a lookup of `problemId` reads has loaded. */
export function runnerVariantSupportLoaded(problemId: string): boolean {
  return (
    RUNNER_VARIANT_SUPPORT_MANIFEST_VALID &&
    lookupIds(problemId).every(
      (id) => loadedRunnerVariantSupportShard(runnerVariantSupportShardIndex(id)) !== null,
    )
  );
}

function validGeneratedVariant(value: unknown): value is GeneratedRunnerVariant {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<GeneratedRunnerVariant>;
  return (
    typeof entry.variantKey === 'string' &&
    /^(?:go|java|python|typescript):(?:file|approach):[^:]+$/.test(entry.variantKey) &&
    typeof entry.sourceSha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(entry.sourceSha256) &&
    (entry.role === 'primary' || entry.role === 'alternative') &&
    (entry.runMode === 'quick' || entry.runMode === 'full') &&
    typeof entry.judge === 'boolean'
  );
}

function variantLanguage(variantKey: string): string | null {
  const language = variantKey.slice(0, variantKey.indexOf(':'));
  return normalizeRunnerVariantLanguage(language) === language ? language : null;
}

function validProblemSupport(value: unknown): value is GeneratedProblemSupport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<GeneratedProblemSupport>;
  if (
    typeof entry.contentVersion !== 'string' ||
    !entry.contentVersion ||
    entry.contentVersion !== entry.contentVersion.trim() ||
    !Array.isArray(entry.variants) ||
    entry.variants.length === 0 ||
    !entry.variants.every(validGeneratedVariant) ||
    !Array.isArray(entry.judgeLanguages)
  )
    return false;
  const variantKeys = entry.variants.map((variant) => variant.variantKey);
  if (new Set(variantKeys).size !== variantKeys.length) return false;
  const judgeLanguages = entry.judgeLanguages;
  if (
    !judgeLanguages.every(
      (language): language is string =>
        typeof language === 'string' && normalizeProgrammingLanguage(language) === language,
    ) ||
    new Set(judgeLanguages).size !== judgeLanguages.length
  )
    return false;
  const variants = entry.variants;
  const judgeLanguageSet = new Set(judgeLanguages);
  for (const variant of variants) {
    const language = variantLanguage(variant.variantKey);
    if (!language || variant.judge !== judgeLanguageSet.has(language)) return false;
  }
  return judgeLanguages.every((language) =>
    variants.some((variant) => variant.variantKey.startsWith(`${language}:`)),
  );
}

// The Run studio asks on every render, and the generated rows never change once
// loaded, so each row's verdict is kept against the row object. The fields are
// re-compared so a row whose parts are swapped out (only test fixtures do that)
// is judged afresh rather than served a stale answer.
type RowVerdict = {
  contentVersion: unknown;
  judgeLanguages: unknown;
  variants: unknown;
  valid: boolean;
};

const ROW_VERDICTS_TOKEN = createRuntimeToken<WeakMap<object, RowVerdict>>(
  'lib/run/verifiedLanguages',
);

function validProblemSupportCached(value: unknown): value is GeneratedProblemSupport {
  if (!value || typeof value !== 'object') return validProblemSupport(value);
  const row = value as Partial<GeneratedProblemSupport>;
  const verdicts = currentAppRuntime().get(ROW_VERDICTS_TOKEN, () => new WeakMap());
  const known = verdicts.get(value);
  if (
    known &&
    known.contentVersion === row.contentVersion &&
    known.judgeLanguages === row.judgeLanguages &&
    known.variants === row.variants
  ) {
    return known.valid;
  }
  const valid = validProblemSupport(value);
  verdicts.set(value, {
    contentVersion: row.contentVersion,
    judgeLanguages: row.judgeLanguages,
    variants: row.variants,
    valid,
  });
  return valid;
}

function supportFor(problemId: string): GeneratedProblemSupport | null {
  if (!RUNNER_VARIANT_SUPPORT_MANIFEST_VALID) return null;
  for (const key of lookupIds(problemId)) {
    const shard = loadedRunnerVariantSupportShard(runnerVariantSupportShardIndex(key));
    // An unloaded shard cannot rule this key in or out: deny rather than fall through
    // to the curated id and answer differently than the full table would.
    if (!shard) return null;
    const entry = shard.RUNNER_VARIANT_SUPPORT_SHARD[key];
    if (validProblemSupportCached(entry)) return entry;
  }
  return null;
}

export async function hasRunnerVerifiedProblemSource(problemId: string): Promise<boolean> {
  const id = problemId.trim();
  if (!id) return false;
  await runnerVariantSupportReady(id);
  return supportFor(id) !== null;
}

/**
 * Default-deny the executable selector to exact, generated production evidence.
 * Every manifest row has already passed every Quick case and either native Full
 * Run or its verified per-case fallback. The commit-bound attestation verifies
 * sourceSha256; at runtime the authoritative merge prevents API code from
 * replacing that bundled, attested source.
 */
export function filterRunnerVerifiedVariants<T extends RunnerVariantIdentity>(
  problemId: string,
  variants: readonly T[],
): T[] {
  const problem = supportFor(problemId);
  if (!problem) return [];
  const generated = new Map<string, GeneratedRunnerVariant | null>();
  for (const entry of problem.variants) {
    if (!validGeneratedVariant(entry)) continue;
    generated.set(entry.variantKey, generated.has(entry.variantKey) ? null : entry);
  }
  const currentKeyCounts = new Map<string, number>();
  for (const variant of variants) {
    const key = runnerVariantKey(variant);
    if (key) currentKeyCounts.set(key, (currentKeyCounts.get(key) ?? 0) + 1);
  }
  return variants.filter((variant) => {
    const key = runnerVariantKey(variant);
    if (!key || currentKeyCounts.get(key) !== 1) return false;
    const entry = generated.get(key);
    if (!entry) return false;
    const role = isPrimaryChainVariant(variant) ? 'primary' : 'alternative';
    return entry.role === role;
  });
}

export function runnerJudgeSupports(
  problemId: string,
  contentVersion: string | undefined,
  language: string | undefined,
): boolean {
  const problem = supportFor(problemId);
  const normalized = normalizeProgrammingLanguage(language);
  return Boolean(
    problem &&
    normalized &&
    problem.contentVersion === contentVersion?.trim() &&
    problem.judgeLanguages.includes(normalized) &&
    problem.variants.some(
      (entry) =>
        validGeneratedVariant(entry) &&
        entry.judge &&
        entry.variantKey.startsWith(`${normalized}:`),
    ),
  );
}
