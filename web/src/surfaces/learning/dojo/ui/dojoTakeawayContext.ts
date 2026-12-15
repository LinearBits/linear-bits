import { createContext } from 'react';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import type { DojoInterviewTakeawayData } from './DojoInterviewTakeaway';

export const DojoTakeawayContext = createContext<DojoInterviewTakeawayData | null>(null);

export function problemArcadeTakeaway(spec: ProblemArcadeSpec): DojoInterviewTakeawayData {
  return {
    patternTitle: spec.title,
    concept: spec.pattern,
    invariant: spec.invariant,
    timeComplexity: spec.timeComplexity ?? 'input-dependent time',
    spaceComplexity: spec.spaceComplexity ?? 'input-dependent auxiliary space',
    interviewScript: `${spec.statement} ${spec.nextMove} ${spec.proof}`,
    pitfall: spec.guardrail,
  };
}
