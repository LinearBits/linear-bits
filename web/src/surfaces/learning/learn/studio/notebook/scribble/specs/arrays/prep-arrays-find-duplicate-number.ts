import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [4, 2, 3, 5, 3, 1] → the repeated value is 3. Runners meet at 1, then at 3. */

const notes = [4, 2, 3, 5, 3, 1];

const hallway: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 4, y: 50 },
    { id: '4', x: 28, y: 50 },
    { id: '3', x: 52, y: 50 },
    { id: '5', x: 73, y: 8 },
    { id: '1', x: 94, y: 50 },
    { id: '2', x: 73, y: 92 },
  ],
  edges: [
    { from: '0', to: '4' },
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '5' },
    { from: '4', to: '3' },
    { from: '5', to: '1' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-duplicate-number',
  title: 'How Find duplicate number works',
  kicker: 'Six lockers, a note in each, and a tortoise racing a hare',
  steps: [
    {
      id: 'story',
      label: 'The lockers',
      title: 'Two notes say the same thing',
      tone: 'teal',
      body: [
        'A hallway has [[teal|six lockers]], numbered 0 to 5. Inside each is a note saying “go to locker k”, where k is between 1 and 5.',
        'Six notes, but only five possible numbers — so some number is written **twice**. Find it, without moving a single note and without a notebook.',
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
        footer: 'Read only: no moving notes, no notebook.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Compare, tally, or follow?',
      tone: 'pink',
      body: [
        'Comparing every pair of notes works, but the checks pile up fast. A tally sheet is quick, but it is a notebook — not allowed.',
        'The clever way uses what the notes **say**: treat each one as an [[orange|arrow]] to another locker, and follow the arrows.',
      ],
      note: 'Six notes → 15 pairs. A thousand notes → almost half a million pairs.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to hunt the repeat',
        cards: [
          {
            title: 'Check pairs',
            lines: ['compare every two', 'notes: 15 checks', 'n × n grows fast'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tally sheet',
            lines: ['tick each number', 'needs n boxes', 'not allowed'],
            value: 'memory',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Follow notes',
            lines: ['walk the arrows', 'find the loop', 'two runners'],
            value: 'fast',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'arrows',
      label: 'Notes are arrows',
      title: 'Every note is an arrow',
      tone: 'blue',
      body: [
        'Draw each note as an arrow from its locker to the locker it names. The repeated number is the locker with [[pink|two arrows coming in]].',
        'In the drawing it is easy to spot. But the code can only read one note at a time — it never sees the whole picture.',
      ],
      note: 'No note says 0, so nothing ever points back at locker 0.',
      scene: {
        ...hallway,
        headline: 'Locker i → the locker its note names',
        frames: [
          {
            hint: 'Six notes, six arrows. Lockers 2 and 4 both point at locker 3.',
            nodes: { '3': 'current' },
            tones: { '3': 'pink' },
            edges: [
              { from: '2', to: '3', tone: 'pink' },
              { from: '4', to: '3', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'loop',
      label: 'The loop',
      title: 'Follow the notes into a loop',
      tone: 'orange',
      body: [
        'Start at locker 0 and keep doing what the notes say. With only six lockers you must eventually visit one **again** — and then you go round and round.',
        'The locker where the [[orange|loop]] begins gets two arrows: one from the path that led in, and one from the end of the loop. That door is the [[pink|repeat]]!',
      ],
      note: 'The repeated number = the door into the loop.',
      scene: {
        ...hallway,
        headline: 'Where does the trail start looping?',
        frames: [
          {
            hint: 'Start at 0 and follow the arrows: 0 → 4 → 3.',
            nodes: { '0': 'visited', '4': 'visited', '3': 'current' },
            edges: [
              { from: '0', to: '4', tone: 'teal' },
              { from: '4', to: '3', tone: 'teal' },
            ],
          },
          {
            hint: 'Keep going: 3 → 5 → 1 → 2 → and back to 3. We are stuck in a loop!',
            nodes: { '0': 'visited', '4': 'visited', '3': 'current' },
            tones: { '5': 'orange', '1': 'orange', '2': 'orange' },
            edges: [
              { from: '0', to: '4', tone: 'teal' },
              { from: '4', to: '3', tone: 'teal' },
              { from: '3', to: '5', tone: 'orange' },
              { from: '5', to: '1', tone: 'orange' },
              { from: '1', to: '2', tone: 'orange' },
              { from: '2', to: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Locker 3 is the door: one arrow in from the path, one from inside the loop.',
            nodes: { '3': 'current' },
            tones: { '3': 'pink', '5': 'orange', '1': 'orange', '2': 'orange' },
            edges: [
              { from: '4', to: '3', tone: 'teal' },
              { from: '2', to: '3', tone: 'orange' },
            ],
            say: { text: 'the door into the loop = the repeat', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'race',
      label: 'Tortoise and hare',
      title: 'A tortoise and a hare',
      tone: 'green',
      body: [
        'We can’t see where the loop starts, so send two runners: a [[green|tortoise]] that reads one note per move, and a [[purple|hare]] that reads two.',
        'Once both are inside the loop, the hare gains one locker every move, so it **must** catch the tortoise somewhere inside it.',
      ],
      note: 'They met at locker 1 — inside the loop, but not the door. One more trick to go.',
      scene: {
        ...hallway,
        headline: 'Tortoise: 1 note a move. Hare: 2 notes.',
        frames: [
          {
            hint: 'Both runners start at locker 0.',
            tones: { '0': 'green' },
            tags: { '0': 'both' },
            board: [
              { label: 'slow', value: '0', tone: 'green' },
              { label: 'fast', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'First move: the tortoise reads one note (0 → 4), the hare two (0 → 4 → 3).',
            tones: { '4': 'green', '3': 'purple' },
            tags: { '4': 'slow', '3': 'fast' },
            edges: [
              { from: '0', to: '4', tone: 'green' },
              { from: '4', to: '3', tone: 'purple' },
            ],
            board: [
              { label: 'slow', value: '4', tone: 'green' },
              { label: 'fast', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'Not together yet. Tortoise 4 → 3. Hare 3 → 5 → 1.',
            tones: { '3': 'green', '1': 'purple' },
            tags: { '3': 'slow', '1': 'fast' },
            edges: [
              { from: '4', to: '3', tone: 'green' },
              { from: '3', to: '5', tone: 'purple' },
              { from: '5', to: '1', tone: 'purple' },
            ],
            board: [
              { label: 'slow', value: '3', tone: 'green' },
              { label: 'fast', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'Tortoise 3 → 5. Hare 1 → 2 → 3 — it is lapping the loop.',
            tones: { '5': 'green', '3': 'purple' },
            tags: { '5': 'slow', '3': 'fast' },
            edges: [
              { from: '3', to: '5', tone: 'green' },
              { from: '1', to: '2', tone: 'purple' },
              { from: '2', to: '3', tone: 'purple' },
            ],
            board: [
              { label: 'slow', value: '5', tone: 'green' },
              { label: 'fast', value: '3', tone: 'purple' },
            ],
          },
          {
            hint: 'Tortoise 5 → 1. Hare 3 → 5 → 1. They meet at locker 1!',
            nodes: { '1': 'current' },
            tones: { '1': 'green' },
            tags: { '1': 'both' },
            edges: [
              { from: '3', to: '5', tone: 'purple' },
              { from: '5', to: '1', tone: 'green' },
            ],
            board: [
              { label: 'slow', value: '1', tone: 'green' },
              { label: 'fast', value: '1', tone: 'purple' },
            ],
            say: { text: 'slow == fast: we are inside the loop', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'find-door',
      label: 'Find the door',
      title: 'Same speed, meet at the door',
      tone: 'purple',
      body: [
        'Send the tortoise back to locker 0 and leave the hare at the meeting spot. Now **both** read just one note per move.',
        'The magic fact: locker 0 is as many moves from the door as the meeting spot is, going forward round the loop (give or take whole laps). So they reach the door [[pink|together]].',
      ],
      note: 'Here: 0 → 4 → 3 is 2 hops, and 1 → 2 → 3 is 2 hops too.',
      scene: {
        ...hallway,
        headline: 'Both runners now read one note a move',
        frames: [
          {
            hint: 'Tortoise back to locker 0. The hare stays at locker 1.',
            tones: { '0': 'green', '1': 'purple' },
            tags: { '0': 'slow', '1': 'fast' },
            board: [
              { label: 'slow', value: '0', tone: 'green' },
              { label: 'fast', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'One note each: tortoise 0 → 4, hare 1 → 2.',
            tones: { '4': 'green', '2': 'purple' },
            tags: { '4': 'slow', '2': 'fast' },
            edges: [
              { from: '0', to: '4', tone: 'green' },
              { from: '1', to: '2', tone: 'purple' },
            ],
            board: [
              { label: 'slow', value: '4', tone: 'green' },
              { label: 'fast', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: 'Tortoise 4 → 3, hare 2 → 3. They meet at the door: locker 3!',
            nodes: { '3': 'current' },
            tones: { '3': 'pink' },
            tags: { '3': 'both' },
            edges: [
              { from: '4', to: '3', tone: 'green' },
              { from: '2', to: '3', tone: 'purple' },
            ],
            board: [
              { label: 'slow', value: '3', tone: 'green' },
              { label: 'fast', value: '3', tone: 'purple' },
            ],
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
        'The runners stopped at locker 3, so the answer is [[pink|3]]. Check the notes: lockers 2 and 4 both say “go to 3”.',
        'No note was moved, and the runners only ever remembered **two** locker numbers.',
      ],
      note: 'Answer: 3.',
      scene: {
        kind: 'array',
        headline: 'Two notes point at locker 3',
        rows: [{ label: 'notes', values: notes }],
        frames: [
          {
            hint: 'Locker 2 says 3, and locker 4 says 3. The repeat is 3.',
            marks: [
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 3, tone: 'pink', style: 'fill' },
            ],
            hops: [
              { from: 2, to: 3, tone: 'pink', label: 'go to 3' },
              { from: 4, to: 3, tone: 'pink', label: 'go to 3' },
            ],
            board: [{ label: 'answer', value: '3', tone: 'pink' }],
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
        'nums[x] means “read the note in locker x”. Two loops: one race to meet inside the loop, one walk to find the door.',
      ],
      note: 'The array is only read, never changed, and just two numbers are kept.',
      scene: {
        kind: 'code',
        code: 'func findDuplicateNumber(nums []int) int {\n\tslow, fast := nums[0], nums[nums[0]]\n\tfor slow != fast {\n\t\tslow = nums[slow]\n\t\tfast = nums[nums[fast]]\n\t}\n\tslow = 0\n\tfor slow != fast {\n\t\tslow = nums[slow]\n\t\tfast = nums[fast]\n\t}\n\treturn slow\n}\n',
        notes: [
          {
            match: 'slow, fast := nums[0], nums[nums[0]]',
            note: 'first move: 1 note for slow, 2 for fast',
            tone: 'green',
            role: 'setup',
            why: 'Both runners start from locker 0 already one move in: the tortoise at 4, the hare at 3.',
          },
          {
            match: 'for slow != fast',
            note: 'race until they meet in the loop',
            tone: 'orange',
            role: 'loop',
            why: 'Inside the loop the hare gains one locker per move, so it **must** catch the tortoise — here at locker 1.',
          },
          {
            match: 'slow = nums[slow]',
            note: 'tortoise reads one note',
            tone: 'green',
            role: 'move',
            why: 'One note per move: the slow runner.',
          },
          {
            match: 'fast = nums[nums[fast]]',
            note: 'hare reads two notes',
            tone: 'purple',
            role: 'move',
            why: 'Two notes per move is what lets the hare lap the tortoise inside the loop.',
          },
          {
            match: 'slow = 0',
            note: 'tortoise back to locker 0',
            tone: 'green',
            role: 'move',
            why: 'Locker 0 is as far from the loop’s door as the meeting spot is, going round — so a fair race ends at the door.',
          },
          {
            match: 'for slow != fast',
            note: 'walk until they meet at the door',
            tone: 'pink',
            role: 'loop',
            why: 'The door of the loop is the locker with two arrows in — the repeated number. They meet there, at 3.',
          },
          {
            match: 'slow = nums[slow]',
            note: 'one note each now…',
            tone: 'green',
            role: 'move',
            why: 'Same speed now, so they arrive at the door together.',
          },
          {
            match: 'fast = nums[fast]',
            note: '…the hare slows down too',
            tone: 'purple',
            role: 'move',
            why: 'The hare reads only one note from here on.',
          },
          {
            match: 'return slow',
            note: 'the door = the repeated number',
            tone: 'pink',
            role: 'result',
            why: 'Lockers 2 and 4 both say “go to 3”, and the runners stop on 3.',
          },
        ],
        cost: {
          time: 'each runner takes about n steps → O(n)',
          space: 'just two locker numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
