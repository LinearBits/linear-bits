import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * A closed-book denial resolves as `[]` (see `sceneBookApi.requestTopic`) and
 * must not throw. `SceneBookContent` receives an EMPTY array, and `[]` is
 * truthy: an `entries ? … : denied ? …` chain silently takes the first branch
 * and renders "0 problems" and "Problem 1".
 *
 * Both readouts must therefore test the denied case BEFORE the entries case.
 */
const source = readFileSync(new URL('./SceneBookContent.tsx', import.meta.url), 'utf8');

describe('scene book denial readouts', () => {
  it('derives the denied state from a resolved-but-empty volume', () => {
    expect(source).toContain('const loadDenied = entries !== null && entries.length === 0;');
  });

  it('tests denied before entries in every readout', () => {
    const deniedAt = [...source.matchAll(/\{loadDenied$/gm)].map((m) => m.index ?? -1);
    expect(deniedAt.length).toBeGreaterThanOrEqual(2);
    // No readout may open on `entries ?` / `!entries ?` before its denied check.
    for (const start of deniedAt) {
      const before = source.slice(Math.max(0, start - 220), start);
      expect(/\{!?entries$/m.test(before), source.slice(start - 120, start + 60)).toBe(false);
    }
  });
});
