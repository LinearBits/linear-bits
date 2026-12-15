import { describe, expect, it } from 'vitest';
import { buildProblemDojoDefinition } from './buildProblemDojoDefinition';
import { authoringProblemDojoSeeds } from './problemDojoAuthoring.testSupport';

const authoringDefinitions = Object.values(authoringProblemDojoSeeds).map((seed) =>
  buildProblemDojoDefinition(seed, seed.brief),
);

/**
 * The option order is derived from the level id, so any bias is baked in for
 * every learner on every device, forever. The shuffle previously drew its swap
 * index from `seed % n` — the low bits of a power-of-two-modulus LCG, which are
 * near-degenerate — and parked the correct answer in slot 1 for a third of all
 * gates.
 */
describe('problem dojo option order', () => {
  it('spreads the correct answer evenly across the four slots', () => {
    const slots = [0, 0, 0, 0];
    let total = 0;
    for (const definition of authoringDefinitions) {
      for (const level of definition.levels) {
        const index = level.options.findIndex((option) => option.id === level.answerId);
        expect(index).toBeGreaterThanOrEqual(0);
        slots[index] = (slots[index] ?? 0) + 1;
        total += 1;
      }
    }

    expect(total).toBeGreaterThan(500);
    for (const count of slots) {
      const share = count / total;
      expect(share).toBeGreaterThan(0.2);
      expect(share).toBeLessThan(0.3);
    }
  });

  it('keeps the four options distinct and stable for a given level', () => {
    const [definition] = authoringDefinitions;
    for (const level of definition!.levels) {
      const ids = level.options.map((option) => option.id);
      expect(new Set(ids).size).toBe(4);
      expect(new Set(level.options.map((option) => option.label)).size).toBe(4);
      expect(ids).toContain(level.answerId);
    }
  });

  it('uses deterministic opaque ids without answer-role markers', () => {
    for (const definition of authoringDefinitions) {
      for (const level of definition.levels) {
        for (const option of level.options) {
          const suffix = option.id.slice(`${level.id}:option:`.length);
          expect(suffix, option.id).toMatch(/^[a-z0-9]{14}$/);
          expect(option.id, level.id).not.toMatch(/answer|correct|contrast/i);
        }
        expect(level.answerId, level.id).not.toMatch(/answer|correct|contrast/i);
      }
    }
  });
});
