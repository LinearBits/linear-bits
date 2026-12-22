/**
 * Canonical catalog of the Memory Language v3.1 Palace Wings, 12 Weird Data
 * Structure Appliances, 15 Grammar Chapter plates, Data Structure Hub plates,
 * and My Learning Dashboard diorama art.
 *
 * Every asset path lives under `/assets/memory-diorama/` as optimized WebP
 * rendered in the Handcrafted 1:12 Miniature Diorama & Stop-Motion aesthetic.
 * Shared between Learn (`@/` host) and the mounted `linear-memory-language`
 * sibling suite (`@memory/*`), which is permitted to import `@/lib/*`.
 */

export interface PalaceWingSpec {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly category: string;
  readonly setting: string;
  readonly materials: string;
  readonly image: string;
  readonly chapterIds: readonly string[];
  readonly applianceIds: readonly string[];
  readonly paradox: string;
  readonly constraintQuestion: string;
  readonly invariantRule: string;
  readonly codeSkeleton: string;
  readonly codeLanguage: string;
}

export interface ApplianceSpec {
  readonly id: string;
  readonly name: string;
  readonly structure: string;
  readonly wingId: string;
  readonly image: string;
  readonly slapstick: string;
  readonly triggerQuestion: string;
  readonly codeSkeleton: string;
}

export const MEMORY_DIORAMA_ASSETS = {
  dashboardWorkshop: '/assets/memory-diorama/hubs/dashboard-workshop.webp',
  dashboardDailyRitual: '/assets/memory-diorama/hubs/dashboard-daily-ritual.webp',
  dashboardRecallVault: '/assets/memory-diorama/hubs/dashboard-recall-vault.webp',
  dashboardPalaceFoyer: '/assets/memory-diorama/hubs/dashboard-palace-foyer.webp',
} as const;

export const PALACE_WINGS: readonly PalaceWingSpec[] = [
  {
    id: 'arrays-two-pointers',
    index: 1,
    title: 'Linear Pantry & Runways',
    category: 'Arrays & Two Pointers',
    setting: 'Whitewashed timber gallery with continuous cedar benches and brass calipers',
    materials: 'Basswood, cedar planks, clay jars, oxidized brass calipers, moss runner',
    image: '/assets/memory-diorama/wings/arrays-two-pointers.webp',
    chapterIds: ['search-and-order', 'props-of-the-run'],
    applianceIds: ['sliding-window', 'binary-search', 'fast-slow-pointers'],
    paradox:
      'Why is the left caliper bolted down while only the right caliper glides across the jars?',
    constraintQuestion:
      'What lets you discard an entire side instead of restarting from the front?',
    invariantRule:
      'Monotonic movement or sorted order keeps every skipped slot provably ruled out.',
    codeSkeleton: `l, r = 0, len(nums) - 1
while l < r:
    if ok(l, r): return (l, r)
    l, r = (l + 1, r) if too_small() else (l, r - 1)`,
    codeLanguage: 'python',
  },
  {
    id: 'dynamic-programming',
    index: 2,
    title: 'Stone Vaults & Watermills',
    category: 'Dynamic Programming',
    setting: 'Subterranean granite basins linked by copper spillways and corked memo jars',
    materials: 'Carved granite, damp moss felt, hammered copper, amber cast resin, ledger leather',
    image: '/assets/memory-diorama/wings/dynamic-programming.webp',
    chapterIds: ['paradigm-signs', 'keepers-and-first-signs'],
    applianceIds: ['sweep-line'],
    paradox: 'Why does the lowest basin fill silently from jars already poured above it?',
    constraintQuestion: 'What repeats identically if the corked shelf were smashed?',
    invariantRule:
      'Cache each overlapping subproblem once; fill larger states strictly from settled smaller states.',
    codeSkeleton: `dp = [base] * (n + 1)
for i in range(1, n + 1):
    dp[i] = best(dp[i - step] + cost for step in choices)`,
    codeLanguage: 'python',
  },
  {
    id: 'backtracking-recursion',
    index: 3,
    title: 'Catacomb Maze Tunnels',
    category: 'Backtracking & Recursion',
    setting: 'Branching limestone arches threaded with phosphorescent silk cords',
    materials: 'Carved plaster limestone, glowing silk twine, oak trapdoors, brass spools',
    image: '/assets/memory-diorama/wings/backtracking-recursion.webp',
    chapterIds: ['strategy-shapes', 'helper-steps-and-rooms'],
    applianceIds: ['trie'],
    paradox:
      'Why is the silk cord snipped cleanly back to the fork right after hitting a dead end?',
    constraintQuestion:
      'What breaks if you walk into the next arch still holding the failed tunnel’s thread?',
    invariantRule:
      'Choose, recurse deeper, then undo the exact last choice so siblings share clean state.',
    codeSkeleton: `def dfs(state, path):
    if done(state): out.append(path[:]); return
    for c in choices(state):
        path.append(c); dfs(next(state, c), path); path.pop()`,
    codeLanguage: 'python',
  },
  {
    id: 'trees-hierarchical',
    index: 4,
    title: 'Spiral Atrium Conservatory',
    category: 'Trees & Hierarchical Graphs',
    setting: 'Three-tiered glass conservatory wrapped around a bifurcating walnut staircase',
    materials:
      'Bent basswood, soldered verdigris iron, dried ferns, hemp rope ladders, brass cages',
    image: '/assets/memory-diorama/wings/trees-hierarchical.webp',
    chapterIds: ['structure-rooms', 'props-of-shelves-and-machines'],
    applianceIds: ['segment-tree', 'trie'],
    paradox: 'Why does every landing split cleanly into two staircases that never cross back?',
    constraintQuestion:
      'If no two balconies share a bridge, how much information must a child return to its parent?',
    invariantRule:
      'Every node solves its subtree once from left and right return values with null as the base case.',
    codeSkeleton: `def solve(node):
    if not node: return base
    left, right = solve(node.left), solve(node.right)
    return combine(node.val, left, right)`,
    codeLanguage: 'python',
  },
  {
    id: 'graph-search',
    index: 5,
    title: 'Botanical Canal Locks',
    category: 'Graph Search & Shortest Path',
    setting: 'Overgrown courtyard crossed by arched stone bridges and floodgate locks',
    materials: 'Sandstone flagstones, clear resin water, brass lock gears, climbing ivy wire',
    image: '/assets/memory-diorama/wings/graph-search.webp',
    chapterIds: ['field-signs', 'keepers-and-first-signs'],
    applianceIds: ['union-find', 'min-heap'],
    paradox:
      'Why do concentric ripples reach every one-bridge dock before a single ripple enters dock two?',
    constraintQuestion: 'What happens to distance order if a deep side lock jumps the queue?',
    invariantRule:
      'Mark visited on enqueue; FIFO guarantees minimum hops, min-heap guarantees minimum weight.',
    codeSkeleton: `seen, q = {start}, deque([start])
while q:
    node = q.popleft()
    for nxt in adj[node]:
        if nxt not in seen: seen.add(nxt); q.append(nxt)`,
    codeLanguage: 'python',
  },
  {
    id: 'stacks-queues',
    index: 6,
    title: 'Brass Clockwork Foundry',
    category: 'Stacks, Queues & Monotonic',
    setting: 'Spring-loaded vertical chimney stacks paired with riveted pneumatic conveyor tracks',
    materials: 'Hammered brass, blackened cast iron, copper tubes, oiled mahogany, cotton steam',
    image: '/assets/memory-diorama/wings/stacks-queues.webp',
    chapterIds: ['motion-and-state', 'rooms-of-record'],
    applianceIds: ['monotonic-stack', 'monotonic-deque'],
    paradox:
      'Why does one heavier block launch every smaller block straight up out the chimney flue?',
    constraintQuestion:
      'When can an older waiting item never become the answer for anything arriving later?',
    invariantRule:
      'Pop every element beaten by the new arrival so the stack keeps a strict unresolved order.',
    codeSkeleton: `stack = []
for i, x in enumerate(nums):
    while stack and nums[stack[-1]] < x:
        prev = stack.pop(); ans[prev] = i - prev
    stack.append(i)`,
    codeLanguage: 'python',
  },
  {
    id: 'strings-pattern',
    index: 7,
    title: 'The Tile Weaver’s Gallery',
    category: 'Strings & Pattern Matching',
    setting: 'Sunlit textile gallery with hardwood tables, brass tile rails, and sliding frames',
    materials: 'Oak parquet, glazed ceramic mosaic tiles, brass guide rails, dyed wool spools',
    image: '/assets/memory-diorama/wings/strings-pattern.webp',
    chapterIds: ['props-of-cabinets-and-chains', 'separate-the-signals'],
    applianceIds: ['sliding-window', 'hash-map', 'trie'],
    paradox:
      'Why does the walnut frame slide one tile right while counting only the tile entering and leaving?',
    constraintQuestion: 'Why would recounting every tile inside the frame waste the whole pass?',
    invariantRule:
      'Update incremental frequency counts at the window edges and shrink left while invalid.',
    codeSkeleton: `counts, l = Counter(), 0
for r, ch in enumerate(s):
    counts[ch] += 1
    while invalid(counts):
        counts[s[l]] -= 1; l += 1`,
    codeLanguage: 'python',
  },
  {
    id: 'greedy-algorithms',
    index: 8,
    title: 'High-Stakes Trading Floor',
    category: 'Greedy & Interval Scheduling',
    setting: 'Stepped walnut bank counters under one decisive spotlight and brass balance scales',
    materials: 'Dark walnut, turned brass scales, forest-green velvet trays, stamped copper discs',
    image: '/assets/memory-diorama/wings/greedy-algorithms.webp',
    chapterIds: ['props-of-boards-and-floors', 'strategy-shapes'],
    applianceIds: ['sweep-line', 'min-heap'],
    paradox:
      'Why does the clerk seize the single gold ingot under the beam without weighing tomorrow’s tray?',
    constraintQuestion:
      'What ordering proves a local pick can never trap you in a worse global total?',
    invariantRule:
      'Sort by the decisive boundary (such as end time) and commit immediately to non-overlapping wins.',
    codeSkeleton: `intervals.sort(key=lambda iv: iv[1])
end = float('-inf')
for s, e in intervals:
    if s >= end: keep += 1; end = e`,
    codeLanguage: 'python',
  },
  {
    id: 'bit-manipulation',
    index: 9,
    title: 'Obsidian Mirror Crypt',
    category: 'Bit Manipulation & Math',
    setting: 'Dark carved basalt chamber with hinged brass shutters and quartz prism rays',
    materials: 'Matte basalt stone, faceted quartz prisms, brass shutter flaps, beveled mirrors',
    image: '/assets/memory-diorama/wings/bit-manipulation.webp',
    chapterIds: ['read-between-the-clues', 'separate-the-signals'],
    applianceIds: ['bitmask'],
    paradox: 'Why does a single ray cross the whole crypt only when all eight shutter flaps align?',
    constraintQuestion:
      'What happens to every duplicate pair when you flip the same shutter twice?',
    invariantRule:
      'Each bit is an independent brass gate: test with AND, set with OR, cancel pairs with XOR.',
    codeSkeleton: `if mask & (1 << i): ...   # test bit
mask |= 1 << i            # set bit
mask ^= 1 << i            # toggle / cancel`,
    codeLanguage: 'python',
  },
  {
    id: 'distributed-systems',
    index: 10,
    title: 'Skyway Relay Towers',
    category: 'Distributed Systems & Concurrency',
    setting: 'Aerial cedar-and-brass truss towers bridged by telegraph cables and pendulums',
    materials: 'Soldered brass trusses, spun copper cables, cedar cabins, porcelain insulators',
    image: '/assets/memory-diorama/wings/distributed-systems.webp',
    chapterIds: ['rooms-of-record', 'read-between-the-clues'],
    applianceIds: ['sweep-line', 'hash-map'],
    paradox:
      'Why do three towers above the clouds swing synchronized pendulums when a wire sparks out?',
    constraintQuestion:
      'Without a single shared floor clock, how do distant cabins agree on event order?',
    invariantRule:
      'Use monotonic clocks, idempotent messages, and quorum agreement rather than trusting one wire.',
    codeSkeleton: `votes = 0
for peer in quorum_peers:
    if peer.append(entry, term, idempotency_key):
        votes += 1
return votes > len(quorum_peers) // 2`,
    codeLanguage: 'python',
  },
];

export const APPLIANCES: readonly ApplianceSpec[] = [
  {
    id: 'monotonic-stack',
    name: 'Spring-Loaded Ejector Chimney',
    structure: 'Monotonic Stack',
    wingId: 'stacks-queues',
    image: '/assets/memory-diorama/appliances/monotonic-stack.webp',
    slapstick:
      'A heavier iron block trips the coiled spring and launches every smaller block arcing out the chimney flue.',
    triggerQuestion:
      'When an incoming item defeats the top of the stack, why pop in a while loop instead of an if?',
    codeSkeleton: `while stack and nums[i] > nums[stack[-1]]:
    prev = stack.pop()
    ans[prev] = i - prev
stack.append(i)`,
  },
  {
    id: 'min-heap',
    name: 'Anti-Gravity Quicksilver Cauldron',
    structure: 'Priority Queue / Min-Heap',
    wingId: 'graph-search',
    image: '/assets/memory-diorama/appliances/min-heap.webp',
    slapstick:
      'Heavy iron dumbbells sink while the smallest brass sphere pops right up to fingertip height like a cork.',
    triggerQuestion: 'How do you keep the k largest items without sorting the entire input?',
    codeSkeleton: `heapq.heappush(heap, val)
if len(heap) > k:
    heapq.heappop(heap)`,
  },
  {
    id: 'union-find',
    name: 'Magnetic Helium Balloon Cluster',
    structure: 'Union-Find (DSU)',
    wingId: 'graph-search',
    image: '/assets/memory-diorama/appliances/union-find.webp',
    slapstick:
      'When two clusters merge, the smaller string snaps free and clips straight onto the main leader’s anchor ring.',
    triggerQuestion: 'Why re-wire every visited node straight to the root during find()?',
    codeSkeleton: `def find(i):
    if parent[i] != i:
        parent[i] = find(parent[i])
    return parent[i]`,
  },
  {
    id: 'trie',
    name: 'Accordion Corridor & Rooster Knocker',
    structure: 'Trie (Prefix Tree)',
    wingId: 'strings-pattern',
    image: '/assets/memory-diorama/appliances/trie.webp',
    slapstick:
      'Each branching mini-door steps one letter deeper; finishing a valid word pops open the brass rooster knocker.',
    triggerQuestion: 'Why is reaching an existing door not enough to prove a complete word exists?',
    codeSkeleton: `curr = root
for c in word:
    curr = curr.children.setdefault(c, TrieNode())
curr.is_word = True`,
  },
  {
    id: 'sliding-window',
    name: 'Wheeled Two-Man Caliper Sled',
    structure: 'Sliding Window',
    wingId: 'arrays-two-pointers',
    image: '/assets/memory-diorama/appliances/sliding-window.webp',
    slapstick:
      'The front bumper pushes right until the constraint breaks; then the rear winch cranks left until calm returns.',
    triggerQuestion: 'Why does shrinking with a while loop still run in linear total time?',
    codeSkeleton: `for r in range(len(nums)):
    add(nums[r])
    while invalid():
        remove(nums[l]); l += 1`,
  },
  {
    id: 'fast-slow-pointers',
    name: 'Tortoise & Caffeinated Hare Monorail',
    structure: 'Fast & Slow Pointers',
    wingId: 'arrays-two-pointers',
    image: '/assets/memory-diorama/appliances/fast-slow-pointers.webp',
    slapstick:
      'On a looped rail, the espresso-powered hare moves two ties per tick and inevitably steam-crashes into the tortoise.',
    triggerQuestion:
      'Why can the hare never leap cleanly past the tortoise on a cycle without meeting it?',
    codeSkeleton: `slow, fast = head, head
while fast and fast.next:
    slow, fast = slow.next, fast.next.next
    if slow == fast: return True`,
  },
  {
    id: 'monotonic-deque',
    name: 'Double-Ended Trash Chute',
    structure: 'Monotonic Deque',
    wingId: 'stacks-queues',
    image: '/assets/memory-diorama/appliances/monotonic-deque.webp',
    slapstick:
      'Strong newcomers kick weaker boxes out the rear chute while expired items drop out the front trapdoor.',
    triggerQuestion:
      'Which end evicts out-of-window indices, and which end evicts dominated values?',
    codeSkeleton: `while dq and dq[0] <= i - k: dq.popleft()
while dq and nums[dq[-1]] < nums[i]: dq.pop()
dq.append(i)`,
  },
  {
    id: 'hash-map',
    name: 'Chattering Monkey Pigeonhole',
    structure: 'Hash / Frequency Map',
    wingId: 'strings-pattern',
    image: '/assets/memory-diorama/appliances/hash-map.webp',
    slapstick:
      'Drop a walnut into its exact cubby and the clockwork monkey tallies the count instantaneously on its paddle.',
    triggerQuestion: 'When does direct indexing beat a nested comparison loop?',
    codeSkeleton: `counts = defaultdict(int)
for item in items:
    counts[item] += 1`,
  },
  {
    id: 'binary-search',
    name: 'Bisecting Guillotine Caliper',
    structure: 'Binary Search',
    wingId: 'arrays-two-pointers',
    image: '/assets/memory-diorama/appliances/binary-search.webp',
    slapstick:
      'The steel blade drops squarely at mid and the spring paddle sweeps half the ascending row straight down the chute.',
    triggerQuestion:
      'What single property of the row lets one midpoint test eliminate half the remaining work?',
    codeSkeleton: `while l <= r:
    mid = (l + r) // 2
    if nums[mid] == target: return mid
    if nums[mid] < target: l = mid + 1
    else: r = mid - 1`,
  },
  {
    id: 'sweep-line',
    name: 'Brass Sunbeam Chronometer',
    structure: 'Sweep-Line / Events',
    wingId: 'greedy-algorithms',
    image: '/assets/memory-diorama/appliances/sweep-line.webp',
    slapstick:
      'A hairline brass cursor glides across stacked interval slats, snapping the overhead clamp whenever overlaps peak.',
    triggerQuestion: 'Why split each interval into a +1 start event and a -1 end event?',
    codeSkeleton: `events = sorted([(s, 1) for s, _ in ivs] + [(e, -1) for _, e in ivs])
for _, delta in events:
    active += delta; best = max(best, active)`,
  },
  {
    id: 'bitmask',
    name: 'Prismatic Light Gate Array',
    structure: 'Bitmask / Bitwise Ops',
    wingId: 'bit-manipulation',
    image: '/assets/memory-diorama/appliances/bitmask.webp',
    slapstick:
      'Eight foot-pedaled brass shutters snap open or shut in unison so the quartz prism projects one pure beam.',
    triggerQuestion: 'How does one integer pack 32 boolean switches in O(1) space?',
    codeSkeleton: `if mask & (1 << i): pass  # test
mask |= (1 << i)          # set
mask ^= (1 << i)          # toggle`,
  },
  {
    id: 'segment-tree',
    name: 'Tiered Resonant Chime Arbor',
    structure: 'Segment / Tree Index',
    wingId: 'trees-hierarchical',
    image: '/assets/memory-diorama/appliances/segment-tree.webp',
    slapstick:
      'Striking one leaf chime sends an ascending ripple strictly up its parent bells to the crown in log(n) hops.',
    triggerQuestion: 'Why does updating one leaf only ring one bell per floor of the canopy?',
    codeSkeleton: `def update(node, l, r, idx, val):
    if l == r: tree[node] = val; return
    mid = (l + r) // 2
    if idx <= mid: update(2 * node, l, mid, idx, val)
    else: update(2 * node + 1, mid + 1, r, idx, val)
    tree[node] = tree[2 * node] + tree[2 * node + 1]`,
  },
];

export const CHAPTER_HERO_IMAGES: Readonly<Record<string, string>> = {
  'keepers-and-first-signs': '/assets/memory-diorama/chapters/keepers-and-first-signs.webp',
  'search-and-order': '/assets/memory-diorama/chapters/search-and-order.webp',
  'motion-and-state': '/assets/memory-diorama/chapters/motion-and-state.webp',
  'strategy-shapes': '/assets/memory-diorama/chapters/strategy-shapes.webp',
  'structure-rooms': '/assets/memory-diorama/chapters/structure-rooms.webp',
  'paradigm-signs': '/assets/memory-diorama/chapters/paradigm-signs.webp',
  'field-signs': '/assets/memory-diorama/chapters/field-signs.webp',
  'helper-steps-and-rooms': '/assets/memory-diorama/chapters/helper-steps-and-rooms.webp',
  'rooms-of-record': '/assets/memory-diorama/chapters/rooms-of-record.webp',
  'props-of-the-run': '/assets/memory-diorama/chapters/props-of-the-run.webp',
  'props-of-cabinets-and-chains':
    '/assets/memory-diorama/chapters/props-of-cabinets-and-chains.webp',
  'props-of-boards-and-floors': '/assets/memory-diorama/chapters/props-of-boards-and-floors.webp',
  'props-of-shelves-and-machines':
    '/assets/memory-diorama/chapters/props-of-shelves-and-machines.webp',
  'read-between-the-clues': '/assets/memory-diorama/chapters/read-between-the-clues.webp',
  'separate-the-signals': '/assets/memory-diorama/chapters/separate-the-signals.webp',
};

export const DATA_STRUCTURE_HUB_IMAGES: Readonly<Record<string, string>> = {
  'memory-hub-strings': '/assets/memory-diorama/hubs/ds-strings.webp',
  'memory-hub-hash-maps': '/assets/memory-diorama/hubs/ds-hash-maps.webp',
  'memory-hub-linked-lists': '/assets/memory-diorama/hubs/ds-linked-lists.webp',
  'memory-hub-stacks-queues': '/assets/memory-diorama/hubs/ds-stacks-queues.webp',
  'memory-hub-trees': '/assets/memory-diorama/hubs/ds-trees.webp',
  'memory-hub-tries': '/assets/memory-diorama/hubs/ds-tries.webp',
  'memory-hub-heaps': '/assets/memory-diorama/hubs/ds-heaps.webp',
  'memory-hub-matrices': '/assets/memory-diorama/hubs/ds-matrices.webp',
  'memory-hub-graphs': '/assets/memory-diorama/hubs/ds-graphs.webp',
  'memory-hub-databases': '/assets/memory-diorama/hubs/ds-databases.webp',
};

export const MIND_MAP_DIORAMA_IMAGES: Readonly<Record<string, string>> = {
  arrays: '/assets/memory-diorama/wings/arrays-two-pointers.webp',
  strings: '/assets/memory-diorama/hubs/ds-strings.webp',
  'hash-maps': '/assets/memory-diorama/hubs/ds-hash-maps.webp',
  'linked-lists': '/assets/memory-diorama/hubs/ds-linked-lists.webp',
  'stacks-queues': '/assets/memory-diorama/hubs/ds-stacks-queues.webp',
  trees: '/assets/memory-diorama/hubs/ds-trees.webp',
  tries: '/assets/memory-diorama/hubs/ds-tries.webp',
  heaps: '/assets/memory-diorama/hubs/ds-heaps.webp',
  matrices: '/assets/memory-diorama/hubs/ds-matrices.webp',
  database: '/assets/memory-diorama/hubs/ds-databases.webp',
  backtracking: '/assets/memory-diorama/wings/backtracking-recursion.webp',
  graphs: '/assets/memory-diorama/hubs/ds-graphs.webp',
  'binary-search': '/assets/memory-diorama/appliances/binary-search.webp',
  'dynamic-programming': '/assets/memory-diorama/wings/dynamic-programming.webp',
  greedy: '/assets/memory-diorama/wings/greedy-algorithms.webp',
  'sliding-window': '/assets/memory-diorama/appliances/sliding-window.webp',
  sorting: '/assets/memory-diorama/wings/arrays-two-pointers.webp',
  intervals: '/assets/memory-diorama/appliances/sweep-line.webp',
  'prefix-sum': '/assets/memory-diorama/chapters/props-of-the-run.webp',
  math: '/assets/memory-diorama/wings/bit-manipulation.webp',
  'streams-io': '/assets/memory-diorama/wings/distributed-systems.webp',
  design: '/assets/memory-diorama/hubs/dashboard-palace-foyer.webp',
};

export function wingById(id: string): PalaceWingSpec | undefined {
  return PALACE_WINGS.find((w) => w.id === id);
}

export function wingsForChapter(chapterId: string): readonly PalaceWingSpec[] {
  return PALACE_WINGS.filter((w) => w.chapterIds.includes(chapterId));
}

export function appliancesForWing(wingId: string): readonly ApplianceSpec[] {
  return APPLIANCES.filter((a) => a.wingId === wingId);
}

export function chapterHeroImage(chapterId: string): string | undefined {
  return CHAPTER_HERO_IMAGES[chapterId];
}

export function dsHubImage(hubId: string): string | undefined {
  return DATA_STRUCTURE_HUB_IMAGES[hubId];
}

export interface CraftedRoomPlateSpec {
  readonly id: string;
  readonly title: string;
  readonly group: 'SQL & Relational' | 'Core Missing & Fixed';
  readonly pattern: string;
  readonly image: string;
  readonly paradox: string;
  readonly invariantRule: string;
  readonly codeSnippet: string;
}

export const CRAFTED_DIORAMA_ROOMS: readonly CraftedRoomPlateSpec[] = [
  {
    id: 'prep-database-customer-order-counts',
    title: 'Customer Order Counts',
    group: 'SQL & Relational',
    pattern: 'LEFT JOIN + COUNT(col)',
    image: '/assets/memory-diorama/rooms/prep-database-customer-order-counts.webp',
    paradox: 'Why does the fourth patron keep an empty velvet tray slot instead of vanishing?',
    invariantRule:
      'LEFT JOIN preserves unmatched customers; COUNT(o.id) counts zero for NULL right rows.',
    codeSnippet: `SELECT c.name, COUNT(o.id) AS order_count
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name;`,
  },
  {
    id: 'prep-database-customers-above-average-spend',
    title: 'Customers Above Average Spend',
    group: 'SQL & Relational',
    pattern: 'Subquery Threshold',
    image: '/assets/memory-diorama/rooms/prep-database-customers-above-average-spend.webp',
    paradox:
      'Only the two brass coin stacks taller than the horizontal copper wire catch the spotlight.',
    invariantRule:
      'Compute the aggregate average once, then filter groups or rows strictly above it.',
    codeSnippet: `SELECT customer_id, SUM(amount) AS total
FROM orders
GROUP BY customer_id
HAVING SUM(amount) > (SELECT AVG(total) FROM customer_totals);`,
  },
  {
    id: 'prep-database-customers-without-orders',
    title: 'Customers Without Orders',
    group: 'SQL & Relational',
    pattern: 'NOT EXISTS Anti-Join',
    image: '/assets/memory-diorama/rooms/prep-database-customers-without-orders.webp',
    paradox:
      'A brass sighting rod reaches straight across the aisle into an empty green-velvet cubby.',
    invariantRule:
      'Anti-join keeps left rows that have zero matching right rows (NULL-safe with NOT EXISTS).',
    codeSnippet: `SELECT c.name
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM orders o WHERE o.customer_id = c.id
);`,
  },
  {
    id: 'prep-database-department-top-three-salaries',
    title: 'Department Top Three Salaries',
    group: 'SQL & Relational',
    pattern: 'DENSE_RANK() OVER',
    image: '/assets/memory-diorama/rooms/prep-database-department-top-three-salaries.webp',
    paradox: 'Two equal brass ingots share step 2 without pushing step 3 off the mahogany podium.',
    invariantRule:
      'Partition by department and use DENSE_RANK so ties share a tier without skipping rank 3.',
    codeSnippet: `SELECT dept, emp, salary
FROM (
  SELECT *, DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS rk
  FROM employees
) t WHERE rk <= 3;`,
  },
  {
    id: 'prep-database-duplicate-active-emails',
    title: 'Duplicate Active Emails',
    group: 'SQL & Relational',
    pattern: 'WHERE -> GROUP BY -> HAVING',
    image: '/assets/memory-diorama/rooms/prep-database-duplicate-active-emails.webp',
    paradox:
      'Muted grey envelopes stay caught on the brass sieve while one cubby overflows with two cream twins.',
    invariantRule:
      'Filter inactive rows in WHERE before grouping, then keep duplicate buckets with HAVING COUNT(*) > 1.',
    codeSnippet: `SELECT email
FROM users
WHERE active = TRUE
GROUP BY email
HAVING COUNT(*) > 1;`,
  },
  {
    id: 'prep-database-employee-department-roster',
    title: 'Employee Department Roster',
    group: 'SQL & Relational',
    pattern: 'Relational INNER/LEFT JOIN',
    image: '/assets/memory-diorama/rooms/prep-database-employee-department-roster.webp',
    paradox:
      'Slender brass rods link worker pegs directly to colored department arches into one foreground strip.',
    invariantRule:
      'Join on the foreign key so every employee row carries its resolved department attributes.',
    codeSnippet: `SELECT e.name, d.name AS department
FROM employees e
LEFT JOIN departments d ON d.id = e.department_id;`,
  },
  {
    id: 'prep-database-latest-order-per-customer',
    title: 'Latest Order Per Customer',
    group: 'SQL & Relational',
    pattern: 'ROW_NUMBER() Per Partition',
    image: '/assets/memory-diorama/rooms/prep-database-latest-order-per-customer.webp',
    paradox:
      'On every customer rail track, older dusty parcels stay behind while one fresh amber parcel meets the stop.',
    invariantRule:
      'Partition by customer, order by timestamp descending (tie-broken by id), and keep rn = 1.',
    codeSnippet: `SELECT * FROM (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY customer_id ORDER BY created_at DESC, id DESC
  ) AS rn FROM orders
) t WHERE rn = 1;`,
  },
  {
    id: 'prep-database-managers-with-two-reports',
    title: 'Managers With Two Reports',
    group: 'SQL & Relational',
    pattern: 'Self-Join + HAVING COUNT',
    image: '/assets/memory-diorama/rooms/prep-database-managers-with-two-reports.webp',
    paradox: 'Only pedestals wired to two or more smaller clay figurines below stand illuminated.',
    invariantRule:
      'Join employees to their manager row (or group by manager_id) and require COUNT(*) >= 2.',
    codeSnippet: `SELECT m.id, m.name
FROM employees e
JOIN employees m ON m.id = e.manager_id
GROUP BY m.id, m.name
HAVING COUNT(*) >= 2;`,
  },
  {
    id: 'prep-database-monthly-payment-totals',
    title: 'Monthly Payment Totals',
    group: 'SQL & Relational',
    pattern: 'Conditional CASE Aggregation',
    image: '/assets/memory-diorama/rooms/prep-database-monthly-payment-totals.webp',
    paradox:
      'Each monthly oak tray splits incoming coins into gold left and muted copper right velvet bins.',
    invariantRule:
      'Group by month once and use SUM(CASE WHEN ...) to tally distinct states in a single scan.',
    codeSnippet: `SELECT month,
  SUM(CASE WHEN status = 'approved' THEN amount ELSE 0 END) AS approved,
  SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS refunded
FROM payments GROUP BY month;`,
  },
  {
    id: 'prep-database-reporting-hierarchy-depth',
    title: 'Reporting Hierarchy Depth',
    group: 'SQL & Relational',
    pattern: 'Recursive CTE',
    image: '/assets/memory-diorama/rooms/prep-database-reporting-hierarchy-depth.webp',
    paradox:
      'Plumblines step downward from the sunlit founder landing through glowing lanterns tier by tier.',
    invariantRule:
      'Seed the recursive CTE at manager_id IS NULL (depth 0), then join reports with depth + 1.',
    codeSnippet: `WITH RECURSIVE org AS (
  SELECT id, 0 AS depth FROM employees WHERE manager_id IS NULL
  UNION ALL
  SELECT e.id, o.depth + 1 FROM employees e JOIN org o ON e.manager_id = o.id
) SELECT * FROM org;`,
  },
  {
    id: 'prep-database-second-highest-distinct-salary',
    title: 'Second Highest Distinct Salary',
    group: 'SQL & Relational',
    pattern: 'Scalar Subquery < MAX',
    image: '/assets/memory-diorama/rooms/prep-database-second-highest-distinct-salary.webp',
    paradox:
      'Two tied tallest gold ingots stay shaded on top while one distinct shorter ingot gleams below.',
    invariantRule:
      'Filter strictly below MAX(salary) so duplicate top salaries never disguise the runner-up.',
    codeSnippet: `SELECT MAX(salary) AS second_highest
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);`,
  },
  {
    id: 'imp-60-coin-change-ii',
    title: 'Coin Change II',
    group: 'Core Missing & Fixed',
    pattern: 'Unbounded Knapsack (Combinations)',
    image: '/assets/memory-diorama/rooms/imp-60-coin-change-ii.webp',
    paradox:
      'The bronze hopper sweeps strictly left to right per coin so permutations are never double-counted.',
    invariantRule:
      'Put the coin loop outside and amount loop inside ascending: dp[a] += dp[a - coin].',
    codeSnippet: `dp = [1] + [0] * amount
for coin in coins:
    for a in range(coin, amount + 1):
        dp[a] += dp[a - coin]`,
  },
  {
    id: 'is-bipartite',
    title: 'Is Graph Bipartite',
    group: 'Core Missing & Fixed',
    pattern: 'BFS 2-Coloring',
    image: '/assets/memory-diorama/rooms/is-bipartite.webp',
    paradox:
      'Every canal bridge pairs an amber lantern with a verdigris lantern—except the gated clash bridge.',
    invariantRule:
      'Assign alternating colors across every edge; returning false if an edge joins matching colors.',
    codeSnippet: `color[nxt] = -color[node]  # unvisited
if color[nxt] == color[node]:
    return False  # odd cycle clash`,
  },
  {
    id: 'prep-stacks-queues-implement-stack-with-min',
    title: 'Implement Stack With Min (Linked Fix)',
    group: 'Core Missing & Fixed',
    pattern: 'Single-Chain Augmented Nodes',
    image: '/assets/memory-diorama/rooms/prep-stacks-queues-implement-stack-with-min.webp',
    paradox:
      'No second stack hangs beside the bench: every linked capsule carries its own golden running-min bead.',
    invariantRule:
      'Store (value, min(value, prev.min)) inside each pushed node for O(1) push, pop, and getMin.',
    codeSnippet: `def push(self, x):
    best = x if not self.head else min(x, self.head.min_val)
    self.head = Node(x, best, self.head)`,
  },
  {
    id: 'two-sum-v2',
    title: 'Two Sum (v2 Diorama)',
    group: 'Core Missing & Fixed',
    pattern: 'One-Pass Hash Complement',
    image: '/assets/memory-diorama/rooms/two-sum-v2.webp',
    paradox:
      'The brass magnifier locks onto the hanging partner token before the incoming token takes a hook.',
    invariantRule: 'Look up target - num in the cabinet first; insert num only after missing.',
    codeSnippet: `for i, v in enumerate(nums):
    if target - v in seen: return [seen[target - v], i]
    seen[v] = i`,
  },
  {
    id: 'two-sum-sorted-v2',
    title: 'Two Sum II — Sorted (v2 Diorama)',
    group: 'Core Missing & Fixed',
    pattern: 'Opposing Two Pointers',
    image: '/assets/memory-diorama/rooms/two-sum-sorted-v2.webp',
    paradox:
      'The left caliper holds tight while only the right caliper slides inward along the greased brass rail.',
    invariantRule:
      'Sorted order lets sum > target safely decrement right, and sum < target increment left.',
    codeSnippet: `while l < r:
    s = nums[l] + nums[r]
    if s == target: return [l + 1, r + 1]
    l, r = (l + 1, r) if s < target else (l, r - 1)`,
  },
  {
    id: 'three-sum-v2',
    title: 'Three Sum (v2 Diorama)',
    group: 'Core Missing & Fixed',
    pattern: 'Fixed Anchor + Two Pointers',
    image: '/assets/memory-diorama/rooms/three-sum-v2.webp',
    paradox:
      'A cast-iron clamp pins the leftmost rod while twin brass calipers squeeze the suffix level.',
    invariantRule:
      'Sort, fix each unique anchor i, then converge l/r on the suffix while skipping duplicates.',
    codeSnippet: `for i in range(len(nums) - 2):
    if i > 0 and nums[i] == nums[i - 1]: continue
    l, r = i + 1, len(nums) - 1  # converge to -nums[i]`,
  },
];

export function mindMapDioramaImage(tabId: string): string | undefined {
  return MIND_MAP_DIORAMA_IMAGES[tabId];
}
