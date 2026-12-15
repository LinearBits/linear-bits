import { describe, expect, it } from 'vitest';
import { PROBLEM_ARCADE_ENGINES } from '@/content/dojo/problem-arcade/_generated/problemArcadeIndex';
import {
  buildDesignLabArcadeLevels,
  DESIGN_LAB_DEFAULT_SPEC,
} from '@/surfaces/learning/dojo/problem-arcade/levels/designLabLevels';
import { designLabChoiceIndex, designLabKeys } from './designLabKeys';

const designProblemIds = Object.entries(PROBLEM_ARCADE_ENGINES)
  .filter(([, kind]) => kind === 'design-lab')
  .map(([pluginId]) => pluginId);

describe('Design Lab keyboard choices', () => {
  it('offers exactly the available keys in every reviewed problem machine', () => {
    expect(designProblemIds.length).toBeGreaterThan(0);
    for (const pluginId of designProblemIds) {
      const levels = buildDesignLabArcadeLevels({ ...DESIGN_LAB_DEFAULT_SPEC, pluginId });
      for (const level of levels) {
        for (const step of level.steps) {
          expect(step.correct, `${pluginId} ${level.id}`).toBeGreaterThanOrEqual(0);
          expect(step.correct, `${pluginId} ${level.id}`).toBeLessThan(step.choices.length);
          expect(step.choices.length, `${pluginId} ${level.id}`).toBeLessThanOrEqual(9);
          const keys = designLabKeys(step.choices.length).map(([key]) => key);
          expect(keys).toEqual([...step.choices.map((_, index) => String(index + 1)), 'esc']);
          expect(designLabChoiceIndex(String(step.correct + 1), step.choices.length)).toBe(
            step.correct,
          );
          expect(
            designLabChoiceIndex(String(step.choices.length + 1), step.choices.length),
          ).toBeNull();
        }
      }
    }
  });
});
