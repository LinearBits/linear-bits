import { describe, expect, it } from 'vitest';
import { allPatternLessons } from '@/content/patternLessons';
import { patternFlowConnections, patternFlowSteps } from './PatternFlowCanvas';

describe('PatternFlowCanvas jigsaw model', () => {
  it('reduces every pattern illustration to three vertical steps and two connections', () => {
    for (const lesson of allPatternLessons()) {
      const design = lesson.designs[0];
      expect(design).toBeDefined();
      if (!design) continue;

      const steps = patternFlowSteps(design.spec);
      expect(steps).toHaveLength(3);
      expect(steps[0]?.id).toBe(design.spec.nodes[0]?.id);
      expect(steps[2]?.id).toBe(design.spec.nodes.at(-1)?.id);
      expect(new Set(steps.map((step) => step.id)).size).toBe(3);
      expect(patternFlowConnections(steps)).toEqual([
        [steps[0]?.id, steps[1]?.id],
        [steps[1]?.id, steps[2]?.id],
      ]);
    }
  });
});
