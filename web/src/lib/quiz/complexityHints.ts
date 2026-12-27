/** Big-O hint strings for quiz choice detail clauses. */
const COMPLEXITY_HINTS: Readonly<Record<string, string>> = {
  'O(1)': 'constant work per step',
  'O(log n)': 'halve the search space',
  'O(n)': 'one pass over input',
  'O(n log n)': 'sort or divide-and-conquer',
  'O(n²)': 'nested loops over n',
  'O(2ⁿ)': 'explore every subset',
  'O(n!)': 'branching narrows each deeper row',
  'O(V+E)': 'visit every node and edge',
  'O(m·n)': 'grid fill',
};

export const COMPLEXITY_POOL = Object.freeze(Object.keys(COMPLEXITY_HINTS));

/** Authors write one bound several ways: `O(m*n)`, `O(m · n)`, `O(n^2)`. */
function boundKey(complexity: string): string {
  return complexity
    .replace(/\s+/g, '')
    .replace(/[*×]/g, '·')
    .replace(/\^2/g, '²')
    .replace(/2\^n/g, '2ⁿ');
}

const HINT_BY_BOUND = new Map(
  Object.entries(COMPLEXITY_HINTS).map(([bound, hint]) => [boundKey(bound), hint]),
);

export function knownComplexityHint(complexity: string): string | undefined {
  return HINT_BY_BOUND.get(boundKey(complexity));
}

export function complexityHint(complexity: string): string {
  return knownComplexityHint(complexity) ?? 'match the observed growth';
}

export function formatComplexityChoice(complexity: string): string {
  return `${complexity} — ${complexityHint(complexity)}`;
}
