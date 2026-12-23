import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-0-03-find-shortest-path-with-bfs/two-distance-path-reconstructionPart2';

/*
 * Example: 7 stations, adj 0: [1, 2], 1: [0, 3], 2: [0, 3, 4], 3: [1, 2, 5], 4: [2, 6],
 * 5: [3, 6], 6: [4, 5], src 0, dest 5 (the reference spec's metro map).
 * Ripple from home (to the empty queue): fromSource = [0 1 1 2 2 3 3].
 * Flipped lines come out the same (every line runs both ways).
 * Ripple from the park: queue 5 | 3 6 | 6 1 2 | 1 2 4 | 2 4 0 → toDest = [3 2 2 1 2 0 1].
 * Walk: at 0 try 1 ✓ (1 = 0+1, 2 = 3−1); at 1 try 0 ✗, 3 ✓; at 3 try 1 ✗, 2 ✗, 5 ✓
 * → [0, 1, 3, 5].
 */

const metro: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 30, y: 12 },
    { id: '2', x: 30, y: 88 },
    { id: '3', x: 56, y: 30 },
    { id: '4', x: 56, y: 90 },
    { id: '5', x: 84, y: 30 },
    { id: '6', x: 84, y: 90 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '3', to: '5' },
    { from: '4', to: '6' },
    { from: '5', to: '6' },
  ],
};

const ends = { '0': 'teal', '5': 'pink' } as const;
const both = {
  '0': '0·3',
  '1': '1·2',
  '2': '1·2',
  '3': '2·1',
  '4': '2·2',
  '5': '3·0',
  '6': '3·1',
};

const spec: ScribbleSpec = {
  itemId: 'imp-0-03-find-shortest-path-with-bfs',
  solution: {
    approachId: 'two-distance-path-reconstruction',
    label: 'Two-distance path reconstruction',
    file: 'variants/two-distance-path-reconstruction.go',
  },
  title: 'Shortest Path by counting from both ends',
  kicker: 'Count stops from home and from the park, then ride where both counts agree',
  steps: [
    {
      id: 'story',
      label: 'The metro',
      title: 'Fewest stops to the skate park',
      tone: 'teal',
      body: [
        'You’re at [[teal|station 0]] and want to reach the [[pink|skate park at station 5]] with the fewest stops.',
        'Not just how many stops — you need the **actual list of stations** to ride through, from home to the park.',
      ],
      note: 'Every line between two stations counts as one stop. No route at all → nil.',
      scene: {
        kind: 'story',
        headline: 'Fewest stops — and which stops?',
        props: [
          { icon: 'house', label: 'Home', sub: 'station 0', tone: 'teal' },
          { icon: 'map', label: 'Metro map', sub: '7 stations', tone: 'orange', badge: '7' },
          { icon: 'ticket', label: 'Skate park', sub: 'station 5', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: count stops from both ends, and keep no notes.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Notes, or two counts?',
      tone: 'pink',
      body: [
        'The main way sends one ripple out from home, sticks a “came from” note on every station, then follows the notes back from the park and flips the list.',
        'This way keeps [[pink|no notes]]. It counts stops twice — [[teal|from home]] and [[pink|to the park]] — then walks forward from home, picking each next station with both counts.',
      ],
      note: 'Same speed, O(V + E). The price: two searches instead of one, no early stop, and a flipped copy of every line, O(V + E) memory.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rebuild the route',
        cards: [
          {
            title: 'Ripple + notes',
            lines: ['one ripple from home', 'note where you came from', 'follow notes back, flip'],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Two counts',
            lines: ['ripple out from home', 'ripple back from the park', 'step where both agree'],
            value: 'O(V + E)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'Here we follow the two counts.',
      },
    },
    {
      id: 'idea',
      label: 'Two counts',
      title: 'One further, one closer',
      tone: 'orange',
      body: [
        'Give every station two numbers: stops **from home**, then stops **to the park**. Station 1 is 1 stop from home and 2 from the park: tag 1·2.',
        'On a fewest-stops route, every ride adds one to the first number and takes one off the second. So from 1, ride to a neighbour tagged [[green|2·1]] — never back to 0·3.',
      ],
      note: 'On a 3-stop route the two numbers always add up to 3. A station whose numbers add up to more is off every shortest route.',
      scene: {
        ...metro,
        headline: 'Tags: stops from home · stops to the park',
        frames: [
          {
            hint: 'At 1 (1·2), station 3 is 2·1: one further from home, one closer to the park.',
            nodes: { '0': 'visited', '1': 'current', '3': 'frontier' },
            tones: ends,
            tags: { '0': '0·3', '1': '1·2', '3': '2·1' },
            edges: [
              { from: '1', to: '3', tone: 'green', style: 'bold' },
              { from: '0', to: '1', tone: 'red', style: 'dashed' },
            ],
            say: { text: '1·2 → 2·1 is a good ride; 1·2 → 0·3 goes back', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'from-home',
      label: 'Count from home',
      title: 'Ripple 1: stops from home',
      tone: 'teal',
      body: [
        'First count: a plain ripple from home with a [[yellow|queue]]. Take the front station; every neighbour with no count yet gets the count + 1 and joins the back.',
        'No notes, and no stopping at the park — this ripple runs until the queue is empty.',
      ],
      note: 'Tags show the stops from home. −1 would mean “never reached”.',
      scene: {
        ...metro,
        headline: 'Tags: stops from home',
        frames: [
          {
            hint: 'Start: home (0) is 0 stops away and waits in the queue.',
            nodes: { '0': 'current' },
            tones: ends,
            tags: { '0': '0' },
            strip: { label: 'queue', items: ['0'] },
          },
          {
            hint: 'Take 0. Stations 1 and 2 are new: 1 stop from home. Queue them.',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1' },
            edges: [
              { from: '0', to: '1', tone: 'teal' },
              { from: '0', to: '2', tone: 'teal' },
            ],
            strip: { label: 'queue', items: ['1', '2'] },
          },
          {
            hint: 'Take 1. 0 is counted already; 3 is new: 2 stops.',
            nodes: { '0': 'done', '1': 'current', '2': 'frontier', '3': 'frontier' },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1', '3': '2' },
            edges: [{ from: '1', to: '3', tone: 'teal' }],
            strip: { label: 'queue', items: ['2', '3'] },
          },
          {
            hint: 'Take 2. 0 and 3 are counted; 4 is new: 2 stops.',
            nodes: { '0': 'done', '1': 'done', '2': 'current', '3': 'frontier', '4': 'frontier' },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2' },
            edges: [{ from: '2', to: '4', tone: 'teal' }],
            strip: { label: 'queue', items: ['3', '4'] },
          },
          {
            hint: 'Take 3. The park, 5, is new: 3 stops. No early stop — the ripple goes on.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'frontier',
              '5': 'frontier',
            },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2', '5': '3' },
            edges: [{ from: '3', to: '5', tone: 'teal' }],
            strip: { label: 'queue', items: ['4', '5'] },
          },
          {
            hint: 'Take 4. 6 is new: 3 stops.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'current',
              '5': 'frontier',
              '6': 'frontier',
            },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2', '5': '3', '6': '3' },
            edges: [{ from: '4', to: '6', tone: 'teal' }],
            strip: { label: 'queue', items: ['5', '6'] },
          },
          {
            hint: 'Take 5, then 6: nothing new. The queue is empty; every station has its count.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tones: ends,
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2', '5': '3', '6': '3' },
            strip: { label: 'queue', items: [] },
            say: { text: 'the park is 3, not −1: a route exists', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'from-park',
      label: 'Count to the park',
      title: 'Ripple 2: stops to the park',
      tone: 'pink',
      body: [
        'Second count: the same ripple, started at the park. The code first [[purple|flips every line]] so it can walk them backwards — on a map of one-way lines that matters.',
        'Our lines all run both ways, so the flipped lists come out exactly the same as the old ones.',
      ],
      note: 'Tags now show the stops to the park.',
      scene: {
        ...metro,
        headline: 'Tags: stops to the park',
        frames: [
          {
            hint: 'Lines flipped (no change here). Start: the park, 5, is 0 stops away.',
            nodes: { '5': 'current' },
            tones: ends,
            tags: { '5': '0' },
            strip: { label: 'queue', items: ['5'] },
          },
          {
            hint: 'Take 5. Stations 3 and 6 are new: 1 stop to the park.',
            nodes: { '5': 'current', '3': 'frontier', '6': 'frontier' },
            tones: ends,
            tags: { '5': '0', '3': '1', '6': '1' },
            edges: [
              { from: '5', to: '3', tone: 'pink' },
              { from: '5', to: '6', tone: 'pink' },
            ],
            strip: { label: 'queue', items: ['3', '6'] },
          },
          {
            hint: 'Take 3. 1 and 2 are new: 2 stops to the park.',
            nodes: {
              '5': 'done',
              '3': 'current',
              '6': 'frontier',
              '1': 'frontier',
              '2': 'frontier',
            },
            tones: ends,
            tags: { '5': '0', '3': '1', '6': '1', '1': '2', '2': '2' },
            edges: [
              { from: '3', to: '1', tone: 'pink' },
              { from: '3', to: '2', tone: 'pink' },
            ],
            strip: { label: 'queue', items: ['6', '1', '2'] },
          },
          {
            hint: 'Take 6. 4 is new: 2 stops.',
            nodes: {
              '5': 'done',
              '3': 'done',
              '6': 'current',
              '1': 'frontier',
              '2': 'frontier',
              '4': 'frontier',
            },
            tones: ends,
            tags: { '5': '0', '3': '1', '6': '1', '1': '2', '2': '2', '4': '2' },
            edges: [{ from: '6', to: '4', tone: 'pink' }],
            strip: { label: 'queue', items: ['1', '2', '4'] },
          },
          {
            hint: 'Take 1. Home, 0, is new: 3 stops to the park.',
            nodes: {
              '5': 'done',
              '3': 'done',
              '6': 'done',
              '1': 'current',
              '2': 'frontier',
              '4': 'frontier',
              '0': 'frontier',
            },
            tones: ends,
            tags: { '5': '0', '3': '1', '6': '1', '1': '2', '2': '2', '4': '2', '0': '3' },
            edges: [{ from: '1', to: '0', tone: 'pink' }],
            strip: { label: 'queue', items: ['2', '4', '0'] },
          },
          {
            hint: 'Take 2, 4 and 0: nothing new. The queue is empty.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tones: ends,
            tags: { '5': '0', '3': '1', '6': '1', '1': '2', '2': '2', '4': '2', '0': '3' },
            strip: { label: 'queue', items: [] },
            say: { text: 'every station knows its stops to the park', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk forward',
      title: 'Ride where both counts agree',
      tone: 'green',
      body: [
        'Now put both numbers on every station and start at home. Try the lines **in list order** and ride the first one to a station that is [[green|one further from home and one closer to the park]].',
        'Write each station down as you arrive. Stop at the park.',
      ],
      note: 'Station 4 is 2·2: its numbers add up to 4, so it is on no 3-stop route at all.',
      scene: {
        ...metro,
        headline: 'Tags: from home · to the park',
        frames: [
          {
            hint: 'Start at home, 0·3. The path so far is [0].',
            nodes: { '0': 'current' },
            tones: ends,
            tags: both,
            board: [{ label: 'path', value: '0', tone: 'green' }],
          },
          {
            hint: '0’s first line goes to 1, tagged 1·2: one further, one closer. Ride!',
            nodes: { '0': 'done', '1': 'current' },
            tones: ends,
            tags: both,
            edges: [{ from: '0', to: '1', tone: 'green', style: 'bold' }],
            board: [{ label: 'path', value: '0 1', tone: 'green' }],
          },
          {
            hint: 'At 1, the first line goes back to 0 (0·3): closer to home, not further. No.',
            nodes: { '0': 'done', '1': 'current' },
            tones: ends,
            tags: both,
            edges: [{ from: '1', to: '0', tone: 'red', style: 'cross' }],
            board: [{ label: 'path', value: '0 1', tone: 'green' }],
          },
          {
            hint: '1’s next line goes to 3, tagged 2·1: one further, one closer. Ride!',
            nodes: { '0': 'done', '1': 'done', '3': 'current' },
            tones: ends,
            tags: both,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'path', value: '0 1 3', tone: 'green' }],
          },
          {
            hint: 'At 3, lines to 1 and 2 (both 1·2) lead back towards home. No, and no.',
            nodes: { '0': 'done', '1': 'done', '2': 'dim', '3': 'current' },
            tones: ends,
            tags: both,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '3', to: '1', tone: 'red', style: 'cross' },
              { from: '3', to: '2', tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'path', value: '0 1 3', tone: 'green' }],
          },
          {
            hint: '3’s last line goes to 5, tagged 3·0 — the park! The walk stops.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '5': 'current' },
            tones: ends,
            tags: both,
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '3', to: '5', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'path', value: '0 1 3 5', tone: 'pink' }],
            say: { text: '0·3 → 1·2 → 2·1 → 3·0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Ride [[pink|0 → 1 → 3 → 5]]: three stops, the fewest possible — the same route the main way finds.',
        'Station 2 (1·2) also fits, giving 0 → 2 → 3 → 5. The walk took 1 because 1 comes first in station 0’s list.',
      ],
      note: 'Answer: [0, 1, 3, 5].',
      scene: {
        ...metro,
        headline: 'Home to the skate park in 3 stops',
        frames: [
          {
            hint: 'Each ride added 1 from home and took 1 off the stops to the park.',
            nodes: { '0': 'done', '1': 'done', '3': 'done', '5': 'current' },
            tones: ends,
            tags: { '0': '0·3', '1': '1·2', '3': '2·1', '5': '3·0' },
            edges: [
              { from: '0', to: '1', tone: 'pink' },
              { from: '1', to: '3', tone: 'pink' },
              { from: '3', to: '5', tone: 'pink' },
            ],
            board: [
              { label: 'path', value: '0 → 1 → 3 → 5', tone: 'pink' },
              { label: 'stops', value: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
