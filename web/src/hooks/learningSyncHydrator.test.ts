// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { hydrateSyncEngines, partitionSyncEngines, scheduleIdle } from './learningSyncHydrator';
import type { allSyncs } from '@/store/persistence/sync';

describe('learningSyncHydrator', () => {
  it('partitions engines into critical and background based on priority', () => {
    const mockEngines = [
      { name: 'progress', hydratePriority: 0 },
      { name: 'srs', hydratePriority: 1 },
      { name: 'activity', hydratePriority: 2 },
      { name: 'notes', hydratePriority: 3 },
      { name: 'bookmarks', hydratePriority: 4 },
    ] as unknown as ReturnType<typeof allSyncs>;

    const { critical, background } = partitionSyncEngines(mockEngines);
    expect(critical.map((e) => (e as any).name)).toEqual(['progress', 'srs', 'activity']);
    expect(background.map((e) => (e as any).name)).toEqual(['notes', 'bookmarks']);
  });

  it('treats all engines as critical when none have a hydratePriority defined', () => {
    const unranked = [{ name: 'storeA' }, { name: 'storeB' }] as unknown as ReturnType<
      typeof allSyncs
    >;

    const { critical, background } = partitionSyncEngines(unranked);
    expect(critical.length).toBe(2);
    expect(background.length).toBe(0);
  });

  it('runs concurrent hydrate calls with workers', async () => {
    const callOrder: string[] = [];
    const mockEngines = [
      {
        hydrate: vi.fn(async () => {
          callOrder.push('engine1');
          return true;
        }),
        hydrateReplace: vi.fn(),
      },
      {
        hydrate: vi.fn(async () => {
          callOrder.push('engine2');
          return true;
        }),
        hydrateReplace: vi.fn(),
      },
      {
        hydrate: vi.fn(async () => {
          callOrder.push('engine3');
          return false;
        }),
        hydrateReplace: vi.fn(),
      },
    ] as unknown as ReturnType<typeof allSyncs>;

    const results = await hydrateSyncEngines(mockEngines, 'merge', 2);
    expect(results).toEqual([true, true, false]);
    expect(callOrder).toHaveLength(3);
    expect(mockEngines[0]!.hydrate).toHaveBeenCalled();
    expect(mockEngines[1]!.hydrate).toHaveBeenCalled();
    expect(mockEngines[2]!.hydrate).toHaveBeenCalled();
  });

  it('calls hydrateReplace when mode is replace', async () => {
    const mockEngines = [
      {
        hydrate: vi.fn(),
        hydrateReplace: vi.fn(async () => true),
      },
    ] as unknown as ReturnType<typeof allSyncs>;

    const results = await hydrateSyncEngines(mockEngines, 'replace', 1);
    expect(results).toEqual([true]);
    expect(mockEngines[0]!.hydrateReplace).toHaveBeenCalled();
    expect(mockEngines[0]!.hydrate).not.toHaveBeenCalled();
  });

  it('schedules idle tasks using fallback or requestIdleCallback', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    scheduleIdle(task);
    vi.runAllTimers();
    expect(task).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('returns a cancel function from scheduleIdle that prevents the queued task from firing', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    const cancel = scheduleIdle(task);
    cancel();
    vi.runAllTimers();
    expect(task).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
