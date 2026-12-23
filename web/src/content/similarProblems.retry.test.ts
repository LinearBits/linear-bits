import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { setLiveCatalog } from './catalogStore';
import { ensureSimilarProblemsIndex, similarProblemsFor } from './similarProblems';
import { staticCatalog } from './staticCatalog';

const chunk = vi.hoisted(() => ({ attempts: 0 }));
const reportCrash = vi.hoisted(() => vi.fn());

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));

vi.mock('./_generated/similarProblems', () => {
  chunk.attempts += 1;
  if (chunk.attempts <= 2) throw new Error('chunk failed');
  return {
    GENERATED_SIMILAR_PROBLEMS: {
      'two-sum-sorted': [{ id: 'binary-search', relation: 'pattern' }],
    },
  };
});

describe('ensureSimilarProblemsIndex', () => {
  it('retries a failed chunk load on the next call and reports the failure once', async () => {
    const runtime = createTestRuntime();
    setLiveCatalog(staticCatalog, 'static', runtime);

    await expect(ensureSimilarProblemsIndex(runtime)).resolves.toBe(false);
    expect(chunk.attempts).toBe(1);
    expect(reportCrash).toHaveBeenCalledTimes(1);
    expect(reportCrash).toHaveBeenCalledWith(expect.any(Error), {
      where: 'similar-problems-chunk',
    });
    expect(
      similarProblemsFor({ id: 'two-sum-sorted' }, 4, runtime).map((n) => n.relation),
    ).not.toContain('pattern');

    await expect(ensureSimilarProblemsIndex(runtime)).resolves.toBe(false);
    expect(chunk.attempts).toBe(2);
    expect(reportCrash).toHaveBeenCalledTimes(1);

    await expect(ensureSimilarProblemsIndex(runtime)).resolves.toBe(true);
    expect(chunk.attempts).toBe(3);
    expect(similarProblemsFor({ id: 'two-sum-sorted' }, 4, runtime)[0]).toMatchObject({
      itemId: 'binary-search',
      relation: 'pattern',
    });
  });
});
