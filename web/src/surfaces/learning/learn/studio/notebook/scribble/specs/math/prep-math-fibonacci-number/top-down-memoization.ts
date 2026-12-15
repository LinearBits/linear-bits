import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 7 → 13.
 * The Go variant, run instrumented (stack = calls still waiting):
 *   ask 7 → ask 6 → ask 5 → ask 4 → ask 3 → ask 2 → ask 1 (1, on the spot) · ask 0 (0, on the spot)
 *   write memo[2] = 1 · back in 3: ask 1 (1) → write memo[3] = 2
 *   back in 4: ask 2 → memo hit 1 → write memo[4] = 3
 *   back in 5: ask 3 → memo hit 2 → write memo[5] = 5
 *   back in 6: ask 4 → memo hit 3 → write memo[6] = 8
 *   back in 7: ask 5 → memo hit 5 → write memo[7] = 13
 * 13 calls in all (asks per link 7..0: 1, 1, 2, 2, 2, 2, 2, 1), deepest stack 7 calls.
 * Plain recursion without the memo makes 41 (asks per link 7..0: 1, 1, 2, 3, 5, 8, 13, 8).
 * Call counts plain → memo (run): F(7) 41 → 13 · F(20) 21,891 → 39 · F(30) 2,692,537 → 59
 *   · F(40) 331,160,281 → 79.
 */

const _ = '';

const chain: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'link', values: [0, 1, 2, 3, 4, 5, 6, 7] },
    { label: 'memo', values: [_, _, _, _, _, _, _, _] },
  ],
};

const book = (...memo: SpecCell[]): SpecCell[][] => [
  [0, 1, 2, 3, 4, 5, 6, 7],
  [_, _, ...memo, ...Array<SpecCell>(6 - memo.length).fill(_)],
];

const stack = (...ks: number[]) => ({ label: 'stack', items: ks.map((k) => `F(${k})`) });

const spec: ScribbleSpec = {
  itemId: 'prep-math-fibonacci-number',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Fibonacci, asked from the top',
  kicker: 'Ask for link 7, let it ask for links 6 and 5, and write every answer down',
  steps: [
    {
      id: 'story',
      label: 'The number chain',
      title: 'Each number adds the two before it',
      tone: 'teal',
      body: [
        'A chain of numbers starts with **0** and **1**. Every new link is the two links before it added together: 0, 1, 1, 2, 3, 5, 8 …',
        'This is the Fibonacci chain. Pinecones and sunflowers grow their spirals in these numbers. What is link number 7, [[green|F(7)]]?',
      ],
      note: 'Links are counted from 0: F(0) = 0, F(1) = 1, F(2) = 1, F(3) = 2.',
      scene: {
        kind: 'story',
        headline: 'F(n) = F(n − 1) + F(n − 2)',
        props: [
          { icon: 'chain', label: 'First links', sub: '0 and 1', tone: 'blue' },
          { icon: 'scroll', label: 'The rule', sub: 'add the last two', tone: 'orange' },
          { icon: 'tree', label: 'Link 7', sub: 'F(7) = ?', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat', tone: 'faint', dashed: true },
        ],
        footer: 'This time: ask about link 7 first, and keep a notebook.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Build forward, or ask backward?',
      tone: 'pink',
      body: [
        'The main way builds the chain **forward** with two hands, prev and cur: 0, 1, 1, 2, 3 … up to link 7, keeping only two numbers.',
        'This way starts at the **top**: to know F(7), ask for F(6) and F(5), and let them ask further down. A [[green|notebook]] (a memo) remembers every answer, so no link is worked out twice.',
      ],
      note: 'Same rule, F(k) = F(k − 1) + F(k − 2), just asked from the other end.',
      scene: {
        kind: 'cards',
        headline: 'Two directions, one rule',
        cards: [
          {
            title: 'Two hands',
            lines: ['prev and cur', 'slide them forward', 'keep two numbers'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Ask + notebook',
            lines: ['ask F(7) first', 'it asks F(6) and F(5) …', 'write each answer down'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Both do about n additions. Here we follow the notebook.',
      },
    },
    {
      id: 'repeats',
      label: 'Repeated questions',
      title: 'The same questions come back',
      tone: 'orange',
      body: [
        'Each circle is a question: “what is link k?”. An arrow means “asks”. F(7) asks 6 and 5; F(6) asks 5 and 4; and so on down to 1 and 0.',
        'Without a notebook, a question asked twice is [[red|worked out twice]], with everything below it. With one, the second ask is just a look.',
      ],
      note: 'Links 0 and 1 are answered on the spot (k ≤ 1), so they never need writing down.',
      scene: {
        kind: 'graph',
        headline: 'Who asks whom',
        directed: true,
        nodes: [
          { id: '7', x: 6, y: 25 },
          { id: '6', x: 19, y: 75 },
          { id: '5', x: 32, y: 25 },
          { id: '4', x: 45, y: 75 },
          { id: '3', x: 58, y: 25 },
          { id: '2', x: 71, y: 75 },
          { id: '1', x: 84, y: 25 },
          { id: '0', x: 97, y: 75 },
        ],
        edges: [
          { from: '7', to: '6' },
          { from: '7', to: '5' },
          { from: '6', to: '5' },
          { from: '6', to: '4' },
          { from: '5', to: '4' },
          { from: '5', to: '3' },
          { from: '4', to: '3' },
          { from: '4', to: '2' },
          { from: '3', to: '2' },
          { from: '3', to: '1' },
          { from: '2', to: '1' },
          { from: '2', to: '0' },
        ],
        frames: [
          {
            hint: 'F(7) needs F(6) and F(5). Each of those asks the two links below it.',
            nodes: { '7': 'current', '6': 'frontier', '5': 'frontier' },
            edges: [
              { from: '7', to: '6', tone: 'orange', style: 'bold' },
              { from: '7', to: '5', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'With no notebook, F(1) is asked 13 times and F(2) 8 times: 41 questions in all.',
            nodes: { '3': 'frontier', '2': 'frontier', '1': 'frontier', '0': 'frontier' },
            tags: {
              '7': '×1',
              '6': '×1',
              '5': '×2',
              '4': '×3',
              '3': '×5',
              '2': '×8',
              '1': '×13',
              '0': '×8',
            },
            board: [{ label: 'questions', value: '41 asked', tone: 'red' }],
            say: { text: 'the same work, over and over', tone: 'red' },
          },
          {
            hint: 'With a notebook, links 2 to 5 are worked out once; their second ask is a look.',
            nodes: {
              '7': 'done',
              '6': 'done',
              '5': 'done',
              '4': 'done',
              '3': 'done',
              '2': 'done',
              '1': 'visited',
              '0': 'visited',
            },
            tags: {
              '7': '×1',
              '6': '×1',
              '5': '×2',
              '4': '×2',
              '3': '×2',
              '2': '×2',
              '1': '×2',
              '0': '×1',
            },
            board: [{ label: 'questions', value: '13 asked (was 41)', tone: 'green' }],
            say: { text: 'second ask of 5, 4, 3, 2: read the notebook', tone: 'green' },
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
        'dfs(7) can’t answer yet, so it asks dfs(6) and waits. dfs(6) asks dfs(5), and so on. Waiting questions pile up on a [[purple|stack]]: the newest is on top.',
        'Go works out dfs(k − 1) first, then dfs(k − 2).',
      ],
      note: 'F(7) on the stack means “dfs(7), still waiting for answers”.',
      scene: {
        ...chain,
        headline: 'Each question asks the link below',
        frames: [
          {
            hint: 'dfs(7): not 0 or 1, not in the memo. It needs dfs(6) + dfs(5): ask dfs(6) first.',
            pointers: [{ row: 0, at: 7, label: 'ask', tone: 'purple' }],
            strip: stack(7),
            board: [{ label: 'needs', value: 'F(6) + F(5)' }],
          },
          {
            hint: 'dfs(6): not in the memo either. It asks dfs(5) and waits.',
            pointers: [{ row: 0, at: 6, label: 'ask', tone: 'purple' }],
            strip: stack(7, 6),
            board: [{ label: 'needs', value: 'F(5) + F(4)' }],
          },
          {
            hint: 'dfs(5) asks dfs(4) and waits.',
            pointers: [{ row: 0, at: 5, label: 'ask', tone: 'purple' }],
            strip: stack(7, 6, 5),
            board: [{ label: 'needs', value: 'F(4) + F(3)' }],
          },
          {
            hint: 'dfs(4) asks dfs(3). Four questions are waiting now.',
            pointers: [{ row: 0, at: 4, label: 'ask', tone: 'purple' }],
            strip: stack(7, 6, 5, 4),
            board: [{ label: 'needs', value: 'F(3) + F(2)' }],
          },
          {
            hint: 'dfs(3) asks dfs(2) first.',
            pointers: [{ row: 0, at: 3, label: 'ask', tone: 'purple' }],
            strip: stack(7, 6, 5, 4, 3),
            board: [{ label: 'needs', value: 'F(2) + F(1)' }],
          },
          {
            hint: 'dfs(2) needs dfs(1) + dfs(0). dfs(1) answers 1 on the spot. Seven calls deep.',
            pointers: [{ row: 0, at: 1, label: 'ask', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'ring' }],
            strip: stack(7, 6, 5, 4, 3, 2, 1),
            board: [{ label: 'F(1)', value: '1, on the spot', tone: 'green' }],
          },
          {
            hint: 'Back in dfs(2), it asks dfs(0): link 0 answers 0 on the spot.',
            pointers: [{ row: 0, at: 0, label: 'ask', tone: 'purple' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            strip: stack(7, 6, 5, 4, 3, 2, 0),
            board: [
              { label: 'F(1)', value: '1', tone: 'green' },
              { label: 'F(0)', value: '0, on the spot', tone: 'green' },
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
        'Now the answers flow back up the stack. Each waiting question adds its two answers and [[green|writes the sum in the memo]] before handing it up.',
        'From dfs(4) on, the second question is already in the memo, so it is just a look.',
      ],
      note: 'A ringed box is a memo hit: an answer read, not worked out again.',
      scene: {
        ...chain,
        headline: 'The memo fills on the way up',
        frames: [
          {
            hint: 'dfs(2) = dfs(1) + dfs(0) = 1 + 0 = 1. Write 1 under link 2.',
            values: book(1),
            pointers: [{ row: 0, at: 2, label: 'ask', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            strip: stack(7, 6, 5, 4, 3, 2),
            board: [{ label: 'F(2)', value: '1 + 0 = 1', tone: 'orange' }],
          },
          {
            hint: 'Back in dfs(3): it asks dfs(1), 1 on the spot. dfs(3) = 1 + 1 = 2. Write it.',
            values: book(1, 2),
            pointers: [{ row: 0, at: 3, label: 'ask', tone: 'purple' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 3, tone: 'blue' }],
            strip: stack(7, 6, 5, 4, 3),
            board: [{ label: 'F(3)', value: '1 + 1 = 2', tone: 'orange' }],
          },
          {
            hint: 'Back in dfs(4): it asks dfs(2), already in the memo: 1! dfs(4) = 2 + 1 = 3.',
            values: book(1, 2, 3),
            pointers: [{ row: 0, at: 4, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'blue' },
              { row: 1, from: 2, to: 4, tone: 'green' },
            ],
            strip: stack(7, 6, 5, 4),
            board: [
              { label: 'memo hit', value: 'F(2) = 1', tone: 'green' },
              { label: 'F(4)', value: '2 + 1 = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'Back in dfs(5): it asks dfs(3), in the memo: 2. dfs(5) = 3 + 2 = 5.',
            values: book(1, 2, 3, 5),
            pointers: [{ row: 0, at: 5, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 4, to: 5, tone: 'blue' },
              { row: 1, from: 3, to: 5, tone: 'green' },
            ],
            strip: stack(7, 6, 5),
            board: [
              { label: 'memo hit', value: 'F(3) = 2', tone: 'green' },
              { label: 'F(5)', value: '3 + 2 = 5', tone: 'orange' },
            ],
          },
          {
            hint: 'Back in dfs(6): it asks dfs(4), in the memo: 3. dfs(6) = 5 + 3 = 8.',
            values: book(1, 2, 3, 5, 8),
            pointers: [{ row: 0, at: 6, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 6, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 5, to: 6, tone: 'blue' },
              { row: 1, from: 4, to: 6, tone: 'green' },
            ],
            strip: stack(7, 6),
            board: [
              { label: 'memo hit', value: 'F(4) = 3', tone: 'green' },
              { label: 'F(6)', value: '5 + 3 = 8', tone: 'orange' },
            ],
          },
          {
            hint: 'Back in dfs(7): it asks dfs(5), in the memo: 5. dfs(7) = 8 + 5 = 13.',
            values: book(1, 2, 3, 5, 8, 13),
            pointers: [{ row: 0, at: 7, label: 'ask', tone: 'purple' }],
            marks: [
              { row: 1, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 7, tone: 'pink', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 6, to: 7, tone: 'blue' },
              { row: 1, from: 5, to: 7, tone: 'green' },
            ],
            strip: stack(7),
            board: [
              { label: 'memo hit', value: 'F(5) = 5', tone: 'green' },
              { label: 'F(7)', value: '8 + 5 = 13', tone: 'pink' },
            ],
            say: { text: 'dfs(7) is answered: 13', tone: 'pink' },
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
        'The memo box for link 7 says [[pink|13]]: F(7) = 13, the same as building the chain forward.',
        'Links 0 and 1 stay blank in the memo: the code answers them on the spot every time.',
      ],
      note: 'Answer: 13, found with 13 questions and 4 memo hits.',
      scene: {
        ...chain,
        headline: 'The memo after dfs(7)',
        frames: [
          {
            hint: 'The memo holds 1, 2, 3, 5, 8, 13 for links 2 to 7. dfs(7) hands back 13.',
            values: book(1, 2, 3, 5, 8, 13),
            marks: [
              { row: 1, from: 2, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 7, tone: 'pink', style: 'fill' },
              { row: 1, from: 7, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '13', tone: 'pink' },
              { label: 'questions', value: '13' },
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
        'Without the memo, every question re-asks everything below it, and the work grows about 1.6 times with each extra link.',
        'With it, each link is worked out once: about 2n questions for link n. The price is memory: the memo and the stack of waiting questions both grow to about n.',
      ],
      note: 'Building forward needs neither: just two hands sliding along the chain.',
      scene: {
        kind: 'growth',
        headline: 'Questions asked: no memo → memo',
        rows: [
          { left: 'F(7)', right: '41 → 13' },
          { left: 'F(20)', right: '21,891 → 39' },
          { left: 'F(30)', right: '2,692,537 → 59' },
          { left: 'F(40)', right: '331,160,281 → 79' },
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
        'dfs(k) is the question “what is link k?”. memo is the notebook, and the waiting calls are the stack.',
      ],
      note: 'Go works out dfs(k-1) before dfs(k-2): that is why 6 was asked before 5.',
      scene: {
        kind: 'code',
        code: 'func fibonacciNumber(n int) int {\n\tif n <= 1 {\n\t\treturn n\n\t}\n\tmemo := map[int]int{}\n\tvar dfs func(int) int\n\tdfs = func(k int) int {\n\t\tif k <= 1 {\n\t\t\treturn k\n\t\t}\n\t\tif v, ok := memo[k]; ok {\n\t\t\treturn v\n\t\t}\n\t\tmemo[k] = dfs(k-1) + dfs(k-2)\n\t\treturn memo[k]\n\t}\n\treturn dfs(n)\n}\n',
        notes: [
          {
            match: 'if n <= 1',
            note: 'F(0) = 0, F(1) = 1: answer n',
            tone: 'yellow',
            role: 'guard',
            why: 'The first two links are given, so there is nothing to ask and no notebook to make.',
          },
          {
            match: 'return n',
            note: 'link 0 is 0, link 1 is 1',
            tone: 'yellow',
            role: 'result',
            why: 'For these two links the answer is the link number itself.',
          },
          {
            match: 'memo := map[int]int{}',
            note: 'the notebook: link → F(link)',
            tone: 'green',
            role: 'setup',
            why: 'Without it the same questions are worked out again: 41 calls for F(7) instead of 13.',
          },
          {
            match: 'var dfs func(int) int',
            note: 'name the asker first',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared before the closure can call itself.',
          },
          {
            match: 'dfs = func(k int) int',
            note: 'answer “what is F(k)?”',
            tone: 'purple',
            role: 'setup',
            why: 'A closure can read and write memo without passing it along on every call.',
          },
          {
            match: 'if k <= 1',
            note: 'links 0 and 1: answer on the spot',
            tone: 'teal',
            role: 'guard',
            why: 'Every chain of asking ends at link 1 or 0, so the pile of waiting calls stops growing here.',
          },
          {
            match: 'return k',
            note: 'F(k) is k for these two',
            tone: 'teal',
            role: 'result',
            why: 'Answered on the spot, so they never need a line in the notebook.',
          },
          {
            match: 'if v, ok := memo[k]; ok',
            note: 'written down already? read it',
            tone: 'green',
            role: 'lookup',
            why: 'A memo hit skips a whole branch of questions: back in 4, asking 2 reads 1 instead of asking again.',
          },
          {
            match: 'return v',
            note: 'memo hit: no new questions',
            tone: 'green',
            role: 'result',
            why: 'Reading the answer costs one lookup, which is what keeps the total at 13 calls.',
          },
          {
            match: 'memo[k] = dfs(k-1) + dfs(k-2)',
            note: 'ask k − 1, then k − 2; write the sum',
            tone: 'orange',
            role: 'recurse',
            why: 'Asking k − 1 first fills the notebook on the way down, so the k − 2 question is already answered: a notebook hit or link 0 or 1.',
          },
          {
            match: 'return memo[k]',
            note: 'hand the answer back up',
            tone: 'blue',
            role: 'result',
            why: 'The caller that asked gets the answer it was waiting for, now also saved for later askers.',
          },
          {
            match: 'return dfs(n)',
            note: 'ask about link n',
            tone: 'purple',
            role: 'recurse',
            why: 'One question at the top pulls in every smaller link; the cost is a stack 7 calls deep and a map.',
          },
        ],
        cost: {
          time: 'each link worked out once → O(n)',
          space: 'the memo + a stack n calls deep → O(n)',
        },
      },
    },
  ],
};

export default spec;
