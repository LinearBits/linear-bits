export const MOTIFS_STRUCTURES = {
  // Stacks
  'monotonic-stack': {
    token: 'Permit stack',
    meaning: 'Stack keeps increasing heights',
  },
  'pop-closes': {
    token: 'Shorter closes taller',
    meaning: 'Popping resolves a span',
  },
  'span-width': {
    token: 'Measured rectangle',
    meaning: 'Width spans between boundaries',
  },

  // Hash maps — counting and reading the tally
  'count-as-index': {
    token: 'Door numbered by count',
    meaning: 'A count used as a shelf index, not a sort key',
  },
  'mode-crown': {
    token: 'Crowned slot',
    meaning: 'The slot holding the largest count wins',
  },
  'group-answer': {
    token: 'Whole shelf answers',
    meaning: 'The answer is every item sharing the key',
  },
  'time-window': {
    token: 'Clock gate',
    meaning: 'Only records inside the window are admitted',
  },
  'delta-ledger': {
    token: 'Plus-one minus-one slot',
    meaning: 'A slot holds a net change, not a total',
  },
  'chain-head': {
    token: 'Unpointed slot',
    meaning: 'The key that is never a destination',
  },
  'bounded-heap': {
    token: 'k-sized dome',
    meaning: 'A heap capped at k evicts its worst',
  },
  'discard-one-side': {
    token: 'Sealed half',
    meaning: 'One side of the partition is never examined',
  },
  'answer-domain': {
    token: 'Dial of candidate answers',
    meaning: 'Search the answer value, not the indices',
  },
  'monotone-measure': {
    token: 'Rising water line',
    meaning: 'The measure never falls as the candidate grows',
  },

  // Stacks and queues — the loading yard
  'top-only-reach': {
    token: 'Top plate only',
    meaning: 'Only the top of the stack is reachable',
  },
  'pending-openers': {
    token: 'Unclosed openers',
    meaning: 'Openers still waiting, innermost on top',
  },
  'empty-stack-guard': {
    token: 'Empty-stack guard',
    meaning: 'Check before popping',
  },
  'banked-prefix': {
    token: 'Banked prefix',
    meaning: 'Set outer text aside until the bracket closes',
  },
  'carried-sign': {
    token: 'Carried sign',
    meaning: 'A sign travels with the next number',
  },
  'pop-order': {
    token: 'Second pop is left',
    meaning: 'Which popped operand is the left one',
  },
  'drain-at-end': {
    token: 'End-of-input drain',
    meaning: 'Flush what is still stacked when input ends',
  },
  'reverse-scan': {
    token: 'Right-to-left walk',
    meaning: 'Scan backwards so operands arrive first',
  },
  'queue-lane': {
    token: 'Front served, back receives',
    meaning: 'FIFO: only the front leaves',
  },
  'front-expiry': {
    token: 'Expired front',
    meaning: 'The front leaves because it slid out of the window',
  },
  'dominated-drop': {
    token: 'Dominated back drop',
    meaning: 'Pop the back while those can never win',
  },
  'index-not-value': {
    token: 'Index tickets',
    meaning: 'Store positions so expiry is checkable',
  },
  'shadow-structure': {
    token: 'Shadow lane',
    meaning: 'A second structure carrying the extra fact',
  },
  'carried-minimum': {
    token: 'Minimum born under',
    meaning: 'Each entry stores the minimum beneath it',
  },
  'amortized-once': {
    token: 'Once in, once out',
    meaning: 'Each value is pushed and popped at most once',
  },

  // Tries — the corridor of lettered doors
  'lettered-edge': {
    token: 'Lettered door',
    meaning: 'Each edge carries exactly one character',
  },
  'prefix-node': {
    token: 'Prefix landing',
    meaning: 'A node is exactly the prefix consumed so far',
  },
  'terminal-ring': {
    token: 'End-of-word ring',
    meaning: 'Word-end is a fact, not just a path',
  },
  'absent-door': {
    token: 'No such door',
    meaning: 'A missing child ends the walk immediately',
  },
  'suffix-fan': {
    token: 'Suffix fan',
    meaning: 'Every suffix enters one shared trie',
  },
  'shared-stem': {
    token: 'Shared stem',
    meaning: 'Common prefixes collapse onto one path',
  },
  'path-spelling': {
    token: 'Path spelling',
    meaning: 'The path from the root spells the string',
  },
  'neighbour-pair': {
    token: 'Neighbor pair',
    meaning: 'Sorted neighbors share the longest prefix',
  },
  'matched-run': {
    token: 'Matched run',
    meaning: 'Count the matching leading characters',
  },

  // Heaps — the priority dock
  'root-crate': {
    token: 'Root crate',
    meaning: 'The most urgent load, and the only ordered slot',
  },
  'sift-path': {
    token: 'Single sift path',
    meaning: 'A repair walks one ancestor line',
  },
  'better-child': {
    token: 'Better of two children',
    meaning: 'Compare both children before swapping',
  },
  'unsorted-dock': {
    token: 'Unsorted dock',
    meaning: 'Heap order is not sorted order',
  },
  'last-parent-start': {
    token: 'Last-parent start',
    meaning: 'Heapify starts at the last parent',
  },
  'one-head-per-list': {
    token: 'One head per list',
    meaning: 'The heap holds one node from each live list',
  },
  'refill-same-lane': {
    token: 'Refill the same lane',
    meaning: 'Push the popped node’s successor at once',
  },
  'two-pan-split': {
    token: 'Two-pan split',
    meaning: 'Low half and high half differ by at most one',
  },
  'cross-then-balance': {
    token: 'In one door, out the other',
    meaning: 'Push one side, move its top across, even up',
  },

  // Linked lists — carriages and couplings
  'next-coupling': {
    token: 'Numbered coupling',
    meaning: 'The next pointer, the only way onward',
  },
  'held-handle': {
    token: 'Handle in hand',
    meaning: 'You can only reach a node you already hold',
  },
  'saved-successor': {
    token: 'Saved successor',
    meaning: 'Bank next before overwriting the link',
  },
  'dummy-head': {
    token: 'Dummy carriage',
    meaning: 'A node in front of the head, so the first case is not special',
  },
  'one-way-relink': {
    token: 'Relinked once',
    meaning: 'A repointed coupling cannot be walked back',
  },
  'back-coupling': {
    token: 'Back coupling',
    meaning: 'A doubly linked node also points backwards',
  },
  'walk-ends-at-null': {
    token: 'Nothing ahead',
    meaning: 'A null next ends the walk',
  },
  'null-terminus': {
    token: 'Null terminus',
    meaning: 'The end of the chain, and the guard before it',
  },
  'carry-owed': {
    token: 'Carry still owed',
    meaning: 'A carry is a debt owed to the next position',
  },
  'value-donation': {
    token: 'Donated value',
    meaning: 'Copy the successor in, then unlink it',
  },
  'level-descent': {
    token: 'Child level',
    meaning: 'A child list splices in before the sibling resumes',
  },
  'lap-guard': {
    token: 'One lap only',
    meaning: 'Stop after a full lap of a ring',
  },
  'complete-block-only': {
    token: 'Whole block or none',
    meaning: 'Act only once the full run of k is confirmed',
  },
  'relinked-not-copied': {
    token: 'Relinked, not copied',
    meaning: 'Nodes are spliced, not rebuilt',
  },
  'severed-thread': {
    token: 'Severed thread',
    meaning: 'Cut the coupling before recursing',
  },
  'ring-of-survivors': {
    token: 'Ring of survivors',
    meaning: 'A closed ring of who is left',
  },
  'fixed-stride': {
    token: 'Fixed stride of k',
    meaning: 'Advance exactly k−1, then act',
  },
  'positional-identity': {
    token: 'Clone rides shotgun',
    meaning: 'A node’s partner is whatever sits behind it',
  },

  // Trees — walks and levels
  'visit-slot': {
    token: 'Visit slot',
    meaning: 'Before, between or after the child calls',
  },
  'visit-between-children': {
    token: 'Visit between the children',
    meaning: 'In-order: after left, before right',
  },
  'post-order-visit': {
    token: 'Visit after both children',
    meaning: 'Scored once both subtrees reported',
  },
  'subtree-return': {
    token: 'Answer from below',
    meaning: 'A subtree hands one finished answer upward',
  },
  'left-spine': {
    token: 'Left spine',
    meaning: 'The chain of left children stacked down',
  },
  'leaf-verdict': {
    token: 'Both children absent',
    meaning: 'One child still means not a leaf',
  },
  'reverse-push': {
    token: 'Child list pushed backwards',
    meaning: 'Push in reverse so the eldest pops first',
  },
  'line-before-sibling': {
    token: 'Whole line first',
    meaning: 'A line of descent finishes before a sibling',
  },
  'snapshot-copy': {
    token: 'Copy, not the buffer',
    meaning: 'Record a copy; later pops rewrite the buffer',
  },
  'column-key': {
    token: 'Column key',
    meaning: 'Right-steps minus left-steps along the path',
  },
  'cell-tiebreak': {
    token: 'Same-cell tiebreak',
    meaning: 'Nodes sharing a cell are ordered by value',
  },
  'frozen-level': {
    token: 'Frozen level size',
    meaning: 'Read the level size before the level drains',
  },
  'generation-line': {
    token: 'Generation line',
    meaning: 'One whole generation closes before the next',
  },
  'depth-watermark': {
    token: 'Depth watermark',
    meaning: 'A depth is answered by its first arrival',
  },
  'right-before-left': {
    token: 'Right child first',
    meaning: 'Right-first makes the first arrival rightmost',
  },
  'visible-from-side': {
    token: 'Seen from the side',
    meaning: 'The last node out of a level is what is seen',
  },
  'sibling-order': {
    token: 'Child list order',
    meaning: 'An n-ary child list is ordered, and it matters',
  },
  'frontier-swap': {
    token: 'Two-list swap',
    meaning: 'Build the next level apart, then swap',
  },
  'linked-level-above': {
    token: 'Row already linked',
    meaning: 'The level above is wired before the one below',
  },
  'cross-parent-link': {
    token: 'Cross-parent seam',
    meaning: 'One parent’s right child to the next’s left',
  },

  // Trees — the BST orchard and the ancestry court
  'bst-promise': {
    token: 'Smaller left, larger right',
    meaning: 'The standing promise of a search tree',
  },
  'strictly-rising-sequence': {
    token: 'Strictly rising order',
    meaning: 'A correct BST’s in-order never repeats or dips',
  },
  'inherited-window': {
    token: 'Inherited bounds',
    meaning: 'A node must sit inside every ancestor’s bounds',
  },
  'countdown-to-zero': {
    token: 'Counting dial',
    meaning: 'A counter walked to zero stops the walk',
  },
  'swap-values-not-links': {
    token: 'Values change hands',
    meaning: 'Repair by exchanging values, not links',
  },
  'ancestry-line': {
    token: 'Line of ancestors',
    meaning: 'The root-to-node path, and only it, judges',
  },
  'ancestry-fork': {
    token: 'Ancestry fork',
    meaning: 'The deepest node both targets descend from',
  },
  'fork-legs-sum': {
    token: 'Two legs from the fork',
    meaning: 'Distance is the two downward legs added',
  },
  'downward-only-path': {
    token: 'Downhill road only',
    meaning: 'A tree path runs parent to child',
  },
  'whole-litter-scan': {
    token: 'Whole litter scanned',
    meaning: 'An n-ary node reads its entire child list',
  },
  'empty-child-list': {
    token: 'Empty litter',
    meaning: 'An n-ary leaf has an empty list, not two nulls',
  },

  // Trees — shape, conversion and codecs
  'height-from-leaves': {
    token: 'Height above the ground',
    meaning: 'Measured up from the farthest leaf',
  },
  'bend-node': {
    token: 'One-bend path',
    meaning: 'A path turns at exactly one node',
  },
  'top-two-children': {
    token: 'Two tallest children',
    meaning: 'A running top two over the child list',
  },
  'crossed-pair': {
    token: 'Crossed pair',
    meaning: 'The recursion crosses left against right',
  },
  'verdict-sentinel': {
    token: 'Minus-one verdict',
    meaning: 'A returned value that doubles as failure',
  },
  'candidate-root': {
    token: 'Every node a candidate',
    meaning: 'Every host node may start the match',
  },
  'written-gap': {
    token: 'Written gap',
    meaning: 'Missing children are written, not skipped',
  },
  'shared-cursor': {
    token: 'One shared cursor',
    meaning: 'A single position advanced once per token',
  },

  // Design — streams, picks and lazy heaps
  'resumable-cursor': {
    token: 'Bookmark left in the reel',
    meaning: 'The iterator resumes exactly where it stopped',
  },
  'leftover-buffer': {
    token: 'Crumbs kept in the tin',
    meaning: 'Unconsumed input carried into the next call',
  },
  'sparse-pairs': {
    token: 'Only the lit sockets listed',
    meaning: 'Store index and value, skip the zeros',
  },
  'index-buckets': {
    token: 'Names filed by value',
    meaning: 'Every index of a value in one bucket',
  },
  'prefix-weight-line': {
    token: 'Ruler of stacked weights',
    meaning: 'Cumulative weights, then a binary search',
  },
  'lazy-heap': {
    token: 'Stale slips left on top',
    meaning: 'Outdated entries are discarded at the pop',
  },
  'two-heaps': {
    token: 'Two facing piles',
    meaning: 'A max-heap and a min-heap split the data',
  },
  'free-and-busy': {
    token: 'Two racks, free and busy',
    meaning: 'Available and in-use pools swapped by the clock',
  },
  'painted-so-far': {
    token: 'Wall already painted',
    meaning: 'Covered ground is never repainted',
  },
  'jump-pointer': {
    token: 'Sign posting past the paint',
    meaning: 'A skip pointer over already-merged coverage',
  },

  // Design — trees, tries and registries
  'call-stack-frames': {
    token: 'Nested boxes',
    meaning: 'A stack mirrors the call nesting',
  },
  'charged-elapsed-time': {
    token: 'Clock read at both ends',
    meaning: 'Elapsed time is charged to the frame on top',
  },
  'operator-node': {
    token: 'Sign in the fork',
    meaning: 'Internal nodes hold operators, leaves hold values',
  },
  'path-nodes': {
    token: 'Nested drawers',
    meaning: 'Each path segment is one child node',
  },
  'directory-listing': {
    token: 'Sorted drawer labels',
    meaning: 'Children are listed in order',
  },
  'autocomplete-fan': {
    token: 'Doors past the typed prefix',
    meaning: 'Collect every word below the prefix node',
  },
  'edit-neighbours': {
    token: 'One-letter neighbors',
    meaning: 'Candidates within a single change',
  },
  'id-to-key': {
    token: 'Ticket stub',
    meaning: 'A short key standing in for a long identifier',
  },
  'round-robin-ring': {
    token: 'Turning dial of servers',
    meaning: 'The next server is one step around',
  },
  'aggregate-rollup': {
    token: 'Totals per label',
    meaning: 'Group the rows, then reduce each group',
  },
  'feedback-filter': {
    token: 'Matched letters reported back',
    meaning: 'Filter the candidates by the score returned',
  },
} as const;
