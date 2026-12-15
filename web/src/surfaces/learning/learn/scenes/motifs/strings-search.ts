export const MOTIFS_STRINGS_SEARCH = {
  // Sorting
  'adjacent-swap': {
    token: 'Neighbor trade',
    meaning: 'Swap out-of-order neighbors',
  },
  'scan-for-min': {
    token: 'Telescope scan',
    meaning: 'Find the smallest remaining',
  },
  'lifted-key': {
    token: 'Lifted card',
    meaning: 'Hold one value out of the row',
  },
  'shift-larger': {
    token: 'Sliding larger cards',
    meaning: 'Shift right to open a gap',
  },
  'divide-halves': {
    token: 'Splitting mirrors',
    meaning: 'Recurse on halves',
  },
  'doubling-runs': {
    token: 'Doubling beams',
    meaning: 'Merge runs of width 1, 2, 4, …',
  },
  'zip-merge': {
    token: 'Zipper beam',
    meaning: 'Take the smaller front value',
  },
  'pivot-partition': {
    token: 'Pivot prism',
    meaning: 'Smaller left, larger right',
  },
  'heap-dome': {
    token: 'Heap dome',
    meaning: 'Parent outranks its children',
  },
  'extract-max': {
    token: 'Brightest root leaves',
    meaning: 'Move the max to the final slot',
  },
  'sift-repair': {
    token: 'Sift-down repair',
    meaning: 'Restore the heap after removal',
  },

  // Strings — the counter vault
  'letter-mask': {
    token: 'Letter mask',
    meaning: 'Distinct letters collapse to the set they hold',
  },
  'census-key': {
    token: 'Census key',
    meaning: 'Group by letter counts; order cannot change it',
  },
  'gap-signature': {
    token: 'Gap signature',
    meaning: 'Key on distances between letters, not letters',
  },
  'spent-tally': {
    token: 'Spent counter',
    meaning: 'A count is consumed as it is emitted',
  },
  'unlisted-tail': {
    token: 'Unlisted tail',
    meaning: 'What the key never mentions rides at the back',
  },
  'shared-pile': {
    token: 'Shared pile',
    meaning: 'One tally judges every candidate, unspent',
  },
  'spent-copy': {
    token: 'Spent cut-out',
    meaning: 'The slot counts what is left, not what was seen',
  },
  'string-order-answer': {
    token: 'Read the string, not the table',
    meaning: 'Position comes from the input, not the alphabet',
  },
  'two-way-pairing': {
    token: 'Two-way handshake',
    meaning: 'Every letter needs a partner, shared with none',
  },
  'letter-shelf': {
    token: 'Letter shelf',
    meaning: 'Words parked under the letter they wait for',
  },
  'detach-then-refile': {
    token: 'Detach before re-filing',
    meaning: 'Empty the bucket before anything goes back',
  },
  'first-repeat-only': {
    token: 'Reported on the second copy',
    meaning: 'Emit on the transition to two, never again',
  },
  'coverage-counter': {
    token: 'Requirements met counter',
    meaning: 'How many requirements are satisfied in full',
  },

  // Strings — mirrors, parsers and the transform bench
  'mirror-pair-read': {
    token: 'Mirror pair read',
    meaning: 'Symmetric positions compared, not swapped',
  },
  'skipped-noise': {
    token: 'Stepped-over junk',
    meaning: 'Characters passed without ever comparing',
  },
  'unrepairable-defect': {
    token: 'Unrepairable defect',
    meaning: 'A fault nothing later can undo',
  },
  'open-run': {
    token: 'Open run',
    meaning: 'The run currently open: its letter and length',
  },
  'maximal-run': {
    token: 'Maximal run',
    meaning: 'A block of equal neighbors, closed by a change',
  },
  'spent-once-flag': {
    token: 'Spent-once flag',
    meaning: 'A separator usable at most once, now used',
  },
  'left-heavy-remainder': {
    token: 'Left-heavy remainder',
    meaning: 'Leftover units go to the leftmost slots',
  },
  'free-last-line': {
    token: 'Free tail line',
    meaning: 'The last line’s slack costs nothing',
  },
  'trailing-carry-cost': {
    token: 'Trailing carry cost',
    meaning: 'A carry owed at the end buys one last step',
  },
  'rebuilt-output': {
    token: 'Transform bench',
    meaning: 'The answer is appended to a fresh buffer',
  },
  'original-index-frame': {
    token: 'Original-index frame',
    meaning: 'Recorded indexes name the untouched input',
  },
  'doubled-tail-guard': {
    token: 'Doubled tail',
    meaning: 'A letter is barred while it already sits twice',
  },
  'double-reversal': {
    token: 'Two turns of the plate',
    meaning: 'Reverse the whole, then reverse each span',
  },
  'blank-token-filter': {
    token: 'Blank tokens dropped',
    meaning: 'Empty pieces never join the token list',
  },
  'length-gate': {
    token: 'Equal-length gate',
    meaning: 'Different lengths reject before any search',
  },
  'no-progress-guard': {
    token: 'No-progress guard',
    meaning: 'A pass that advances nothing ends the loop',
  },
  'one-way-drift': {
    token: 'One-way drift',
    meaning: 'A letter may only move in its own direction',
  },

  // Backtracking — the choosing corridor
  'choice-fork': {
    token: 'Forked corridor',
    meaning: 'One branch per candidate',
  },
  'undo-step': {
    token: 'Footprint swept away',
    meaning: 'Un-choose before trying the next branch',
  },
  'partial-path': {
    token: 'Half-strung beads',
    meaning: 'The choices made so far',
  },
  'prune-gate': {
    token: 'Locked side door',
    meaning: 'A branch rejected before it recurses',
  },
  'start-index': {
    token: 'One-way turnstile',
    meaning: 'Each level may only look forward',
  },
  'duplicate-skip': {
    token: 'Twin doors, one opened',
    meaning: 'Skip an equal sibling candidate',
  },
  'record-at-leaf': {
    token: 'Ledger at the end of the hall',
    meaning: 'Copy the path only when it is complete',
  },
  'record-every-node': {
    token: 'Ledger at every landing',
    meaning: 'Every partial path is itself an answer',
  },
  'row-by-row': {
    token: 'One lamp per floor',
    meaning: 'Exactly one placement per level',
  },
  'crossed-sightlines': {
    token: 'Crossed sightlines',
    meaning: 'Column and diagonal occupancy',
  },
  'swap-in-place': {
    token: 'Two dancers trade places',
    meaning: 'Permute by swapping, then swap back',
  },
  'used-flags': {
    token: 'Coat-check tags',
    meaning: 'A per-element in-use marker',
  },
  'board-scar': {
    token: 'Chalk mark on the tile',
    meaning: 'Mark a cell for the walk, restore on the way out',
  },
  'trie-guided-walk': {
    token: 'Corridor with only real doors',
    meaning: 'A trie prunes the board walk',
  },
  'balance-counter': {
    token: 'Two-sided tally',
    meaning: 'Open and close counts bound the branch',
  },
  'held-operand': {
    token: 'Held multiplier',
    meaning: 'The previous operand kept for precedence',
  },

  // Binary search — the halving window
  'halving-window': {
    token: 'Shrinking corridor',
    meaning: 'Each step discards half the range',
  },
  'midpoint-probe': {
    token: 'Lantern at the middle',
    meaning: 'Read the midpoint, then decide',
  },
  'kept-half': {
    token: 'Sealed doorway',
    meaning: 'Only the half that can still hold the answer survives',
  },
  'straddling-bounds': {
    token: 'Two chalk lines',
    meaning: 'lo and hi always straddle the answer',
  },
  'overflow-safe-mid': {
    token: 'Mid measured from lo',
    meaning: 'lo + (hi − lo) / 2',
  },
  'first-true-boundary': {
    token: 'Color change on the rail',
    meaning: 'The first index where the test flips',
  },
  'answer-space': {
    token: 'Dial of candidate answers',
    meaning: 'Search the answer, not the array',
  },
  'feasibility-test': {
    token: 'Fits or does not fit',
    meaning: 'A monotone yes/no check on one candidate',
  },
  'rotation-seam': {
    token: 'Seam in the ring',
    meaning: 'The one place the order breaks',
  },
  'sorted-half-check': {
    token: 'One side reads straight',
    meaning: 'Decide which half is still in order',
  },
  'slope-climb': {
    token: 'Uphill step',
    meaning: 'Move toward the higher neighbor',
  },
  'corner-staircase': {
    token: 'Corner staircase',
    meaning: 'Walk in from a corner, one direction per test',
  },
  'partition-pivot': {
    token: 'Split stone',
    meaning: 'Partition around a pivot and recurse on one side',
  },

  // Intervals — spans on one timeline
  'sort-by-start': {
    token: 'Spans lined up by their left edge',
    meaning: 'Order by start time',
  },
  'sort-by-end': {
    token: 'Spans lined up by their right edge',
    meaning: 'Order by finish time',
  },
  'merge-extend': {
    token: 'Two tapes fused',
    meaning: 'Extend the open span to the larger end',
  },
  'gap-test': {
    token: 'Daylight between tapes',
    meaning: 'A span starts after the last one ended',
  },
  'three-segments': {
    token: 'Before, overlapping, after',
    meaning: 'An insert splits the list into three parts',
  },
  'earliest-finish-first': {
    token: 'The first to leave',
    meaning: 'Greedy pick by earliest end time',
  },
  'room-counter': {
    token: 'Keys handed out and back',
    meaning: 'The concurrent count rises and falls',
  },
  'sweep-events': {
    token: 'Arrivals and departures on one line',
    meaning: 'Sort the endpoints, not the spans',
  },
  'height-change': {
    token: 'Skyline step',
    meaning: 'Only a change in the maximum is recorded',
  },
  'weighted-choice': {
    token: 'Paid job or the next one',
    meaning: 'Take the job plus the best compatible earlier one',
  },
  'axis-separation': {
    token: 'Shadows on two walls',
    meaning: 'Boxes overlap only when both axes do',
  },
  'pairwise-distances': {
    token: 'Six measured strings',
    meaning: 'Four points give six distances',
  },

  // Prefix sums — running totals
  'running-total': {
    token: 'Odometer along the row',
    meaning: 'The sum of everything to the left',
  },
  'range-by-difference': {
    token: 'Two odometer readings',
    meaning: 'A range sum is one subtraction',
  },
  'zero-prefix-seed': {
    token: 'Odometer starting at zero',
    meaning: 'The empty prefix must already be in the map',
  },
  'seen-prefix-map': {
    token: 'Log of every reading',
    meaning: 'How many times each running total appeared',
  },
  'remainder-key': {
    token: 'Readings filed by remainder',
    meaning: 'Equal remainders bound a divisible range',
  },
  'difference-array': {
    token: 'Two chalk marks per order',
    meaning: 'Add at the start, subtract just past the end',
  },

  // Streams — one pass, bounded memory
  'one-pass-only': {
    token: 'Tape that never rewinds',
    meaning: 'Each item is seen exactly once',
  },
  'line-buffer': {
    token: 'Scoop that fills to the newline',
    meaning: 'Buffered reads yield whole lines',
  },
  'token-split': {
    token: 'Words shaken loose',
    meaning: 'The stream is split into tokens',
  },
  'paused-walk': {
    token: 'Walk frozen mid-step',
    meaning: 'The stack holds a suspended traversal',
  },
  'bounded-keep': {
    token: 'Shelf that holds only k',
    meaning: 'Keep k items and drop the rest',
  },
  'kth-guard': {
    token: 'Smallest of the kept k',
    meaning: 'The heap root is the answer',
  },
  'k-way-merge': {
    token: 'K taps, one glass',
    meaning: 'One head per stream, ordered in a heap',
  },
  'token-bucket': {
    token: 'Refilling coin jar',
    meaning: 'Permits accrue over time and are spent',
  },
  'two-ended-file': {
    token: 'Reader at both ends of the reel',
    meaning: 'Swap from the outside inward, in place',
  },
  'recursive-descent': {
    token: 'Drawers inside drawers',
    meaning: 'Recurse into every child directory',
  },
  'size-filter': {
    token: 'Sieve at the door',
    meaning: 'Only entries past a threshold are kept',
  },
  'streamed-mirror': {
    token: 'Growing reflection',
    meaning: 'Compare the stream against what it has already said',
  },

  // Databases — grouped rows
  'group-partition': {
    token: 'Rows sorted into bins',
    meaning: 'A group-by splits the table',
  },
  'within-group-rank': {
    token: 'Numbered inside the bin',
    meaning: 'The rank restarts in every group',
  },
  'distinct-before-rank': {
    token: 'Duplicates folded first',
    meaning: 'Rank distinct values, not rows',
  },
  'rank-filter': {
    token: 'Top shelf only',
    meaning: 'Keep the rows whose rank passes the cut',
  },

  // Sorting as the setup move
  'sort-then-scan': {
    token: 'Ordered first, read once',
    meaning: 'Sorting turns the answer into a single sweep',
  },
  'fixed-plus-pair': {
    token: 'One held, two walking',
    meaning: 'Fix an element, two-pointer the rest',
  },
  'skip-equal-neighbours': {
    token: 'Repeated tiles stepped over',
    meaning: 'Advance past duplicates to keep results distinct',
  },
  'prefix-max-boundary': {
    token: 'Highest so far marks the cut',
    meaning: 'A chunk ends where the running maximum settles',
  },
  'descending-tally': {
    token: 'Counts lined up tallest first',
    meaning: 'Sort the frequencies, then walk down',
  },
  'greedy-contribution': {
    token: 'Biggest lever pulled first',
    meaning: 'Take the largest available gain each step',
  },
  'bucket-by-count': {
    token: 'Shelves numbered by frequency',
    meaning: 'Bucket sort on the tally',
  },
  'derived-key': {
    token: 'Label computed, then sorted',
    meaning: 'Sort by a computed key, ties by the value',
  },
} as const;
