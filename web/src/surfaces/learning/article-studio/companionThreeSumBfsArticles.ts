import type { Article } from './types';

/** 3Sum and BFS companion articles. */
export const THREE_SUM_AND_BFS_COMPANION_ARTICLES: readonly Article[] = [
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
