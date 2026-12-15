import type { MemoryRoomClimbKey } from './roomSpec';

export const BIG_O_NOTATION_ORDER: readonly MemoryRoomClimbKey[] = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(2ⁿ)',
  'O(n!)',
];

export const BIG_O_NOTATION_ART = {
  'O(1)': {
    file: 'professor-quest-o-1-portal.webp',
    name: 'Constant',
    description: 'One doorway, however many items wait outside.',
  },
  'O(log n)': {
    file: 'professor-quest-o-log-n-leaps.webp',
    name: 'Logarithmic',
    description: 'Each leap skips a growing stretch of the path.',
  },
  'O(n)': {
    file: 'professor-quest-o-n-platforms.webp',
    name: 'Linear',
    description: 'One pass grows with the number of items.',
  },
  'O(n log n)': {
    file: 'professor-quest-o-n-log-n-tiers.webp',
    name: 'Linearithmic',
    description: 'A full set of steps at each shrinking level.',
  },
  'O(n²)': {
    file: 'professor-quest-o-n2-grid.webp',
    name: 'Quadratic',
    description: 'Every row meets every column of the grid.',
  },
  'O(2ⁿ)': {
    file: 'professor-quest-o-2n-branching.webp',
    name: 'Exponential',
    description: 'Each decision splits the route in two.',
  },
  'O(n!)': {
    file: 'professor-quest-o-n-factorial-fan.webp',
    name: 'Factorial',
    description: 'Each turn fans into every remaining choice.',
  },
} as const satisfies Record<
  MemoryRoomClimbKey,
  Readonly<{ file: string; name: string; description: string }>
>;

export function bigONotationFromClimbCode(code: string | undefined): MemoryRoomClimbKey | null {
  const notation = /^worst case (O\([^)]*\))/.exec(code ?? '')?.[1];
  return BIG_O_NOTATION_ORDER.find((candidate) => candidate === notation) ?? null;
}
