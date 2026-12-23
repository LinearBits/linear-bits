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
const read = (file: string) => readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
const DECK_FILES = ['MobileDeck.tsx', 'MobileDeckChrome.tsx', 'MobileDeckCardView.tsx'];
const source = read('MobileDeck.tsx');

describe('deck problem counters', () => {
  it('never feeds a learner-facing count from the raw walk position', () => {
    const offenders = DECK_FILES.flatMap((file) =>
      read(file)
        .split('\n')
        .map((line, index) => ({ file, line: line.trim(), index: index + 1 })),
    )
      .filter(
        ({ line }) =>
          /problem(?:Count|Total)=\{blocks\.length\}/.test(line) ||
          /problemIndex=\{pIdx\}/.test(line) ||
          /Problem \$\{pIdx \+ 1\} of \$\{blocks\.length\}/.test(line),
      )
      .map(({ file, line, index }) => `${file}:${index}  ${line}`);
    expect(offenders).toEqual([]);
  });

  it('counts problems from the filtered set in every display site', () => {
    // Sub-header, live region, completion screen, and the card view.
    expect(source).toContain('problemTotal={problemBlocks.length}');
    expect(source).toContain('of ${problemBlocks.length}, step');
    expect(source.split('problemCount={problemBlocks.length}').length - 1).toBe(2);
    expect(source.split('problemIndex={problemIndex}').length - 1).toBe(2);
    expect(read('MobileDeckChrome.tsx')).toContain(
      'Problem ${problemIndex + 1} of ${problemTotal}',
    );
    // The card view hands both to each of its two counted cards.
    const cardView = read('MobileDeckCardView.tsx');
    expect(cardView.split('problemIndex={problemIndex}').length - 1).toBe(2);
    expect(cardView.split('problemCount={problemCount}').length - 1).toBe(2);
  });

  it('keeps the raw walk position for assembly-phase arithmetic', () => {
    // These are offsets past the end of `blocks`, not problem numbers.
    expect(source).toContain('pIdx - blocks.length + 1');
  });
});
