import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

type Pair = readonly [index: number, value: number];

function nonzero(values: readonly number[]): Pair[] {
  return values.flatMap((value, index) => (value === 0 ? [] : [[index, value] as const]));
}

export function sparseDotTrace(
  a: readonly number[],
  b: readonly number[],
): {
  steps: DesignLabStep[];
  result: number;
} {
  if (a.length !== b.length) throw new Error('sparse vectors must have equal length');
  const left = nonzero(a);
  const right = nonzero(b);
  const steps: DesignLabStep[] = [];
  let i = 0;
  let j = 0;
  let sum = 0;
  const state = (): DesignLabStep['state'] => [
    {
      label: 'A nonzero entries',
      value: left.map(([at, value]) => `${at}:${value}`).join('  ') || 'empty',
    },
    {
      label: 'B nonzero entries',
      value: right.map(([at, value]) => `${at}:${value}`).join('  ') || 'empty',
    },
    {
      label: 'Cursors and sum',
      value: `A ${i}/${left.length} · B ${j}/${right.length} · sum ${sum}`,
    },
  ];
  while (i < left.length && j < right.length) {
    const [ai, av] = left[i]!;
    const [bi, bv] = right[j]!;
    if (ai === bi) {
      choose(
        steps,
        `compare A[${ai}] and B[${bi}]`,
        `The nonzero indices meet at ${ai}. What contributes to the dot product?`,
        state(),
        `Multiply ${av}×${bv}; add ${av * bv}; advance both`,
        [`Skip A index ${ai}`, `Skip B index ${bi}`],
        `Both vectors are nonzero at ${ai}; the running sum becomes ${sum + av * bv}.`,
        'Matching indices contribute their product, then both cursors move.',
      );
      sum += av * bv;
      i += 1;
      j += 1;
    } else if (ai < bi) {
      choose(
        steps,
        `compare A[${ai}] and B[${bi}]`,
        `A's next nonzero index ${ai} is smaller than B's ${bi}. Which cursor can advance?`,
        state(),
        `Advance A past ${ai}`,
        [`Multiply ${av}×${bv} anyway`, `Advance B past ${bi}`],
        `B has no nonzero entry at ${ai}; A advances without changing the sum.`,
        'Different indices never multiply. Advance the smaller index.',
      );
      i += 1;
    } else {
      choose(
        steps,
        `compare A[${ai}] and B[${bi}]`,
        `B's next nonzero index ${bi} is smaller than A's ${ai}. Which cursor can advance?`,
        state(),
        `Advance B past ${bi}`,
        [`Multiply ${av}×${bv} anyway`, `Advance A past ${ai}`],
        `A has no nonzero entry at ${bi}; B advances without changing the sum.`,
        'Different indices never multiply. Advance the smaller index.',
      );
      j += 1;
    }
  }
  choose(
    steps,
    'finish sparse dot product',
    'One nonzero list is exhausted. What is the final dot product?',
    state(),
    String(sum),
    [String(sum + 1), String(sum === 0 ? 2 : sum - 1)],
    `No unmatched coordinate can add another product; the answer is ${sum}.`,
    'Only equal nonzero indices contributed to the sum.',
  );
  return { steps, result: sum };
}
