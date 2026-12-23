import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-23-detect-cycle/stepsPart2';

/*
 * Undirected: corridors 0-1 1-2 2-3 3-1 3-4 → adj [[1] [0 2 3] [1 3] [2 1 4] [3]]
 *   → true (from 3, room 1 is marked and is not the parent 2).
 * Directed: adj [[1 2] [3] [3 4] [] [5] [2]] → true (5 → 2 while 2 is state 1).
 *   Without the slide 5 → 2 the answer would be false (the 0-1-3 / 0-2-3 diamond is no loop).
 */

const corridors: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 50 },
    { id: '1', x: 32, y: 50 },
    { id: '2', x: 60, y: 12 },
    { id: '3', x: 60, y: 88 },
    { id: '4', x: 90, y: 88 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '1' },
    { from: '3', to: '4' },
  ],
};

const slides: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 6, y: 40 },
    { id: '1', x: 34, y: 8 },
    { id: '2', x: 34, y: 72 },
    { id: '3', x: 62, y: 40 },
    { id: '4', x: 62, y: 100 },
    { id: '5', x: 92, y: 72 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '4', to: '5' },
    { from: '5', to: '2' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-23-detect-cycle',
  title: 'How Detect Cycle works',
  kicker: 'A maze, a ball of string, and the moment you meet your own string',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Can you walk in a circle?',
      tone: 'teal',
      body: [
        'You explore a maze unrolling a [[orange|ball of string]] behind you, like in the old Greek myth. Is there a **loop** — a way to walk round and end up where you started?',
        'There are two kinds of maze: one with [[blue|two-way corridors]], and one with [[purple|one-way slides]].',
      ],
      note: 'A loop is called a **cycle**. Answer true if there is one, false if not.',
      scene: {
        kind: 'story',
        headline: 'Does this maze have a loop?',
        props: [
          { icon: 'person', label: 'You', sub: 'string in hand', tone: 'orange' },
          { icon: 'map', label: 'A maze', sub: 'rooms + corridors', tone: 'blue' },
          { icon: 'flag', label: 'A loop?', sub: 'walk in a circle?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Two mazes: two-way corridors, then one-way slides.',
      },
    },
    {
      id: 'false-alarms',
      label: 'Two false alarms',
      title: '“Been here before” isn’t enough',
      tone: 'pink',
      body: [
        'The obvious test — “I found a room I’ve already visited, so it’s a loop!” — goes wrong in both mazes.',
        'In a two-way maze, every corridor leads straight back where you came from. In a one-way maze, two different slides can land in the same room without any circle.',
      ],
      note: 'Each maze needs its own sharper test.',
      scene: {
        kind: 'cards',
        headline: 'Seen before ≠ loop',
        cards: [
          {
            title: 'The way back',
            lines: ['0 → 1, then 1 sees 0', '0 is marked…', 'but it’s just the way back'],
            value: 'no loop',
            tone: 'red',
            icon: 'door',
          },
          {
            title: 'The diamond',
            lines: ['0 → 1 → 3 and 0 → 2 → 3', '3 is reached twice…', 'yet there is no circle'],
            value: 'no loop',
            tone: 'red',
            icon: 'puzzle',
          },
        ],
        footer: 'Two-way and one-way mazes each get their own rule.',
      },
    },
    {
      id: 'two-way',
      label: 'Two-way corridors',
      title: 'Two-way: ignore the way back',
      tone: 'blue',
      body: [
        'Walk deeper and deeper, marking rooms, and remember the room you **came from**. A corridor back to that room doesn’t count.',
        'Any other corridor into a marked room means you have come round a [[red|loop]].',
        'The [[yellow|stack]] under the maze is your string: the rooms from the start to where you stand, newest on top.',
      ],
      note: 'The code passes “came from” along as the parent.',
      scene: {
        ...corridors,
        headline: 'Marked, and not the way back → loop',
        frames: [
          {
            hint: 'Start in room 0: mark it. Its only corridor leads to 1.',
            nodes: { '0': 'current' },
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'came from', value: 'none', tone: 'blue' }],
          },
          {
            hint: 'Room 1: new, mark it. Its first corridor goes back to 0 — the way we came. Fine.',
            nodes: { '0': 'visited', '1': 'current' },
            edges: [{ from: '0', to: '1', tone: 'orange' }],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'came from', value: '0', tone: 'blue' }],
          },
          {
            hint: '1’s next corridor → 2: new, mark it. 2’s first corridor goes back to 1 — the way we came.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '2', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['0', '1', '2'] },
            board: [{ label: 'came from', value: '1', tone: 'blue' }],
          },
          {
            hint: '2’s next corridor → 3: new, mark it. 3’s first corridor is 2 — the way we came.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['0', '1', '2', '3'] },
            board: [{ label: 'came from', value: '2', tone: 'blue' }],
          },
          {
            hint: '3’s next corridor → 1: marked, and NOT the way we came (2). A loop: 1 → 2 → 3 → 1!',
            nodes: { '0': 'visited', '1': 'visited', '2': 'visited', '3': 'current' },
            tones: { '1': 'red', '2': 'red', '3': 'red' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '2', tone: 'red' },
              { from: '2', to: '3', tone: 'red' },
              { from: '3', to: '1', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '1', '2', '3'] },
            board: [{ label: 'came from', value: '2', tone: 'blue' }],
            say: { text: 'return true — room 4 is never even visited', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'states',
      label: 'Three kinds of room',
      title: 'One-way: where is your string?',
      tone: 'orange',
      body: [
        'With one-way slides, a marked room only means a loop if your [[orange|string is still lying in it]]. That means you slid out of it and are now sliding back in.',
        'So every room is in one of three states. When you finish a room, you roll your string back up out of it.',
      ],
      note: 'A slide into a state-2 room is safe: that room is fully explored and leads nowhere back to you.',
      scene: {
        kind: 'cards',
        headline: 'Every room has a state',
        cards: [
          {
            title: 'Never been',
            lines: ['no string here', 'not explored yet'],
            value: 'state 0',
            tone: 'blue',
            icon: 'door',
          },
          {
            title: 'On my string',
            lines: ['string lies here', 'still exploring'],
            value: 'state 1',
            tone: 'orange',
            icon: 'person',
            wins: true,
          },
          {
            title: 'Rolled up',
            lines: ['fully explored', 'string rewound'],
            value: 'state 2',
            tone: 'green',
            icon: 'flag',
          },
        ],
        footer: 'Only a slide into a state-1 room is a loop.',
      },
    },
    {
      id: 'one-way',
      label: 'One-way slides',
      title: 'One-way: follow your string',
      tone: 'green',
      body: [
        'Tags show each room’s state: [[orange|1 = string lies here]], [[green|2 = rolled up]]. The stack is still your string: rolling it up pops a room off the top.',
        'Watch the diamond room 3: it is reached twice, but by then it is state 2 — no alarm.',
      ],
      note: 'Finishing a room sets it to 2 just before the call returns.',
      scene: {
        ...slides,
        headline: 'A slide into string (state 1) → loop',
        frames: [
          {
            hint: 'Enter 0: state 1, the string lies here. Its first slide → 1.',
            nodes: { '0': 'current' },
            tones: { '0': 'orange' },
            tags: { '0': '1' },
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'Enter 1: state 1. Its only slide → 3.',
            nodes: { '0': 'frontier', '1': 'current' },
            tones: { '0': 'orange', '1': 'orange' },
            tags: { '0': '1', '1': '1' },
            edges: [{ from: '0', to: '1', tone: 'orange' }],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: 'Enter 3: no slides out. Fully explored: roll the string back, 3 is state 2.',
            nodes: { '0': 'frontier', '1': 'frontier', '3': 'done' },
            tones: { '0': 'orange', '1': 'orange', '3': 'green' },
            tags: { '0': '1', '1': '1', '3': '2' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: '1 has nothing left either: state 2. The string is back in room 0.',
            nodes: { '0': 'current', '1': 'done', '3': 'done' },
            tones: { '0': 'orange', '1': 'green', '3': 'green' },
            tags: { '0': '1', '1': '2', '3': '2' },
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: '0’s next slide → 2. Enter 2: state 1.',
            nodes: { '0': 'frontier', '1': 'done', '3': 'done', '2': 'current' },
            tones: { '0': 'orange', '1': 'green', '3': 'green', '2': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2', '2': '1' },
            edges: [{ from: '0', to: '2', tone: 'orange' }],
            strip: { label: 'stack', items: ['0', '2'] },
          },
          {
            hint: '2’s first slide → 3: state 2, rolled up. Visited, but no string there — no loop.',
            nodes: { '0': 'frontier', '1': 'done', '3': 'done', '2': 'current' },
            tones: { '0': 'orange', '1': 'green', '3': 'green', '2': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2', '2': '1' },
            edges: [
              { from: '0', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'faint', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['0', '2'] },
            say: { text: 'the diamond: seen twice, still no loop', tone: 'green' },
          },
          {
            hint: '2’s next slide → 4. Enter 4: state 1.',
            nodes: { '0': 'frontier', '1': 'done', '3': 'done', '2': 'frontier', '4': 'current' },
            tones: { '0': 'orange', '1': 'green', '3': 'green', '2': 'orange', '4': 'orange' },
            tags: { '0': '1', '1': '2', '3': '2', '2': '1', '4': '1' },
            edges: [
              { from: '0', to: '2', tone: 'orange' },
              { from: '2', to: '4', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['0', '2', '4'] },
          },
          {
            hint: '4’s slide → 5. Enter 5: state 1.',
            nodes: {
              '0': 'frontier',
              '1': 'done',
              '3': 'done',
              '2': 'frontier',
              '4': 'frontier',
              '5': 'current',
            },
            tones: {
              '0': 'orange',
              '1': 'green',
              '3': 'green',
              '2': 'orange',
              '4': 'orange',
              '5': 'orange',
            },
            tags: { '0': '1', '1': '2', '3': '2', '2': '1', '4': '1', '5': '1' },
            edges: [
              { from: '0', to: '2', tone: 'orange' },
              { from: '2', to: '4', tone: 'orange' },
              { from: '4', to: '5', tone: 'orange' },
            ],
            strip: { label: 'stack', items: ['0', '2', '4', '5'] },
          },
          {
            hint: '5’s slide → 2: state 1 — our string still lies in room 2! Loop: 2 → 4 → 5 → 2.',
            nodes: {
              '0': 'frontier',
              '1': 'done',
              '3': 'done',
              '2': 'frontier',
              '4': 'frontier',
              '5': 'current',
            },
            tones: {
              '0': 'orange',
              '1': 'green',
              '3': 'green',
              '2': 'red',
              '4': 'red',
              '5': 'red',
            },
            tags: { '0': '1', '1': '2', '3': '2', '2': '1', '4': '1', '5': '1' },
            edges: [
              { from: '0', to: '2', tone: 'orange' },
              { from: '2', to: '4', tone: 'red' },
              { from: '4', to: '5', tone: 'red' },
              { from: '5', to: '2', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '2', '4', '5'] },
            say: { text: 'return true', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'Two-way maze: [[pink|true]], the loop 1 → 2 → 3 → 1. One-way maze: [[pink|true]], the loop 2 → 4 → 5 → 2.',
        'Take away the slide 5 → 2 and the one-way answer becomes false. The diamond 0 → 1 → 3, 0 → 2 → 3 on its own is not a loop.',
      ],
      note: 'Answers: true and true. (Without 5 → 2: false.)',
      scene: {
        ...slides,
        headline: 'The one-way loop',
        frames: [
          {
            hint: 'Round and round: 2 → 4 → 5 → 2.',
            nodes: { '2': 'done', '4': 'done', '5': 'done' },
            tones: { '2': 'pink', '4': 'pink', '5': 'pink' },
            edges: [
              { from: '2', to: '4', tone: 'pink' },
              { from: '4', to: '5', tone: 'pink' },
              { from: '5', to: '2', tone: 'pink' },
            ],
            board: [
              { label: 'two-way', value: 'true', tone: 'pink' },
              { label: 'one-way', value: 'true', tone: 'pink' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
