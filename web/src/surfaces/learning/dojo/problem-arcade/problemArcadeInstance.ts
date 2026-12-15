import type { ProblemArcadeSpec } from './levels/arcadeSpec';

export interface ProblemArcadeInstanceProps {
  /** This problem's own progress namespace, e.g. `problem-arcade:two-sum-sorted`. */
  gameId: string;
  spec: ProblemArcadeSpec;
}
