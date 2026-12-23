import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  peekSkillMasteryCache,
  pullSkillMastery,
  resetSkillMasteryCacheForTests,
} from './learningApi';

const platformFetchResult = vi.hoisted(() => vi.fn());
let platformFetchAudience = 'user:default';

vi.mock('./platformClient', () => ({
  getPlatformFetchAudienceKey: () => platformFetchAudience,
  platformFetchResult: (...args: unknown[]) => platformFetchResult(...args),
}));

describe('pullSkillMastery cache', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    resetSkillMasteryCacheForTests(runtime);
    platformFetchAudience = 'user:default';
    platformFetchResult.mockReset();
  });

  it('reuses a fresh result for the same owner', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { skills: [{ skillId: 'arrays', masteryPct: 70 }] },
    });

    const first = pullSkillMastery('user-1', runtime);
    const second = pullSkillMastery('user-1', runtime);
    const [a, b] = await Promise.all([first, second]);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a.ok && a.data?.[0]?.skillId).toBe('arrays');
  });

  it('does not pin soft failures', async () => {
    platformFetchResult
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'down' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [] },
      });

    expect((await pullSkillMastery('user-2', runtime)).ok).toBe(false);
    expect((await pullSkillMastery('user-2', runtime)).ok).toBe(true);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('evicts older owner snapshots after the recent owner limit', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { skills: [] } });

    for (let index = 0; index < 17; index += 1) await pullSkillMastery(`owner-${index}`, runtime);
    expect(peekSkillMasteryCache('owner-0', runtime)).toBeUndefined();
    expect(peekSkillMasteryCache('owner-16', runtime)).toEqual([]);

    await pullSkillMastery('owner-0', runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(18);
  });

  it('shares one in-flight GET across overlapping owners', async () => {
    let resolve!: (value: {
      ok: true;
      status: number;
      data: { skills: Array<{ skillId: string; masteryPct: number }> };
    }) => void;
    platformFetchResult.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );

    const first = pullSkillMastery('hint', runtime);
    const second = pullSkillMastery('["learner-1",1]', runtime);
    resolve({
      ok: true,
      status: 200,
      data: { skills: [{ skillId: 'arrays', masteryPct: 40 }] },
    });
    const [a, b] = await Promise.all([first, second]);

    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(a.ok && a.data?.[0]?.masteryPct).toBe(40);
    expect(b.ok && b.data?.[0]?.masteryPct).toBe(40);
  });

  it('does not share an in-flight mastery read across auth audiences', async () => {
    let resolveAccountA: (value: {
      ok: true;
      status: number;
      data: { skills: Array<{ skillId: string; masteryPct: number }> };
    }) => void = () => {};
    platformFetchResult.mockImplementation(() => {
      if (platformFetchAudience === 'user:a:1') {
        return new Promise((resolve) => {
          resolveAccountA = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 10 }] },
      });
    });

    platformFetchAudience = 'user:a:1';
    const accountA = pullSkillMastery('same-owner', runtime);
    platformFetchAudience = 'user:b:1';
    const accountB = pullSkillMastery('same-owner', runtime);
    resolveAccountA({
      ok: true,
      status: 200,
      data: { skills: [{ skillId: 'arrays', masteryPct: 90 }] },
    });

    const [settledA, settledB] = await Promise.all([accountA, accountB]);
    expect(settledA.ok && settledA.data?.[0]?.masteryPct).toBe(90);
    expect(settledB.ok && settledB.data?.[0]?.masteryPct).toBe(10);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not reuse a settled mastery result across auth audiences', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 90 }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 10 }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 70 }] },
      });

    platformFetchAudience = 'user:a:1';
    const accountA = await pullSkillMastery('same-owner', runtime);
    platformFetchAudience = 'user:b:1';
    const accountB = await pullSkillMastery('same-owner', runtime);
    platformFetchAudience = 'user:a:1';
    const replacementA = await pullSkillMastery('same-owner', runtime);

    expect(accountA.ok && accountA.data?.[0]?.masteryPct).toBe(90);
    expect(accountB.ok && accountB.data?.[0]?.masteryPct).toBe(10);
    expect(replacementA.ok && replacementA.data?.[0]?.masteryPct).toBe(70);
    expect(platformFetchResult).toHaveBeenCalledTimes(3);
  });

  it('migrates signed-in-hint mastery only on confirmed cold-boot /me, never on post-logout or unconfirmed sign-in', async () => {
    platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 95 }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 25 }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 80 }] },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { skills: [{ skillId: 'arrays', masteryPct: 15 }] },
      });

    // 1. Confirmed cold-boot hint (`anon\00` -> `user:a\01\0boot`): reuses hint without refetching.
    resetSkillMasteryCacheForTests(runtime);
    platformFetchAudience = 'anon\u{0}0';
    await pullSkillMastery('signed-in-hint', runtime);
    platformFetchAudience = 'user:a\u{0}1\0boot';
    const confirmedBoot = await pullSkillMastery('user-a', runtime);
    expect(confirmedBoot.ok && confirmedBoot.data?.[0]?.masteryPct).toBe(95);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);

    // 2. Post-logout (`user:a\01\0boot` -> `anon\02` -> `user:b\03`): does NOT migrate hint.
    platformFetchAudience = 'anon\u{0}2';
    await pullSkillMastery('hint', runtime);
    platformFetchAudience = 'user:b\u{0}3';
    const postLogoutUserB = await pullSkillMastery('user-b', runtime);
    expect(postLogoutUserB.ok && postLogoutUserB.data?.[0]?.masteryPct).toBe(80);
    expect(platformFetchResult).toHaveBeenCalledTimes(3);

    // 3. Unconfirmed direct sign-in over stale boot hint (`anon\00` -> `user:b\01`): does NOT migrate hint.
    resetSkillMasteryCacheForTests(runtime);
    platformFetchAudience = 'anon\u{0}0';
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { skills: [{ skillId: 'arrays', masteryPct: 12 }] },
    });
    await pullSkillMastery('signed-in-hint', runtime);
    platformFetchAudience = 'user:b\u{0}1';
    const unconfirmedSignIn = await pullSkillMastery('user-b', runtime);
    expect(unconfirmedSignIn.ok && unconfirmedSignIn.data?.[0]?.masteryPct).toBe(12);
    expect(platformFetchResult).toHaveBeenCalledTimes(5);
  });
});
