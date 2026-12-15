export const MOTIFS_ARRAY = {
  'hash-brown-map': {
    token: 'Hash-brown map',
    meaning: 'Hash map lookup',
  },
  'complement-partner': {
    token: 'Missing hash brown',
    meaning: 'target − current',
  },
  'check-before-store': {
    token: 'Check-then-file gate',
    meaning: 'Look up before insert',
  },
  'pointer-penguins': {
    token: 'Pointer penguins',
    meaning: 'Index cursors',
  },
  'sorted-rails': {
    token: 'Ordered path',
    meaning: 'Sorted input',
  },
  'inward-squeeze': {
    token: 'Inward arrows',
    meaning: 'Move the safe side',
  },
  'closing-frame': {
    token: 'Closing frame',
    meaning: 'Both ends step inward together',
  },
  'parallel-scan': {
    token: 'Twin lanes',
    meaning: 'Scan both arrays',
  },
  'shared-match-gate': {
    token: 'Shared golden gate',
    meaning: 'Equal values advance together',
  },
  'smaller-advances': {
    token: 'Solo step arrow',
    meaning: 'Advance only the smaller value',
  },
  'rear-write-crane': {
    token: 'Rear-loading crane',
    meaning: 'Backward write pointer',
  },
  'spare-capacity': {
    token: 'Empty rear slots',
    meaning: 'Destination buffer',
  },
  'largest-first': {
    token: 'Largest glowing crate',
    meaning: 'Write the larger value',
  },
  'protected-unread': {
    token: 'Guarded cargo',
    meaning: 'Protect unread values',
  },

  // Cursors and boundaries
  'read-scout': {
    token: 'Scout lantern',
    meaning: 'Read cursor explores ahead',
  },
  'write-boundary': {
    token: 'Chalk write line',
    meaning: 'Write cursor ends the kept prefix',
  },
  'pivot-marker': {
    token: 'Pivot flag',
    meaning: 'Chosen split position',
  },
  'ascent-pivot': {
    token: 'Rising flag',
    meaning: 'First rise scanning right to left',
  },
  'tortoise-hare': {
    token: 'Tortoise and hare',
    meaning: 'Slow and fast cursors',
  },

  // Order and finished regions
  'sorted-prefix': {
    token: 'Sealed left slots',
    meaning: 'Finished head grows right',
  },
  'sorted-suffix': {
    token: 'Sealed right edge',
    meaning: 'Finished tail grows left',
  },
  'distinct-prefix': {
    token: 'Stamped unique run',
    meaning: 'Kept distinct values',
  },
  'zero-tail': {
    token: 'Empty crates at the end',
    meaning: 'Leftover slots after packing',
  },
  'mirror-swap': {
    token: 'Mirror gloves',
    meaning: 'Swap symmetric positions',
  },
  'wrap-seam': {
    token: 'Wrap seam',
    meaning: 'Rotation boundary at k',
  },
  'triple-flip': {
    token: 'Three turntable flips',
    meaning: 'Reverse all, head, tail',
  },
  'descending-tail': {
    token: 'Downhill tail',
    meaning: 'Non-increasing suffix',
  },
  'successor-swap': {
    token: 'Next-bigger badge',
    meaning: 'Swap the smallest larger value',
  },

  // Lookup structures
  'frequency-ledger': {
    token: 'Tally board',
    meaning: 'Count occurrences',
  },
  'seen-set': {
    token: 'Stamped guest list',
    meaning: 'Values already visited',
  },

  // Windows
  'fixed-window': {
    token: 'Glowing k-car',
    meaning: 'Window of fixed size k',
  },
  'elastic-window': {
    token: 'Accordion car',
    meaning: 'Window that stretches and shrinks',
  },
  'enter-exit-meter': {
    token: 'Add–subtract meter',
    meaning: 'O(1) window update',
  },
  'duplicate-alarm': {
    token: 'Repeated badge',
    meaning: 'Duplicate inside the window',
  },
  'window-jump': {
    token: 'Jumping left wall',
    meaning: 'Left wall leaps past the repeat',
  },

  // Greedy running state
  'running-best': {
    token: 'Best-so-far lantern',
    meaning: 'Keep the running answer',
  },
  'cheapest-so-far': {
    token: 'Cheapest ticket stub',
    meaning: 'Best earlier state',
  },
  'reach-frontier': {
    token: 'Painted frontier',
    meaning: 'Furthest reachable index',
  },
  'greedy-single-state': {
    token: 'One decisive dial',
    meaning: 'Carry one state forward',
  },
  'cancel-pairs': {
    token: 'Canceling voters',
    meaning: 'Opposites annihilate',
  },
  'survivor-count': {
    token: 'Standing counter',
    meaning: 'Candidate plus its count',
  },
  'cooldown-frame': {
    token: 'Cooldown clock frame',
    meaning: 'Spaced repeats set the length',
  },
  'busiest-anchor': {
    token: 'Busiest train',
    meaning: 'Highest frequency drives the answer',
  },

  // Directional sweeps
  'prefix-sweep': {
    token: 'Eastbound goat',
    meaning: 'Everything before this index',
  },
  'suffix-sweep': {
    token: 'Westbound goat',
    meaning: 'Everything after this index',
  },
  'excluded-self': {
    token: 'Empty mold',
    meaning: 'Skip the current value',
  },
  'twin-extremes': {
    token: 'Twin flames',
    meaning: 'Track minimum and maximum together',
  },
  'sign-flip': {
    token: 'Negative spark',
    meaning: 'A negative swaps min and max',
  },

  // Walls and water
  'limiting-wall': {
    token: 'Shorter wall',
    meaning: 'The smaller side limits the answer',
  },
  'width-shrinks': {
    token: 'Closing canal',
    meaning: 'Width only decreases',
  },
  'trusted-max': {
    token: 'Trusted levee',
    meaning: 'Best wall seen so far',
  },
  'basin-fill': {
    token: 'Settled water',
    meaning: 'Fill above the current bar',
  },

  // Bits and cycles
  'xor-cancel': {
    token: 'Canceling tags',
    meaning: 'Pairs vanish under XOR',
  },
  'bit-splitter': {
    token: 'Differing-bit gate',
    meaning: 'One bit splits two groups',
  },
  'value-as-door': {
    token: 'Numbered doors',
    meaning: 'Each value points to the next index',
  },
  'cycle-loop': {
    token: 'Looping corridor',
    meaning: 'Repeats force a cycle',
  },
  'reset-and-meet': {
    token: 'Second meeting',
    meaning: 'Restart one cursor at the start',
  },

  // Matrices — sweeps, rings and flips
  'staircase-corner': {
    token: 'Splitting corner',
    meaning: 'The corner where one neighbor falls, one rises',
  },
  'band-eliminated': {
    token: 'Sealed band',
    meaning: 'One comparison rules out a whole row or column',
  },
  'live-rectangle': {
    token: 'Live rectangle',
    meaning: 'The cells not yet ruled out; it only narrows',
  },
  'manhattan-steps': {
    token: 'City-block walk',
    meaning: 'Distance is |Δrow| + |Δcolumn|',
  },
  'four-borders': {
    token: 'Four walls',
    meaning: 'Top, bottom, left and right bound the live cells',
  },
  'retire-the-wall': {
    token: 'Retired wall',
    meaning: 'Shrink a bound the instant its leg is walked',
  },
  'mid-lap-guard': {
    token: 'Mid-lap re-check',
    meaning: 'Re-test the bounds before the last two legs',
  },
  'cell-count-stop': {
    token: 'Cells counted out',
    meaning: 'Completeness is counted in cells, not laps',
  },
  'parity-flip': {
    token: 'Parity turn',
    meaning: 'The diagonal’s direction flips with its parity',
  },
  'ring-lap': {
    token: 'Ring lap',
    meaning: 'Each four-cell cycle turns one set of ring cells',
  },
  'transpose-flip': {
    token: 'Diagonal flip',
    meaning: 'Swap across the diagonal, then reverse',
  },
  'marker-lane': {
    token: 'Borrowed marker lane',
    meaning: 'The border is overwritten to hold the marks',
  },
  'saved-border-verdict': {
    token: 'Saved border verdict',
    meaning: 'Two flags recorded before the border is reused',
  },
  'row-relation': {
    token: 'Same or opposite',
    meaning: 'Flips preserve the relation between rows',
  },
  'bow-cell': {
    token: 'Ship’s bow',
    meaning: 'The unique top-left cell of a run',
  },
  'exact-length-slot': {
    token: 'Exact-length slot',
    meaning: 'A run hosts a word only at matching length',
  },
  'blank-wildcard': {
    token: 'Blank accepts anything',
    meaning: 'An empty cell matches any letter',
  },
  'eight-neighbours': {
    token: 'Eight-way spill',
    meaning: 'Diagonals join what a four-way flood would not',
  },
  'path-backtrack': {
    token: 'Push, branch, pop',
    meaning: 'The path holds only the live chain',
  },
  'board-restore': {
    token: 'Restored board',
    meaning: 'A dead-end cell is unmarked before the next branch',
  },
  'letter-trail': {
    token: 'Letter trail',
    meaning: 'Adjacent cells spell the word in order',
  },
  'mismatch-stop': {
    token: 'Wrong letter',
    meaning: 'A cell that is not the next letter ends that branch',
  },
  'strict-uphill': {
    token: 'Strictly uphill step',
    meaning: 'Only a strictly greater neighbor is an edge',
  },
  'four-direction-counters': {
    token: 'Four arrows per cell',
    meaning: 'Horizontal, vertical and both diagonals',
  },
  'anti-diagonal-parent': {
    token: 'Up-right predecessor',
    meaning: 'The (r−1, c+1) cell feeds this one',
  },
} as const;
