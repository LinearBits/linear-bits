import {
  preferredVariantIndex,
  solutionCodeVariants,
  type CodeVariant,
} from '@/domain/learn/codeVariants';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { resolveCodePieces, type CodePiece } from '@/lib/code';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import {
  filterRunnerVerifiedVariants,
  runnerVariantSupportReady,
} from '@/lib/run/verifiedLanguages';
import { pullContentProblem } from '@/platform/api/contentApi';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';

export type MemorizeArraySolution = {
  code: CodeVariant | null;
  pieces: CodePiece[];
  source: 'api' | 'unavailable';
  warning?: string;
};

const cache = new AsyncLruCache<string, MemorizeArraySolution>({
  maxResolved: 16,
  ttlMs: 5 * 60_000,
  keep: (solution) => solution.source === 'api',
});
// Reference solutions are painted per viewer. This map sits beside the shared
// body cache, so a sign-in would otherwise keep serving the guest solution.
registerContentAudienceCacheClearer(() => cache.clear());

function cacheKey(problemId: string, pluginId: string, language: ProgrammingLanguage): string {
  return `${problemId}:${pluginId}:${language}`;
}

export function loadMemorizeArraySolution(
  problemId: string,
  pluginId: string,
  language: ProgrammingLanguage,
): Promise<MemorizeArraySolution> {
  const key = cacheKey(problemId, pluginId, language);
  return cache.getOrLoad(key, () => {
    // Runner support is sharded and loads on demand; the filter below default-denies
    // until this problem's shard has arrived.
    return Promise.allSettled([
      pullContentProblem(pluginId, problemId),
      runnerVariantSupportReady(problemId),
    ]).then(([liveResult]): MemorizeArraySolution => {
      const live = liveResult.status === 'fulfilled' ? liveResult.value : null;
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
  language: ProgrammingLanguage,
): void {
  if (problemId && pluginId) void loadMemorizeArraySolution(problemId, pluginId, language);
}

export function retryMemorizeArraySolution(
  problemId: string,
  pluginId: string,
  language: ProgrammingLanguage,
): Promise<MemorizeArraySolution> {
  cache.delete(cacheKey(problemId, pluginId, language));
  return loadMemorizeArraySolution(problemId, pluginId, language);
}
