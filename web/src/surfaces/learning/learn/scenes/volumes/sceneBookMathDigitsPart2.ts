import { requireMathDigitsProblem } from '../problems/sceneMathDigitsProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const NEXT_GREATER_MOTIFS = [
  'suffix-pivot',
  'descending-tail',
  'successor-swap',
] as const satisfies readonly SceneMotifId[];

const FIZZBUZZ_MOTIFS = [
  'named-modes',
  'cycle-loop',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const FACTORIAL_MOTIFS = [
  'seed-cells',
  'greedy-single-state',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const FIBONACCI_MOTIFS = [
  'rolling-cells',
  'seed-cells',
  'bounded-lookback',
] as const satisfies readonly SceneMotifId[];

const PRIME_MOTIFS = [
  'integer-root-window',
  'feasibility-test',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

export const MATH_DIGITS_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireMathDigitsProblem('prep-math-next-greater-element-iii'),
    eyebrow: 'The smallest step up',
    method: 'Next permutation · pivot, swap, reverse',
    accent: 'ice',
    requiredMotifIds: NEXT_GREATER_MOTIFS,
    samples: [
      {
        id: 'next-perm-last-rise',
        title: 'The Last Rise',
        trigger: 'Walk left until a digit sits under a bigger one',
        story:
          'Walking 12443322 from the right, every neighbor falls or ties until index 1, where the 2 sits under a 4, so that 2 is the pivot and the six digits behind it are already arranged as large as those six digits can be.',
        art: drawn({
          archetype: 'rail',
          caption: 'the last rise from the right',
          // 12443322: the tail from index 2 onward never rises.
          values: [1, 2, 4, 4, 3, 3, 2, 2],
          labels: ['1', '2', '4', '4', '3', '3', '2', '2'],
          marks: [1],
          cursors: [{ at: 1, label: '2 < 4, pivot', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 7, label: 'non-increasing: nothing here can grow' },
          note: 'n = 12443322',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'right-to-left'],
      },
      {
        id: 'next-perm-flip-not-sort',
        title: 'Flip, Never Sort',
        trigger: 'Tail still descends? Reverse it',
        story:
          'After the 3 at index 5 trades places with the pivot 2, the tail reads 443222 and is still non-increasing, so reversing it in place produces 222344 and the answer 13222344 — a sort would spend O(d log d) to reach exactly the same digits.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'reverse the tail, never sort',
          // 12443322 after the pivot swap, before the tail is reversed.
          values: [1, 3, 4, 4, 3, 2, 2, 2],
          labels: ['1', '3', '4', '4', '3', '2', '2', '2'],
          marks: [1],
          cursors: [
            { at: 1, label: '3 swapped in', tone: 'write' },
            { at: 5, label: 'the pivot 2 landed', tone: 'read' },
          ],
          band: { from: 2, to: 7, label: 'still descending → flip it' },
          note: '→ 13222344',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'mirror-swap', 'sorted-suffix'],
      },
      {
        id: 'next-perm-no-rise-at-all',
        title: 'No Rise At All',
        trigger: 'Scan ran out? Answer minus one',
        story:
          'The right-to-left scan of 21 finds the 2 sitting above the 1 and then runs out of digits, so no pivot exists, 21 is already the largest arrangement of one 2 and one 1, and the answer is −1 rather than a wrap-around to the smallest arrangement, 12.',
        art: drawn({
          archetype: 'rail',
          caption: 'nothing rises, return minus one',
          // 21: the whole number is its own descending tail.
          values: [2, 1],
          labels: ['2', '1'],
          marks: [0, 1],
          cursors: [
            { at: 1, label: 'scan starts', tone: 'read', step: -1 },
            { at: 0, label: '2 ≥ 1, no pivot', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 1, label: 'already the largest arrangement' },
          note: 'return −1',
        }),
        motifIds: [...NEXT_GREATER_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-fizzbuzz'),
    eyebrow: 'Fifteen, then three, then five',
    method: 'Counted loop · most specific test first',
    accent: 'amber',
    requiredMotifIds: FIZZBUZZ_MOTIFS,
    samples: [
      {
        id: 'fizzbuzz-fifteen-dial',
        title: 'Fifteen Dial',
        trigger: 'The whole pattern fits on one lap',
        story:
          'Fifteen slots carry the entire pattern: Fizz lands on 3, 6, 9 and 12, Buzz on 5 and 10, and only slot 15 carries both, after which the dial laps and 16 behaves exactly as 1 did.',
        art: drawn({
          archetype: 'ring',
          caption: 'the pattern is a fifteen dial',
          // 1 through 15; F is Fizz, B is Buzz, FB is FizzBuzz.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
          labels: ['1', '2', 'F', '4', 'B', 'F', '7', '8', 'F', 'B', '11', 'F', '13', '14', 'FB'],
          marks: [2, 5, 8, 11, 14],
          cursors: [{ at: 14, label: 'FizzBuzz', tone: 'write' }],
          // A band that wraps the seam: 15 rolls straight back onto 1.
          band: { from: 14, to: 0, label: 'the dial laps' },
          note: 'F Fizz · B Buzz',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'wrap-seam'],
      },
      {
        id: 'fizzbuzz-one-string-each',
        title: 'One String Each',
        trigger: 'Every i leaves with exactly one label',
        story:
          'For n = 5 the row reads 1, 2, Fizz, 4, Buzz, each slot holding exactly one string, and no slot holds FizzBuzz because the first number divisible by both 3 and 5 is 15, ten steps past the end of this row.',
        art: drawn({
          archetype: 'rail',
          caption: 'one string per number',
          // The output for n = 5.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', 'Fizz', '4', 'Buzz'],
          marks: [2, 4],
          cursors: [
            { at: 2, label: '3 % 3', tone: 'read', step: 0 },
            { at: 4, label: '5 % 5', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 4, label: 'no FizzBuzz before 15' },
          note: 'n = 5',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'named-state'],
      },
      {
        id: 'fizzbuzz-three-first-trap',
        title: 'Three First',
        trigger: 'Ask the narrowest question first',
        story:
          'Only one room has a fixed place: 15 must be asked first, because a chain that tests i % 3 first sends 15 into the Fizz room and n = 15 ends 13, 14, Fizz instead of 13, 14, FizzBuzz; the 3 and 5 rooms may swap.',
        art: drawn({
          archetype: 'modes',
          caption: 'most specific room first',
          // The three divisibility rooms: 15 must lead; 3 and 5 may swap.
          values: [15, 3, 5],
          labels: ['i % 15', 'i % 3', 'i % 5'],
          secondaryLabels: ['else', 'else'],
          marks: [0],
          focus: 0,
          band: { label: '15 first, or 15 prints Fizz' },
          note: 'i = 15',
        }),
        motifIds: [...FIZZBUZZ_MOTIFS, 'order-locked-loop'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-factorial-number'),
    eyebrow: 'The empty product',
    method: 'Counted loop · one accumulator, seeded at 1',
    accent: 'ice',
    requiredMotifIds: FACTORIAL_MOTIFS,
    samples: [
      {
        id: 'factorial-accumulator-pile',
        title: 'Accumulator Pile',
        trigger: 'Multiply the pile by the next i',
        story:
          'Each bar is the next multiplier and the plates beside them are the accumulator right after that multiply lands — 1, 2, 6, 24, 120 — so the entire history of the product collapses into the single number sitting on top.',
        art: drawn({
          archetype: 'stack',
          caption: 'multiply the pile by i',
          // Bar heights are the multipliers 1..5.
          values: [1, 2, 3, 4, 5],
          marks: [4],
          // Plates are the accumulator after each multiply.
          secondary: [1, 2, 6, 24, 120],
          secondaryLabels: ['result'],
          cursors: [{ at: 4, label: 'i = 5', tone: 'read', step: 0 }],
          note: '5! = 120',
        }),
        motifIds: [...FACTORIAL_MOTIFS, 'running-total'],
      },
      {
        id: 'factorial-empty-product',
        title: 'Empty Product',
        trigger: 'Loop never runs? The seed is the answer',
        story:
          'The rail reads 0! through 5! as 1, 1, 2, 6, 24, 120, and for n = 0 the loop from 2 never runs at all, so the seed is returned untouched — which is precisely why seeding with 0 would turn every one of these into 0.',
        art: drawn({
          archetype: 'rail',
          caption: 'one is the empty product',
          // 0! through 5!.
          values: [1, 1, 2, 6, 24, 120],
          labels: ['1', '1', '2', '6', '24', '120'],
          marks: [0, 1],
          cursors: [{ at: 0, label: '0! = 1', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'the seed already is the answer' },
          note: 'loop starts at 2',
        }),
        motifIds: FACTORIAL_MOTIFS,
      },
      {
        id: 'factorial-pan-tips-at-thirteen',
        title: 'Pan Tips At 13',
        trigger: 'Pick the width before the first multiply',
        story:
          'Twelve factorial is 479 001 600 and still fits a signed 32-bit int, but multiplying in 13 lifts the product to 6 227 020 800 and the pan drops, so the accumulator has to be 64 bits wide before the loop ever starts.',
        art: drawn({
          archetype: 'scale',
          caption: 'the pan tips at thirteen',
          // Two pans: the value on the left, the type ceiling on the right.
          values: [4, 2],
          labels: ['13! ≈ 6.2 × 10⁹', 'int32 cap 2.1 × 10⁹'],
          band: { label: '12! = 479 001 600 is the last that fits' },
          note: 'use 64 bits',
        }),
        motifIds: [...FACTORIAL_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-fibonacci-number'),
    eyebrow: 'Two numbers, no table',
    method: 'Counted loop · (a, b) becomes (b, a + b)',
    accent: 'amber',
    requiredMotifIds: FIBONACCI_MOTIFS,
    samples: [
      {
        id: 'fib-two-rungs-behind',
        title: 'Two Rungs Behind',
        trigger: 'Nothing older than two steps matters',
        story:
          'The rungs climb 0, 1, 1, 2, 3, 5, 8 and the top one is 8 + 5 = 13, so F(7) never reaches further back than two steps and every rung below index 5 could be thrown away the moment it is passed.',
        art: drawn({
          archetype: 'ladder',
          caption: 'each rung reads two back',
          // F(0) through F(7).
          values: [0, 1, 1, 2, 3, 5, 8, 13],
          labels: ['0', '1', '1', '2', '3', '5', '8', '13'],
          marks: [0, 1, 2, 3, 4, 5, 6],
          // The only two rungs the top one actually reads.
          secondaryMarks: [5, 6],
          focus: 7,
          cursors: [{ at: 7, label: 'F(7) = 13', tone: 'write', step: 0 }],
          band: { label: 'every rung reads exactly the two behind it' },
          note: 'n = 7',
        }),
        motifIds: [...FIBONACCI_MOTIFS, 'fill-order'],
      },
      {
        id: 'fib-the-pair-slides',
        title: 'The Pair Slides',
        trigger: 'Overwrite the pair, keep no history',
        story:
          'The top lane is prev and the bottom is cur, and one turn replaces the pair (3, 5) with (5, 8), so the whole row of Fibonacci numbers shrinks to two variables that step right together and never look at what they left behind.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the pair slides right',
          // prev at each turn.
          values: [0, 1, 1, 2, 3, 5],
          labels: ['0', '1', '1', '2', '3', '5'],
          // cur at the same turn: always one Fibonacci step ahead of prev.
          secondary: [1, 1, 2, 3, 5, 8],
          secondaryLabels: ['1', '1', '2', '3', '5', '8'],
          marks: [4],
          secondaryMarks: [4],
          cursors: [
            { at: 4, label: 'prev = 3', tone: 'left', step: 1 },
            { at: 4, label: 'cur 5 → 8', tone: 'write', lane: 'bottom', step: 1 },
          ],
          band: { from: 0, to: 5 },
          note: 'two variables, no array',
        }),
        motifIds: [...FIBONACCI_MOTIFS, 'greedy-single-state'],
      },
      {
        id: 'fib-guard-returns-n',
        title: 'Guard Returns N',
        trigger: 'n ≤ 1? Return n, never cur',
        story:
          'With prev and cur seeded at 0 and 1, asking for F(0) runs the loop zero times and leaves cur holding 1, so returning cur answers 1 for a number whose value is 0 — the n ≤ 1 branch has to hand back n itself.',
        art: drawn({
          archetype: 'rail',
          caption: 'the guard returns n itself',
          // F(0) through F(3): the two seeds and the first two computed values.
          values: [0, 1, 1, 2],
          labels: ['0', '1', '1', '2'],
          marks: [0, 1],
          cursors: [{ at: 0, label: 'n = 0 → 0', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'return n, not cur' },
          note: 'cur starts at 1',
        }),
        motifIds: FIBONACCI_MOTIFS,
      },
    ],
  },
  {
    problem: requireMathDigitsProblem('prep-math-prime-number'),
    eyebrow: 'Stop at the root',
    method: 'Trial division · i × i ≤ n, odds only',
    accent: 'ice',
    requiredMotifIds: PRIME_MOTIFS,
    samples: [
      {
        id: 'prime-stakes-at-the-root',
        title: 'Stakes At The Root',
        trigger: 'i × i passed n? Nothing is left to try',
        story:
          'Testing 29 divides by 3 and then by 5 and stops, because 7 × 7 is 49 and already past 29, so the four larger candidates drawn hollow are never divided at all and 29 comes back prime after two divisions.',
        art: drawn({
          archetype: 'rail',
          caption: 'two stakes around the root',
          // Candidate divisors of 29; 2 is settled by the even guard.
          values: [2, 3, 5, 7, 9, 11, 13],
          labels: ['2', '3', '5', '7', '9', '11', '13'],
          marks: [1, 2],
          hollowMarks: [3, 4, 5, 6],
          cursors: [
            { at: 2, label: '5 × 5 = 25 ≤ 29', tone: 'read', step: 1 },
            { at: 3, label: '7 × 7 = 49 > 29', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'i × i ≤ 29 holds only through 5' },
          note: '29 is prime',
        }),
        motifIds: [...PRIME_MOTIFS, 'monotone-measure'],
      },
      {
        id: 'prime-pairs-straddle',
        title: 'Pairs Straddle',
        trigger: 'Found the small side? The pair is proven',
        story:
          'The factor pairs of 91 are 1 × 91 and 7 × 13, and in each pair one side sits at or below √91 ≈ 9.54 while its partner sits above it, so finding the 7 settles the question and the 13 never has to be tried.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'every pair straddles the root',
          // Small side of each factor pair of 91.
          values: [1, 7],
          labels: ['1', '7'],
          // The partner each one multiplies with.
          secondary: [91, 13],
          secondaryLabels: ['91', '13'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: '7 ≤ 9.54', tone: 'read', step: 0 },
            { at: 1, label: '13 > 9.54', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: '91 = 7 × 13',
        }),
        motifIds: [...PRIME_MOTIFS, 'twin-extremes'],
      },
      {
        id: 'prime-three-guards',
        title: 'Three Guards',
        trigger: 'Answer the small cases before looping',
        story:
          'Three rooms stand in front of the divisor loop: 1 and everything below it answers false, 2 answers true as the one even prime, and any other even number such as 4 is rejected before a single division runs.',
        art: drawn({
          archetype: 'modes',
          caption: 'guards before the loop',
          // One example number per guard.
          values: [1, 2, 4],
          labels: ['n < 2', 'n = 2', 'n even'],
          secondaryLabels: ['then', 'then'],
          marks: [1],
          focus: 0,
          band: { label: 'the loop only ever sees odd n ≥ 3' },
          note: '1 is not prime',
        }),
        motifIds: [...PRIME_MOTIFS, 'named-modes'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
