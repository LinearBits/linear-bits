import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Examples: [2, 3, 0, 1, 4] → true (reach ends at 8); [3, 2, 1, 0, 4] → false (reach stuck at 3). */

const yes = [2, 3, 0, 1, 4];
const no = [3, 2, 1, 0, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-jump-game',
  title: 'How Jump game works',
  kicker: 'Stepping stones across a river, and how far you could possibly get',
  steps: [
    {
      id: 'story',
      label: 'The river',
      title: 'Can you cross the river?',
      tone: 'teal',
      body: [
        'You are crossing a river on a row of [[teal|stepping stones]]. Each stone has a number painted on it: the **longest** jump you can make from there. Shorter jumps are fine too.',
        'You start on stone 0. Can you reach the [[pink|last stone]]?',
      ],
      note: 'A stone with 0 on it is a dead end — you can’t jump off it at all.',
      scene: {
        kind: 'story',
        headline: 'Stones 2 3 0 1 4 — can you reach the end?',
        props: [
          { icon: 'person', label: 'You', sub: 'on stone 0', tone: 'teal' },
          { icon: 'water', label: 'Stepping stones', sub: '2 3 0 1 4', tone: 'blue' },
          { icon: 'flag', label: 'Last stone', sub: 'can you get there?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'jump', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Try every jump?',
      tone: 'pink',
      body: [
        'The obvious way: from each stone, try every jump length, then every jump from there… The routes branch like a tree and pile up fast.',
        'The smart way never chooses a jump. It just tracks the [[orange|furthest stone]] you could possibly reach.',
      ],
      note: 'We don’t need the route — only whether one exists.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to cross',
        cards: [
          {
            title: 'Try every jump',
            lines: ['from each stone, try', 'every jump length…', 'routes branch like a tree'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Furthest reach',
            lines: ['walk stone by stone', 'remember the furthest', 'stone you could reach'],
            value: '1 walk',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'reach',
      label: 'The reach',
      title: 'How far could you get?',
      tone: 'orange',
      body: [
        'Call it the [[orange|reach]]: the furthest stone you could land on so far. Every stone up to the reach can be stood on — you can always jump shorter.',
        'Standing on stone i with number nums[i], you can get as far as **i + nums[i]**. If that beats the reach, stretch the reach.',
      ],
      note: 'reach = max(reach, i + nums[i])',
      scene: {
        kind: 'array',
        headline: 'From stone 1, a jump of up to 3',
        rows: [{ label: 'stones', values: yes }],
        frames: [
          {
            hint: 'Stone 1 says 3: you can land on any stone up to 1 + 3 = 4.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'ring' },
            ],
            hops: [
              { from: 1, to: 2, tone: 'orange' },
              { from: 1, to: 3, tone: 'orange' },
              { from: 1, to: 4, tone: 'orange', label: 'up to 4' },
            ],
            board: [{ label: 'i + nums[i]', value: '1 + 3 = 4', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'walk-yes',
      label: 'Stones 2 3 0 1 4',
      title: 'Walk the stones, stretch the reach',
      tone: 'green',
      body: [
        'Walk the stones left to right, but only stones you can stand on — that is, up to the reach. At each one, try to stretch the [[orange|reach]].',
        'Watch the 0 on stone 2: on its own it is a trap, but the reach already jumps right past it.',
      ],
      note: 'The code doesn’t stop early: it keeps walking while i ≤ reach.',
      scene: {
        kind: 'array',
        headline: 'Shaded = stones you can reach',
        rows: [{ label: 'stones', values: yes }],
        frames: [
          {
            hint: 'Stone 0: 0 + 2 = 2. The reach stretches to stone 2.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 2, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            hops: [{ from: 0, to: 2, tone: 'orange', label: '+2' }],
            board: [{ label: 'reach', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Stone 1: 1 + 3 = 4 beats 2. The reach covers the last stone already!',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 4, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'fill' }],
            hops: [{ from: 1, to: 4, tone: 'orange', label: '+3' }],
            board: [{ label: 'reach', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Stone 2 says 0: 2 + 0 = 2. No better — the reach stays 4.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 4, label: 'reach', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'reach', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Stone 3: 3 + 1 = 4. No better.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 4, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'fill' }],
            hops: [{ from: 3, to: 4, tone: 'orange', label: '+1' }],
            board: [{ label: 'reach', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Stone 4: 4 + 4 = 8, way past the river. No stones left — stop.',
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 5, label: 'reach', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'reach', value: '8', tone: 'orange' },
              { label: 'last stone', value: '4', tone: 'pink' },
            ],
            say: { text: 'reach 8 ≥ 4 → true', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-no',
      label: 'Stones 3 2 1 0 4',
      title: 'When the reach gets stuck',
      tone: 'red',
      body: [
        'Now try stones 3, 2, 1, 0, 4. Every jump you could make lands on stone 3 or before — and stone 3 says [[red|0]].',
        'The walk stops when the next stone is **beyond** the reach: you can’t even stand on it, let alone jump from it.',
      ],
      note: 'Loop rule: keep going only while i ≤ reach.',
      scene: {
        kind: 'array',
        headline: 'Shaded = stones you can reach',
        rows: [{ label: 'stones', values: no }],
        frames: [
          {
            hint: 'Stone 0: 0 + 3 = 3. The reach stretches to stone 3.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            hops: [{ from: 0, to: 3, tone: 'orange', label: '+3' }],
            board: [{ label: 'reach', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Stone 1: 1 + 2 = 3. No better.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 3, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            hops: [{ from: 1, to: 3, tone: 'orange', label: '+2' }],
            board: [{ label: 'reach', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Stone 2: 2 + 1 = 3. No better — every road leads to stone 3…',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'reach', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            hops: [{ from: 2, to: 3, tone: 'orange', label: '+1' }],
            board: [{ label: 'reach', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Stone 3 says 0: 3 + 0 = 3. The reach is stuck at 3.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 3, label: 'reach', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'reach', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Next is stone 4, but 4 > reach 3: you can’t stand there. The walk stops.',
            marks: [
              { from: 0, to: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'reach', value: '3', tone: 'orange' },
              { label: 'last stone', value: '4', tone: 'pink' },
            ],
            say: { text: 'reach 3 < 4 → false', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'Read the answers',
      tone: 'pink',
      body: [
        'At the end, one question: did the reach cover the [[pink|last stone]]? For 2 3 0 1 4 it hit 8, so **true**. For 3 2 1 0 4 it got stuck at 3, so **false**.',
      ],
      note: 'Answer: reach ≥ last index.',
      scene: {
        kind: 'cards',
        headline: 'Did the reach cover the last stone?',
        cards: [
          {
            title: '2 3 0 1 4',
            lines: ['reach grew 2 → 4 → 8', 'jumped over the 0', '8 ≥ 4'],
            value: 'true',
            tone: 'green',
            icon: 'flag',
          },
          {
            title: '3 2 1 0 4',
            lines: ['reach stuck at 3', 'every jump lands ≤ 3', '3 < 4'],
            value: 'false',
            tone: 'red',
            icon: 'water',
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
        'One number, the reach, and one loop that only visits stones you can actually stand on.',
      ],
      note: 'No route is ever built — just the furthest stone so far.',
      scene: {
        kind: 'code',
        code: 'func jumpGame(nums []int) bool {\n\treach := 0\n\tfor i := 0; i <= reach && i < len(nums); i++ {\n\t\tif i+nums[i] > reach {\n\t\t\treach = i + nums[i]\n\t\t}\n\t}\n\treturn reach >= len(nums)-1\n}\n',
        notes: [
          {
            match: 'reach := 0',
            note: 'start: you can only stand on stone 0',
            tone: 'orange',
            role: 'setup',
            why: 'Before any jump, the furthest stone you can stand on is the one you start on.',
          },
          {
            match: 'i <= reach',
            note: 'only stones you can stand on',
            tone: 'blue',
            role: 'loop',
            why: 'A stone beyond the reach can’t be stood on, so the walk stops there — the stuck case, 3 2 1 0 4.',
          },
          {
            match: 'if i+nums[i] > reach',
            note: 'can this stone stretch the reach?',
            tone: 'orange',
            role: 'compare',
            why: 'From stone i you can land anywhere up to i + nums[i]; only a bigger number matters.',
          },
          {
            match: 'reach = i + nums[i]',
            note: 'stretch it',
            tone: 'orange',
            role: 'update',
            why: 'Shorter jumps are always allowed, so every stone up to the new reach is now standable.',
          },
          {
            match: 'return reach >= len(nums)-1',
            note: 'did the reach cover the last stone?',
            tone: 'pink',
            role: 'result',
            why: '2 3 0 1 4 reaches 8 → true; 3 2 1 0 4 stays stuck at 3 → false.',
          },
        ],
        cost: {
          time: 'each stone visited at most once → O(n)',
          space: 'one number, the reach → O(1)',
        },
      },
    },
  ],
};

export default spec;
