/**
 * @vitest-environment happy-dom
 *
 * A locally scored pass cannot be stored server-side (its PUT strips grading),
 * so the push acks and the next load's replace-hydrate used to drop it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const api = vi.hoisted(() => ({ pullAssessments: vi.fn(), pushAssessments: vi.fn() }));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  ...api,
}));

describe('assessment replace-hydrate', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });
  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
  });

  it('keeps a local-only pass and lets the server win shared ids', async () => {
    localStorage.setItem(
      STORAGE_KEYS.ASSESSMENTS,
      JSON.stringify({
        results: {
          'local-only': { bestPct: 90, attempts: 2, passedAt: 4000 },
          shared: { bestPct: 10, attempts: 1 },
        },
      }),
    );
    api.pullAssessments.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        results: [{ checkpointId: 'shared', bestPct: 80, attempts: 3 }],
        completedRecallProblemIds: [],
      },
    });
    const assessments = await import('./assessments');
    const session = await import('@/store/persistence/sync/syncSession');
    session.setSyncActive(true);
    const [engine] = session.allSyncs();
    expect(await engine!.hydrateReplace()).toBe(true);

    const results = assessments.assessmentsSnapshot().results;
    // Kept, but the account never graded it: "retake to save", not a pass.
    expect(results['local-only']).toEqual({
      bestPct: 90,
      attempts: 2,
      passedAt: 4000,
      unverified: true,
    });
    expect(results.shared).toEqual({ bestPct: 80, attempts: 3 });
  });

  it('replaces Recall Dojo completions with the server list and never pushes them', async () => {
    localStorage.setItem(
      STORAGE_KEYS.ASSESSMENTS,
      JSON.stringify({ results: {}, recallCompleted: ['revoked-problem'] }),
    );
    api.pullAssessments.mockResolvedValue({
      ok: true,
      status: 200,
      data: { results: [], completedRecallProblemIds: ['two-sum', 'two-sum', ' '] },
    });
    const assessments = await import('./assessments');
    const session = await import('@/store/persistence/sync/syncSession');
    session.setSyncActive(true);
    const [engine] = session.allSyncs();
    expect(await engine!.hydrateReplace()).toBe(true);

    const data = assessments.assessmentsSnapshot();
    expect(data.recallCompleted).toEqual(['two-sum']);
    expect(assessments.isRecallProblemCompleted(data, 'revoked-problem')).toBe(false);
    expect(assessments.assessmentsToRows(data)).toEqual([]);

    api.pushAssessments.mockClear();
    assessments.markRecallProblemCompleted('valid-parentheses');
    expect(
      assessments.isRecallProblemCompleted(assessments.assessmentsSnapshot(), 'valid-parentheses'),
    ).toBe(true);
    engine!.flush(true);
    expect(api.pushAssessments).not.toHaveBeenCalled();
  });
});
