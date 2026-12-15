import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 6 stairs → 13.
 * The Go variant, run instrumented (stack = calls still waiting):
 *   ask 6 → ask 5 → ask 4 → ask 3 → ask 2 (2, on the spot) → ask 1 (1, on the spot)
 *   write memo[3] = 3 · ask 2 (2) → write memo[4] = 5
 *   ask 3 → notebook hit 3 → write memo[5] = 8
 *   ask 4 → notebook hit 5 → write memo[6] = 13
 * 9 calls in all; plain recursion without the memo makes 15
 * (asks per stair 6..1: 1, 1, 2, 3, 5, 3). Stairs 1 and 2 are never written down.
 * Call counts plain → memo: n=20 13,529 → 37 · n=30 1,664,079 → 57 · n=45 2,269,806,339 → 87.
 */

const _ = '';

const stairs: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'stair', values: [1, 2, 3, 4, 5, 6] },
    { label: 'notebook', values: [_, _, _, _, _, _] },
  ],
};

const book = (...memo: SpecCell[]): SpecCell[][] => [
  [1, 2, 3, 4, 5, 6],
  [_, _, ...memo, ...Array<SpecCell>(4 - memo.length).fill(_)],
];

const stack = (...items: number[]) => ({ label: 'stack', items: items.map((k) => `w(${k})`) });

const spec: ScribbleSpec = {
  itemId: 'climbing-stairs',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Climbing Stairs, asked from the top',
  kicker: 'Ask about the top stair, let it ask the stairs below, and write answers down',
  steps: [
    {
      id: 'story',
      label: 'The staircase',
      title: 'Six stairs to your room',
      tone: 'teal',
      body: [
        'Your bedroom is up [[teal|6 stairs]]. Every stride climbs [[orange|1 stair]] or [[orange|2 stairs]] — you pick, every single time.',
        'How many **different climbs** get you to the top?',
      ],
      note: 'Order matters: 1 then 2 is a different climb from 2 then 1.',
      scene: {
        kind: 'story',
        headline: 'How many ways up 6 stairs?',
        props: [
          { icon: 'person', label: 'You', sub: 'at the bottom', tone: 'teal' },
          { icon: 'stairs', label: '6 stairs', sub: 'stride 1 or 2', tone: 'orange', badge: '6' },
          { icon: 'door', label: 'Your room', sub: 'at the top', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the top and ask your way down.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count up, or ask down?',
      tone: 'pink',
      body: [
        'The main way climbs **up**: it knows stairs 1 and 2, then each new stair adds the two numbers below it, keeping only two numbers.',
        'This way starts at the **top**: to know stair 6, ask about stairs 5 and 4 — and let them ask further down. A [[green|notebook]] (a memo) remembers every answer, so no question is worked out twice.',
      ],
      note: 'Same rule, ways(k) = ways(k − 1) + ways(k − 2) — just asked in the other direction.',
      scene: {
        kind: 'cards',
        headline: 'Two directions, one rule',
        cards: [
          {
            title: 'Count upward',
            lines: ['start at stairs 1 and 2', 'add the two below', 'keep just two numbers'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Ask downward',
            lines: [
              'ask about stair 6 first',
              'it asks 5 and 4, and so on',
              'write each answer down',
            ],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Both do about n additions. Here we follow asking downward.',
      },
    },
    {
      id: 'repeats',
      label: 'Repeated questions',
      title: 'The same questions come back',
      tone: 'orange',
      body: [
        'Each circle is a question: “how many ways up k stairs?”. An arrow means “asks”. Stair 6 asks 5 and 4; stair 5 asks 4 and 3; and so on down.',
        'Without a notebook, a question asked twice is [[red|worked out twice]] — with everything below it. With one, the second ask is just a look.',
      ],
      note: 'Stairs 1 and 2 are answered on the spot (1 and 2 ways), so they never need writing down.',
      scene: {
        kind: 'graph',
        headline: 'Who asks whom',
        directed: true,
        nodes: [
          { id: '6', x: 8, y: 25 },
          { id: '5', x: 25, y: 75 },
          { id: '4', x: 42, y: 25 },
          { id: '3', x: 58, y: 75 },
          { id: '2', x: 75, y: 25 },
          { id: '1', x: 92, y: 75 },
        ],
        edges: [
          { from: '6', to: '5' },
          { from: '6', to: '4' },
          { from: '5', to: '4' },
          { from: '5', to: '3' },
          { from: '4', to: '3' },
          { from: '4', to: '2' },
          { from: '3', to: '2' },
          { from: '3', to: '1' },
        ],
        frames: [
          {
            hint: 'ways(6) needs ways(5) and ways(4). Each of those asks the two stairs below it.',
            nodes: { '6': 'current', '5': 'frontier', '4': 'frontier' },
            edges: [
              { from: '6', to: '5', tone: 'orange', style: 'bold' },
              { from: '6', to: '4', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'With no notebook, ways(3) is asked 3 times and ways(2) 5 times: 15 questions in all.',
            nodes: { '4': 'frontier', '3': 'frontier', '2': 'frontier', '1': 'frontier' },
            tags: { '6': '×1', '5': '×1', '4': '×2', '3': '×3', '2': '×5', '1': '×3' },
            board: [{ label: 'questions', value: '15 asked', tone: 'red' }],
            say: { text: 'the same work, over and over', tone: 'red' },
          },
          {
            hint: 'With a notebook, ways(4) and ways(3) are worked out once; their second ask is a look.',
            nodes: {
              '6': 'done',
              '5': 'done',
              '4': 'done',
              '3': 'done',
              '2': 'visited',
              '1': 'visited',
            },
            tags: { '6': '×1', '5': '×1', '4': '×2', '3': '×2', '2': '×2', '1': '×1' },
            board: [{ label: 'questions', value: '9 asked (was 15)', tone: 'green' }],
            say: { text: 'second ask of 4 and 3: read the notebook', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Ask down',
      title: 'Questions pile up on the way down',
      tone: 'blue',
      body: [
        'ways(6) can’t answer yet, so it asks ways(5) and waits. ways(5) asks ways(4), and so on. Waiting questions pile up on a [[purple|stack]]: the newest is on top.',
        'Go asks the one-below question (k − 1) first, then the two-below one.',
      ],
      note: 'w(6) on the stack means “ways(6), still waiting for answers”.',
      scene: {
        ...stairs,
        headline: 'Each question asks the stair below',
        frames: [
          {
            hint: 'ways(6): not 1 or 2, not in the notebook. It needs ways(5) + ways(4): ask ways(5) first.',
            pointers: [{ row: 0, at: 5, label: 'ask', tone: 'purple' }],
            strip: stack(6),
            board: [{ label: 'needs', value: 'ways(5) + ways(4)' }],
          },
          {
            hint: 'ways(5): not in the notebook either. It asks ways(4) and waits.',
            pointers: [{ row: 0, at: 4, label: 'ask', tone: 'purple' }],
            strip: stack(6, 5),
            board: [{ label: 'needs', value: 'ways(4) + ways(3)' }],
          },
          {
            hint: 'ways(4) asks ways(3) and waits. The stack grows: three questions waiting.',
            pointers: [{ row: 0, at: 3, label: 'ask', tone: 'purple' }],
            strip: stack(6, 5, 4),
            board: [{ label: 'needs', value: 'ways(3) + ways(2)' }],
          },
          {
            hint: 'ways(3) asks ways(2) first.',
            pointers: [{ row: 0, at: 2, label: 'ask', tone: 'purple' }],
            strip: stack(6, 5, 4, 3),
            board: [{ label: 'needs', value: 'ways(2) + ways(1)' }],
          },
          {
            hint: 'ways(2): a tiny staircase — answer 2 on the spot. Nothing to write down.',
            pointers: [{ row: 0, at: 1, label: 'ask', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'ring' }],
            strip: stack(6, 5, 4, 3, 2),
            board: [{ label: 'ways(2)', value: '2, on the spot', tone: 'green' }],
          },
          {
            hint: 'Back in ways(3), it asks ways(1): answer 1 on the spot. Five calls deep at most.',
            pointers: [{ row: 0, at: 0, label: 'ask', tone: 'purple' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            strip: stack(6, 5, 4, 3, 1),
            board: [
              { label: 'ways(2)', value: '2', tone: 'green' },
              { label: 'ways(1)', value: '1, on the spot', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'climb-back',
      label: 'Answers come back',
      title: 'Answers come back up',
      tone: 'green',
      body: [
        'Now the answers flow back up the stack. Each waiting question adds its two answers and [[green|writes the sum in the notebook]] before handing it up.',
        'Watch ways(5) and ways(6): their second question is already in the notebook, so it costs nothing.',
      ],
      note: 'A ringed box is a notebook hit: an answer read, not worked out again.',
      scene: {
        ...stairs,
        headline: 'The notebook fills on the way up',
        frames: [
          {
            hint: 'ways(3) = ways(2) + ways(1) = 2 + 1 = 3. Write 3 under stair 3.',
            values: book(3),
            pointers: [{ row: 0, at: 2, label: 'ask', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            strip: stack(6, 5, 4, 3),
            board: [{ label: 'ways(3)', value: '2 + 1 = 3', tone: 'orange' }],
          },
          {
            hint: 'Back in ways(4): it asks ways(2) — 2, on the spot. ways(4) = 3 + 2 = 5. Write it.',
            values: book(3, 5),
            pointers: [{ row: 0, at: 3, label: 'ask', tone: 'purple' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue' }],
            strip: stack(6, 5, 4),
            board: [{ label: 'ways(4)', value: '3 + 2 = 5', tone: 'orange' }],
          },
          {
            hint: 'Back in ways(5): it asks ways(3) — already written: 3! ways(5) = 5 + 3 = 8.',
            values: book(3, 5, 8),
            pointers: [{ row: 0, at: 4, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'blue' },
              { row: 1, from: 2, to: 4, tone: 'green' },
            ],
            strip: stack(6, 5),
            board: [
              { label: 'notebook hit', value: 'ways(3) = 3', tone: 'green' },
              { label: 'ways(5)', value: '5 + 3 = 8', tone: 'orange' },
            ],
          },
          {
            hint: 'Back in ways(6): it asks ways(4) — written: 5! ways(6) = 8 + 5 = 13.',
            values: book(3, 5, 8, 13),
            pointers: [{ row: 0, at: 5, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 4, to: 5, tone: 'blue' },
              { row: 1, from: 3, to: 5, tone: 'green' },
            ],
            strip: stack(6),
            board: [
              { label: 'notebook hit', value: 'ways(4) = 5', tone: 'green' },
              { label: 'ways(6)', value: '8 + 5 = 13', tone: 'pink' },
            ],
            say: { text: 'ways(6) is answered: 13', tone: 'pink' },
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
        'The top stair’s box says [[pink|13]]: 13 different climbs up 6 stairs, the same as counting upward.',
        'Stairs 1 and 2 stay blank in the notebook — the code answers them on the spot every time.',
      ],
      note: 'Answer: 13 climbs, found with 9 questions and 2 notebook hits.',
      scene: {
        ...stairs,
        headline: 'The notebook after ways(6)',
        frames: [
          {
            hint: 'The notebook holds 3, 5, 8, 13 for stairs 3 to 6. ways(6) hands back 13.',
            values: book(3, 5, 8, 13),
            marks: [
              { row: 1, from: 2, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '13', tone: 'pink' },
              { label: 'questions', value: '9' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Why the notebook',
      title: 'What the notebook saves',
      tone: 'purple',
      body: [
        'Without the notebook, every question re-asks everything below it, and the work grows about 1.6 times with each extra stair.',
        'With it, each stair is worked out once: about 2n questions for n stairs. The price is memory — the notebook and the stack of waiting questions both grow to about n.',
      ],
      note: 'Counting upward needs neither: just two numbers sliding up.',
      scene: {
        kind: 'growth',
        headline: 'Questions asked: no notebook → notebook',
        rows: [
          { left: '6 stairs', right: '15 → 9' },
          { left: '20 stairs', right: '13,529 → 37' },
          { left: '30 stairs', right: '1,664,079 → 57' },
          { left: '45 stairs', right: '2,269,806,339 → 87' },
        ],
        mood: 'happy',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btClimbStairs(k) is the question “how many ways up k stairs?”. memo is the notebook, and the waiting calls are the stack.',
      ],
      note: 'Go works out btClimbStairs(k-1) before btClimbStairs(k-2) — that is why 5 was asked before 4.',
      scene: {
        kind: 'code',
        code: 'func climbStairsMemo(n int) int {\n\tmemo := map[int]int{}\n\treturn btClimbStairs(n, memo)\n}\n\nfunc btClimbStairs(k int, memo map[int]int) int {\n\tif k <= 2 {\n\t\treturn k\n\t}\n\tif v, ok := memo[k]; ok {\n\t\treturn v\n\t}\n\tmemo[k] = btClimbStairs(k-1, memo) + btClimbStairs(k-2, memo)\n\treturn memo[k]\n}\n',
        notes: [
          {
            match: 'memo := map[int]int{}',
            note: 'the notebook: stair → ways',
            tone: 'green',
            role: 'setup',
            why: 'Without a notebook stair 4 gets asked 2 times and stair 3 three times; writing each answer once turns 15 calls into 9.',
          },
          {
            match: 'return btClimbStairs(n, memo)',
            note: 'ask about the top stair',
            tone: 'purple',
            role: 'recurse',
            why: 'Top-down starts at the question itself — stair 6 — and lets each call ask the stairs below, instead of sliding up from stair 3.',
          },
          {
            match: 'if k <= 2',
            note: 'stairs 1 and 2: answer k on the spot',
            tone: 'green',
            role: 'guard',
            why: 'Every chain of asks ends on stair 1 or 2, whose answers (1 and 2) need no more asking — this stops the recursion.',
          },
          {
            match: 'return k',
            note: 'k ways: 1 for stair 1, 2 for stair 2',
            tone: 'green',
            role: 'result',
            why: 'For k = 1 or 2 the count is k itself — one way up 1 stair, two ways (1 + 1 or 2) up 2 — so no further asking is needed.',
          },
          {
            match: 'if v, ok := memo[k]',
            note: 'written down already? read it',
            tone: 'green',
            role: 'lookup',
            why: 'The second time stair 3 or 4 is asked, the notebook already holds its count, so the whole sub-climb is skipped.',
          },
          {
            match: 'return v',
            note: 'hand back the written count',
            tone: 'green',
            role: 'result',
            why: 'A notebook hit returns at once: ways(5) gets 3 for stair 3 and ways(6) gets 5 for stair 4, with no new asks below them.',
          },
          {
            match: 'memo[k] = btClimbStairs(k-1',
            note: 'ask one below + two below, write the sum',
            tone: 'orange',
            role: 'store',
            why: 'The last stride comes from one or two stairs below, so ways(k) = ways(k−1) + ways(k−2) — saved before handing it back.',
          },
          {
            match: 'return memo[k]',
            note: 'hand the answer back up',
            tone: 'blue',
            role: 'result',
            why: 'The caller waiting on the stack gets the count; for stair 6 that is [[pink|13]]. The cost versus the loop: a stack n calls deep.',
          },
        ],
        cost: {
          time: 'each stair worked out once → O(n)',
          space: 'the notebook + a stack n calls deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
