/** Courses where every problem has a doodle explainer (the coverage gate). */
export const SCRIBBLE_COURSES: ReadonlySet<string> = new Set([
  'arrays',
  'strings',
  'hash-maps',
  'linked-lists',
  'stacks-queues',
  'trees',
  'tries',
  'heaps',
  'matrices',
  'database',
  'backtracking',
  'graphs',
  'binary-search',
  'dynamic-programming',
  'greedy',
  'sliding-window',
  'sorting',
  'intervals',
  'prefix-sum',
  'math',
  'streams-io',
  'design',
]);

/** Single problems with an explainer outside those courses. */
const SCRIBBLE_EXTRA_IDS: readonly string[] = Object.freeze([]);
export const SCRIBBLE_EXTRAS: ReadonlySet<string> = new Set<string>(SCRIBBLE_EXTRA_IDS);
