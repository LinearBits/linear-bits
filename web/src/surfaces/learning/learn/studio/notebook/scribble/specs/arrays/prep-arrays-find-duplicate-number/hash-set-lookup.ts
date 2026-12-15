import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [4, 2, 3, 5, 3, 1] → 3, same as the main way.
 * Read the notes in order, asking the notebook (a hash set) first:
 *   4 new → {4}; 2 new → {4, 2}; 3 new → {4, 2, 3}; 5 new → {4, 2, 3, 5};
 *   3 already seen → return 3 (locker 5's note is never read).
 */

const notes = [4, 2, 3, 5, 3, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-duplicate-number',
  solution: {
    approachId: 'hash-set-lookup',
    label: 'Hash set lookup',
    file: 'variants/hash-set.go',
  },
  title: 'Find the repeat with a notebook',
  kicker: 'Six lockers, a note in each, and a notebook of numbers already read',
  steps: [
    {
      id: 'story',
      label: 'The lockers',
      title: 'Two notes say the same thing',
      tone: 'teal',
      body: [
        'A hallway has [[teal|six lockers]], numbered 0 to 5. Inside each is a note saying “go to locker k”, where k is between 1 and 5.',
        'Six notes, but only five possible numbers — so some number is written **twice**. Find it without moving a single note.',
      ],
      note: 'The notes say 4, 2, 3, 5, 3, 1: locker 0 says “go to 4”, locker 1 says “go to 2”, and so on.',
      scene: {
        kind: 'story',
        headline: 'Which number is on two notes?',
        props: [
          { icon: 'door', label: 'Six lockers', sub: 'numbered 0 to 5', tone: 'teal', badge: '6' },
          { icon: 'letters', label: 'A note in each', sub: '“go to locker k”', tone: 'orange' },
          { icon: 'magnifier', label: 'One repeat', sub: 'which number?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'open', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No moving notes — but this time we may keep a notebook.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two runners, or a notebook?',
      tone: 'pink',
      body: [
        'The main way treats each note as an arrow and sends a tortoise and a hare round the loop. It remembers just two locker numbers.',
        'This way is plainer: read the notes in order and [[green|write each number down]]. The first number that is already written is the repeat. Both take about n steps, but the notebook can grow to [[orange|n numbers]].',
      ],
      note: 'Easy to get right — at the price of the notebook the main way avoids.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to hunt the repeat',
        cards: [
          {
            title: 'Follow notes',
            lines: ['walk the arrows', 'two runners meet', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Notebook',
            lines: ['read notes in order', 'write each number down', 'stop at one seen before'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook.',
      },
    },
    {
      id: 'idea',
      label: 'Seen it before?',
      title: 'The first number you read twice',
      tone: 'orange',
      body: [
        'Only one number repeats. So if you read the notes from the left, the first note whose number you have [[orange|already read]] must be the repeat.',
        'The notebook is a **hash set**: ask it “is 3 written down?” and it answers in one look, without reading the whole list.',
      ],
      note: 'Ask first, then write — never the other way round.',
      scene: {
        kind: 'array',
        headline: 'The second 3 is the first number read twice',
        rows: [{ label: 'notes', values: notes }],
        frames: [
          {
            hint: 'Lockers 2 and 4 both say 3. Reading left to right, the second 3 is the first repeat.',
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
            ],
            say: { text: 'remember what you have read', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read and write',
      title: 'Ask, then write it down',
      tone: 'green',
      body: [
        'Open the lockers in order. For each note, ask the notebook: [[orange|seen it?]] No — write the number down and move on. Yes — that is the repeat, stop.',
      ],
      note: 'The notebook is a set: it holds each number once, in no special order.',
      scene: {
        kind: 'array',
        headline: 'Is this number in the notebook yet?',
        rows: [{ label: 'notes', values: notes }],
        frames: [
          {
            hint: 'The notebook starts empty.',
            strip: { label: 'notebook', items: [] },
            board: [{ label: 'seen', value: 'nothing yet', tone: 'green' }],
          },
          {
            hint: 'Locker 0 says 4. Seen 4? No — write 4 down.',
            pointers: [{ at: 0, label: 'value', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'notebook', items: ['4'] },
            board: [{ label: 'seen 4?', value: 'no → write it', tone: 'green' }],
          },
          {
            hint: 'Locker 1 says 2. Seen 2? No — write 2 down.',
            pointers: [{ at: 1, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['4', '2'] },
            board: [{ label: 'seen 2?', value: 'no → write it', tone: 'green' }],
          },
          {
            hint: 'Locker 2 says 3. Seen 3? No — write 3 down.',
            pointers: [{ at: 2, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['4', '2', '3'] },
            board: [{ label: 'seen 3?', value: 'no → write it', tone: 'green' }],
          },
          {
            hint: 'Locker 3 says 5. Seen 5? No — write 5 down.',
            pointers: [{ at: 3, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'notebook', items: ['4', '2', '3', '5'] },
            board: [{ label: 'seen 5?', value: 'no → write it', tone: 'green' }],
          },
          {
            hint: 'Locker 4 says 3. Seen 3? Yes — it is already in the notebook. Stop!',
            pointers: [{ at: 4, label: 'value', tone: 'pink' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'ring' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 4, to: 2, tone: 'pink', label: 'seen' }],
            strip: { label: 'notebook', items: ['4', '2', '3', '5'] },
            board: [{ label: 'seen 3?', value: 'yes → return 3', tone: 'pink' }],
            say: { text: 'return 3', tone: 'pink' },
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
        'The walk stopped at locker 4, so the answer is [[pink|3]] — the same door the runners found. Lockers 2 and 4 both say “go to 3”.',
        'Locker 5 was never even opened: the walk stops at the first repeat.',
      ],
      note: 'Answer: 3. Five notes read, four numbers written down.',
      scene: {
        kind: 'array',
        headline: 'Two notes say 3',
        rows: [{ label: 'notes', values: notes }],
        frames: [
          {
            hint: 'Locker 2 says 3 and locker 4 says 3. Locker 5 was never opened.',
            marks: [
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'answer', value: '3', tone: 'pink' },
              { label: 'notes read', value: '5 of 6', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How big a notebook',
      title: 'The notebook can fill up',
      tone: 'purple',
      body: [
        'Each note costs one look in the notebook, so the walk is O(n) — as fast as the runners.',
        'But every new number gets written down. The repeat could be the very last note, so the notebook may hold almost every number before the walk stops.',
      ],
      note: 'The two runners never write anything down: they keep just two locker numbers.',
      scene: {
        kind: 'growth',
        headline: 'Most numbers the notebook may hold',
        rows: [
          { left: '6 lockers', right: 'up to 5 numbers' },
          { left: '1,000 lockers', right: 'up to 999 numbers' },
          { left: '1 million', right: 'up to 999,999' },
        ],
        mood: 'worried',
        footer: 'Tortoise and hare: always two numbers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'seen is the notebook: a Go map used as a set, so only the keys matter. Each note is checked first, then written down.',
      ],
      note: 'The notes (nums) are only read, never changed.',
      scene: {
        kind: 'code',
        code: 'func findDuplicateNumber(nums []int) int {\n\tseen := make(map[int]struct{}, len(nums))\n\tfor _, value := range nums {\n\t\tif _, exists := seen[value]; exists {\n\t\t\treturn value\n\t\t}\n\t\tseen[value] = struct{}{}\n\t}\n\treturn 0\n}\n',
        notes: [
          {
            match: 'seen := make(map[int]struct{}',
            note: 'the notebook: an empty set',
            tone: 'green',
            role: 'setup',
            why: 'An empty struct takes no space, so the map is a pure set — but it may grow to n numbers, unlike the two runners.',
          },
          {
            match: 'for _, value := range nums',
            note: 'read the notes in order',
            tone: 'teal',
            role: 'loop',
            why: 'Reading left to right means the first number met twice is the repeat.',
          },
          {
            match: 'if _, exists := seen[value]; exists',
            note: 'seen this number before?',
            tone: 'orange',
            role: 'lookup',
            why: 'A set answers "is 3 written down?" in one look, so each note costs O(1).',
          },
          {
            match: 'return value',
            note: 'yes: that is the repeat',
            tone: 'pink',
            role: 'result',
            why: 'Only one number repeats, so the first hit — 3 at locker 4 — is the answer, and locker 5 is never read.',
          },
          {
            match: 'seen[value] = struct{}{}',
            note: 'no: write it down',
            tone: 'green',
            role: 'store',
            why: 'Writing it after the check means a number only matches a copy from an **earlier** locker.',
          },
          {
            match: 'return 0',
            note: 'never reached: a repeat always exists',
            tone: 'red',
            role: 'result',
            why: 'Six notes with only five numbers guarantee a repeat; Go still needs a return at the end.',
          },
        ],
        cost: {
          time: 'one walk, one notebook look per note → O(n)',
          space: 'the notebook may hold up to n numbers → O(n)',
        },
      },
    },
  ],
};

export default spec;
