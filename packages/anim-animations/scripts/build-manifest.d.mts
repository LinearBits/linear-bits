/** Where an alternate-solution replay is authored for its owner's group. */
export function alternativeFile(
  owner: { id: string; group: string; category?: string },
  approachId: string,
): string;

export interface ProblemVariantEntry {
  animations: string[];
  default?: string;
  labels?: Record<string, string>;
}

/** Load base problemVariants.json merged with per-problem src/<id>/variants.json drop-ins. */
export function loadVariants(): Record<string, ProblemVariantEntry>;
