import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-8-merging-communities/iterative-rank-union-findPart2';
import {
  allBlue,
  arrow,
  withArrows,
} from '../_parts/imp-8-merging-communities/iterative-rank-union-findShared';

/*
 * Example: the main explainer's 8 messages plus one extra, Q 2, so the two-loop Find
 * has a two-hop chain to flatten (on the original 8 every Find is at most one hop):
 * n = 5, M 1 2, M 2 3, Q 3, M 1 3, M 4 5, M 5 1, Q 4, Q 5, Q 2 → prints 3, 5, 5, 5.
 * Traced: M 1 2 tie (rank 0) → 2 → 1, rank[1] = 1 · M 2 3 → 3 → 1 · Q 3 → 3 · M 1 3 same
 * · M 4 5 tie → 5 → 4, rank[4] = 1 · M 5 1: roots 4 and 1 tie at rank 1 → 1 → 4,
 * size[4] = 5, rank[4] = 2 · Q 4 → 5 · Q 5 (5 → 4) → 5 · Q 2: path 2 → 1 → 4, 2 repointed
 * to 4 → 5. (The main way's size rule would have sent 4 → 1 instead.)
 */

const blueLines = [
  { from: '1', to: '2', tone: 'blue' },
  { from: '2', to: '3', tone: 'blue' },
] as const;

const merged = [
  ...blueLines,
  { from: '4', to: '5', tone: 'blue' },
  { from: '1', to: '5', tone: 'blue' },
] as const;

const spec: ScribbleSpec = {
  itemId: 'imp-8-merging-communities',
  solution: {
    approachId: 'iterative-rank-union-find',
    label: 'Iterative rank union-find',
    file: 'variants/iterative-rank-union-find.go',
  },
  title: 'Merging Communities by captain rank',
  kicker: 'Captains with ranks, and a two-loop climb that flattens the arrows',
  steps: [
    {
      id: 'story',
      label: 'The group chats',
      title: 'Merge chats, count members',
      tone: 'teal',
      body: [
        'Five friends each start in their **own** group chat. Two kinds of messages arrive:',
        '[[blue|M i j]] — merge the chats of friends i and j into one. [[pink|Q i]] — print how many people are in i’s chat right now.',
      ],
      note: 'Today’s list: M 1 2, M 2 3, Q 3, M 1 3, M 4 5, M 5 1, Q 4, Q 5 — plus one extra at the end, Q 2.',
      scene: {
        kind: 'story',
        headline: 'Nine messages to handle, in order',
        props: [
          { icon: 'phone', label: '5 friends', sub: 'one chat each', tone: 'teal' },
          { icon: 'puzzle', label: 'M i j', sub: 'merge two chats', tone: 'blue' },
          { icon: 'magnifier', label: 'Q i', sub: 'how many in it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time the captains compare ranks, not headcounts.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Headcount, or rank?',
      tone: 'pink',
      body: [
        'The main way gives every chat a [[purple|captain]] with a headcount. On a merge the **smaller** chat’s captain points to the bigger one’s, and Find calls itself to point everyone straight at their captain.',
        'This way keeps a [[green|rank]] too, and the **lower rank** joins the higher. Find is two plain loops: climb to the captain, then walk the path again and repoint it.',
      ],
      note: 'Both are almost instant per message. The loops never pile up calls, even on a very long chain of arrows.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the new captain',
        cards: [
          {
            title: 'By headcount',
            lines: ['smaller chat joins bigger', 'Find calls itself', 'the main way'],
            value: 'α(n) each',
            tone: 'purple',
            icon: 'crown',
          },
          {
            title: 'By rank',
            lines: [
              'lower rank joins higher',
              'Find: two loops, no calls',
              'headcounts just add up',
            ],
            value: 'α(n) each',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Same answers, same speed. Here we follow rank.',
      },
    },
    {
      id: 'rank',
      label: 'What rank means',
      title: 'Rank decides who stays captain',
      tone: 'purple',
      body: [
        'Every friend starts with rank 0. A captain’s rank is a promise: no arrow chain under it is longer than its rank.',
        'Merging under the [[green|higher rank]] keeps that promise without making anything longer. Only a **tie** makes a taller pile, so only then does the new captain’s rank go up by 1.',
      ],
      note: 'The headcount still adds up on every merge. It just doesn’t decide who leads.',
      scene: {
        kind: 'cards',
        headline: 'Merging two captains',
        cards: [
          {
            title: 'Ranks differ',
            lines: ['lower rank points', 'to the higher one', 'ranks stay the same'],
            value: 'rank +0',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Ranks tie',
            lines: ['second points to first', 'first stays captain', 'its rank grows'],
            value: 'rank +1',
            tone: 'purple',
            icon: 'crown',
            wins: true,
          },
        ],
        footer: 'In M i j, “first” is i’s captain and “second” is j’s.',
      },
    },
    {
      id: 'messages',
      label: 'Handle the messages',
      title: 'Handle the messages one by one',
      tone: 'green',
      body: [
        'Tags on captains read **headcount · rank**: 3·r1 means 3 people, rank 1. Purple arrows point toward the captain; colours show who shares a chat.',
        'A **Q** climbs the arrows to the captain and reads its headcount.',
      ],
      note: 'Watch M 5 1: the 3-person chat joins the 2-person one, because the ranks tie.',
      scene: {
        ...withArrows(['2', '1'], ['3', '1'], ['5', '4'], ['1', '4'], ['2', '4']),
        headline: 'Captain tags: headcount · rank',
        frames: [
          {
            hint: 'Start: five chats of 1, every captain rank 0.',
            tags: { '1': '1·r0', '2': '1·r0', '3': '1·r0', '4': '1·r0', '5': '1·r0' },
            board: [{ label: 'printed', value: 'nothing yet', tone: 'pink' }],
          },
          {
            hint: 'M 1 2: captains 1 and 2 tie at rank 0. 2 points to 1; 1 now has 2 people, rank 1.',
            tones: { '1': 'blue', '2': 'blue' },
            tags: { '1': '2·r1', '3': '1·r0', '4': '1·r0', '5': '1·r0' },
            edges: [{ from: '1', to: '2', tone: 'blue' }, arrow('2', '1')],
            board: [
              { label: 'message', value: 'M 1 2', tone: 'blue' },
              { label: 'printed', value: 'nothing yet', tone: 'pink' },
            ],
          },
          {
            hint: 'M 2 3: 2’s captain is 1 (rank 1); 3 is rank 0. Lower joins higher: 3 → 1. Rank stays 1.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3·r1', '4': '1·r0', '5': '1·r0' },
            edges: [...blueLines, arrow('2', '1'), arrow('3', '1')],
            board: [
              { label: 'message', value: 'M 2 3', tone: 'blue' },
              { label: 'printed', value: 'nothing yet', tone: 'pink' },
            ],
          },
          {
            hint: 'Q 3: climb 3 → 1. Captain 1 has 3 people — print 3.',
            nodes: { '3': 'current', '1': 'frontier' },
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3·r1', '4': '1·r0', '5': '1·r0' },
            edges: [...blueLines, arrow('2', '1'), arrow('3', '1')],
            board: [
              { label: 'message', value: 'Q 3', tone: 'pink' },
              { label: 'printed', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'M 1 3: both captains are 1 — already one chat. Nothing changes.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue' },
            tags: { '1': '3·r1', '4': '1·r0', '5': '1·r0' },
            edges: [
              ...blueLines,
              arrow('2', '1'),
              arrow('3', '1'),
              { from: '1', to: '3', tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'message', value: 'M 1 3', tone: 'blue' },
              { label: 'printed', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'M 4 5: a tie at rank 0. 5 points to 4; 4 has 2 people, rank 1.',
            tones: { '1': 'blue', '2': 'blue', '3': 'blue', '4': 'orange', '5': 'orange' },
            tags: { '1': '3·r1', '4': '2·r1' },
            edges: [
              ...blueLines,
              { from: '4', to: '5', tone: 'orange' },
              arrow('2', '1'),
              arrow('3', '1'),
              arrow('5', '4'),
            ],
            board: [
              { label: 'message', value: 'M 4 5', tone: 'blue' },
              { label: 'printed', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'M 5 1: captains 4 and 1 tie at rank 1. First one wins: 1 → 4. 5 people, rank 2.',
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('5', '4'), arrow('1', '4')],
            board: [
              { label: 'message', value: 'M 5 1', tone: 'blue' },
              { label: 'printed', value: '3', tone: 'pink' },
            ],
            say: { text: 'a tie: the bigger chat joins the smaller', tone: 'purple' },
          },
          {
            hint: 'Q 4: 4 is its own captain. 5 people — print 5.',
            nodes: { '4': 'current' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('5', '4'), arrow('1', '4')],
            board: [
              { label: 'message', value: 'Q 4', tone: 'pink' },
              { label: 'printed', value: '3 5', tone: 'pink' },
            ],
          },
          {
            hint: 'Q 5: climb 5 → 4, one hop. Print 5.',
            nodes: { '5': 'current', '4': 'frontier' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [...merged, arrow('2', '1'), arrow('3', '1'), arrow('5', '4'), arrow('1', '4')],
            board: [
              { label: 'message', value: 'Q 5', tone: 'pink' },
              { label: 'printed', value: '3 5 5', tone: 'pink' },
            ],
          },
          {
            hint: 'Q 2: climb 2 → 1 → 4, two hops. Print 5 — and 2 gets an arrow straight to 4.',
            nodes: { '2': 'current', '4': 'frontier' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [...merged, arrow('3', '1'), arrow('5', '4'), arrow('1', '4'), arrow('2', '4')],
            board: [
              { label: 'message', value: 'Q 2', tone: 'pink' },
              { label: 'printed', value: '3 5 5 5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-loops',
      label: 'Two-loop Find',
      title: 'Climb, then repoint',
      tone: 'orange',
      body: [
        'Find(2) uses two plain loops. **Loop 1** climbs the arrows until it reaches a friend who points to themself: the captain.',
        '**Loop 2** walks the same path again from 2 and points each friend on it [[orange|straight at the captain]]. That is path compression, with no function calling itself.',
      ],
      note: 'Next time anyone asks about 2, it is one hop.',
      scene: {
        ...withArrows(['2', '1'], ['3', '1'], ['5', '4'], ['1', '4'], ['2', '4']),
        headline: 'Find(2) after all the merges',
        frames: [
          {
            hint: 'Loop 1: 2 → 1 → 4. 4 points to itself, so 4 is the captain.',
            nodes: { '2': 'current', '1': 'visited', '4': 'frontier' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [
              { from: '2', to: '1', tone: 'orange' },
              { from: '1', to: '4', tone: 'orange' },
              arrow('3', '1'),
              arrow('5', '4'),
            ],
            board: [{ label: 'root', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Loop 2, at 2: remember its old arrow (to 1), then point 2 straight at 4.',
            nodes: { '2': 'current', '4': 'frontier' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [
              { from: '2', to: '4', tone: 'orange' },
              arrow('1', '4'),
              arrow('3', '1'),
              arrow('5', '4'),
            ],
            board: [
              { label: 'root', value: '4', tone: 'orange' },
              { label: 'x', value: '2 → next 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Loop 2, at 1: it already points at 4. Then x reaches 4 and the loop ends.',
            nodes: { '1': 'current', '4': 'frontier' },
            tones: allBlue,
            tags: { '4': '5·r2' },
            edges: [
              { from: '1', to: '4', tone: 'orange' },
              arrow('2', '4'),
              arrow('3', '1'),
              arrow('5', '4'),
            ],
            board: [
              { label: 'root', value: '4', tone: 'orange' },
              { label: 'x', value: '1 → next 4', tone: 'purple' },
            ],
            say: { text: '2 is now one hop from its captain', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'other-captain',
      label: 'A different captain',
      title: 'Same chats, a different captain',
      tone: 'blue',
      body: [
        'At M 5 1 the headcount rule (the main way) makes captain 4’s chat of 2 join captain 1’s chat of 3, so 1 leads.',
        'The rank rule sees a tie — rank 1 and rank 1 — and keeps the first captain, 4. The chat is the same five friends either way, so every Q prints the same number.',
      ],
      note: 'Captain 1 still holds an old headcount of 3, but nobody reads it any more: only captains’ counts matter.',
      scene: {
        kind: 'cards',
        headline: 'After M 5 1',
        cards: [
          {
            title: 'By headcount',
            lines: ['2 people join 3', '4 → 1', 'captain 1, 5 people'],
            value: 'captain 1',
            tone: 'purple',
            icon: 'crown',
          },
          {
            title: 'By rank',
            lines: ['rank 1 ties rank 1', '1 → 4', 'captain 4, 5 people'],
            value: 'captain 4',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Different arrows, same chats, same answers.',
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
