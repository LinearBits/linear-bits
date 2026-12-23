import {
  preferredVariantIndex,
  solutionCodeVariants,
  type CodeVariant,
} from '@/domain/learn/codeVariants';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { resolveCodePieces, type CodePiece } from '@/lib/code';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import {
  filterRunnerVerifiedVariants,
  runnerVariantSupportReady,
} from '@/lib/run/verifiedLanguages';
import { pullProblemSolutions } from '@/platform/api/contentApi';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';

export type MemorizeArraySolution = {
  code: CodeVariant | null;
  pieces: CodePiece[];
  source: 'api' | 'unavailable';
  warning?: string;
};

const SOLUTION_TOKEN = createRuntimeToken<AsyncLruCache<string, MemorizeArraySolution>>(
  'labs/memorize-array-solution-cache',
);

function cacheOf(runtime: AppRuntime): AsyncLruCache<string, MemorizeArraySolution> {
  return runtime.get(SOLUTION_TOKEN, (rt) => {
    const cache = new AsyncLruCache<string, MemorizeArraySolution>({
      maxResolved: 16,
      ttlMs: 5 * 60_000,
      keep: (solution) => solution.source === 'api',
    });
    // Reference solutions are painted per viewer. This map sits beside the shared
    // body cache, so a sign-in would otherwise keep serving the guest solution.
    const unregister = registerContentAudienceCacheClearer(() => cache.clear());
    rt.onAccountReset(() => {
      cache.clear();
      unregister();
    });
    return cache;
  });
}

function cacheKey(problemId: string, pluginId: string, language: ProgrammingLanguage): string {
  return `${problemId}:${pluginId}:${language}`;
}

export function loadMemorizeArraySolution(
  runtime: AppRuntime,
  problemId: string,
  pluginId: string,
  language: ProgrammingLanguage,
): Promise<MemorizeArraySolution> {
  const key = cacheKey(problemId, pluginId, language);
  return cacheOf(runtime).getOrLoad(key, () => {
    // Runner support is sharded and loads on demand; the filter below default-denies
    // until this problem's shard has arrived.
    return Promise.allSettled([
      pullProblemSolutions(pluginId, problemId),
      runnerVariantSupportReady(problemId),
    ]).then(([liveResult]): MemorizeArraySolution => {
      const result = liveResult.status === 'fulfilled' ? liveResult.value : null;
      const live = result?.ok && result.data && !result.data.locked ? result.data : null;
      const variants = filterRunnerVerifiedVariants(
        problemId,
        solutionCodeVariants(live?.solutions ?? []),
      );
      const index = variants.length ? preferredVariantIndex(variants, language) : -1;
      const code = index >= 0 ? (variants[index] ?? null) : null;
      const pieces = code ? (resolveCodePieces(code.text) ?? []) : [];
      return {
        code,
        pieces,
        source: live && code ? 'api' : 'unavailable',
        ...(!live || !code ? { warning: 'Reference solution is unavailable. Try again.' } : {}),
      };
    });
  });
}

export function prefetchMemorizeArraySolution(
  problemId: string | undefined,
  pluginId: string | undefined,
  _language: ProgrammingLanguage,
): void {
  // Only warm runner support shards in the background; never fetch `/solutions`
  // ahead of opening a problem, or unvisited problems would be marked assisted.
  if (problemId && pluginId) void runnerVariantSupportReady(problemId);
}

export function retryMemorizeArraySolution(
  runtime: AppRuntime,
  problemId: string,
  pluginId: string,
  language: ProgrammingLanguage,
): Promise<MemorizeArraySolution> {
  cacheOf(runtime).delete(cacheKey(problemId, pluginId, language));
  return loadMemorizeArraySolution(runtime, problemId, pluginId, language);
}
