import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): k = 3, arrival [1, 2, 3, 4, 5, 6],
 * load [4, 5, 1, 4, 3, 1] → [0, 2].
 * Circular availability scan, from the Go run (availableAt = "free at" per server):
 *   #0 t1 knock 0 (0) free → server 0 till 5     #1 t2 knock 1 (0) free → server 1 till 7
 *   #2 t3 knock 2 (0) free → server 2 till 4
 *   #3 t4 knock 0 (5) busy, knock 1 (7) busy, knock 2 (4) free → server 2 till 8
 *   #4 t5 knock 1 (7) busy, knock 2 (8) busy, knock 0 (5) free → server 0 till 8
 *   #5 t6 knock 2 (8) busy, knock 0 (8) busy, knock 1 (7) busy → dropped.
 * Handled [2, 1, 2], highest 2 → [0, 2]. 12 knocks in all.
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

/**
 * Each server's "free at" time as a tag. Green when that time has come
 * (free at ≤ now), red while it is still busy.
 */
function servers(
  freeAt: number[],
  now: number,
  player: number,
): Pick<GraphFrame, 'tones' | 'tags' | 'labels'> {
  const tones: Record<string, SpecTone> = { p: 'purple' };
  const tags: Tag = {};
  freeAt.forEach((at, id) => {
    tones[String(id)] = at <= now ? 'green' : 'red';
    if (at > 0) tags[String(id)] = `til ${at}`;
  });
  return { tones, tags, labels: { p: `#${player}` } };
}

const handled = (counts: number[]) => ({ label: 'handled', items: counts.map(String) });

const request = (player: number, time: number) => ({
  label: 'request',
  value: `#${player} at time ${time}`,
  tone: 'purple' as const,
});

const knock = (server: number) => ({
  label: 'knock',
  value: `server ${server}`,
  tone: 'blue' as const,
});

const busy = (at: number, now: number) => ({
  label: 'free at',
  value: `${at} > ${now}: busy`,
  tone: 'red' as const,
});

type Edge = NonNullable<GraphFrame['edges']>[number];
const tried = (server: number): Edge => ({
  from: 'p',
  to: String(server),
  tone: 'faint',
  style: 'cross',
});
const trying = (server: number): Edge => ({
  from: 'p',
  to: String(server),
  tone: 'red',
  style: 'dashed',
});
const walk = (from: number, to: number): Edge => ({
  from: String(from),
  to: String(to),
  tone: 'orange',
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-find-servers-that-handled-most-number-of-requests',
  solution: {
    approachId: 'circular-availability-scan',
    label: 'Circular availability scan',
    file: 'variants/circular-availability-scan.go',
  },
  title: 'Busiest Servers by knocking on doors',
  kicker: 'Each player walks the ring, door by door, until a server is free',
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
        footer: 'Arrive 1 2 3 4 5 6, play 4 5 1 4 3 1. Knock door by door.',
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
      id: 'another-way',
      label: 'Another way',
      title: 'Helpers, or just knock on doors?',
      tone: 'pink',
      body: [
        'The main way uses two helpers: a wake-up pile of busy servers and a scoreboard that jumps straight to the next free one. No knocking at all.',
        'This way does exactly what the rules say: [[blue|knock]] on door after door around the ring until one is free. Easy to follow, but a big busy ring means [[red|lots of knocks]].',
      ],
      note: 'R is the number of players (requests) and K the number of servers. A player knocks at most K times.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a free server',
        cards: [
          {
            title: 'Two helpers',
            lines: ['wake-up pile + scoreboard', 'jump to the next free one', 'the main way'],
            value: 'O(R log K)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Knock on doors',
            lines: ['start at i mod K', 'knock clockwise, one by one', 'first free door wins'],
            value: 'O(R·K)',
            tone: 'green',
            icon: 'door',
            wins: true,
          },
        ],
        footer: 'Here we follow the door knocking. Fine for small rings.',
      },
    },
    {
      id: 'key-idea',
      label: 'The knock order',
      title: 'A free-at note on every door',
      tone: 'orange',
      body: [
        'Each server keeps one number: the time it is [[green|free at]]. It starts at 0. A server is free when its free-at time is **at or before** the arrival time.',
        'Player #i knocks on (i + 0) mod 3, then (i + 1) mod 3, then (i + 2) mod 3. The **mod** is what wraps the walk from server 2 back to 0.',
      ],
      note: 'offset counts the knocks: 0 for the first door, 1 for the next, 2 for the last.',
      scene: {
        kind: 'array',
        headline: 'Which doors each player knocks on, in order',
        rows: [
          { label: 'offset', values: [0, 1, 2], showIndex: false },
          { label: 'knocks', values: [0, 1, 2], showIndex: false },
        ],
        frames: [
          {
            hint: 'Player #3: (3 + 0) mod 3 = 0, then 1, then 2. Straight round the ring.',
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'player', value: '#3', tone: 'purple' },
              { label: 'first', value: '(3 + 0) mod 3 = 0', tone: 'blue' },
            ],
          },
          {
            hint: 'Player #4: (4 + 0) mod 3 = 1, then 2, then (4 + 2) mod 3 = 0. It wraps!',
            values: [
              [0, 1, 2],
              [1, 2, 0],
            ],
            fresh: true,
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'player', value: '#4', tone: 'purple' },
              { label: 'first', value: '(4 + 0) mod 3 = 1', tone: 'blue' },
              { label: 'wraps', value: '(4 + 2) mod 3 = 0', tone: 'orange' },
            ],
          },
          {
            hint: 'Player #5: starts at (5 + 0) mod 3 = 2, then 0, then 1. Every door, once.',
            values: [
              [0, 1, 2],
              [2, 0, 1],
            ],
            fresh: true,
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'player', value: '#5', tone: 'purple' },
              { label: 'first', value: '(5 + 0) mod 3 = 2', tone: 'blue' },
            ],
            say: { text: 'stop at the first door with free at ≤ now', tone: 'green' },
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
        'Each frame is one player. [[green|Green]] servers are free right now; [[red|red]] ones are busy, and their tag is their free-at time.',
        'The first three players each find their own door free on the very first knock. The handled row counts players for servers 0, 1 and 2.',
      ],
      note: 'Taking a server sets its free-at time to arrival + load.',
      scene: {
        ...ring,
        headline: 'Arrive 1 2 3, play 4 5 1',
        frames: [
          {
            hint: '#0 arrives at time 1 and knocks on server 0: free at 0. Free! Now free at 1 + 4 = 5.',
            ...servers([5, 0, 0], 1, 0),
            edges: [{ from: 'p', to: '0', tone: 'green' }],
            strip: handled([1, 0, 0]),
            board: [request(0, 1), knock(0), { label: 'gets', value: 'server 0', tone: 'green' }],
          },
          {
            hint: '#1 arrives at time 2 and knocks on server 1. Free! Now free at 2 + 5 = 7.',
            ...servers([5, 7, 0], 2, 1),
            edges: [{ from: 'p', to: '1', tone: 'green' }],
            strip: handled([1, 1, 0]),
            board: [request(1, 2), knock(1), { label: 'gets', value: 'server 1', tone: 'green' }],
          },
          {
            hint: '#2 arrives at time 3 and knocks on server 2. Free! Now free at 3 + 1 = 4.',
            ...servers([5, 7, 4], 3, 2),
            edges: [{ from: 'p', to: '2', tone: 'green' }],
            strip: handled([1, 1, 1]),
            board: [request(2, 3), knock(2), { label: 'gets', value: 'server 2', tone: 'green' }],
            say: { text: 'one knock each so far', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Players #3 to #5',
      title: 'Knock, knock, knock',
      tone: 'purple',
      body: [
        'Now the ring is busy, so players have to walk. Each frame is **one knock**. A [[red|dashed red]] arrow is a busy door; a crossed arrow is a door this player already tried.',
        '#3 walks on to server 2, #4 wraps from 2 back to 0, and #5 knocks on all three doors and goes home.',
      ],
      note: 'Server 2’s free-at time is 4 and #3 arrives at 4: the exact moment counts as free.',
      scene: {
        ...ring,
        headline: 'Arrive 4 5 6, play 4 3 1 minutes',
        frames: [
          {
            hint: '#3 arrives at time 4 and knocks on server 0. Free at 5, which is after 4: busy.',
            ...servers([5, 7, 4], 4, 3),
            edges: [trying(0)],
            strip: handled([1, 1, 1]),
            board: [request(3, 4), knock(0), busy(5, 4)],
          },
          {
            hint: 'Walk clockwise to server 1. Free at 7: still busy.',
            ...servers([5, 7, 4], 4, 3),
            edges: [tried(0), walk(0, 1), trying(1)],
            strip: handled([1, 1, 1]),
            board: [request(3, 4), knock(1), busy(7, 4)],
          },
          {
            hint: 'On to server 2. Free at 4, and it is time 4: free! #3 takes it, now free at 4 + 4 = 8.',
            ...servers([5, 7, 8], 4, 3),
            edges: [tried(0), tried(1), walk(1, 2), { from: 'p', to: '2', tone: 'green' }],
            strip: handled([1, 1, 2]),
            board: [request(3, 4), knock(2), { label: 'gets', value: 'server 2', tone: 'green' }],
          },
          {
            hint: '#4 arrives at time 5 and knocks on server 1 (4 mod 3 = 1). Free at 7: busy.',
            ...servers([5, 7, 8], 5, 4),
            edges: [trying(1)],
            strip: handled([1, 1, 2]),
            board: [request(4, 5), knock(1), busy(7, 5)],
          },
          {
            hint: 'Walk on to server 2. Free at 8: busy.',
            ...servers([5, 7, 8], 5, 4),
            edges: [tried(1), walk(1, 2), trying(2)],
            strip: handled([1, 1, 2]),
            board: [request(4, 5), knock(2), busy(8, 5)],
          },
          {
            hint: 'Wrap round to server 0. Free at 5, and it is time 5: free! Now free at 5 + 3 = 8.',
            ...servers([8, 7, 8], 5, 4),
            edges: [tried(1), tried(2), walk(2, 0), { from: 'p', to: '0', tone: 'green' }],
            strip: handled([2, 1, 2]),
            board: [request(4, 5), knock(0), { label: 'gets', value: 'server 0', tone: 'green' }],
          },
          {
            hint: '#5 arrives at time 6 and knocks on server 2 (5 mod 3 = 2). Free at 8: busy.',
            ...servers([8, 7, 8], 6, 5),
            edges: [trying(2)],
            strip: handled([2, 1, 2]),
            board: [request(5, 6), knock(2), busy(8, 6)],
          },
          {
            hint: 'Wrap round to server 0. Free at 8: busy.',
            ...servers([8, 7, 8], 6, 5),
            edges: [tried(2), walk(2, 0), trying(0)],
            strip: handled([2, 1, 2]),
            board: [request(5, 6), knock(0), busy(8, 6)],
          },
          {
            hint: 'Server 1: free at 7, busy too. Three doors, three busy: #5 is turned away.',
            ...servers([8, 7, 8], 6, 5),
            edges: [
              tried(2),
              tried(0),
              walk(0, 1),
              { from: 'p', to: '1', tone: 'red', style: 'cross' },
            ],
            strip: handled([2, 1, 2]),
            board: [request(5, 6), knock(1), { label: 'gets', value: 'dropped', tone: 'red' }],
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
        'First find the biggest count: [[pink|2]]. Then walk the counts again and keep every server that reached it.',
        'Servers 0 and 2 each handled 2 players; server 1 handled 1. So the answer is **[0, 2]** — the same as the main way.',
      ],
      note: 'Answer: [0, 2]. It took 12 knocks for 6 players.',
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
            hint: 'First pass: the highest count is 2.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'highest', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Second pass: servers 0 and 2 both have 2. Server 1 has only 1.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'highest', value: '2', tone: 'pink' },
              { label: 'answer', value: '[0, 2]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many knocks',
      title: 'Knocks pile up on a busy ring',
      tone: 'red',
      body: [
        'One player knocks on at most K doors. Here K is 3, and our 6 players knocked 12 times in all.',
        'With 100,000 servers that are mostly busy, one player may knock 100,000 times — and there can be 100,000 players. That is where the two helpers win.',
      ],
      note: 'The scan never needs more than one free-at time and one count per server.',
      scene: {
        kind: 'growth',
        headline: 'Most knocks for one player',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'availableAt is the free-at note on every door and handled is the count row. The inner loop is the knocking: offset 0, 1, 2… until a door is free.',
      ],
      note: 'break stops the knocking at the first free door, so the player takes the nearest one clockwise.',
      scene: {
        kind: 'code',
        code: 'func busiestServers(k int, arrival []int, load []int) []int {\n\tavailableAt := make([]int, k)\n\thandled := make([]int, k)\n\tfor request, start := range arrival {\n\t\tserver := -1\n\t\tfor offset := 0; offset < k; offset++ {\n\t\t\tcandidate := (request + offset) % k\n\t\t\tif availableAt[candidate] <= start {\n\t\t\t\tserver = candidate\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tif server == -1 {\n\t\t\tcontinue\n\t\t}\n\t\tavailableAt[server] = start + load[request]\n\t\thandled[server]++\n\t}\n\thighest := 0\n\tfor _, count := range handled {\n\t\tif count > highest {\n\t\t\thighest = count\n\t\t}\n\t}\n\tresult := make([]int, 0)\n\tfor server, count := range handled {\n\t\tif count == highest {\n\t\t\tresult = append(result, server)\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'availableAt := make([]int, k)',
            note: "each server's free-at time, all 0",
            tone: 'green',
            role: 'setup',
            why: 'One number per door is the only memory this way keeps — no wake-up pile, no scoreboard.',
          },
          {
            match: 'handled := make([]int, k)',
            note: 'players served by each server',
            tone: 'pink',
            role: 'setup',
            why: 'Counting per server lets the end find who handled the most.',
          },
          {
            match: 'for request, start := range arrival {',
            note: 'player #request arrives at start',
            tone: 'purple',
            role: 'loop',
            why: 'Players arrive in time order, so each is placed using the free-at times as they stand now.',
          },
          {
            match: 'server := -1',
            note: 'no free door found yet',
            tone: 'red',
            role: 'setup',
            why: '−1 means "nobody free", which the check after the knocks looks for.',
          },
          {
            match: 'for offset := 0; offset < k; offset++ {',
            note: 'knock on up to k doors',
            tone: 'blue',
            role: 'loop',
            why: 'Knocking door after door is what the rules say, but on a busy ring it can mean k knocks per player.',
          },
          {
            match: 'candidate := (request + offset) % k',
            note: 'start at i mod k, wrap clockwise',
            tone: 'orange',
            role: 'move',
            why: 'The mod both picks the first door, i mod k, and wraps the walk from server 2 back to 0.',
          },
          {
            match: 'if availableAt[candidate] <= start {',
            note: "free at or before now? it's free",
            tone: 'green',
            role: 'compare',
            why: 'A server whose game ended at or before the arrival time can take the player.',
          },
          {
            match: 'server = candidate',
            note: 'this door takes the player',
            tone: 'green',
            role: 'update',
            why: 'The first free door clockwise is the one the rules pick.',
          },
          {
            match: 'break',
            note: 'stop knocking',
            tone: 'green',
            role: 'move',
            why: "Later doors don't matter once a free one is found.",
          },
          {
            match: 'if server == -1 {',
            note: 'all busy: the player goes home',
            tone: 'red',
            role: 'guard',
            why: 'Like player #5, who knocked on all three doors and found every one busy.',
          },
          {
            match: 'continue',
            note: 'next player',
            tone: 'red',
            role: 'move',
            why: 'A turned-away player changes no free-at time and no count.',
          },
          {
            match: 'availableAt[server] = start + load[request]',
            note: 'busy till arrival + load',
            tone: 'red',
            role: 'store',
            why: 'Player #0 at time 1 playing 4 minutes keeps server 0 busy till 5.',
          },
          {
            match: 'handled[server]++',
            note: 'one more player for this server',
            tone: 'pink',
            role: 'update',
            why: 'This count decides the busiest servers at the end of the night.',
          },
          {
            match: 'highest := 0',
            note: 'the biggest count so far',
            tone: 'orange',
            role: 'setup',
            why: 'The answer is every server that reached the top count, so first that count must be found.',
          },
          {
            match: 'for _, count := range handled {',
            note: 'first pass: read every count',
            tone: 'orange',
            role: 'loop',
            why: 'One walk over k counts finds the most any server handled.',
          },
          {
            match: 'if count > highest {',
            note: 'first pass: find the most',
            tone: 'orange',
            role: 'compare',
            why: 'A bigger count raises the bar — it ends at 2 in our story.',
          },
          {
            match: 'highest = count',
            note: 'new most',
            tone: 'orange',
            role: 'update',
            why: 'Remember the top count for the second pass.',
          },
          {
            match: 'result := make([]int, 0)',
            note: 'the busiest servers',
            tone: 'pink',
            role: 'setup',
            why: 'Several servers can tie, so the answer is a list.',
          },
          {
            match: 'for server, count := range handled {',
            note: 'second pass over the counts',
            tone: 'pink',
            role: 'loop',
            why: 'Walking in server order keeps the answer sorted: 0 before 2.',
          },
          {
            match: 'if count == highest {',
            note: 'every server tied for the most',
            tone: 'pink',
            role: 'compare',
            why: 'Servers 0 and 2 each handled 2 players, so both belong in the answer.',
          },
          {
            match: 'result = append(result, server)',
            note: 'add it to the answer',
            tone: 'pink',
            role: 'push',
            why: 'Each tied server joins the list.',
          },
          {
            match: 'return result',
            note: 'gives: [0, 2]',
            tone: 'pink',
            role: 'result',
            why: 'The same answer as the main way, found by knocking instead of jumping.',
          },
        ],
        cost: {
          time: 'up to K knocks for each of R players → O(R·K)',
          space: 'a free-at time and a count per server → O(K)',
        },
      },
    },
  ],
};

export default spec;
