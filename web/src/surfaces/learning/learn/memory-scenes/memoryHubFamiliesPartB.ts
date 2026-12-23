import type { AlgorithmMemoryFamily } from './memoryHubTypes';

export const ALGORITHM_MEMORY_FAMILIES_PART_B = [
  {
    id: 'sorting',
    title: 'Sorting Clockwork Laundry',
    shortTitle: 'Sorting',
    summary: 'Remember every sort by the boundary where order becomes permanently trustworthy.',
    theme: {
      name: 'Clockwork Laundry',
      premise:
        'Numbers enter tangled and leave through machines with visibly different invariants.',
      accent: 'rose',
    },
    ritual: {
      rhythm: 'Region → compare → move → certify',
      steps: [
        'Name the region already guaranteed to be ordered.',
        'Identify the comparison that grows that region.',
        'Move values without losing unread data.',
        'State why the new boundary is permanently safe.',
      ],
    },
    districts: [
      {
        id: 'elementary-workshop',
        title: 'Elementary Workshop',
        shortTitle: 'Elementary',
        description: 'Grow a sorted edge through swaps, selection, or insertion.',
        mnemonic: 'Bubble the edge, select the next, insert the card.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['bubble sort', 'selection sort', 'insertion sort'],
          tags: ['bubble-sort', 'selection-sort', 'insertion-sort'],
        },
      },
      {
        id: 'divide-forge',
        title: 'Divide Forge',
        shortTitle: 'Divide',
        description: 'Split the input, then trust either merging or a partition boundary.',
        mnemonic: 'Merge trusts halves; quicksort trusts the pivot.',
        accent: 'violet',
        classifier: {
          titleIncludes: ['merge sort', 'quicksort', 'quick sort', 'sort list'],
          tags: ['merge-sort', 'quick-sort', 'divide-and-conquer'],
        },
      },
      {
        id: 'distribution-silo',
        title: 'Distribution Silo',
        shortTitle: 'Structure',
        description:
          'Exploit heaps, digit places, buckets, or bounded keys instead of plain comparison.',
        mnemonic: 'Structure pays for fewer comparisons.',
        accent: 'blue',
        classifier: {
          titleIncludes: ['heap sort', 'counting sort', 'radix sort', 'bucket sort'],
          tags: ['heap-sort', 'counting-sort', 'radix-sort', 'bucket-sort'],
        },
      },
      {
        id: 'order-lens',
        title: 'Order Lens',
        shortTitle: 'Sort + scan',
        description: 'Sort first so duplicates, pairs, and neighboring structure become visible.',
        mnemonic: 'Order reveals the scan.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['3sum', 'three sum', 'sort colors', 'largest number', 'deduplicate'],
          tags: ['sorting', 'two-pointers', 'deduplication'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'intervals',
    title: 'Interval Timeline Tailor',
    shortTitle: 'Intervals',
    summary: 'Turn ranges into fabric: sort the seams, then merge, schedule, or sweep.',
    theme: {
      name: 'Timeline Tailor',
      premise:
        'Every interval is a strip of cloth whose start and end decide whether seams overlap.',
      accent: 'mint',
    },
    ritual: {
      rhythm: 'Convention → sort → compare → stitch',
      steps: [
        'Declare whether touching endpoints overlap.',
        'Sort by the boundary that exposes the next decision.',
        'Compare only with the active interval or frontier.',
        'Merge, emit, or schedule without revisiting finished cloth.',
      ],
    },
    districts: [
      {
        id: 'overlap-tailor',
        title: 'Overlap Tailor',
        shortTitle: 'Merge',
        description: 'Merge or insert ranges against the one active output interval.',
        mnemonic: 'Only the last seam can still change.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['merge intervals', 'insert interval', 'interval intersection'],
          tags: ['interval-merging', 'insert-interval', 'overlap'],
        },
      },
      {
        id: 'schedule-station',
        title: 'Schedule Station',
        shortTitle: 'Schedule',
        description: 'Count rooms or choose non-overlapping work by sorting arrival and departure.',
        mnemonic: 'The next ending frees the next room.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['meeting room', 'calendar', 'non-overlapping', 'interval scheduling'],
          tags: ['interval-scheduling', 'meeting-rooms', 'calendar'],
        },
      },
      {
        id: 'sweep-lighthouse',
        title: 'Sweep Lighthouse',
        shortTitle: 'Sweep',
        description: 'Convert starts and ends into ordered events, then scan the active count.',
        mnemonic: 'Events change the skyline.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'skyline',
            'car pooling',
            'maximum events',
            'airplanes',
            'employee count',
          ],
          tags: ['sweep-line', 'events', 'difference-array'],
        },
      },
      {
        id: 'coverage-park',
        title: 'Coverage Park',
        shortTitle: 'Coverage',
        description:
          'Find gaps, shared coverage, or the smallest set of points that pierces ranges.',
        mnemonic: 'Watch the uncovered gap.',
        accent: 'rose',
        classifier: {
          titleIncludes: [
            'employee free time',
            'minimum arrows',
            'range module',
            'covered intervals',
          ],
          tags: ['intervals', 'coverage', 'gaps'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'prefix-sum',
    title: 'Prefix Sum Receipt River',
    shortTitle: 'Prefix Sum',
    summary: 'Remember every earlier running total as a receipt that can cancel the current one.',
    theme: {
      name: 'Receipt River',
      premise:
        'Each checkpoint prints a cumulative receipt; subtracting two receipts reveals the water between.',
      accent: 'blue',
    },
    ritual: {
      rhythm: 'Seed → accumulate → query → remember',
      steps: [
        'Seed the empty prefix before reading data.',
        'Advance the running aggregate once.',
        'Ask which earlier prefix would create the target range.',
        'Record the current prefix for future ranges.',
      ],
    },
    districts: [
      {
        id: 'target-ledger',
        title: 'Target Ledger',
        shortTitle: 'Target',
        description: 'Count target-sum subarrays by looking up current prefix minus target.',
        mnemonic: 'Current minus target asks the past.',
        accent: 'violet',
        classifier: {
          titleIncludes: [
            'subarray sum',
            'sum equals k',
            'nice subarrays',
            'continuous subarray',
            'path sum',
          ],
          tags: ['target-sum', 'prefix-frequency', 'subarray-counting'],
        },
      },
      {
        id: 'range-vault',
        title: 'Range Vault',
        shortTitle: 'Ranges',
        description: 'Answer immutable range queries by subtracting two stored cumulative totals.',
        mnemonic: 'Right receipt minus left receipt.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'range sum',
            'running sum',
            'prefix sum query',
            'immutable',
            'pick with weight',
          ],
          tags: ['range-query', 'cumulative-sum', 'immutable-array'],
        },
      },
      {
        id: 'balance-bridge',
        title: 'Balance Bridge',
        shortTitle: 'Balance',
        description: 'Encode balance, parity, or equal counts as a repeated prefix state.',
        mnemonic: 'The same balance twice encloses zero change.',
        accent: 'mint',
        classifier: {
          titleIncludes: [
            'contiguous array',
            'pivot index',
            'equilibrium',
            'zero sum',
            'equal 0 and 1',
          ],
          tags: ['balance', 'parity-prefix', 'zero-sum'],
        },
      },
      {
        id: 'plane-grid',
        title: 'Prefix Plane Grid',
        shortTitle: '2D + diff',
        description:
          'Extend prefix differences across matrices or apply range updates at boundaries.',
        mnemonic: 'Corners remember a rectangle.',
        accent: 'rose',
        classifier: {
          titleIncludes: ['matrix', '2d', 'difference array', 'flight bookings', 'range addition'],
          tags: ['two-dimensional-prefix', 'difference-array', 'prefix-sum'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'math',
    title: 'Math Impossible Kitchen',
    shortTitle: 'Math',
    summary: 'Turn arithmetic tricks into physical recipes with explicit overflow and sign rules.',
    theme: {
      name: 'Impossible Kitchen',
      premise:
        'Prime sieves, exponent ovens, and geometry counters make invisible arithmetic tangible.',
      accent: 'violet',
    },
    ritual: {
      rhythm: 'Structure → reduce → guard → verify',
      steps: [
        'Name the algebraic or number-theory structure.',
        'Reduce the problem with a reusable identity.',
        'Guard signs, zero, precision, and overflow.',
        'Verify the result against a tiny exact case.',
      ],
    },
    districts: [
      {
        id: 'divisor-temple',
        title: 'Divisor Temple',
        shortTitle: 'Factors',
        description: 'Use divisibility, Euclid, primes, and sieves to expose number structure.',
        mnemonic: 'Remainders shrink the gods.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['gcd', 'lcm', 'prime', 'sieve', 'factor', 'divisor'],
          tags: ['number-theory', 'prime-numbers', 'euclidean-algorithm'],
        },
      },
      {
        id: 'exponent-observatory',
        title: 'Exponent Observatory',
        shortTitle: 'Powers',
        description: 'Square a base while halving an exponent or numeric search space.',
        mnemonic: 'Odd pays once; every round squares.',
        accent: 'violet',
        classifier: {
          titleIncludes: ['pow(', 'power', 'sqrt', 'square root', 'divide two integers'],
          tags: ['binary-exponentiation', 'powers', 'arithmetic'],
        },
      },
      {
        id: 'geometry-yard',
        title: 'Geometry Yard',
        shortTitle: 'Geometry',
        description: 'Represent slopes, areas, and distances without losing precision.',
        mnemonic: 'Normalize before comparing shapes.',
        accent: 'blue',
        classifier: {
          titleIncludes: ['points', 'line', 'rectangle', 'circle', 'angle', 'area'],
          tags: ['geometry', 'coordinates', 'computational-geometry'],
        },
      },
      {
        id: 'digit-casino',
        title: 'Digit Casino',
        shortTitle: 'Digits',
        description:
          'Manipulate representations, combinatorics, and digit cycles with explicit rules.',
        mnemonic: 'Digits are state, not decoration.',
        accent: 'pink',
        classifier: {
          titleIncludes: [
            'roman',
            'palindrome number',
            'happy number',
            'trailing zero',
            'integer',
            'combination',
          ],
          tags: ['math', 'combinatorics', 'digit-manipulation'],
        },
        fallback: true,
      },
    ],
  },
  {
    id: 'streams-io',
    title: 'Streams Endless River Port',
    shortTitle: 'Streams & I/O',
    summary: 'Process unbounded data by remembering only the cursor, buffer, and next contract.',
    theme: {
      name: 'Endless River Port',
      premise:
        'Data boats never stop arriving, so the harbor may unload only a bounded crate at a time.',
      accent: 'mint',
    },
    ritual: {
      rhythm: 'Open → pull → buffer → release',
      steps: [
        'Define who owns the cursor and resource.',
        'Pull only the next value or bounded chunk.',
        'Buffer the minimum needed to satisfy the contract.',
        'Release output, EOF, and errors explicitly.',
      ],
    },
    districts: [
      {
        id: 'iterator-dock',
        title: 'Iterator Dock',
        shortTitle: 'Iterate',
        description: 'Separate advancing the source from consuming the current value.',
        mnemonic: 'Has-next asks; next moves.',
        accent: 'mint',
        classifier: {
          titleIncludes: ['iterator', 'peeking', 'flatten', 'nested list', 'zigzag'],
          tags: ['iterators', 'lazy-iteration', 'generator'],
        },
      },
      {
        id: 'merge-confluence',
        title: 'Merge Confluence',
        shortTitle: 'Merge',
        description:
          'Merge sorted streams through one small frontier instead of materializing them.',
        mnemonic: 'Only each stream head competes.',
        accent: 'blue',
        classifier: {
          titleIncludes: [
            'merge k',
            'sorted stream',
            'median from data stream',
            'merge streams',
            'find kth largest in stream',
            'find median in stream',
          ],
          tags: ['stream-merge', 'k-way-merge', 'online-algorithm'],
        },
      },
      {
        id: 'sampler-buoy',
        title: 'Sampler Buoy',
        shortTitle: 'Sample',
        description: 'Keep a fair sample while the final stream length remains unknown.',
        mnemonic: 'The nth arrival earns a 1/n chance.',
        accent: 'amber',
        classifier: {
          titleIncludes: ['reservoir', 'random pick', 'sample', 'shuffle'],
          tags: ['reservoir-sampling', 'randomized', 'stream-sampling'],
        },
      },
      {
        id: 'buffer-lock',
        title: 'Buffer Lock',
        shortTitle: 'Buffer',
        description: 'Bridge file, network, or chunk boundaries without leaking memory or data.',
        mnemonic: 'EOF is a value; partial reads are normal.',
        accent: 'rose',
        classifier: {
          titleIncludes: [
            'file line',
            'read4',
            'buffer',
            'reader',
            'writer',
            'chunk',
            'io',
            'add spaces around parentheses',
            'check palindrome in stream',
            'clean directories recursively',
            'count words in file',
            'find files size larger than 5m',
            'reverse content of file in place',
          ],
          tags: ['streams-io', 'buffering', 'file-io'],
        },
        fallback: true,
      },
    ],
  },
] as const satisfies readonly AlgorithmMemoryFamily[];
