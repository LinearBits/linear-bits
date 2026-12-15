/**
 * `@linear-anim/runtime/loader` — animation & problem metadata types shared by
 * the learning app, catalog generators, and authoring tools (folded from the
 * retired `@linear-anim/loader` workspace).
 */
export type AnimationMeta = {
  id: string;
  title: string;
  difficulty: string;
  tags: string[];
  summary: string;
  tier: string;
  group: string;
  category?: string;
  number?: string;
  source?: string;
  /** Which problem this animation visualizes (defaults to its own id). */
  problemId?: string;
  /** Human label when a problem has more than one animation ("Iterative", "Recursive"). */
  variant?: string;
};

/**
 * A problem owns an ordered list of animation ids (its visualizations). For the
 * common 1:1 case `animations` is `[id]`. Adding a second animation appends here.
 */
export type ProblemMeta = {
  id: string;
  title: string;
  difficulty: string;
  tags: string[];
  summary: string;
  tier: string;
  group: string;
  category?: string;
  number?: string;
  source?: string;
  animations: string[];
  defaultAnimation: string;
};
