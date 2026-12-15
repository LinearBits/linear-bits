import type { Article } from './types';

/** Problem companion articles, kept as block-editor documents like every other article. */
export const STUDIO_COMPANION_ARTICLES: readonly Article[] = [
  {
    slug: 'two-sum-complement-lens',
    seriesId: 'build-the-palace',
    part: 6,
    title: 'Two Sum: The Complement Ledger Invariant',
    dek: 'Why checking the hash map before inserting the current element eliminates self-pairing and O(n²) scans.',
    question:
      'Why does checking the complement ledger before recording the current value guarantee a correct single-pass answer even when duplicates appear?',
    bigIdea:
      'At index i, the hash map represents only the strict past nums[0..i-1]; querying target - nums[i] before inserting nums[i] prevents an element from pairing with itself.',
    cover: {
      src: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
      alt: 'Receiving Ledger Desk: Tya checks the open brass ledger for the missing weight before stamping the incoming crate.',
      room: 'Receiving Ledger Desk',
      probe: 'Why must the clerk check the ledger before stamping the new crate into the book?',
      lead: 'tya',
      support: ['leo', 'ness'],
      glimpses: [1, 2, 3],
    },
    highlight: {
      src: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
      alt: 'Receiving Ledger Desk: Tya checks the complement column before writing the current index.',
      room: 'Receiving Ledger Desk',
    },
    readingMinutes: 6,
    sceneCount: 4,
    category: 'Arrays & Hashing',
    date: '2026-04-12',
    tags: ['two-sum', 'hash-map', 'complement-invariant', 'arrays'],
    hero: {
      src: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
      alt: 'Two Sum: The Complement Ledger Invariant hero illustration',
    },
    video: 'pe-two-sum-hash-map',
    doc: {
      format: 'linear-blocks',
      version: 1,
      blocks: [
        {
          id: 'blk-001',
          type: 'article-callout',
          content:
            'Every element <code>nums[i]</code> defines its own missing partner <code>need = target - nums[i]</code>. By querying a hash map of previously seen values before inserting <code>nums[i]</code>, we replace an O(n) forward search with an O(1) lookup into the strict past <code>nums[0..i-1]</code>.',
          props: {
            tone: 'key',
            title: 'The short answer',
            anchorId: 'callout-key-two-sum',
            items: [],
          },
        },
        {
          id: 'blk-002',
          type: 'heading-2',
          content: 'The brute-force corridor and the duplicate trap',
          props: {
            anchorId: 'the-brute-force-corridor-and-the-duplicate-trap',
          },
        },
        {
          id: 'blk-003',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-brute-force-corridor-and-the-duplicate-trap',
            stop: 1,
            locus: 'two-sum-stop-01',
            room: 'The Echoing Archive Corridor',
            setting: 'archive',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'Tya holds crate #0 while Leo walks down every shelf and forgets the weights he just read.',
            art: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
            action:
              'Tya watches Leo re-walk the entire aisle of numbered crates from scratch for every new crate.',
            meaning:
              'A nested loop re-reads the same values n times because it refuses to keep a memory of what it already passed.',
            probe: 'Why does Leo have to walk the same shelves over and over?',
            beat: 'The brute-force corridor and the duplicate trap',
            connection:
              'Seeing the wasted walks forces us to install a ledger desk at the entrance.',
          },
        },
        {
          id: 'blk-004',
          type: 'paragraph',
          content:
            'In the naive scan, fixing index <code>i</code> and scanning every <code>j &gt; i</code> works, but it throws away every number it touches as soon as the inner loop finishes. Worse, engineers who pre-populate a hash map in a separate pass fall into the <strong>self-pair trap</strong>: on <code>nums = [3, 2, 4]</code> with <code>target = 6</code>, asking if <code>6 - 3 = 3</code> is in a pre-built map returns index <code>0</code> paired with itself.',
        },
        {
          id: 'blk-005',
          type: 'heading-2',
          content: 'The receiving ledger: check before you write',
          props: {
            anchorId: 'the-receiving-ledger-check-before-you-write',
          },
        },
        {
          id: 'blk-006',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-receiving-ledger-check-before-you-write',
            stop: 2,
            locus: 'two-sum-stop-02',
            room: 'The Brass Receiving Ledger',
            setting: 'workshop',
            cast: 'tya',
            supportCast: 'ness',
            interaction:
              'Tya slides a brass ruler across the open ledger while Ness holds the ink stamp suspended until the check finishes.',
            art: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
            action:
              'Tya checks the ledger for target - nums[i] before allowing Ness to stamp nums[i] -> i into the book.',
            meaning:
              'Querying before inserting guarantees the ledger only ever contains indices strictly less than i.',
            probe: 'What happens if Ness stamps the book before Tya checks the column?',
            beat: 'The receiving ledger: check before you write',
            connection:
              'Once the order of operations is locked, even duplicate values resolve cleanly.',
          },
        },
        {
          id: 'blk-007',
          type: 'paragraph',
          content:
            'The single-pass invariant is a strict temporal boundary: at the start of iteration <code>i</code>, <code>seen</code> contains every value from <code>nums[0..i-1]</code> and nothing from <code>i</code> onward. When we check <code>seen.containsKey(target - nums[i])</code> first, index <code>i</code> is not in the book yet, so it can never match itself.',
        },
        {
          id: 'blk-008',
          type: 'heading-2',
          content: 'Why duplicate values [3, 3] never collide',
          props: {
            anchorId: 'why-duplicate-values-3-3-never-collide',
          },
        },
        {
          id: 'blk-009',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'why-duplicate-values-3-3-never-collide',
            stop: 3,
            locus: 'two-sum-stop-03',
            room: 'The Twin Balance Scale',
            setting: 'hall',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'Leo places the first 3-kg weight on the left pan (index 0) and Tya drops the second 3-kg weight on the right pan (index 1) to ring the bell.',
            art: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
            action:
              'Tya matches the second 3 at index 1 against the first 3 already recorded at index 0 without ever overwriting it.',
            meaning:
              'When nums = [3, 3] and target = 6, index 1 finds index 0 in the ledger before index 1 would ever overwrite key 3.',
            probe: 'Why does the second 3 never need to be written into the ledger?',
            beat: 'Why duplicate values [3, 3] never collide',
            connection:
              'The second twin completes the pair during the lookup step and returns immediately.',
          },
        },
        {
          id: 'blk-010',
          type: 'paragraph',
          content:
            'When <code>nums = [3, 3]</code> and <code>target = 6</code>, index <code>0</code> checks for <code>3</code> (misses) and records <code>3 -&gt; 0</code>. At index <code>1</code>, we check for <code>6 - 3 = 3</code> first, immediately find <code>0</code>, and return <code>[0, 1]</code> before any overwrite can happen.',
        },
        {
          id: 'blk-011',
          type: 'heading-2',
          content: 'Complexity trade-off: O(n) space buys O(n) time',
          props: {
            anchorId: 'complexity-trade-off-on-space-buys-on-time',
          },
        },
        {
          id: 'blk-012',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'complexity-trade-off-on-space-buys-on-time',
            stop: 4,
            locus: 'two-sum-stop-04',
            room: 'The Exit Turnstile',
            setting: 'observatory',
            cast: 'tya',
            supportCast: 'bruno',
            interaction:
              'Bruno counts the ledger pages (at most n entries) while Tya clicks the single-pass stopwatch.',
            art: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
            action:
              'Tya closes the ledger after a single pass: O(n) time and O(n) auxiliary space.',
            meaning: 'Each element is looked up once and inserted at most once.',
            probe: 'When would you trade this O(n) ledger for O(1) space?',
            beat: 'Complexity trade-off: O(n) space buys O(n) time',
            connection:
              'If the input is already sorted, Two Sum II drops the ledger entirely for two pointers.',
          },
        },
        {
          id: 'blk-013',
          type: 'paragraph',
          content:
            'Each of the <code>n</code> elements performs one average <code>O(1)</code> hash lookup and at most one <code>O(1)</code> insertion, yielding <code>O(n)</code> time and <code>O(n)</code> space.',
        },
        {
          id: 'blk-013-sim',
          type: 'article-simulator',
          content: 'Interactive complement ledger step simulator',
          props: {
            simulatorId: 'two-sum-complement-ledger',
            title: 'Two Sum Complement Ledger Simulator',
          },
        },
        {
          id: 'blk-014',
          type: 'article-callout',
          content: '',
          props: {
            tone: 'summary',
            title: 'What to remember',
            anchorId: 'what-to-remember-two-sum',
            items: [
              'Compute need = target - nums[i] on arrival.',
              'Query seen for need BEFORE inserting nums[i] -&gt; i.',
              'Because the map only holds nums[0..i-1], self-pairing is impossible and duplicate pairs resolve on the second element.',
            ],
          },
        },
        {
          id: 'blk-015',
          type: 'article-callout',
          content:
            'Trace nums = [3, 2, 4] with target = 6 by hand and watch how checking before inserting avoids pairing index 0 with itself.',
          props: {
            tone: 'try',
            title: 'Try this today',
            anchorId: 'callout-try-two-sum',
            items: [],
          },
        },
        {
          id: 'blk-016',
          type: 'article-sources',
          content: '',
          props: {
            items: [
              'Cormen, T. H., Leiserson, C. E., Rivest, R. L., &amp; Stein, C. (2022). Introduction to Algorithms (4th ed.), Chapter 11: Hash Tables. MIT Press.',
              'Knuth, D. E. (1998). The Art of Computer Programming, Volume 3: Sorting and Searching (2nd ed.), Section 6.4: Hashing.',
            ],
          },
        },
      ],
    },
  },
  {
    slug: 'two-sum-sorted-pincer',
    seriesId: 'build-the-palace',
    part: 7,
    title: 'Two Sum II: The Sorted Pincer Proof',
    dek: 'How monotonic order lets two opposite-end pointers eliminate an entire row or column on every comparison.',
    question:
      'Why does moving the left or right pointer in a sorted array never skip the valid pair?',
    bigIdea:
      'When nums[L] + nums[R] is too large, monotonic order proves nums[R] + nums[i] > target for every remaining i >= L, so index R is dead and can be discarded forever.',
    cover: {
      src: '/articles/covers/palaces-for-abstract-material.webp',
      alt: 'The Pincer Vice Table: Leo and Tya turn the left and right brass calipers inward across a sorted rail.',
      room: 'The Pincer Vice Table',
      probe: 'Why can one comparison eliminate an entire column of pairs at once?',
      lead: 'leo',
      support: ['tya', 'link'],
      glimpses: [1, 2, 3],
    },
    highlight: {
      src: '/articles/scenes/build-the-palace/palaces-for-abstract-material-01.webp',
      alt: 'The Pincer Vice Table: Leo and Tya narrow the left and right jaws across sorted weights.',
      room: 'The Pincer Vice Table',
    },
    readingMinutes: 7,
    sceneCount: 4,
    category: 'Two Pointers',
    date: '2026-04-14',
    tags: ['two-pointers', 'sorted-array', 'elimination-proof', 'invariants'],
    hero: {
      src: '/articles/covers/palaces-for-abstract-material.webp',
      alt: 'Two Sum II: The Sorted Pincer Proof hero illustration',
    },
    video: 'pe-two-sum-two-pointers',
    doc: {
      format: 'linear-blocks',
      version: 1,
      blocks: [
        {
          id: 'blk-001',
          type: 'article-callout',
          content:
            'Placing <code>L = 0</code> and <code>R = n - 1</code> tests the smallest live number against the largest live number. Because the array is sorted, a sum that is too large proves <code>R</code> is too heavy even for the lightest remaining partner <code>L</code>, eliminating <code>R</code> in O(1) time and O(1) space.',
          props: {
            tone: 'key',
            title: 'The short answer',
            anchorId: 'callout-key-two-sum-sorted',
            items: [],
          },
        },
        {
          id: 'blk-002',
          type: 'heading-2',
          content: 'Why starting in the middle leaves you blind',
          props: {
            anchorId: 'why-starting-in-the-middle-leaves-you-blind',
          },
        },
        {
          id: 'blk-003',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'why-starting-in-the-middle-leaves-you-blind',
            stop: 1,
            locus: 'two-sum-sorted-stop-01',
            room: 'The Forked Crossroads',
            setting: 'hall',
            cast: 'leo',
            supportCast: 'tya',
            interaction:
              'Leo stands with both pointers side-by-side while Tya points to two equally valid directions that both increase the sum.',
            art: '/articles/scenes/build-the-palace/palaces-for-abstract-material-01.webp',
            action:
              'Leo tries starting L=0, R=1 and realizes both L++ and R++ increase the sum, giving no deterministic elimination.',
            meaning:
              'Adjacent pointers cannot distinguish which pointer must move; opposite extremes make L++ strictly increase and R-- strictly decrease.',
            probe: 'Why must the pointers start at opposite ends instead of next to each other?',
            beat: 'Why starting in the middle leaves you blind',
            connection:
              'Moving to the opposite extremes gives each pointer an unambiguous monotonic direction.',
          },
        },
        {
          id: 'blk-004',
          type: 'paragraph',
          content:
            'If two pointers start at <code>0</code> and <code>1</code>, advancing either pointer makes the sum larger. By placing <code>L = 0</code> and <code>R = n - 1</code>, <code>L++</code> can only increase the sum and <code>R--</code> can only decrease it.',
        },
        {
          id: 'blk-005',
          type: 'heading-2',
          content: 'The column-elimination proof when sum &gt; target',
          props: {
            anchorId: 'the-column-elimination-proof-when-sum-target',
          },
        },
        {
          id: 'blk-006',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-column-elimination-proof-when-sum-target',
            stop: 2,
            locus: 'two-sum-sorted-stop-02',
            room: 'The Pincer Vice Table',
            setting: 'workshop',
            cast: 'leo',
            supportCast: 'tya',
            interaction:
              'Tya pulls the right brass jaw inward from 15 to 11 after 2 + 15 = 17 overflows the 9-kg gauge.',
            art: '/articles/scenes/build-the-palace/palaces-for-abstract-material-02.webp',
            action:
              'Leo locks out column R when nums[L] + nums[R] > target because nums[L] is already the smallest remaining partner.',
            meaning:
              'If nums[R] is too large with the lightest partner nums[L], it is even larger with every heavier partner.',
            probe: 'Could nums[R] ever pair with any index greater than L?',
            beat: 'The column-elimination proof when sum > target',
            connection: 'The exact mirror argument eliminates row L whenever the sum is too small.',
          },
        },
        {
          id: 'blk-007',
          type: 'paragraph',
          content:
            'Suppose <code>nums[L] + nums[R] &gt; target</code>. Because <code>nums</code> is sorted in non-decreasing order, every live index <code>k &gt; L</code> satisfies <code>nums[k] &gt;= nums[L]</code>, which forces <code>nums[k] + nums[R] &gt;= nums[L] + nums[R] &gt; target</code>. Every pair involving <code>R</code> is provably too large, so <code>R--</code> cannot lose the answer.',
        },
        {
          id: 'blk-008',
          type: 'heading-2',
          content: 'The row-elimination proof when sum &lt; target',
          props: {
            anchorId: 'the-row-elimination-proof-when-sum-lt-target',
          },
        },
        {
          id: 'blk-009',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-row-elimination-proof-when-sum-lt-target',
            stop: 3,
            locus: 'two-sum-sorted-stop-03',
            room: 'The Grid Staircase',
            setting: 'gallery',
            cast: 'leo',
            supportCast: 'link',
            interaction:
              'Link crosses off an entire horizontal row of the pair matrix each time Leo steps L forward.',
            art: '/articles/scenes/build-the-palace/palaces-for-abstract-material-03.webp',
            action:
              'Leo advances L when nums[L] + nums[R] < target, crossing off every pair (L, k) for k <= R.',
            meaning:
              'Each comparison in the while (L < R) loop crosses off an entire row or column of the n×n pair matrix.',
            probe: 'Why does the walk take at most n steps across an n×n grid?',
            beat: 'The row-elimination proof when sum < target',
            connection:
              'Starting at the top-right corner of the matrix, every step moves left or down at most n times.',
          },
        },
        {
          id: 'blk-010',
          type: 'paragraph',
          content:
            'Symmetrically, when <code>nums[L] + nums[R] &lt; target</code>, <code>nums[L]</code> is paired with the largest remaining number <code>nums[R]</code> and still falls short. Therefore <code>L++</code> safely discards index <code>L</code>.',
        },
        {
          id: 'blk-011',
          type: 'heading-2',
          content: 'Strict inequality L &lt; R and 1-based indexing',
          props: {
            anchorId: 'strict-inequality-l-lt-r-and-1-based-indexing',
          },
        },
        {
          id: 'blk-012',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'strict-inequality-l-lt-r-and-1-based-indexing',
            stop: 4,
            locus: 'two-sum-sorted-stop-04',
            room: 'The Center Stop Block',
            setting: 'observatory',
            cast: 'leo',
            supportCast: 'tya',
            interaction:
              'Tya locks a brass stop-pin between L and R so the two calipers can never occupy the same slot.',
            art: '/articles/scenes/build-the-palace/palaces-for-abstract-material-04.webp',
            action:
              'Leo checks while (L < R) and adds +1 to both indices before returning [L + 1, R + 1].',
            meaning:
              'Strict L < R prevents using the same element twice, and +1 satisfies the sorted Two Sum 1-based return indices.',
            probe: 'What bug happens if you write while (L <= R)?',
            beat: 'Strict inequality L < R and 1-based indexing',
            connection: 'This O(n) sorted pincer becomes the inner loop of 3Sum.',
          },
        },
        {
          id: 'blk-013',
          type: 'paragraph',
          content:
            'The loop guard <code>while (L &lt; R)</code> ensures two distinct indices, and returning <code>new int[]{L + 1, R + 1}</code> converts 0-based array positions into 1-based problem answers in <code>O(1)</code> auxiliary space.',
        },
        {
          id: 'blk-013-sim',
          type: 'article-simulator',
          content: 'Interactive sorted pincer elimination simulator',
          props: {
            simulatorId: 'two-sum-sorted-pincer-sim',
            title: 'Two Sum II Sorted Pincer Simulator',
          },
        },
        {
          id: 'blk-014',
          type: 'article-callout',
          content: '',
          props: {
            tone: 'summary',
            title: 'What to remember',
            anchorId: 'what-to-remember-two-sum-sorted',
            items: [
              'Initialize L = 0 and R = n - 1 at opposite extremes of the sorted array.',
              'If nums[L] + nums[R] &gt; target, decrement R; if &lt; target, increment L.',
              'Every comparison eliminates an entire row or column in O(1) space.',
            ],
          },
        },
        {
          id: 'blk-015',
          type: 'article-callout',
          content:
            'Draw the 4×4 pair table for nums = [2, 7, 11, 15], target = 9, and watch the top-right corner eliminate columns 3 and 2 in two steps.',
          props: {
            tone: 'try',
            title: 'Try this today',
            anchorId: 'callout-try-two-sum-sorted',
            items: [],
          },
        },
        {
          id: 'blk-016',
          type: 'article-sources',
          content: '',
          props: {
            items: [
              'Bentley, J. (2000). Programming Pearls (2nd ed.), Column 2: Aha! Algorithms. Addison-Wesley.',
              'Cormen, T. H., Leiserson, C. E., Rivest, R. L., &amp; Stein, C. (2022). Introduction to Algorithms (4th ed.). MIT Press.',
            ],
          },
        },
      ],
    },
  },
  {
    slug: 'three-sum-sort-pin-squeeze',
    seriesId: 'build-the-palace',
    part: 8,
    title: '3Sum: Sort, Pin, Squeeze & Skip Duplicates',
    dek: 'Reducing k-sum to Two Sum II while guaranteeing zero duplicate triplets in O(1) auxiliary space.',
    question:
      'How do you find all unique triplets summing to zero without a hash set of triplets or O(n³) scanning?',
    bigIdea:
      'Sorting once groups identical numbers together so we can pin index i, run Two Sum II on i+1..n-1 for -nums[i], and skip adjacent duplicates at i, L, and R.',
    cover: {
      src: '/articles/covers/engineering-memory-scenes.webp',
      alt: 'The Anchor Pin Workbench: Tya pins the left anchor slot while Leo squeezes L and R across the sorted track.',
      room: 'The Anchor Pin Workbench',
      probe: 'Why do we check nums[i] == nums[i - 1] instead of nums[i] == nums[i + 1]?',
      lead: 'tya',
      support: ['leo', 'ness'],
      glimpses: [1, 2, 3],
    },
    highlight: {
      src: '/articles/scenes/spatial-mind/engineering-memory-scenes-01.webp',
      alt: 'The Anchor Pin Workbench: Tya pins i and Leo sweeps L and R inward.',
      room: 'The Anchor Pin Workbench',
    },
    readingMinutes: 9,
    sceneCount: 4,
    category: 'Two Pointers',
    date: '2026-04-16',
    tags: ['3sum', 'two-pointers', 'duplicate-skipping', 'sorting'],
    hero: {
      src: '/articles/covers/engineering-memory-scenes.webp',
      alt: '3Sum: Sort, Pin, Squeeze & Skip Duplicates hero illustration',
    },
    video: 'pe-three-sum',
    doc: {
      format: 'linear-blocks',
      version: 1,
      blocks: [
        {
          id: 'blk-001',
          type: 'article-callout',
          content:
            'Sort the array in <code>O(n log n)</code>, loop anchor <code>i</code> from <code>0</code> to <code>n - 3</code> (breaking early as soon as <code>nums[i] &gt; 0</code>), skip any anchor where <code>i &gt; 0 &amp;&amp; nums[i] == nums[i - 1]</code>, and run a Two Sum II pincer on <code>[i + 1, n - 1]</code>.',
          props: {
            tone: 'key',
            title: 'The short answer',
            anchorId: 'callout-key-three-sum',
            items: [],
          },
        },
        {
          id: 'blk-002',
          type: 'heading-2',
          content: 'Why sorting unlocks both Two Pointers and deduplication',
          props: {
            anchorId: 'why-sorting-unlocks-both-two-pointers-and-deduplication',
          },
        },
        {
          id: 'blk-003',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'why-sorting-unlocks-both-two-pointers-and-deduplication',
            stop: 1,
            locus: 'three-sum-stop-01',
            room: 'The Sorting Chute',
            setting: 'workshop',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'Tya tips [-1, 0, 1, 2, -1, -4] through the brass sorting chute so the two -1 tiles land side by side as [-4, -1, -1, 0, 1, 2].',
            art: '/articles/scenes/spatial-mind/engineering-memory-scenes-01.webp',
            action:
              'Tya sorts the array first so equal values sit adjacent and monotonic order holds.',
            meaning:
              'An O(n log n) sort is free inside an O(n²) algorithm and eliminates the need for a Set<List<Integer>>.',
            probe: 'Why is an O(n log n) sort free here?',
            beat: 'Why sorting unlocks both Two Pointers and deduplication',
            connection:
              'With identical values adjacent, we can pin the first element of each triplet cleanly.',
          },
        },
        {
          id: 'blk-004',
          type: 'paragraph',
          content:
            'Sorting costs <code>O(n log n)</code>, which is dominated by the <code>O(n²)</code> two-pointer sweep. In exchange, it groups duplicate values side-by-side and enables the opposite-ends pincer.',
        },
        {
          id: 'blk-005',
          type: 'heading-2',
          content: 'The anchor duplicate rule: look backward, never forward',
          props: {
            anchorId: 'the-anchor-duplicate-rule-look-backward-never-forward',
          },
        },
        {
          id: 'blk-006',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-anchor-duplicate-rule-look-backward-never-forward',
            stop: 2,
            locus: 'three-sum-stop-02',
            room: 'The Anchor Pin Workbench',
            setting: 'workshop',
            cast: 'tya',
            supportCast: 'ness',
            interaction:
              'Tya pins the first -1 at index 1 so Ness can still use the second -1 at index 2 as L inside [-1, -1, 2].',
            art: '/articles/scenes/spatial-mind/engineering-memory-scenes-02.webp',
            action:
              'Tya skips i only when i > 0 && nums[i] == nums[i - 1], after the first copy of nums[i] has already been explored.',
            meaning:
              'Checking nums[i] == nums[i + 1] would illegally skip the first -1 and miss [-1, -1, 2].',
            probe: 'What triplet disappears if you skip when nums[i] == nums[i + 1]?',
            beat: 'The anchor duplicate rule: look backward, never forward',
            connection: 'Once i is pinned, L = i + 1 and R = n - 1 squeeze the suffix.',
          },
        },
        {
          id: 'blk-007',
          type: 'paragraph',
          content:
            'The guard <code>if (i &gt; 0 &amp;&amp; nums[i] == nums[i - 1]) continue;</code> lets the first occurrence of <code>-1</code> use the second <code>-1</code> as <code>L</code> to form <code>[-1, -1, 2]</code>, then skips the second <code>-1</code> as an anchor so <code>[-1, 0, 1]</code> is not emitted twice.',
        },
        {
          id: 'blk-008',
          type: 'heading-2',
          content: 'Advancing both pointers and skipping inner duplicates on match',
          props: {
            anchorId: 'advancing-both-pointers-and-skipping-inner-duplicates-on-match',
          },
        },
        {
          id: 'blk-009',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'advancing-both-pointers-and-skipping-inner-duplicates-on-match',
            stop: 3,
            locus: 'three-sum-stop-03',
            room: 'The Double Ratchet Track',
            setting: 'hall',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'When sum == 0, Leo clicks both L++ and R-- simultaneously and ratchets past any repeated values.',
            art: '/articles/scenes/spatial-mind/engineering-memory-scenes-03.webp',
            action:
              'After recording [nums[i], nums[L], nums[R]], Tya advances both L and R and skips identical neighbors.',
            meaning:
              'With nums[i] fixed, keeping the same nums[L] forces the exact same nums[R], so both pointers must move to a new value.',
            probe: 'Why must both L and R move after recording a valid triplet?',
            beat: 'Advancing both pointers and skipping inner duplicates on match',
            connection: 'Finally, an early positive guard stops the outer loop when nums[i] > 0.',
          },
        },
        {
          id: 'blk-010',
          type: 'paragraph',
          content:
            'When <code>nums[i] + nums[L] + nums[R] == 0</code>, we record the triplet, increment <code>L++</code> and decrement <code>R--</code>, then run <code>while (L &lt; R &amp;&amp; nums[L] == nums[L - 1]) L++;</code> and <code>while (L &lt; R &amp;&amp; nums[R] == nums[R + 1]) R--;</code>.',
        },
        {
          id: 'blk-011',
          type: 'heading-2',
          content: 'Early positive pruning: break when nums[i] &gt; 0',
          props: {
            anchorId: 'early-positive-pruning-break-when-numsi-gt-0',
          },
        },
        {
          id: 'blk-012',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'early-positive-pruning-break-when-numsi-gt-0',
            stop: 4,
            locus: 'three-sum-stop-04',
            room: 'The Zero Threshold Gate',
            setting: 'observatory',
            cast: 'tya',
            supportCast: 'bruno',
            interaction:
              'Bruno drops the gate as soon as the anchor tile crosses above 0 because every tile to the right is also positive.',
            art: '/articles/scenes/spatial-mind/engineering-memory-scenes-04.webp',
            action: 'Tya breaks out of the outer loop immediately when nums[i] > 0.',
            meaning: 'Three positive numbers in a sorted array can never sum to zero.',
            probe: 'Why can we break instead of continue when nums[i] > 0?',
            beat: 'Early positive pruning: break when nums[i] > 0',
            connection: 'Sort + Pin + Squeeze generalizes to 4Sum and k-Sum.',
          },
        },
        {
          id: 'blk-013',
          type: 'paragraph',
          content:
            'Because the array is sorted, <code>nums[i] &gt; 0</code> implies <code>nums[R] &gt;= nums[L] &gt;= nums[i] &gt; 0</code>, so no future triplet can sum to zero.',
        },
        {
          id: 'blk-013-sim',
          type: 'article-simulator',
          content: 'Interactive 3Sum sort-pin-squeeze simulator',
          props: {
            simulatorId: 'three-sum-pin-squeeze-sim',
            title: '3Sum Sort, Pin & Squeeze Simulator',
          },
        },
        {
          id: 'blk-014',
          type: 'article-callout',
          content: '',
          props: {
            tone: 'summary',
            title: 'What to remember',
            anchorId: 'what-to-remember-three-sum',
            items: [
              'Sort nums first so duplicate values are adjacent and monotonic order holds.',
              'Break when nums[i] &gt; 0; skip duplicate anchors when i &gt; 0 &amp;&amp; nums[i] == nums[i - 1].',
              'After every match, advance both L and R and skip identical neighbors on both sides.',
            ],
          },
        },
        {
          id: 'blk-015',
          type: 'article-callout',
          content:
            'Dry-run nums = [-4, -1, -1, 0, 1, 2] and verify why i = 1 finds [-1, -1, 2] and [-1, 0, 1] while i = 2 is skipped.',
          props: {
            tone: 'try',
            title: 'Try this today',
            anchorId: 'callout-try-three-sum',
            items: [],
          },
        },
        {
          id: 'blk-016',
          type: 'article-sources',
          content: '',
          props: {
            items: [
              'Sedgewick, R., &amp; Wayne, K. (2011). Algorithms (4th ed.), Section 1.4: Analysis of Algorithms (3-Sum). Addison-Wesley.',
              'Cormen, T. H., Leiserson, C. E., Rivest, R. L., &amp; Stein, C. (2022). Introduction to Algorithms (4th ed.). MIT Press.',
            ],
          },
        },
      ],
    },
  },
  {
    slug: 'bfs-wavefront-invariant',
    seriesId: 'build-the-palace',
    part: 9,
    title: 'Shortest Reach: The Two-Distance Wavefront Queue',
    dek: 'Why a FIFO queue guarantees minimum-edge paths in unweighted graphs and grid mazes.',
    question:
      'Why does breadth-first search guarantee the shortest path in an unweighted graph the very first time a node is visited?',
    bigIdea:
      'A FIFO queue preserves the two-distance invariant: at any moment the queue holds only nodes at distance d followed by nodes at distance d + 1, so no shorter path can ever arrive later.',
    cover: {
      src: '/articles/covers/learning-by-moving.webp',
      alt: 'The Concentric Ripple Basin: Tya drops a brass marker at layer 0 while Leo gates ring d before ring d+1.',
      room: 'The Concentric Ripple Basin',
      probe: 'Why must you mark a node visited when enqueueing rather than when popping?',
      lead: 'tya',
      support: ['leo', 'link'],
      glimpses: [1, 2, 3],
    },
    highlight: {
      src: '/articles/scenes/build-the-palace/learning-by-moving-01.webp',
      alt: 'The Concentric Ripple Basin: Tya and Leo track the two-distance FIFO wavefront.',
      room: 'The Concentric Ripple Basin',
    },
    readingMinutes: 8,
    sceneCount: 4,
    category: 'Graphs & BFS',
    date: '2026-04-18',
    tags: ['bfs', 'graphs', 'shortest-path', 'queue-invariant'],
    hero: {
      src: '/articles/covers/learning-by-moving.webp',
      alt: 'Shortest Reach: The Two-Distance Wavefront Queue hero illustration',
    },
    video: 'lv-method-imp-0-01-bfs-shortest-reach',
    doc: {
      format: 'linear-blocks',
      version: 1,
      blocks: [
        {
          id: 'blk-001',
          type: 'article-callout',
          content:
            'In an unweighted graph, every edge costs 1 step. A FIFO queue processes all distance-<code>d</code> nodes before any distance-<code>d + 1</code> node, so the first time a node is discovered its distance is provably minimal.',
          props: {
            tone: 'key',
            title: 'The short answer',
            anchorId: 'callout-key-bfs',
            items: [],
          },
        },
        {
          id: 'blk-002',
          type: 'heading-2',
          content: 'Why DFS wanders while BFS expands in concentric rings',
          props: {
            anchorId: 'why-dfs-wanders-while-bfs-expands-in-concentric-rings',
          },
        },
        {
          id: 'blk-003',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'why-dfs-wanders-while-bfs-expands-in-concentric-rings',
            stop: 1,
            locus: 'bfs-stop-01',
            room: 'The Concentric Ripple Basin',
            setting: 'observatory',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'Tya releases a brass ring that touches all distance-1 lanterns simultaneously while Leo blocks a winding 7-step corridor.',
            art: '/articles/scenes/build-the-palace/learning-by-moving-01.webp',
            action:
              'Tya expands the search ring by ring from the source instead of plunging down a single deep branch.',
            meaning:
              'Depth-first search can reach a neighbor via a long detour first; BFS explores in non-decreasing distance order.',
            probe: 'Why can DFS not stop on the first time it sees the target?',
            beat: 'Why DFS wanders while BFS expands in concentric rings',
            connection: 'The FIFO queue enforces this ring order automatically.',
          },
        },
        {
          id: 'blk-004',
          type: 'paragraph',
          content:
            'Depth-first search plunges down one arbitrary path, so its first visit to a target may be 10 edges long even when a 2-edge path exists. Breadth-first search explores all nodes at distance <code>d</code> before any node at distance <code>d + 1</code>.',
        },
        {
          id: 'blk-005',
          type: 'heading-2',
          content: 'The two-distance queue invariant: only d and d + 1 coexist',
          props: {
            anchorId: 'the-two-distance-queue-invariant-only-d-and-d-1-coexist',
          },
        },
        {
          id: 'blk-006',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'the-two-distance-queue-invariant-only-d-and-d-1-coexist',
            stop: 2,
            locus: 'bfs-stop-02',
            room: 'The Two-Tier Turnstile Queue',
            setting: 'hall',
            cast: 'tya',
            supportCast: 'link',
            interaction:
              'Link holds the brass divider between the front d badges and the back d+1 badges inside the queue chute.',
            art: '/articles/scenes/build-the-palace/learning-by-moving-02.webp',
            action:
              'Tya pops a distance-d node from the front and pushes its unvisited neighbors to the back with distance d + 1.',
            meaning:
              'At every instant, the queue contains at most two adjacent distance values [d, ..., d, d+1, ..., d+1].',
            probe: 'What two distances can exist in the queue at the same time?',
            beat: 'The two-distance queue invariant: only d and d + 1 coexist',
            connection:
              'Snapshotting queue.size() lets us process one complete ring per outer iteration.',
          },
        },
        {
          id: 'blk-007',
          type: 'paragraph',
          content:
            'Because we only ever pop from the front (distance <code>d</code>) and push to the back (distance <code>d + 1</code>), the queue stays monotonically sorted by distance without a heap.',
        },
        {
          id: 'blk-008',
          type: 'heading-2',
          content: 'Mark visited on enqueue, never wait until pop',
          props: {
            anchorId: 'mark-visited-on-enqueue-never-wait-until-pop',
          },
        },
        {
          id: 'blk-009',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'mark-visited-on-enqueue-never-wait-until-pop',
            stop: 3,
            locus: 'bfs-stop-03',
            room: 'The Stamp Gate',
            setting: 'workshop',
            cast: 'tya',
            supportCast: 'leo',
            interaction:
              'Tya stamps the node ticket the moment it enters the queue so Leo cannot enqueue four duplicate copies from shared grid neighbors.',
            art: '/articles/scenes/build-the-palace/learning-by-moving-03.webp',
            action: 'Tya marks visited[next] = true before calling queue.offer(next).',
            meaning:
              'Waiting until poll() to mark visited lets multiple distance-d nodes push the same distance-(d+1) neighbor repeatedly.',
            probe:
              'What happens on a 2D grid if you only mark visited when popping from the queue?',
            beat: 'Mark visited on enqueue, never wait until pop',
            connection: 'Marking on enqueue guarantees every vertex enters the queue at most once.',
          },
        },
        {
          id: 'blk-010',
          type: 'paragraph',
          content:
            'In a grid where <code>(r, c)</code> is shared by multiple frontier cells, marking <code>visited</code> at enqueue time keeps the queue bounded by <code>O(V)</code> and total work at <code>O(V + E)</code>.',
        },
        {
          id: 'blk-011',
          type: 'heading-2',
          content: 'Multi-source BFS: seeding all origins at distance 0',
          props: {
            anchorId: 'multi-source-bfs-seeding-all-origins-at-distance-0',
          },
        },
        {
          id: 'blk-012',
          type: 'article-scene',
          content: '',
          props: {
            sectionId: 'multi-source-bfs-seeding-all-origins-at-distance-0',
            stop: 4,
            locus: 'bfs-stop-04',
            room: 'The Multi-Lantern Map Table',
            setting: 'archive',
            cast: 'tya',
            supportCast: 'ness',
            interaction:
              'Ness lights all distance-0 source beacons into the queue before the first wavefront tick begins.',
            art: '/articles/scenes/build-the-palace/learning-by-moving-04.webp',
            action:
              'Tya pushes every initial source into the queue at distance 0 before starting the BFS loop.',
            meaning:
              'Multi-source BFS is identical to single-source BFS from a virtual super-source connected to all origins.',
            probe: 'How do you find the distance from every cell to its nearest exit in one pass?',
            beat: 'Multi-source BFS: seeding all origins at distance 0',
            connection: 'When edge weights vary beyond 0/1, upgrade the FIFO queue to Dijkstra.',
          },
        },
        {
          id: 'blk-013',
          type: 'paragraph',
          content:
            'Whether starting from one node or <code>k</code> sources (such as Rotting Oranges or Walls and Gates), seeding all sources at distance <code>0</code> preserves the exact same two-distance invariant in <code>O(V + E)</code> time.',
        },
        {
          id: 'blk-013-sim',
          type: 'article-simulator',
          content: 'Interactive BFS two-distance wavefront queue simulator',
          props: {
            simulatorId: 'bfs-two-distance-queue-sim',
            title: 'BFS Two-Distance Wavefront Simulator',
          },
        },
        {
          id: 'blk-014',
          type: 'article-callout',
          content: '',
          props: {
            tone: 'summary',
            title: 'What to remember',
            anchorId: 'what-to-remember-bfs',
            items: [
              'A FIFO queue holds at most two adjacent distances d and d + 1 in sorted order.',
              'Always mark nodes visited at enqueue time, never wait until poll().',
              'Snapshot int levelSize = queue.size() when you need exact layer-by-layer step counts.',
            ],
          },
        },
        {
          id: 'blk-015',
          type: 'article-callout',
          content:
            'Trace a 3×3 grid from (0, 0) and watch how cell (1, 1) gets enqueued twice if you wait until poll() to mark visited.',
          props: {
            tone: 'try',
            title: 'Try this today',
            anchorId: 'callout-try-bfs',
            items: [],
          },
        },
        {
          id: 'blk-016',
          type: 'article-sources',
          content: '',
          props: {
            items: [
              'Moore, E. F. (1959). The shortest path through a maze. Proceedings of an International Symposium on the Theory of Switching, 285-292.',
              'Cormen, T. H., Leiserson, C. E., Rivest, R. L., &amp; Stein, C. (2022). Introduction to Algorithms (4th ed.), Section 20.2: Breadth-First Search. MIT Press.',
            ],
          },
        },
      ],
    },
  },
];
