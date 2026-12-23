import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-trees-nary-tree-distance-of-two-nodes/stepsPart2';

/*
 * Example: the n-ary tree 1 → (2, 3, 4), 2 → (5, 6), 4 → (7), 7 → (8); a = 6, b = 8 → 5.
 * Instrumented catalog solution:
 *   find_lowest_common_ancestor (children left to right):
 *     lca(5) count 0 → nil · lca(6) target → 6 · lca(2) count 1 → 6 · lca(3) count 0 → nil
 *     lca(8) target → 8 · lca(7) count 1 → 8 · lca(4) count 1 → 8 · lca(1) count 2 → 1
 *   level_distance(1, 6): level 1 frontier [2 3 4] · level 2 frontier [5 6 7] → 6 found → 2
 *   level_distance(1, 8): level 1 [2 3 4] · level 2 [5 6 7] · level 3 [8] → 8 found → 3
 *   find_distance_of_two_nodes = 2 + 3 = 5.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 6 },
    { id: '2', x: 20, y: 36 },
    { id: '3', x: 50, y: 36 },
    { id: '4', x: 80, y: 36 },
    { id: '5', x: 8, y: 68 },
    { id: '6', x: 32, y: 68 },
    { id: '7', x: 80, y: 68 },
    { id: '8', x: 80, y: 94 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '2', to: '6' },
    { from: '4', to: '7' },
    { from: '7', to: '8' },
  ],
};

/** Ana's answer blue, Ben's purple, the fork pink, nil answers dim; tags = what each room handed back. */
const CARRY: Record<string, 'blue' | 'purple' | 'pink'> = {
  '6': 'blue',
  '2': 'blue',
  '8': 'purple',
  '7': 'purple',
  '4': 'purple',
  '1': 'pink',
};

function answered(
  said: Record<string, string>,
  now: string | null,
  asking: string[] = [],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of asking) nodes[id] = 'visited';
  for (const [id, tag] of Object.entries(said)) {
    if (tag === 'nil') {
      nodes[id] = 'dim';
    } else {
      nodes[id] = 'done';
      const tone = CARRY[id];
      if (tone) tones[id] = tone;
    }
  }
  if (now) {
    nodes[now] = 'current';
    const carry = CARRY[now];
    tones[now] = carry === 'blue' || carry === 'purple' ? carry : 'orange';
  }
  return { nodes, tones, tags: said };
}

/** One level of the downward count: the level's rooms orange, the fork pink, the target ringed by tone. */
function level(
  rooms: string[],
  found: string | null,
  target: string,
): Pick<GraphFrame, 'nodes' | 'tones'> {
  const nodes: NonNullable<GraphFrame['nodes']> = { '1': 'visited' };
  const tones: NonNullable<GraphFrame['tones']> = { '1': 'pink' };
  for (const id of rooms) {
    nodes[id] = 'frontier';
    tones[id] = 'orange';
  }
  const tone = target === '6' ? 'blue' : 'purple';
  if (found) {
    nodes[found] = 'current';
    tones[found] = tone;
  } else {
    tones[target] = tone;
  }
  return { nodes, tones };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-distance-of-two-nodes',
  title: 'How N-ary Tree Distance works',
  kicker: 'Two friends in a tree house of ladders: how many ladders apart are they?',
  steps: [
    {
      id: 'story',
      label: 'The tree house',
      title: 'How many ladders from Ana to Ben?',
      tone: 'teal',
      body: [
        'A tree house has 8 rooms joined by ladders. Room 1 is on top, and a room can have **any number** of rooms below it, not just two.',
        'Ana sits in room [[blue|6]] and Ben in room [[purple|8]]. Every room has a different number. How many ladders must Ana climb to reach Ben?',
      ],
      note: 'We count ladders (edges), not rooms.',
      scene: {
        kind: 'story',
        headline: 'Tree 1 → (2, 3, 4), 2 → (5, 6), 4 → 7 → 8',
        props: [
          { icon: 'house', label: 'Tree house', sub: '8 rooms', tone: 'teal', badge: '8' },
          { icon: 'person', label: 'Ana in room 6', sub: 'that is a', tone: 'blue' },
          { icon: 'person', label: 'Ben in room 8', sub: 'that is b', tone: 'purple' },
        ],
        arrows: [{ from: 1, to: 2, label: '? ladders', tone: 'faint', dashed: true }],
        footer: 'Each room only knows the rooms right below it.',
      },
    },
    {
      id: 'from-ana',
      label: 'Start at Ana?',
      title: 'Just walk from Ana to Ben?',
      tone: 'pink',
      body: [
        'Ana could start climbing… but each room only lists the rooms **below** it. Room 6 has no ladder list that points up, so from Ana there is no way to even find the way up.',
        'So we start at the top, where every room can be reached, and look for the room where Ana’s and Ben’s routes **split**.',
      ],
      note: 'Every route between two rooms goes up to one fork room, then down.',
      scene: {
        kind: 'cards',
        headline: 'Where do we start looking?',
        cards: [
          {
            title: 'Start at Ana',
            lines: ['rooms only list children', 'no way up from room 6', 'stuck at once'],
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Start at the top',
            lines: ['find the fork room', 'count down to Ana', 'count down to Ben'],
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'From the top, every room can be reached going down.',
      },
    },
    {
      id: 'fork',
      label: 'The fork room',
      title: 'Up to the fork, then down',
      tone: 'purple',
      body: [
        'Picture both friends climbing up. The first room both climbs reach is the [[pink|fork]]: their lowest common ancestor, or **LCA**.',
        'The shortest route goes up from Ana to the fork, then down to Ben. So the answer is (ladders from fork down to Ana) + (ladders from fork down to Ben).',
      ],
      note: 'Two jobs: find the fork, then count levels from the fork down to each friend.',
      scene: {
        ...tree,
        headline: 'The two climbs meet at room 1',
        frames: [
          {
            hint: 'Climb up from each friend: 6 → 2 → 1 and 8 → 7 → 4 → 1. They first meet at room 1.',
            nodes: {
              '6': 'done',
              '2': 'done',
              '8': 'done',
              '7': 'done',
              '4': 'done',
              '1': 'current',
            },
            tones: {
              '6': 'blue',
              '2': 'blue',
              '8': 'purple',
              '7': 'purple',
              '4': 'purple',
              '1': 'pink',
            },
            edges: [
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
            ],
            tags: { '1': 'fork' },
          },
          {
            hint: 'So distance = ladders from 1 down to 6, plus ladders from 1 down to 8.',
            nodes: { '6': 'done', '8': 'done', '1': 'current', '3': 'dim', '5': 'dim' },
            tones: { '6': 'blue', '8': 'purple', '1': 'pink' },
            edges: [
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
            ],
            tags: { '1': 'fork' },
            board: [
              { label: 'fork', value: 'room 1', tone: 'pink' },
              { label: 'answer', value: '(1 → 6) + (1 → 8)' },
            ],
          },
        ],
      },
    },
    {
      id: 'find-fork',
      label: 'Find the fork',
      title: 'Ask every room: is a friend below you?',
      tone: 'orange',
      body: [
        'Start at the top and ask each child room, left to right: “Is Ana or Ben down there?” A room that **is** Ana or Ben answers with itself at once.',
        'A room whose children give [[pink|two]] answers is the fork. One answer? Pass it up. No answer? Say nil.',
      ],
      note: 'The tags show what each room handed back to the room above it.',
      scene: {
        ...tree,
        headline: 'Tags = the answer each room handed up',
        frames: [
          {
            hint: 'Start at room 1. It is not 6 or 8, so it asks its children, left to right.',
            ...answered({}, '1'),
          },
          {
            hint: 'Room 2 asks room 5 first. Room 5 is no friend and has no children: nil.',
            ...answered({ '5': 'nil' }, null, ['1', '2']),
          },
          {
            hint: 'Room 6 is Ana! It answers “6” at once, without looking any further.',
            ...answered({ '5': 'nil', '6': '→6' }, '6', ['1', '2']),
          },
          {
            hint: 'Room 2 got one answer, 6. One hit is no fork, so it passes 6 up.',
            ...answered({ '5': 'nil', '6': '→6', '2': '→6' }, null, ['1']),
            board: [{ label: 'room 2 hits', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Room 3 is no friend and has no children: nil.',
            ...answered({ '5': 'nil', '6': '→6', '2': '→6', '3': 'nil' }, null, ['1']),
          },
          {
            hint: 'Room 4 asks 7, and 7 asks 8. Room 8 is Ben: it answers “8”.',
            ...answered({ '5': 'nil', '6': '→6', '2': '→6', '3': 'nil', '8': '→8' }, '8', [
              '1',
              '4',
              '7',
            ]),
          },
          {
            hint: 'Rooms 7 and 4 each got one answer, so each passes 8 up.',
            ...answered(
              { '5': 'nil', '6': '→6', '2': '→6', '3': 'nil', '8': '→8', '7': '→8', '4': '→8' },
              null,
              ['1'],
            ),
            board: [{ label: 'room 4 hits', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Room 1 got two answers: 6 from room 2, 8 from room 4. Two hits: room 1 is the fork!',
            ...answered(
              {
                '5': 'nil',
                '6': '→6',
                '2': '→6',
                '3': 'nil',
                '8': '→8',
                '7': '→8',
                '4': '→8',
                '1': 'fork',
              },
              null,
            ),
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'room 1 hits', value: '2', tone: 'pink' },
              { label: 'fork', value: 'room 1', tone: 'pink' },
            ],
            say: { text: 'two children found someone → I am the fork', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'count-down',
      label: 'Count the levels',
      title: 'Count down from the fork, level by level',
      tone: 'green',
      body: [
        'Now walk down from the fork **one level at a time**. The strip holds the rooms on the level being checked; the board counts levels.',
        'When the friend shows up on a level, that level number is the number of ladders. Do it once for Ana and once for Ben.',
      ],
      note: 'Each level’s children are collected into the next level while we check it.',
      scene: {
        ...tree,
        headline: 'Levels below the fork, room 1',
        frames: [
          {
            hint: 'Look for Ana (6). Is the fork itself room 6? No. Start with its children.',
            nodes: { '1': 'current' },
            tones: { '1': 'pink', '6': 'blue' },
            board: [
              { label: 'looking for', value: '6', tone: 'blue' },
              { label: 'level', value: '0' },
            ],
          },
          {
            hint: 'Level 1: rooms 2, 3, 4. No 6 here. Collect their children: 5, 6, 7.',
            ...level(['2', '3', '4'], null, '6'),
            strip: { label: 'frontier', items: ['2', '3', '4'] },
            board: [
              { label: 'looking for', value: '6', tone: 'blue' },
              { label: 'level', value: '1' },
            ],
          },
          {
            hint: 'Level 2: room 5, then room 6. Found Ana! She is 2 ladders below the fork.',
            ...level(['5', '7'], '6', '6'),
            strip: { label: 'frontier', items: ['5', '6', '7'] },
            board: [
              { label: 'looking for', value: '6', tone: 'blue' },
              { label: 'level', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Now look for Ben (8), again from the fork. Level 1: rooms 2, 3, 4. No 8.',
            ...level(['2', '3', '4'], null, '8'),
            strip: { label: 'frontier', items: ['2', '3', '4'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'level', value: '1' },
            ],
          },
          {
            hint: 'Level 2: rooms 5, 6, 7. No 8 yet. Their children make level 3: just room 8.',
            ...level(['5', '6', '7'], null, '8'),
            strip: { label: 'frontier', items: ['5', '6', '7'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'level', value: '2' },
            ],
          },
          {
            hint: 'Level 3: room 8. Found Ben! He is 3 ladders below the fork.',
            ...level([], '8', '8'),
            strip: { label: 'frontier', items: ['8'] },
            board: [
              { label: 'looking for', value: '8', tone: 'purple' },
              { label: 'level', value: '3', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Ana to Ben: 5 ladders',
      tone: 'pink',
      body: [
        'Ana climbs [[blue|2]] ladders up to room 1, then [[purple|3]] ladders down to Ben: [[pink|2 + 3 = 5]].',
        'No shorter route exists: any route from 6 to 8 has to pass through room 1, the only room above both.',
      ],
      note: 'If Ana’s room were above Ben’s, the fork would be Ana’s own room, and her count would be 0.',
      scene: {
        ...tree,
        headline: '6 → 2 → 1 → 4 → 7 → 8',
        frames: [
          {
            hint: 'Two ladders up from Ana to the fork, three ladders down to Ben: 5 in all.',
            nodes: {
              '6': 'done',
              '2': 'done',
              '1': 'done',
              '4': 'done',
              '7': 'done',
              '8': 'done',
              '3': 'dim',
              '5': 'dim',
            },
            tones: {
              '6': 'blue',
              '2': 'blue',
              '1': 'pink',
              '4': 'purple',
              '7': 'purple',
              '8': 'purple',
            },
            edges: [
              { from: '2', to: '6', tone: 'blue', style: 'bold' },
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
              { from: '4', to: '7', tone: 'purple', style: 'bold' },
              { from: '7', to: '8', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'fork → 6', value: '2', tone: 'blue' },
              { label: 'fork → 8', value: '3', tone: 'purple' },
              { label: 'distance', value: '5', tone: 'pink' },
            ],
            say: { text: 'distance(6, 8) = 2 + 3 = 5', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
