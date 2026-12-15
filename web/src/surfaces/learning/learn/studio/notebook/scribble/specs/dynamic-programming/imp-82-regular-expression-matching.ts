import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: s = "aab", p = "c*a*b" → true. Box (i, j) = does s from i match p from j? */

const e = '';
const yes = '✓';
const no = '✗';

const blank: SpecCell[][] = [
  [e, e, e, e, e, e],
  [e, e, e, e, e, e],
  [e, e, e, e, e, e],
  [e, e, e, e, e, e],
];

const table: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['a', 'a', 'b', 'end'],
  colLabels: ['c', '*', 'a', '*', 'b', 'end'],
};

const spec: ScribbleSpec = {
  itemId: 'imp-82-regular-expression-matching',
  title: 'How Regular Expression Matching works',
  kicker: 'A picky door robot, a rule card with stars, and a notebook of answers',
  steps: [
    {
      id: 'story',
      label: 'The door robot',
      title: 'Does the name fit the rule?',
      tone: 'teal',
      body: [
        'A picky [[teal|door robot]] only lets in names that fit its rule card **exactly**. On the card, a dot means “any one letter” and a star means “the letter before me, any number of times — even zero”.',
        'The rule is [[orange|c*a*b]]. Your name is [[blue|aab]]. Do you get in?',
      ],
      note: 'The whole name must fit the whole rule — not just the start of it.',
      scene: {
        kind: 'story',
        headline: 'Name aab, rule c*a*b',
        props: [
          { icon: 'person', label: 'Name', sub: 'aab', tone: 'blue' },
          { icon: 'ticket', label: 'Rule card', sub: 'c*a*b', tone: 'orange' },
          { icon: 'robot', label: 'Door robot', sub: 'yes or no?', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Fit the whole name, letter by letter.',
      },
    },
    {
      id: 'symbols',
      label: 'The rule card',
      title: 'Three kinds of rule pieces',
      tone: 'purple',
      body: [
        'A plain letter must match that exact letter. A dot matches any single letter.',
        'A star always sticks to the piece **before** it: [[orange|a*]] is one piece meaning “no a’s, or one, or many”. So c*a*b reads: some c’s, then some a’s, then one b.',
      ],
      note: 'c* can mean zero c’s — that is how “aab” can fit a rule that starts with c.',
      scene: {
        kind: 'cards',
        headline: 'Reading c*a*b',
        cards: [
          {
            title: 'Letter',
            lines: ['b matches', 'exactly one b'],
            value: 'b',
            tone: 'blue',
          },
          {
            title: 'Dot',
            lines: ['. matches any', 'one letter'],
            value: '.',
            tone: 'teal',
          },
          {
            title: 'Star pair',
            lines: ['a* matches none,', 'one, or many a’s', '—, a, aa, aaa…'],
            value: 'a*',
            tone: 'orange',
          },
        ],
      },
    },
    {
      id: 'greedy',
      label: 'Eat all you can?',
      title: 'Let every star eat all it can?',
      tone: 'pink',
      body: [
        'Obvious idea: let every star eat as many letters as it can. Try it on the rule [[purple|a*ab]] with the name **aab**.',
        'a* gobbles both a’s — and then the rule still needs an a, but only b is left. Greedy says no, yet the real answer is yes: a* should eat just **one** a.',
      ],
      note: 'A star can’t know how much to eat until it sees what comes after. So we must try both.',
      scene: {
        kind: 'cards',
        headline: 'Name aab, rule a*ab',
        cards: [
          {
            title: 'Eat them all',
            lines: ['a* eats “aa”', 'rule still needs “ab”', 'only “b” is left'],
            value: 'no ✗',
            tone: 'red',
            icon: 'robot',
          },
          {
            title: 'Eat just one',
            lines: ['a* eats “a”', 'then “ab” fits “ab”', 'whole name used'],
            value: 'yes ✓',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'blow-up',
      label: 'Try both, forgetfully',
      title: 'Try both choices… forgetfully?',
      tone: 'pink',
      body: [
        'Fine: at every star, try **both** — skip the star piece, or let it eat one letter. That is always right.',
        'But without a notebook, the same little questions get asked again and again. A name of 20 a’s and a rule with ten a* pieces then a b takes over 74 million questions.',
      ],
      note: 'Many different paths of choices lead to the very same question.',
      scene: {
        kind: 'growth',
        headline: 'Name aaa…, rule a*a*…a*b, no notebook',
        rows: [
          { left: '5 a’s', right: '11,010 questions' },
          { left: '10 a’s', right: '537,471 questions' },
          { left: '20 a’s', right: '74 million questions' },
        ],
        mood: 'dizzy',
        footer: 'With a notebook, the 20 a’s take just 411 questions.',
      },
    },
    {
      id: 'questions',
      label: 'Small questions',
      title: 'Ask small questions',
      tone: 'orange',
      body: [
        'Every question looks like this: **does the name from spot i fit the rule from spot j?** That is one box (i, j) in a table.',
        'At a star piece there are two ways on: [[orange|skip it]] (j jumps 2) or, if the letter fits, [[green|eat one letter]] (i moves 1, j stays).',
      ],
      note: 'Plain letter or dot: if it fits, move both i and j by one.',
      scene: {
        ...table,
        headline: 'Box (i, j): does s[i:] fit p[j:]?',
        cells: blank,
        frames: [
          {
            hint: 'Box (0, 2) asks: does “aab” fit “a*b”? Skip a* → (0, 4), or eat an a → (1, 2).',
            marks: [{ r: 0, c: 2, tone: 'blue', style: 'ring' }],
            arrows: [
              { from: [0, 2], to: [0, 4], tone: 'orange', label: 'skip a*' },
              { from: [0, 2], to: [1, 2], tone: 'green' },
            ],
            board: [{ label: 'question', value: 'aab vs a*b', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the notebook',
      title: 'Ask, dive, write the answer',
      tone: 'green',
      body: [
        'The code starts with box (0, 0) and dives into smaller questions, always trying [[orange|skip]] before [[green|eat]].',
        'A box gets its ✓ or ✗ only when its answer is known, so answers fill in on the way back up.',
      ],
      note: 'Yellow = still waiting on a smaller question. The code stops trying as soon as one way says ✓.',
      scene: {
        ...table,
        headline: 'Name aab, rule c*a*b',
        cells: blank,
        frames: [
          {
            hint: 'Box (0, 0): “aab” vs “c*a*b”. c* is a star piece. Try skipping it first.',
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 2], tone: 'orange', label: 'skip c*' }],
            board: [{ label: 'question', value: 'aab vs c*a*b', tone: 'blue' }],
          },
          {
            hint: 'Box (0, 2): “aab” vs “a*b”. Another star piece: skip a* first.',
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [0, 4], tone: 'orange', label: 'skip a*' }],
            board: [{ label: 'question', value: 'aab vs a*b', tone: 'blue' }],
          },
          {
            hint: 'Box (0, 4): “aab” vs “b”. The a is not a b. Write ✗.',
            values: [
              [e, e, e, e, no, e],
              [e, e, e, e, e, e],
              [e, e, e, e, e, e],
              [e, e, e, e, e, e],
            ],
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'yellow', style: 'fill' },
              { r: 0, c: 4, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'question', value: 'aab vs b', tone: 'red' }],
          },
          {
            hint: 'Back at (0, 2): skipping failed. The a fits a*, so eat it → box (1, 2).',
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'green' }],
            board: [{ label: 'question', value: 'aab vs a*b', tone: 'blue' }],
          },
          {
            hint: 'Box (1, 2): “ab” vs “a*b”. Skip a* first → (1, 4): “ab” vs “b” fails. ✗',
            values: [
              [e, e, e, e, no, e],
              [e, e, e, e, no, e],
              [e, e, e, e, e, e],
              [e, e, e, e, e, e],
            ],
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 4, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [1, 4], tone: 'orange', label: 'skip a*' }],
            board: [{ label: 'question', value: 'ab vs a*b', tone: 'blue' }],
          },
          {
            hint: 'Still at (1, 2): the a fits a*, so eat it → box (2, 2).',
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, tone: 'yellow', style: 'fill' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [2, 2], tone: 'green' }],
            board: [{ label: 'question', value: 'ab vs a*b', tone: 'blue' }],
          },
          {
            hint: 'Box (2, 2): “b” vs “a*b”. Skip a* first → box (2, 4).',
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, r2: 1, tone: 'yellow', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [2, 4], tone: 'orange', label: 'skip a*' }],
            board: [{ label: 'question', value: 'b vs a*b', tone: 'blue' }],
          },
          {
            hint: 'Box (2, 4): “b” vs “b”. b = b, move both → box (3, 5): both empty. ✓',
            values: [
              [e, e, e, e, no, e],
              [e, e, e, e, no, e],
              [e, e, e, e, e, e],
              [e, e, e, e, e, yes],
            ],
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'yellow', style: 'fill' },
              { r: 2, c: 4, tone: 'blue', style: 'ring' },
              { r: 3, c: 5, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [2, 4], to: [3, 5], tone: 'blue' }],
            board: [{ label: 'question', value: '“” vs “”', tone: 'green' }],
          },
          {
            hint: 'So box (2, 4) is ✓ too: “b” fits “b”.',
            values: [
              [e, e, e, e, no, e],
              [e, e, e, e, no, e],
              [e, e, e, e, yes, e],
              [e, e, e, e, e, yes],
            ],
            marks: [
              { r: 0, c: 0, tone: 'yellow', style: 'fill' },
              { r: 0, c: 2, r2: 2, tone: 'yellow', style: 'fill' },
              { r: 2, c: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'question', value: 'b vs b', tone: 'green' }],
          },
          {
            hint: 'The ✓ flows back up: (2, 2), (1, 2), (0, 2) and finally (0, 0). The robot says yes!',
            values: [
              [yes, e, yes, e, no, e],
              [e, e, yes, e, no, e],
              [e, e, yes, e, yes, e],
              [e, e, e, e, e, yes],
            ],
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'return true', tone: 'pink' },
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
        'Box (0, 0) says [[pink|✓]]. Follow the ✓ boxes: c* took **no** c’s, a* ate **two** a’s, and b matched b.',
        'Only 8 of the 24 boxes were ever asked — the search went straight to the answer.',
      ],
      note: 'Answer: true.',
      scene: {
        ...table,
        headline: 'c* = nothing, a* = aa, b = b',
        cells: [
          [yes, e, yes, e, no, e],
          [e, e, yes, e, no, e],
          [e, e, yes, e, yes, e],
          [e, e, e, e, e, yes],
        ],
        frames: [
          {
            hint: 'skip c* → eat a → eat a → skip a* → b = b → both used up.',
            path: {
              cells: [
                [0, 0],
                [0, 2],
                [1, 2],
                [2, 2],
                [2, 4],
                [3, 5],
              ],
              tone: 'teal',
            },
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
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
        'The notebook is a 2-D table of −1 (not asked), 1 (✓) and 0 (✗). The rest is the question you just played: skip or eat at a star, match and move otherwise.',
      ],
      note: 'Each box is answered at most once, so the work is the size of the table.',
      scene: {
        kind: 'code',
        code: "func isMatch(s string, p string) bool {\n\tmemo := make([][]int, len(s)+1)\n\tfor i := range memo {\n\t\tmemo[i] = make([]int, len(p)+1)\n\t\tfor j := range memo[i] {\n\t\t\tmemo[i][j] = -1\n\t\t}\n\t}\n\treturn btIsMatch(s, p, 0, 0, memo)\n}\n\nfunc btIsMatch(s, p string, i, j int, memo [][]int) bool {\n\tif memo[i][j] != -1 {\n\t\treturn memo[i][j] == 1\n\t}\n\tvar res bool\n\tif i == len(s) && j == len(p) {\n\t\tres = true\n\t} else if j == len(p) {\n\t\tres = false\n\t} else {\n\t\tmatch := i < len(s) && (s[i] == p[j] || p[j] == '.')\n\t\tif j+1 < len(p) && p[j+1] == '*' {\n\t\t\tres = btIsMatch(s, p, i, j+2, memo) || (match && btIsMatch(s, p, i+1, j, memo))\n\t\t} else {\n\t\t\tres = match && btIsMatch(s, p, i+1, j+1, memo)\n\t\t}\n\t}\n\tif res {\n\t\tmemo[i][j] = 1\n\t} else {\n\t\tmemo[i][j] = 0\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'memo := make',
            note: 'the notebook: one box per (i, j)',
            tone: 'purple',
            role: 'setup',
            why: 'Each question “does the name from i fit the rule from j?” gets one box, so none is solved twice.',
          },
          {
            match: 'for i := range memo {',
            note: 'set up every row',
            tone: 'purple',
            role: 'loop',
            why: 'Every spot in the name, plus the end, needs its row of boxes.',
          },
          {
            match: 'memo[i] = make([]int, len(p)+1)',
            note: 'a box per rule spot, plus the end',
            tone: 'purple',
            role: 'setup',
            why: 'j can reach len(p) when the whole rule is used up.',
          },
          {
            match: 'for j := range memo[i]',
            note: 'mark every box…',
            tone: 'purple',
            role: 'loop',
            why: '0 means ✗, so unasked boxes need a different mark.',
          },
          {
            match: 'memo[i][j] = -1',
            note: '−1 = not asked yet',
            tone: 'purple',
            role: 'store',
            why: '−1 tells an unasked box apart from a ✗ answer.',
          },
          {
            match: 'return btIsMatch(s, p, 0, 0, memo)',
            note: 'ask the big question: (0, 0)',
            tone: 'teal',
            role: 'recurse',
            why: 'Does all of aab fit all of c*a*b? Everything else is a smaller question on the way.',
          },
          {
            match: 'if memo[i][j] != -1',
            note: 'asked before? reuse the answer',
            tone: 'purple',
            role: 'lookup',
            why: 'Without the notebook, the same little questions get asked again and again.',
          },
          {
            match: 'return memo[i][j] == 1',
            note: '✓ is stored as 1',
            tone: 'purple',
            role: 'result',
            why: 'The saved 1 or 0 turns back into yes or no.',
          },
          {
            match: 'var res bool',
            note: 'this box’s answer',
            tone: 'teal',
            role: 'setup',
            why: 'Every path below sets it, then it goes into the notebook.',
          },
          {
            match: 'if i == len(s) && j == len(p)',
            note: 'both used up: ✓',
            tone: 'green',
            role: 'guard',
            why: 'The whole name fit the whole rule — the door opens.',
          },
          {
            match: 'res = true',
            note: 'a perfect fit',
            tone: 'green',
            role: 'update',
            why: 'This is the happy ending every ✓ box leads to.',
          },
          {
            match: '} else if j == len(p) {',
            note: 'rule used up but name isn’t: ✗',
            tone: 'red',
            role: 'guard',
            why: 'Letters are left over and no rule pieces remain to fit them.',
          },
          {
            match: 'res = false',
            note: 'leftover letters: no fit',
            tone: 'red',
            role: 'update',
            why: 'An empty rule only fits an empty name.',
          },
          {
            match: 'match := i < len(s)',
            note: 'does the next letter fit p[j] (or a dot)?',
            tone: 'blue',
            role: 'compare',
            why: 'A dot fits any one letter; a plain letter must be that exact letter — and there must be a letter left.',
          },
          {
            match: "p[j+1] == '*'",
            note: 'a star piece…',
            tone: 'orange',
            role: 'branch',
            why: 'A star sticks to the piece before it, so a* is handled as one piece.',
          },
          {
            match: 'i, j+2, memo) ||',
            note: 'skip it, or eat one letter and stay',
            tone: 'orange',
            role: 'recurse',
            why: 'Skipping lets c* take **no** c’s; eating lets a* take the a’s one at a time while staying on a*.',
          },
          {
            match: 'i+1, j+1, memo)',
            note: 'plain letter: fit, then move both',
            tone: 'blue',
            role: 'recurse',
            why: 'Like b against b: it fits, so both the name and the rule move on.',
          },
          {
            match: 'if res',
            note: 'a yes or a no?',
            tone: 'green',
            role: 'branch',
            why: 'The notebook stores 1 for ✓ and 0 for ✗.',
          },
          {
            match: 'memo[i][j] = 1',
            note: 'write ✓…',
            tone: 'green',
            role: 'store',
            why: 'This question will never be worked out again.',
          },
          {
            match: 'memo[i][j] = 0',
            note: '…or ✗ in the notebook',
            tone: 'red',
            role: 'store',
            why: 'A ✗ is just as useful: that path never needs trying again.',
          },
          {
            match: 'return res',
            note: 'this question’s answer',
            tone: 'pink',
            role: 'result',
            why: 'Box (0, 0) says [[pink|✓]]: aab fits c*a*b.',
          },
        ],
        cost: {
          time: 'each (i, j) box answered once → O(m · n)',
          space: 'the notebook: (m + 1) × (n + 1) boxes → O(m · n)',
        },
      },
    },
  ],
};

export default spec;
