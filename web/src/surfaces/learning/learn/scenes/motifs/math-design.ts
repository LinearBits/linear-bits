export const MOTIFS_MATH_DESIGN = {
  // Math — lamps and bits
  'bit-lamps': {
    token: 'Row of lamps',
    meaning: 'A number as its binary digits',
  },
  'lowest-bit': {
    token: 'Right-hand lamp',
    meaning: 'n & 1 is the parity',
  },
  'clear-lowest-set': {
    token: 'Snuff the lowest lit lamp',
    meaning: 'n & (n − 1)',
  },
  'single-lamp': {
    token: 'Exactly one lamp lit',
    meaning: 'A power of two',
  },
  'shift-ladder': {
    token: 'Lamps sliding right',
    meaning: 'Each shift is one halving',
  },
  'pair-off': {
    token: 'Everyone finds a partner',
    meaning: 'Duplicates annihilate and the odd one remains',
  },
  'expected-total': {
    token: 'Total the board should show',
    meaning: 'The sum a complete set must reach',
  },
  'closed-form': {
    token: 'One line instead of a loop',
    meaning: 'The answer is arithmetic, not iteration',
  },

  // Math — digits and carries
  'digit-peel': {
    token: 'Peeled last digit',
    meaning: 'n % 10, then n / 10',
  },
  'digit-grow': {
    token: 'Number grown from the right',
    meaning: 'out = out × 10 + digit',
  },
  'mirror-digits': {
    token: 'Number read in a mirror',
    meaning: 'Compare against its own reversal',
  },
  'flipped-pairs': {
    token: 'Digits that survive a turn',
    meaning: 'Only 0, 1, 6, 8 and 9 rotate',
  },
  'last-occurrence-table': {
    token: 'Rightmost sighting',
    meaning: 'Where each digit last appears',
  },
  'suffix-pivot': {
    token: 'Break in the descending tail',
    meaning: 'The rightmost rise decides the swap',
  },
  'carry-column': {
    token: 'Carried pebble',
    meaning: 'The overflow owed to the next column',
  },
  'right-to-left': {
    token: 'Columns added from the right',
    meaning: 'Least significant digit first',
  },
  'partial-product-grid': {
    token: 'Grade-school lattice',
    meaning: 'i + j names the column a product lands in',
  },
  'radix-place': {
    token: 'Place-value ruler',
    meaning: 'The weight of each column',
  },
  'bijective-base': {
    token: 'Alphabet with no zero',
    meaning: 'Base-26 columns start at one, not zero',
  },
  'overflow-guard': {
    token: 'Guard rail at the limit',
    meaning: 'Clamp or reject before the value wraps',
  },
  'greedy-symbol-table': {
    token: 'Largest coin first',
    meaning: 'Take the biggest symbol that still fits',
  },
  'chunk-by-thousand': {
    token: 'Three-digit blocks',
    meaning: 'Name each group, then its scale word',
  },

  // Math — powers, points and sampling
  'halving-exponent': {
    token: 'Exponent folded in half',
    meaning: 'x^n is (x^(n/2)) squared',
  },
  'odd-exponent-tax': {
    token: 'One spare factor',
    meaning: 'An odd power owes one extra multiply',
  },
  'integer-root-window': {
    token: 'Two stakes around the root',
    meaning: 'Binary search the integer square root',
  },
  'squared-distance': {
    token: 'Distance without the root',
    meaning: 'Compare x² + y² directly',
  },
  'angle-order': {
    token: 'Clock hands sorted',
    meaning: 'Points ordered by their angle',
  },
  'wrapped-angles': {
    token: 'Second lap on the dial',
    meaning: 'Repeat the angles plus 360° so a window may wrap',
  },
  'uniform-draw': {
    token: 'Even-sided die',
    meaning: 'Every outcome equally likely',
  },
  'rejection-redraw': {
    token: 'Reroll on a blocked face',
    meaning: 'Draw again when the sample is invalid',
  },
  'gap-index': {
    token: 'Seats renumbered without the gaps',
    meaning: 'Map an index past the excluded values',
  },
  'rising-even-weights': {
    token: 'Rising even weights',
    meaning: 'Take 2, 4, 6 … and give the remainder to the last',
  },

  // Design — two structures, one invariant
  'paired-index': {
    token: 'Twinned ledger and shelf',
    meaning: 'A map and an array kept in step',
  },
  'swap-with-last': {
    token: 'Gap filled from the end',
    meaning: 'Constant-time delete by moving the tail item',
  },
  'recency-order': {
    token: 'Front of the queue is freshest',
    meaning: 'Most recently used sits at the head',
  },
  'evict-tail': {
    token: 'Back of the line goes home',
    meaning: 'Drop the least recently used',
  },
  'version-stamp': {
    token: 'Dated slip in the folder',
    meaning: 'Each write records the snapshot it belongs to',
  },
  'copy-on-write': {
    token: 'Only the changed page copied',
    meaning: 'Share until something is written',
  },
  'span-registry': {
    token: 'Tape stuck on the timeline',
    meaning: 'Booked ranges kept sorted and disjoint',
  },
  'overlap-test': {
    token: 'Two tapes touching',
    meaning: 'startA < endB and startB < endA',
  },
  'per-key-clock': {
    token: 'Last-seen stamp per name',
    meaning: 'Rate limit from a stored timestamp',
  },
  'bounded-counter': {
    token: 'Row of counters with a cap',
    meaning: 'One count per category, each with a limit',
  },
  'line-tallies': {
    token: 'Score per line',
    meaning: 'Row, column and diagonal running totals',
  },
  'corner-partners': {
    token: 'Corner partners counted',
    meaning: 'A diagonal pair names the other two corners',
  },
} as const;
