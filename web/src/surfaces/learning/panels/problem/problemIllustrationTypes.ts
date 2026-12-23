export type ProblemIllustrationKind =
  | 'grid'
  | 'sliding-window'
  | 'two-pointers'
  | 'binary-search'
  | 'array'
  | 'string'
  | 'linked-list'
  | 'tree'
  | 'heap'
  | 'graph'
  | 'intervals'
  | 'stack'
  | 'queue'
  | 'dynamic-programming'
  | 'backtracking'
  | 'generic';

export type ArrayIllustrationVisual =
  | 'scan'
  | 'two-sum-pointers'
  | 'two-sum-map'
  | 'window'
  | 'bubble-sort'
  | 'selection-sort'
  | 'insertion-sort'
  | 'merge-sort'
  | 'quick-sort'
  | 'duplicate-missing'
  | 'duplicate-cycle'
  | 'intersection'
  | 'majority-vote'
  | 'jump-reach'
  | 'max-product'
  | 'stock-profit'
  | 'merge-arrays'
  | 'compact'
  | 'move-zeros'
  | 'dedupe'
  | 'next-permutation'
  | 'reverse'
  | 'rotate'
  | 'prefix-suffix'
  | 'container-water'
  | 'rain-water'
  | 'histogram'
  | 'task-schedule';

export const NUMERIC_ARRAY_VISUALS: ReadonlySet<ArrayIllustrationVisual> =
  new Set<ArrayIllustrationVisual>([
    'scan',
    'window',
    'bubble-sort',
    'selection-sort',
    'insertion-sort',
    'merge-sort',
    'quick-sort',
    'two-sum-pointers',
    'two-sum-map',
    'jump-reach',
    'max-product',
    'next-permutation',
    'stock-profit',
    'rotate',
    'histogram',
    'majority-vote',
    'duplicate-missing',
    'duplicate-cycle',
    'intersection',
    'merge-arrays',
    'move-zeros',
    'dedupe',
    'reverse',
    'prefix-suffix',
    'container-water',
    'rain-water',
  ]);

export interface ProblemIllustrationField {
  label: string;
  value: string;
}

export interface ProblemIllustrationModel {
  kind: ProblemIllustrationKind;
  arrayVisual: ArrayIllustrationVisual;
  label: string;
  detail: string;
  values: string[];
  secondaryValues: string[];
  grid: string[][];
  edges: Array<readonly [string, string]>;
  fields: ProblemIllustrationField[];
  hints: readonly [string, string, string];
  target?: string;
  windowSize?: number;
  maxWindowSum?: boolean;
  stringVisual?:
    | 'anagram'
    | 'isomorphic'
    | 'common-prefix'
    | 'unique-substring'
    | 'min-window'
    | 'min-remove-parentheses'
    | 'min-add-parentheses'
    | 'word-break'
    | 'word-wrap';
  stringPair?: readonly [string, string];
  stringWords?: readonly string[];
  stringText?: string;
  wrapWidth?: number;
  cooldown?: number;
  cycleAt?: number;
}

export const STRING_VISUAL_LABELS: Record<
  NonNullable<ProblemIllustrationModel['stringVisual']>,
  string
> = {
  anagram: 'Anagram tally',
  isomorphic: 'Isomorphic map',
  'common-prefix': 'Common prefix',
  'unique-substring': 'Longest unique span',
  'min-window': 'Minimum covering window',
  'min-remove-parentheses': 'Remove unmatched brackets',
  'min-add-parentheses': 'Add missing brackets',
  'word-break': 'Reachable dictionary cuts',
  'word-wrap': 'Minimum cost line breaks',
};

export interface ProblemIllustrationSource {
  id: string;
  title: string;
  tags: readonly string[];
  input: unknown;
}
