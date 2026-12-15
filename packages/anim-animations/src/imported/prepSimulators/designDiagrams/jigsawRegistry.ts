import jigsaws from '@linearbits/course-design/problem-jigsaws' with { type: 'json' };

export type JigsawTabShape = 'knob' | 'key' | 'arrow' | 'gem';

export interface JigsawPair {
  id: string;
  shape: JigsawTabShape;
  /** Fact quoted/paraphrased from the problem statement (fixed left piece). */
  clue: string;
  /** The design move that fact forces (draggable right piece). */
  answer: string;
  /** Shown once the pair locks — why the clue forces the answer. */
  why: string;
}

export interface JigsawTrap {
  id: string;
  shape: JigsawTabShape;
  /** A tempting-but-wrong design move mixed into the tray. */
  label: string;
  /** Teaching line shown when the trap is tried (or left over at the end). */
  whyNot: string;
}

export interface DesignJigsawSpec {
  title: string;
  prompt: string;
  pairs: JigsawPair[];
  traps?: JigsawTrap[];
  reveal: {
    headline: string;
    code?: string[];
    complexity?: string;
  };
}

/**
 * Per-problem "insight jigsaw" specs keyed by design problem id.
 * Each puzzle scatters the problem statement into clue pieces; fitting the
 * design move each clue *forces* assembles the core insight of the solution.
 * Trap pieces are plausible over-engineering — rejecting them teaches too.
 */
export const designJigsaws = jigsaws as Record<string, DesignJigsawSpec>;

export function getDesignJigsaw(id: string): DesignJigsawSpec | undefined {
  return designJigsaws[id];
}

/** True when an insight jigsaw exists for this problem id. */
export function hasDesignJigsaw(problemId?: string): boolean {
  return !!(problemId && designJigsaws[problemId]);
}
