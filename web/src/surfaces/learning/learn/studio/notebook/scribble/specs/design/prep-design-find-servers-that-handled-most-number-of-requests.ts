import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-find-servers-that-handled-most-number-of-requests/stepsPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
