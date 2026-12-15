import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * P0-13, and the reason it survived a "fix": the deck shows its problem count in
 * FOUR places — the sticky sub-header, the sr-only live region, the completion
 * screen, and each card's own counter chip. Only the sub-header was converted,
 * so a 6-problem data-structure topic showed "Problem 1 of 6" beside a card chip
 * reading "2/7", and the completion screen claimed 7 problems.
 *
 * The synthetic image-quiz block is prepended by `deckModel` and is not a
 * problem. Every learner-facing count must come from `problemBlocks` /
 * `problemIndex`, never the raw `blocks` / `pIdx` walk position — those stay
 * correct only for walk arithmetic (clamping, the assembly-phase offset).
 */
const source = readFileSync(new URL('./MobileDeck.tsx', import.meta.url), 'utf8');

describe('deck problem counters', () => {
  it('never feeds a learner-facing count from the raw walk position', () => {
    const offenders = source
      .split('\n')
      .map((line, index) => ({ line: line.trim(), index: index + 1 }))
      .filter(
        ({ line }) =>
          /problemCount=\{blocks\.length\}/.test(line) ||
          /problemIndex=\{pIdx\}/.test(line) ||
          /Problem \$\{pIdx \+ 1\} of \$\{blocks\.length\}/.test(line),
      )
      .map(({ line, index }) => `MobileDeck.tsx:${index}  ${line}`);
    expect(offenders).toEqual([]);
  });

  it('counts problems from the filtered set in every display site', () => {
    // Sub-header, live region, completion screen, and the two card views.
    expect(source.split('problemBlocks.length').length - 1).toBeGreaterThanOrEqual(5);
    expect(source.split('problemIndex={problemIndex}').length - 1).toBe(2);
  });

  it('keeps the raw walk position for assembly-phase arithmetic', () => {
    // These are offsets past the end of `blocks`, not problem numbers.
    expect(source).toContain('pIdx - blocks.length + 1');
  });
});
