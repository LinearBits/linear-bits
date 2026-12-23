/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { setLiveCatalog } from './catalogStore';
import { ensureSimilarProblemsIndex, useSimilarProblems } from './similarProblems';
import { staticCatalog } from './staticCatalog';

const chunk = vi.hoisted(() => ({ attempts: 0 }));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

vi.mock('./_generated/similarProblems', () => {
  chunk.attempts += 1;
  if (chunk.attempts === 1) throw new Error('chunk failed');
  return {
    GENERATED_SIMILAR_PROBLEMS: {
      'two-sum-sorted': [{ id: 'binary-search', relation: 'pattern' }],
    },
  };
});

describe('useSimilarProblems', () => {
  it('shows kinship rows as soon as a retry lands, without another navigation', async () => {
    const runtime = createTestRuntime();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
    );
    setLiveCatalog(staticCatalog, 'static', runtime);
    const { result, rerender } = renderHook(({ id }) => useSimilarProblems({ id }), {
      initialProps: { id: 'binary-search' },
      wrapper,
    });

    await act(() => ensureSimilarProblemsIndex(runtime));
    expect(chunk.attempts).toBe(1);

    // The same mounted host moves to another problem, which starts the retry.
    rerender({ id: 'two-sum-sorted' });
    expect(result.current.map((row) => row.relation)).not.toContain('pattern');

    await act(() => ensureSimilarProblemsIndex(runtime));
    expect(chunk.attempts).toBe(2);
    expect(result.current[0]).toMatchObject({ itemId: 'binary-search', relation: 'pattern' });
  });
});
