export type ProblemMemoryCard = {
  recognitionCue: string;
  invariant: string;
  anchor: string;
  moves: readonly [string, string, string];
  pitfall: string;
  /** One-line real use. Present only where authored (Sorting first). */
  applications?: string;
  edgeChecks: readonly string[];
  complexity: string;
  story?: string;
};
