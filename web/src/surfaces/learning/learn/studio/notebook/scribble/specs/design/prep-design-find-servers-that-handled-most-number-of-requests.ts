import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../spec/scribbleSpec';

/*
 * Example: k = 3, arrival [1, 2, 3, 4, 5, 6], load [4, 5, 1, 4, 3, 1] → [0, 2].
 * From the catalog solution, one line per request:
 *   #0 t1 knock 0 → server 0 till 5      #1 t2 knock 1 → server 1 till 7
 *   #2 t3 knock 2 → server 2 till 4      #3 t4 server 2 wakes; knock 0, before 0 → 1st free = 2, till 8
 *   #4 t5 server 0 wakes; knock 1, before 1 = total → wrap, 1st free = 0, till 8
 *   #5 t6 nobody wakes (top is 1 at 7); all busy → dropped.   Handled [2, 1, 2].
 * The two scoreboard (Fenwick) steps borrow a separate ring of 8, free = [1 0 1 0 0 1 1 0].
 * "Box s" is the box under server s = Go tree[s+1]; stretch lengths 1 2 1 4 1 2 1 8:
 *   free counts [1 1 1 2 0 1 1 4]; knock 3: prefix(3) = box 2 + box 1 = 2 → 3rd free → server 5
 *   (kth(3): box 7 = 4 stay, box 3 = 2 skip, box 5 = 1 stay, box 4 = 0 skip); knock 7: before 4 = total → server 0.
 */

type Tag = Record<string, string>;

const ring: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 10 },
    { id: '1', x: 84, y: 86 },
    { id: '2', x: 16, y: 86 },
    { id: 'p', x: 50, y: 56 },
  ],
  edges: [
    { from: '0', to: '1', directed: true },
    { from: '1', to: '2', directed: true },
    { from: '2', to: '0', directed: true },
    { from: 'p', to: '0', hidden: true, directed: true },
    { from: 'p', to: '1', hidden: true, directed: true },
    { from: 'p', to: '2', hidden: true, directed: true },
  ],
};

/** Busy servers (with the time they free up) are red; free ones green. */
function servers(
  busyTill: (number | null)[],
  player?: number,
): Pick<GraphFrame, 'tones' | 'tags' | 'labels' | 'hide'> {
  const tones: Record<string, SpecTone> = {};
  const tags: Tag = {};
  busyTill.forEach((till, id) => {
    tones[String(id)] = till === null ? 'green' : 'red';
    if (till !== null) tags[String(id)] = `til ${till}`;
  });
  if (player === undefined) return { tones, tags, hide: ['p'] };
  tones.p = 'purple';
  return { tones, tags, labels: { p: `#${player}` } };
}

const handled = (counts: number[]) => ({ label: 'handled', items: counts.map(String) });

const request = (player: number, time: number) => ({
  label: 'request',
  value: `#${player} at time ${time}`,
  tone: 'purple' as const,
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-find-servers-that-handled-most-number-of-requests',
  title: 'How Find the Busiest Servers works',
  kicker: 'Three game servers in a ring, players who knock, a wake-up pile, a scoreboard',
  steps: [
    {
      id: 'story',
      label: 'Game night',
      title: 'Three game servers in a ring',
      tone: 'teal',
      body: [
        'Three game servers, 0, 1 and 2, stand in a [[teal|ring]]. Players arrive one at a time, and each wants to play on a server for a few minutes.',
        'Player #0 arrives at time 1 and plays 4 minutes, so that server is busy till 1 + 4 = 5. At the end of the night: which servers handled the **most** players?',
      ],
      note: 'In the code a player is a “request”, arrival[i] is when #i comes, and load[i] is how long #i plays.',
      scene: {
        kind: 'story',
        headline: 'Who served the most players?',
        props: [
          {
            icon: 'person',
            label: 'Players',
            sub: 'arrive one by one',
            tone: 'purple',
            badge: '6',
          },
          {
            icon: 'server',
            label: 'Three servers',
            sub: 'in a ring: 0 1 2',
            tone: 'teal',
            badge: '3',
          },
          { icon: 'trophy', label: 'Busiest', sub: 'most players', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'knock', tone: 'faint' },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'Arrive at 1 2 3 4 5 6, play for 4 5 1 4 3 1 minutes.',
      },
    },
    {
      id: 'rules',
      label: 'The ring’s rules',
      title: 'Knock, walk clockwise, or go home',
      tone: 'blue',
      body: [
        'Player #i first knocks on server [[blue|i mod 3]]: the remainder when you divide i by 3. So #4 knocks on server 1.',
        'If that server is busy, the player walks [[orange|clockwise]] to the next free one, wrapping from 2 back to 0. If all three are busy, the player is [[red|turned away]].',
      ],
      note: 'A server whose time is up at the exact moment a player arrives counts as free.',
      scene: {
        kind: 'cards',
        headline: 'Three rules of the ring',
        cards: [
          {
            title: 'Knock first',
            lines: ['player #i knocks', 'on server i mod 3', '(the remainder)'],
            tone: 'blue',
            icon: 'door',
          },
          {
            title: 'Busy?',
            lines: ['walk clockwise to', 'the next free one', 'wrap past the end'],
            tone: 'orange',
            icon: 'server',
          },
          {
            title: 'All busy?',
            lines: ['the player is', 'turned away', '(dropped)'],
            tone: 'red',
            icon: 'lock',
          },
        ],
        footer: 'The answer lists every server tied for the most players.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Walk the ring knocking on doors?',
      tone: 'red',
      body: [
        'The tempting way: for each player, knock on door after door around the ring until one is free.',
        'With 3 servers that is quick. With 100,000 servers that are mostly busy, one player may knock 100,000 times — and there can be 100,000 players.',
      ],
      note: 'We need two things fast: “who is free again?” and “which free server comes first from here?”',
      scene: {
        kind: 'growth',
        headline: 'Knocks for one player, walking the ring',
        rows: [
          { left: '3 servers', right: 'up to 3 knocks' },
          { left: '1,000 servers', right: 'up to 1,000 knocks' },
          { left: '100,000', right: '100,000 knocks each' },
        ],
        mood: 'dizzy',
        footer: 'Times 100,000 players: 10 billion knocks.',
      },
    },
    {
      id: 'helpers',
      label: 'Two helpers',
      title: 'A wake-up pile and a scoreboard',
      tone: 'green',
      body: [
        'A **heap** is a pile where the smallest one is always on top. Our [[orange|wake-up pile]] holds the busy servers, with the one that frees up earliest on top. Before each player, lift off every server whose time is up.',
        'The [[purple|scoreboard]] keeps count of the free servers, so it can point to the first free one from any server without knocking on doors.',
      ],
      note: 'The pile answers “who is free again?”. The scoreboard answers “which free server is next from here?”.',
      scene: {
        kind: 'cards',
        headline: 'Two helpers replace the knocking',
        cards: [
          {
            title: 'Wake-up pile',
            lines: ['busy servers', 'earliest free time on top', 'time up? lift it off'],
            tone: 'orange',
            icon: 'plates',
          },
          {
            title: 'Scoreboard',
            lines: [
              'counts the free servers',
              'points to the next free one',
              'a few looks, no knocks',
            ],
            tone: 'purple',
            icon: 'chart',
          },
        ],
        footer: 'A server lifted off the pile is counted as free again.',
      },
    },
    {
      id: 'count-trick',
      label: 'The counting trick',
      title: 'Count the free ones before you',
      tone: 'orange',
      body: [
        'To see the trick, we borrow a **bigger ring of 8 servers**, laid out in a row, for this step and the next. 1 means free, 0 means busy. After that, back to our ring of 3.',
        'A player knocks on server 3. Count the free ones **before** it: two. So the first free one from server 3 on is the [[green|3rd free one]] overall. If every free one is before the knock, wrap around: take the [[green|1st]].',
      ],
      note: 'No walking at all. Two questions do it: “how many are free before me?” and “where is the m-th free one?”',
      scene: {
        kind: 'array',
        headline: 'A bigger ring of 8, only for this trick',
        rows: [{ label: 'free?', values: [1, 0, 1, 0, 0, 1, 1, 0] }],
        frames: [
          {
            hint: 'A player knocks on server 3. Free ones before it: servers 0 and 2. That makes two.',
            pointers: [{ at: 3, label: 'knock', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'knock', value: 'server 3', tone: 'blue' },
              { label: 'free before', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'So we want the 3rd free one: server 0, server 2, then server 5. Server 5 it is!',
            pointers: [
              { at: 3, label: 'knock', tone: 'blue' },
              { at: 5, label: 'gets', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'knock', value: 'server 3', tone: 'blue' },
              { label: 'want', value: '3rd free', tone: 'green' },
              { label: 'gets', value: 'server 5', tone: 'green' },
            ],
          },
          {
            hint: 'Knock on server 7 instead: all 4 free ones are before it. Wrap: take the 1st, server 0.',
            pointers: [
              { at: 7, label: 'knock', tone: 'blue' },
              { at: 0, label: 'gets', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'free before', value: '4 of 4', tone: 'orange' },
              { label: 'want', value: '1st free', tone: 'green' },
              { label: 'gets', value: 'server 0', tone: 'green' },
            ],
            say: { text: 'nobody free after you → wrap to the start', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'scoreboard',
      label: 'The scoreboard',
      title: 'A scoreboard that counts stretches',
      tone: 'purple',
      body: [
        'Counting “free before server 3” one server at a time is still slow. So the [[purple|scoreboard]] has a box under each server, and each box counts the free servers in a **stretch** that ends at it.',
        'The stretches are 1, 2, 1, 4, 1, 2, 1, 8 servers long, like the marks on a ruler. To count, add up a few boxes. To find the m-th free one, skip whole stretches.',
      ],
      note: 'This scoreboard is called a **Fenwick tree**. With a million servers, a count reads about 20 boxes instead of a million.',
      scene: {
        kind: 'array',
        headline: 'Still the ring of 8: one box per server',
        rows: [
          { label: 'free?', values: [1, 0, 1, 0, 0, 1, 1, 0] },
          { label: 'stretch', values: [1, 2, 1, 4, 1, 2, 1, 8], showIndex: false },
          { label: 'free count', values: [1, 1, 1, 2, 0, 1, 1, 4], showIndex: false },
        ],
        frames: [
          {
            hint: 'Box 3’s stretch is 4 long: servers 0 to 3. Two of them are free, so box 3 holds 2.',
            marks: [
              { from: 0, to: 3, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'box 3', value: 'servers 0–3', tone: 'purple' },
              { label: 'free count', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'Box 7’s stretch is 8 long: the whole ring. 4 servers are free, so box 7 holds 4.',
            marks: [
              { from: 0, to: 7, tone: 'purple', style: 'bracket' },
              { row: 1, from: 7, tone: 'purple', style: 'ring' },
              { row: 2, from: 7, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'box 7', value: 'servers 0–7', tone: 'purple' },
              { label: 'free count', value: '4', tone: 'purple' },
            ],
            say: { text: 'stretch lengths 1 2 1 4 1 2 1 8, like ruler marks', tone: 'purple' },
          },
          {
            hint: 'Free before server 3? Box 2 (server 2: 1 free) + box 1 (servers 0–1: 1 free) = 2.',
            marks: [
              { from: 2, tone: 'orange', style: 'bracket' },
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 2, from: 1, to: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'free before', value: '1 + 1 = 2', tone: 'orange' },
              { label: 'boxes read', value: '2' },
            ],
          },
          {
            hint: 'Where is the 3rd free one? Box 3 says servers 0–3 hold only 2. Too few: skip all four.',
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'bracket' },
              { row: 2, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'want', value: '3rd free', tone: 'green' },
              { label: 'skipped', value: '2 free in 0–3', tone: 'red' },
              { label: 'still want', value: '1 more', tone: 'green' },
            ],
          },
          {
            hint: 'Box 5 says servers 4–5 hold 1: enough. Box 4 holds 0: skip it. So it is server 5!',
            marks: [
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
              { row: 2, from: 5, tone: 'green', style: 'ring' },
              { row: 2, from: 4, tone: 'red', style: 'cross' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'want', value: '1 more', tone: 'green' },
              { label: 'gets', value: 'server 5', tone: 'green' },
            ],
            say: { text: 'skip stretches with too few, then look inside', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Players #0 to #2',
      title: 'The first three players',
      tone: 'green',
      body: [
        '**Back to our ring of 3 servers** and six players. Each frame is one player. [[green|Green]] servers are free; [[red|red]] ones are busy, and their tag says when they free up.',
        'The handled row counts the players served by servers 0, 1 and 2.',
      ],
      note: 'The first three players each find their own server free. Easy start.',
      scene: {
        ...ring,
        headline: 'Back to 3 servers: arrive 1 2 3, play 4 5 1',
        frames: [
          {
            hint: '#0 arrives at time 1 and knocks on server 0. Free! Busy till 1 + 4 = 5.',
            ...servers([5, null, null], 0),
            edges: [{ from: 'p', to: '0', tone: 'green' }],
            strip: handled([1, 0, 0]),
            board: [
              request(0, 1),
              { label: 'knock', value: 'server 0', tone: 'blue' },
              { label: 'gets', value: 'server 0', tone: 'green' },
            ],
          },
          {
            hint: '#1 arrives at time 2 and knocks on server 1 (1 mod 3 = 1). Free! Busy till 7.',
            ...servers([5, 7, null], 1),
            edges: [{ from: 'p', to: '1', tone: 'green' }],
            strip: handled([1, 1, 0]),
            board: [
              request(1, 2),
              { label: 'knock', value: 'server 1', tone: 'blue' },
              { label: 'gets', value: 'server 1', tone: 'green' },
            ],
          },
          {
            hint: '#2 arrives at time 3 and knocks on server 2. Free! Busy till 3 + 1 = 4.',
            ...servers([5, 7, 4], 2),
            edges: [{ from: 'p', to: '2', tone: 'green' }],
            strip: handled([1, 1, 1]),
            board: [
              request(2, 3),
              { label: 'knock', value: 'server 2', tone: 'blue' },
              { label: 'gets', value: 'server 2', tone: 'green' },
            ],
            say: { text: 'all three busy — wake-up pile top: server 2 at 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Players #3 to #5',
      title: 'Walk on, wrap around, turned away',
      tone: 'purple',
      body: [
        'Now the ring is busy. Before each player, the [[orange|wake-up pile]] lifts off servers whose time is up. Then the scoreboard’s counting trick picks the server.',
        '#3 walks on past a busy server, #4 wraps from 2 back to 0, and #5 finds every server busy.',
      ],
      note: 'Server 1 took one long game and missed every later player.',
      scene: {
        ...ring,
        headline: 'Arrive 4 5 6, play 4 3 1 minutes',
        frames: [
          {
            hint: 'Time 4: the wake-up pile’s top is server 2, busy till 4. Time’s up — it’s free again.',
            ...servers([5, 7, null], 3),
            nodes: { '2': 'current' },
            strip: handled([1, 1, 1]),
            board: [request(3, 4), { label: 'wakes up', value: 'server 2', tone: 'green' }],
          },
          {
            hint: '#3 knocks on 0: busy. No free one before server 0, so take the 1st free one: server 2.',
            ...servers([5, 7, 8], 3),
            edges: [
              { from: 'p', to: '0', tone: 'red', style: 'dashed' },
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '2', tone: 'orange' },
              { from: 'p', to: '2', tone: 'green' },
            ],
            strip: handled([1, 1, 2]),
            board: [
              request(3, 4),
              { label: 'knock', value: 'server 0', tone: 'blue' },
              { label: 'gets', value: 'server 2', tone: 'green' },
            ],
          },
          {
            hint: 'Time 5: the top is now server 0, busy till 5. Time’s up — lift it off.',
            ...servers([null, 7, 8], 4),
            nodes: { '0': 'current' },
            strip: handled([1, 1, 2]),
            board: [request(4, 5), { label: 'wakes up', value: 'server 0', tone: 'green' }],
          },
          {
            hint: '#4 knocks on 1: busy, and 2 is busy. The only free one is before server 1 → wrap to 0.',
            ...servers([8, 7, 8], 4),
            edges: [
              { from: 'p', to: '1', tone: 'red', style: 'dashed' },
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '0', tone: 'orange' },
              { from: 'p', to: '0', tone: 'green' },
            ],
            strip: handled([2, 1, 2]),
            board: [
              request(4, 5),
              { label: 'knock', value: 'server 1', tone: 'blue' },
              { label: 'gets', value: 'server 0', tone: 'green' },
            ],
          },
          {
            hint: 'Time 6: the top is server 1, busy till 7 — nobody wakes. All busy: #5 goes home.',
            ...servers([8, 7, 8], 5),
            edges: [{ from: 'p', to: '2', tone: 'red', style: 'cross' }],
            strip: handled([2, 1, 2]),
            board: [
              request(5, 6),
              { label: 'knock', value: 'server 2', tone: 'blue' },
              { label: 'gets', value: 'dropped', tone: 'red' },
            ],
            say: { text: 'handled: server 0 → 2, server 1 → 1, server 2 → 2', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The busiest',
      title: 'Who handled the most?',
      tone: 'pink',
      body: [
        'Servers 0 and 2 each handled [[pink|2 players]]; server 1 handled 1. The most is 2, and two servers share it.',
        'So the answer is **[0, 2]** — every server tied for the most, in any order.',
      ],
      note: 'Answer: [0, 2]. Player #5 was turned away and counts for nobody.',
      scene: {
        kind: 'array',
        headline: 'Players handled by each server',
        showIndex: false,
        rows: [
          { label: 'server', values: [0, 1, 2] },
          { label: 'handled', values: [2, 1, 2] },
        ],
        frames: [
          {
            hint: 'The most is 2. Servers 0 and 2 both reach it.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'most', value: '2', tone: 'pink' },
              { label: 'answer', value: '[0, 2]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'busy is the wake-up pile and available is the scoreboard. Its add, prefix and kth are “join or leave”, “how many before me?” and “where is the m-th free one?”. Here k is the number of servers and n the number of players.',
      ],
      note: 'kth starts with the longest stretch and halves the jump each time, skipping stretches that hold too few.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype srvItem struct{ freeTime, id int }\ntype srvHeap []srvItem\n\nfunc (h srvHeap) Len() int            { return len(h) }\nfunc (h srvHeap) Less(i, j int) bool  { return h[i].freeTime < h[j].freeTime }\nfunc (h srvHeap) Swap(i, j int)       { h[i], h[j] = h[j], h[i] }\nfunc (h *srvHeap) Push(x interface{}) { *h = append(*h, x.(srvItem)) }\nfunc (h *srvHeap) Pop() interface{}   { old := *h; x := old[len(old)-1]; *h = old[:len(old)-1]; return x }\n\ntype srvFenwick struct{ tree []int }\n\nfunc newSrvFenwick(n int) *srvFenwick {\n\ttree := make([]int, n+1)\n\tfor i := 1; i <= n; i++ {\n\t\ttree[i] = i & -i\n\t}\n\treturn &srvFenwick{tree: tree}\n}\n\nfunc (f *srvFenwick) add(index, delta int) {\n\tfor i := index + 1; i < len(f.tree); i += i & -i {\n\t\tf.tree[i] += delta\n\t}\n}\n\nfunc (f *srvFenwick) prefix(end int) int {\n\ttotal := 0\n\tfor end > 0 {\n\t\ttotal += f.tree[end]\n\t\tend -= end & -end\n\t}\n\treturn total\n}\n\nfunc (f *srvFenwick) kth(order int) int {\n\tindex, step := 0, 1\n\tfor step<<1 < len(f.tree) {\n\t\tstep <<= 1\n\t}\n\tfor ; step > 0; step >>= 1 {\n\t\tnext := index + step\n\t\tif next < len(f.tree) && f.tree[next] < order {\n\t\t\tindex = next\n\t\t\torder -= f.tree[next]\n\t\t}\n\t}\n\treturn index\n}\n\nfunc busiestServers(k int, arrival []int, load []int) []int {\n\tif k <= 0 {\n\t\treturn []int{}\n\t}\n\tbusy := &srvHeap{}\n\tavailable := newSrvFenwick(k)\n\thandled := make([]int, k)\n\tfor i, arr := range arrival {\n\t\tfor busy.Len() > 0 && (*busy)[0].freeTime <= arr {\n\t\t\tserver := heap.Pop(busy).(srvItem)\n\t\t\tavailable.add(server.id, 1)\n\t\t}\n\t\ttotal := available.prefix(k)\n\t\tif total == 0 {\n\t\t\tcontinue\n\t\t}\n\t\tbeforeTarget := available.prefix(i % k)\n\t\torder := beforeTarget + 1\n\t\tif beforeTarget == total {\n\t\t\torder = 1\n\t\t}\n\t\tserver := available.kth(order)\n\t\tavailable.add(server, -1)\n\t\thandled[server]++\n\t\theap.Push(busy, srvItem{arr + load[i], server})\n\t}\n\tbest := 0\n\tfor _, count := range handled {\n\t\tif count > best {\n\t\t\tbest = count\n\t\t}\n\t}\n\tvar result []int\n\tfor server, count := range handled {\n\t\tif count == best {\n\t\t\tresult = append(result, server)\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type srvItem struct',
            note: 'a busy server and when it frees up',
            tone: 'orange',
            role: 'setup',
            why: 'The wake-up pile needs both: the time to sort by and which server to free.',
          },
          {
            match: 'func (h srvHeap) Less',
            note: 'wake-up pile: earliest on top',
            tone: 'orange',
            role: 'compare',
            why: 'The server that frees first is always checked first, like server 2 at time 4.',
          },
          {
            match: 'type srvFenwick struct',
            note: 'the scoreboard of free servers',
            tone: 'purple',
            role: 'setup',
            why: 'Its boxes count free servers in stretches, so "how many free before me?" is quick.',
          },
          {
            match: 'tree := make([]int, n+1)',
            note: 'one box per server, from box 1',
            tone: 'purple',
            role: 'setup',
            why: 'The scoreboard math works from 1, so server s lives in tree[s+1].',
          },
          {
            match: 'for i := 1; i <= n; i++ {',
            note: 'fill every box',
            tone: 'purple',
            role: 'loop',
            why: 'At the start every server is free, so every box gets filled.',
          },
          {
            match: 'tree[i] = i & -i',
            note: 'all free: each box = its stretch length',
            tone: 'purple',
            role: 'store',
            why: 'i & -i is how many servers box i covers; when all are free, that is its count.',
          },
          {
            match: 'return &srvFenwick{tree: tree}',
            note: 'a full scoreboard: everyone free',
            tone: 'purple',
            role: 'result',
            why: 'Ready before the first player arrives.',
          },
          {
            match: 'func (f *srvFenwick) add',
            note: 'a server joins or leaves the free count',
            tone: 'purple',
            role: 'update',
            why: '+1 when a server wakes up, −1 when it takes a player.',
          },
          {
            match: 'for i := index + 1; i < len(f.tree); i += i & -i {',
            note: 'climb to every box that covers it',
            tone: 'purple',
            role: 'loop',
            why: 'Each server sits inside a few bigger stretches; all of them must change.',
          },
          {
            match: 'f.tree[i] += delta',
            note: 'change that box’s count',
            tone: 'purple',
            role: 'update',
            why: 'Keeps each box equal to the free servers in its stretch.',
          },
          {
            match: 'func (f *srvFenwick) prefix',
            note: 'free ones before a server, box by box',
            tone: 'orange',
            role: 'lookup',
            why: 'Adds a few boxes instead of knocking on every door.',
          },
          {
            match: 'total := 0',
            note: 'nothing counted yet',
            tone: 'orange',
            role: 'setup',
            why: 'Boxes are added up into this total.',
          },
          {
            match: 'for end > 0 {',
            note: 'until no stretch is left',
            tone: 'orange',
            role: 'loop',
            why: 'Free before server 3 needs only box 2 and box 1.',
          },
          {
            match: 'total += f.tree[end]',
            note: 'add this box’s free count',
            tone: 'orange',
            role: 'update',
            why: 'Box 2 adds 1 and box 1 adds 1, so 2 free before server 3.',
          },
          {
            match: 'end -= end & -end',
            note: 'jump past that stretch',
            tone: 'orange',
            role: 'move',
            why: 'Dropping the box’s stretch lands on the box for what is left.',
          },
          {
            match: 'return total',
            note: 'how many free before it',
            tone: 'orange',
            role: 'result',
            why: 'This count tells which free server, by order, we want.',
          },
          {
            match: 'func (f *srvFenwick) kth',
            note: 'find the m-th free server',
            tone: 'green',
            role: 'lookup',
            why: 'Walks down the scoreboard, skipping whole stretches that hold too few.',
          },
          {
            match: 'index, step := 0, 1',
            note: 'start before server 0',
            tone: 'green',
            role: 'setup',
            why: 'index is how far we have safely skipped; step is the stretch size to try.',
          },
          {
            match: 'for step<<1 < len(f.tree) {',
            note: 'find the biggest stretch size',
            tone: 'green',
            role: 'loop',
            why: 'Start with the biggest jump so the search takes only a few looks.',
          },
          {
            match: 'step <<= 1',
            note: 'double the step',
            tone: 'green',
            role: 'update',
            why: 'Grows 1, 2, 4… up to the biggest power that fits.',
          },
          {
            match: 'for ; step > 0; step >>= 1 {',
            note: 'try smaller and smaller stretches',
            tone: 'green',
            role: 'loop',
            why: 'Each halving zooms in. For the 3rd free one: box 7 has enough, box 3 is skipped, box 5 has enough, box 4 is skipped.',
          },
          {
            match: 'next := index + step',
            note: 'the box after this jump',
            tone: 'green',
            role: 'setup',
            why: 'This box counts the free servers in the stretch we might skip.',
          },
          {
            match: 'if next < len(f.tree) && f.tree[next] < order {',
            note: 'too few in this stretch? skip it',
            tone: 'green',
            role: 'compare',
            why: 'Box 3 holds only 2 when we want the 3rd, so the whole stretch is skipped.',
          },
          {
            match: 'index = next',
            note: 'jump over the stretch',
            tone: 'green',
            role: 'move',
            why: 'The m-th free server is further along.',
          },
          {
            match: 'order -= f.tree[next]',
            note: 'fewer left to find',
            tone: 'green',
            role: 'update',
            why: 'Skipped free servers count toward the m we want: 3rd becomes 1st.',
          },
          {
            match: 'return index',
            note: 'the server we landed on',
            tone: 'green',
            role: 'result',
            why: 'Box index+1 holds it, so index is the server number — server 5 in the drawing.',
          },
          {
            match: 'if k <= 0 {',
            note: 'no servers at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no ring, nobody can be served.',
          },
          {
            match: 'return []int{}',
            note: 'nobody to list',
            tone: 'red',
            role: 'result',
            why: 'An empty list is the only sensible answer.',
          },
          {
            match: 'busy := &srvHeap{}',
            note: 'the wake-up pile, empty',
            tone: 'orange',
            role: 'setup',
            why: 'Busy servers wait here until their free time comes.',
          },
          {
            match: 'available := newSrvFenwick(k)',
            note: 'the scoreboard: all 3 free',
            tone: 'purple',
            role: 'setup',
            why: 'Every server starts free.',
          },
          {
            match: 'handled := make([]int, k)',
            note: 'players handled, per server',
            tone: 'pink',
            role: 'setup',
            why: 'Counts end at [2, 1, 2] in our story.',
          },
          {
            match: 'for i, arr := range arrival {',
            note: 'players arrive in time order',
            tone: 'blue',
            role: 'loop',
            why: 'Arrivals are sorted, so waking servers as we go is always correct.',
          },
          {
            match: 'for busy.Len() > 0 && (*busy)[0].freeTime <= arr {',
            note: 'time up? lift it off the wake-up pile',
            tone: 'orange',
            role: 'loop',
            why: 'Server 2 is busy till 4, so player #3 at time 4 can use it.',
          },
          {
            match: 'server := heap.Pop(busy).(srvItem)',
            note: 'the server that just woke',
            tone: 'orange',
            role: 'pop',
            why: 'Earliest first, so we stop as soon as the top is still busy.',
          },
          {
            match: 'available.add(server.id, 1)',
            note: 'back on the scoreboard as free',
            tone: 'purple',
            role: 'update',
            why: 'Now the counts include it when the next player knocks.',
          },
          {
            match: 'total := available.prefix(k)',
            note: 'how many are free right now?',
            tone: 'purple',
            role: 'lookup',
            why: 'Counting before all k servers gives the total free.',
          },
          {
            match: 'if total == 0 {',
            note: 'all busy: the player goes home',
            tone: 'red',
            role: 'guard',
            why: 'Player #5 at time 6 finds all three busy, so it is dropped.',
          },
          {
            match: 'continue',
            note: 'skip to the next player',
            tone: 'red',
            role: 'move',
            why: 'A dropped player is not counted for anyone.',
          },
          {
            match: 'beforeTarget := available.prefix(i % k)',
            note: 'free ones before the knocked server',
            tone: 'orange',
            role: 'lookup',
            why: 'Player i knocks on server i mod k first.',
          },
          {
            match: 'order := beforeTarget + 1',
            note: 'want the next free one after those',
            tone: 'green',
            role: 'setup',
            why: 'Walking clockwise from the knock means the first free one not before it.',
          },
          {
            match: 'if beforeTarget == total {',
            note: 'none after the knock: wrap to the 1st',
            tone: 'green',
            role: 'branch',
            why: 'Player #4 knocks on 1, but the only free one, 0, is before it — so wrap.',
          },
          {
            match: 'order = 1',
            note: 'take the first free one',
            tone: 'green',
            role: 'update',
            why: 'Wrapping around the ring lands on the lowest free server.',
          },
          {
            match: 'server := available.kth(order)',
            note: 'find that free server',
            tone: 'green',
            role: 'lookup',
            why: 'Turns "the m-th free one" into a server number.',
          },
          {
            match: 'available.add(server, -1)',
            note: 'it is busy now',
            tone: 'purple',
            role: 'update',
            why: 'Off the free count until it wakes.',
          },
          {
            match: 'handled[server]++',
            note: 'one more player for this server',
            tone: 'pink',
            role: 'update',
            why: 'These counts decide who was busiest.',
          },
          {
            match: 'heap.Push(busy, srvItem{arr + load[i], server})',
            note: 'busy till arrival + load',
            tone: 'red',
            role: 'push',
            why: 'Player #0 arrives at 1 with load 4, so server 0 is busy till 5.',
          },
          {
            match: 'best := 0',
            note: 'the most handled so far',
            tone: 'pink',
            role: 'setup',
            why: 'First find the top count, then every server that reached it.',
          },
          {
            match: 'for _, count := range handled {',
            note: 'look at every server’s count',
            tone: 'pink',
            role: 'loop',
            why: 'Counts are [2, 1, 2].',
          },
          {
            match: 'if count > best {',
            note: 'a new record?',
            tone: 'pink',
            role: 'compare',
            why: 'Keeps the biggest count seen.',
          },
          {
            match: 'best = count',
            note: 'remember it',
            tone: 'pink',
            role: 'update',
            why: 'Best ends at 2.',
          },
          {
            match: 'var result []int',
            note: 'the busiest servers list',
            tone: 'pink',
            role: 'setup',
            why: 'More than one server can tie for the most.',
          },
          {
            match: 'for server, count := range handled {',
            note: 'walk servers in order',
            tone: 'pink',
            role: 'loop',
            why: 'Going 0, 1, 2 keeps the answer sorted.',
          },
          {
            match: 'if count == best {',
            note: 'every server tied for the most',
            tone: 'pink',
            role: 'compare',
            why: 'Servers 0 and 2 both handled 2.',
          },
          {
            match: 'result = append(result, server)',
            note: 'add it to the answer',
            tone: 'pink',
            role: 'push',
            why: 'Builds [0, 2].',
          },
          {
            match: 'return result',
            note: 'the busiest servers',
            tone: 'pink',
            role: 'result',
            why: 'Answer [0, 2].',
          },
        ],
        cost: {
          time: 'pile moves + tree hops per player → O(k + n log k)',
          space: 'pile, scoreboard and counts for k servers → O(k)',
        },
      },
    },
  ],
};

export default spec;
