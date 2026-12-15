import { describe, expect, it } from 'vitest';
import { IMPORTED_DATA } from '../manifest';
import { loadSimulator, moduleLoaderById } from './runtime';
import type { ProblemModule } from './types';

const modules = import.meta.glob<ProblemModule>('./problems/*.tsx', { eager: true });

describe('runtime imported simulator registry', () => {
  it('maps every imported problem to exactly its authored simulator', async () => {
    const byId = new Map(Object.values(modules).map((module) => [module.manifestId, module]));
    const resolved = await Promise.all(
      IMPORTED_DATA.map(async (problem) => ({
        id: problem.id,
        simulator: await loadSimulator(problem.id, problem.title, problem.category),
      })),
    );

    expect(resolved).toHaveLength(91);
    // A miss is silent in the app: the problem degrades to the 3-card concept
    // view (or the 1-frame public overview) instead of its walkthrough.
    expect(resolved.filter(({ simulator }) => simulator === undefined).map(({ id }) => id)).toEqual(
      [],
    );
    for (const { id, simulator } of resolved) {
      expect(simulator, id).toBe(byId.get(id)?.simulator);
    }
  }, 30_000);

  it('reaches every simulator directly, without importing the whole catalog', async () => {
    // The manifest-id fallback imports all 91 simulators; it is a safety net,
    // not a lookup any shipped problem should depend on.
    const misses: string[] = [];
    for (const problem of IMPORTED_DATA) {
      const module = await moduleLoaderById(problem.id)?.();
      if (module?.manifestId !== problem.id) misses.push(problem.id);
    }
    expect(misses).toEqual([]);
  }, 30_000);

  it('gives every simulator file a manifest id that exists', () => {
    const ids = new Set(IMPORTED_DATA.map((problem) => problem.id));
    const orphans = Object.entries(modules)
      .filter(([path]) => !path.endsWith('/dp-canvas.tsx'))
      .filter(([, module]) => !ids.has(module.manifestId))
      .map(([path, module]) => `${path} -> ${module.manifestId}`);
    expect(orphans).toEqual([]);
  });
});
