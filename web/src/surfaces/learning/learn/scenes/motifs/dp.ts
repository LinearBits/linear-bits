export const MOTIFS_DP = {
  // Dynamic programming — the table
  'named-state': {
    token: 'Named cell question',
    meaning: 'Each cell answers one question',
  },
  'seed-cells': {
    token: 'Seed cells',
    meaning: 'Base cases stamped before filling',
  },
  'parent-cells': {
    token: 'Parent cells',
    meaning: 'Cells the new cell reads',
  },
  'sealed-cell': {
    token: 'Sealed cell',
    meaning: 'Written once, never rewritten',
  },
  'fill-order': {
    token: 'Scribe walk',
    meaning: 'Direction the table is filled',
  },
  'dead-cell': {
    token: 'Dead cell',
    meaning: 'No transition reaches this cell',
  },
  'rolling-cells': {
    token: 'Rolling two cells',
    meaning: 'Keep only the last cells',
  },
  'rolling-row': {
    token: 'Rolling row',
    meaning: 'Keep only the last row',
  },
  'table-maximum': {
    token: 'Biggest cell wins',
    meaning: 'Answer is the max cell, not the last',
  },

  // Dynamic programming — choices
  'take-or-skip': {
    token: 'Take-or-skip fork',
    meaning: 'Two parents: take and skip',
  },
  'one-two-doors': {
    token: 'One door, two doors',
    meaning: 'Consume one or two symbols',
  },
  'coin-door': {
    token: 'Denomination door',
    meaning: 'A coin jumps to a cheaper cell',
  },
  'adjacency-lock': {
    token: 'Locked neighbor',
    meaning: 'Adjacent picks are forbidden',
  },
  'backward-capacity-walk': {
    token: 'Backward capacity walk',
    meaning: 'Walk capacity down, use once',
  },
  'unreachable-sentinel': {
    token: 'Infinity sentinel',
    meaning: 'Impossible amounts stay unreachable',
  },
  'reachable-sums': {
    token: 'Lit sum ledger',
    meaning: 'Sums a subset can reach',
  },
  'lit-prefix': {
    token: 'Lit prefix',
    meaning: 'A solved prefix permits the next piece',
  },
  'bounded-lookback': {
    token: 'Longest-word reach',
    meaning: 'Look back a bounded distance',
  },

  // Dynamic programming — grids, looms and ranges
  'diagonal-parent': {
    token: 'Diagonal corner',
    meaning: 'Parent one step up-left',
  },
  'prefix-pair': {
    token: 'Two prefixes cross',
    meaning: 'Row prefix meets column prefix',
  },
  'diagonal-match': {
    token: 'Diagonal thread',
    meaning: 'Equal characters step diagonally',
  },
  'neighbour-choice': {
    token: 'Stronger neighbor',
    meaning: 'Mismatch takes up or left',
  },
  'edit-triple': {
    token: 'Three edit doors',
    meaning: 'Delete, insert, or replace',
  },
  'empty-margin-price': {
    token: 'Margin toll',
    meaning: 'Empty prefix costs its length',
  },
  'last-move-in-range': {
    token: 'Last-move question',
    meaning: 'Ask which move happens last',
  },
  'split-at-last': {
    token: 'Two sealed sides',
    meaning: 'Left and right subranges seal first',
  },
  'padded-ends': {
    token: 'Padded boundary',
    meaning: 'Virtual guards at both ends',
  },
  'width-first-fill': {
    token: 'Width-first fill',
    meaning: 'Short ranges sealed before long',
  },
  'matching-guards': {
    token: 'Matching end guards',
    meaning: 'Both ends agree, interior decides',
  },
  'twin-centres': {
    token: 'Odd and even centers',
    meaning: 'Both center kinds must expand',
  },

  // Dynamic programming — growth and modes
  'predecessor-scan': {
    token: 'Backward predecessor sweep',
    meaning: 'Weigh every legal earlier cell',
  },
  'chain-hook': {
    token: 'Chain hook',
    meaning: 'Extend the best legal predecessor',
  },
  'named-modes': {
    token: 'Named rooms',
    meaning: 'One number per named mode',
  },
  'mode-carry': {
    token: 'Yesterday’s mode row',
    meaning: 'Carry all modes forward together',
  },
  'forbidden-transition': {
    token: 'Barred door',
    meaning: 'A transition the rules refuse',
  },

  // Dynamic programming — reference tables
  'count-not-best': {
    token: 'Ways ledger',
    meaning: 'The cell counts routes rather than scoring one',
  },
  'order-locked-loop': {
    token: 'Coins on the outside',
    meaning: 'Loop order decides combinations versus permutations',
  },
  'two-ended-span': {
    token: 'Rope pulled from both ends',
    meaning: 'The state is a span, not a prefix',
  },
  'span-length-order': {
    token: 'Short ropes first',
    meaning: 'Fill by increasing span length',
  },
  'skip-or-take-char': {
    token: 'Two doors per letter',
    meaning: 'Match the character or skip it',
  },
  'sorted-then-linked': {
    token: 'Chain sorted by length',
    meaning: 'Sort first so a predecessor is always earlier',
  },
  'shelf-break': {
    token: 'New shelf',
    meaning: 'Start a fresh group and pay its cost',
  },
  'two-way-sweep': {
    token: 'Left and right lanterns',
    meaning: 'A row maximum built by two opposite sweeps',
  },
  'named-states': {
    token: 'Named booths',
    meaning: 'A small fixed set of labelled states',
  },
  'bitmask-slot': {
    token: 'Row of switches',
    meaning: 'A subset packed into one integer',
  },
  'memo-cache': {
    token: 'Answer pinned to the door',
    meaning: 'Return the stored result instead of recursing',
  },
  'meet-in-middle': {
    token: 'Two halves, one handshake',
    meaning: 'Enumerate each half, then pair them',
  },
  'histogram-row': {
    token: 'Row grown into bars',
    meaning: 'Each row becomes a histogram of the rows above',
  },
  'sentinel-anchor': {
    token: 'Anchor index at the bottom',
    meaning: 'A sentinel under the stack measures the first run',
  },
  'rect-corner-sum': {
    token: 'Four corners of the plot',
    meaning: 'A 2-D range read from four prefix cells',
  },
} as const;
