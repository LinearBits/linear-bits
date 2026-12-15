import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: s = "3[a2[c]]" → "accaccacc".
 *
 * Instrumented trace of the Go reference (stacks bottom → top; "" = empty text):
 *   i=0 '3' num 3
 *   i=1 '[' push 3 / ""  → cnt [3], str [""], num 0, cur ""
 *   i=2 'a' cur "a"
 *   i=3 '2' num 2
 *   i=4 '[' push 2 / "a" → cnt [3, 2], str ["", "a"], num 0, cur ""
 *   i=5 'c' cur "c"
 *   i=6 ']' pop 2 / "a"  → cur = "a" + "c"×2 = "acc", cnt [3], str [""]
 *   i=7 ']' pop 3 / ""   → cur = "" + "acc"×3 = "accaccacc", stacks empty
 */

const code = ['3', '[', 'a', '2', '[', 'c', ']', ']'];
const pair = (a: SpecCell = '', b: SpecCell = ''): SpecCell[] => [a, b];

const stacks = (
  counts: SpecCell[],
  texts: SpecCell[],
): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 's', values: code },
    { label: 'cntStack', values: counts, showIndex: false },
    { label: 'strStack', values: texts, showIndex: false },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-decode-string',
  title: 'How Decode String works',
  kicker: 'A zipped secret note: unzip the inside first, then the outside',
  steps: [
    {
      id: 'story',
      label: 'The zipped note',
      title: 'A secret note, zipped up',
      tone: 'teal',
      body: [
        'A friend passes you a [[teal|squashed note]] (in the picture). The rule: k[text] means “write text k times”, so 2[c] is cc.',
        'Groups can sit **inside** groups. Unzip the whole note. What does it really say?',
      ],
      note: 'The repeat count can have more than one digit, like 12[x].',
      scene: {
        kind: 'story',
        headline: 'What does 3[a2[c]] unzip to?',
        props: [
          { icon: 'envelope', label: 'Zipped note', sub: '3[a2[c]]', tone: 'teal' },
          { icon: 'robot', label: 'Unzipper', sub: 'k[text] → k times', tone: 'blue' },
          { icon: 'scroll', label: 'Full message', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'unzip', tone: 'faint', dashed: true },
        ],
        footer: 'Only letters, digits and square brackets.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Rewrite again and again, or one walk?',
      tone: 'pink',
      body: [
        'The obvious way: find an innermost group like 2[c], replace it with cc, and rewrite the whole note. Repeat until no brackets are left. Every round copies the **whole** note again.',
        'The smart way: one walk, left to right, with two [[purple|stacks]] that remember where you were.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to unzip 3[a2[c]]',
        cards: [
          {
            title: 'Rewrite loop',
            lines: ['find an inner group', 'expand it, rewrite all', 'repeat until no [ ]'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'One walk',
            lines: ['[ : save count and text', '] : repeat, glue back', 'two stacks remember'],
            value: '1 pass',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'Inside first',
      title: 'The inside must be unzipped first',
      tone: 'yellow',
      body: [
        'Draw the note as a tree: 3× holds the letter a and a smaller group 2×, which holds c.',
        'You can’t repeat the outside until you know the inside. 2[c] is cc, so the outside group is a + cc = acc, written [[yellow|3 times]].',
      ],
      note: 'The innermost group always closes first — perfect for a stack.',
      scene: {
        kind: 'graph',
        headline: '3[a2[c]] as a tree',
        directed: true,
        nodes: [
          { id: '3×', x: 50, y: 12 },
          { id: 'a', x: 28, y: 50 },
          { id: '2×', x: 72, y: 50 },
          { id: 'c', x: 72, y: 88 },
        ],
        edges: [
          { from: '3×', to: 'a' },
          { from: '3×', to: '2×' },
          { from: '2×', to: 'c' },
        ],
        frames: [
          {
            hint: '3× holds “a” and the group 2×. 2× holds “c”.',
            nodes: { '3×': 'frontier', '2×': 'frontier' },
          },
          {
            hint: 'Inside first: 2× of “c” is “cc”.',
            nodes: { '2×': 'current', c: 'done' },
            tags: { '2×': 'cc' },
            edges: [{ from: '2×', to: 'c', tone: 'green', style: 'bold' }],
          },
          {
            hint: 'Then the outside: “a” + “cc” = “acc”, written 3 times.',
            nodes: { '3×': 'current', a: 'done', '2×': 'done', c: 'done' },
            tags: { '3×': 'acc×3', '2×': 'cc' },
            edges: [
              { from: '3×', to: 'a', tone: 'green', style: 'bold' },
              { from: '3×', to: '2×', tone: 'green', style: 'bold' },
            ],
            say: { text: 'acc acc acc', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Save at [, glue at ]',
      title: 'Save at [, repeat and glue at ]',
      tone: 'orange',
      body: [
        'Keep [[blue|cur]], the text of the group you are in, and [[orange|num]], the count being read. At a [ push num on cntStack and cur on strStack, then start a blank cur.',
        'At a ] pop both: cur = saved text + cur repeated k times.',
      ],
      note: '"" means empty text — nothing written yet.',
      scene: {
        ...stacks(pair(3, 2), pair('""', 'a')),
        headline: 'At i = 6 the inner group 2[c] closes',
        frames: [
          {
            hint: 'cur = “c”. Waiting on top of the stacks: count 2 and the text “a”.',
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'cur', value: 'c', tone: 'blue' }],
          },
          {
            hint: 'Pop 2 and “a”: cur = “a” + “c” × 2 = “acc”.',
            values: [code, pair(3), pair('""')],
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, to: 6, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'glue', value: 'a + c×2', tone: 'green' },
              { label: 'cur', value: 'acc', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the note',
      title: 'Walk the note with two stacks',
      tone: 'green',
      body: [
        'Digit → grow num. [ → push num and cur, reset both. Letter → add it to cur. ] → pop, repeat, glue.',
        'The two stacks always grow and shrink together: one slot per open [.',
      ],
      note: 'The rightmost filled slot is the top of both stacks.',
      scene: {
        ...stacks(pair(), pair()),
        headline: 'Push at [, pop at ]',
        frames: [
          {
            hint: 'Start: both stacks empty, num = 0, cur = “”.',
            board: [
              { label: 'num', value: '0', tone: 'orange' },
              { label: 'cur', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 0, “3”: a digit. num = 3.',
            pointers: [{ at: 0, label: 'i', tone: 'orange' }],
            board: [
              { label: 'num', value: '3', tone: 'orange' },
              { label: 'cur', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 1, “[”: push 3 and “” (nothing written yet). Reset num and cur.',
            values: [code, pair(3), pair('""')],
            pointers: [{ at: 1, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'num', value: '0', tone: 'orange' },
              { label: 'cur', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 2, “a”: a letter. cur = “a”.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            board: [
              { label: 'num', value: '0', tone: 'orange' },
              { label: 'cur', value: 'a', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3, “2”: num = 2.',
            pointers: [{ at: 3, label: 'i', tone: 'orange' }],
            board: [
              { label: 'num', value: '2', tone: 'orange' },
              { label: 'cur', value: 'a', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 4, “[”: push 2 and “a”. Reset: num = 0, cur = “”.',
            values: [code, pair(3, 2), pair('""', 'a')],
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
              { row: 2, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'num', value: '0', tone: 'orange' },
              { label: 'cur', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 5, “c”: cur = “c”.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            board: [
              { label: 'num', value: '0', tone: 'orange' },
              { label: 'cur', value: 'c', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 6, “]”: pop 2 and “a”. cur = “a” + “c” × 2 = “acc”.',
            values: [code, pair(3), pair('""')],
            pointers: [{ at: 6, label: 'i', tone: 'orange' }],
            marks: [{ from: 4, to: 6, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'glue', value: 'a + c×2', tone: 'green' },
              { label: 'cur', value: 'acc', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 7, “]”: pop 3 and “”. cur = “” + “acc” × 3 = “accaccacc”.',
            values: [code, pair(), pair()],
            pointers: [{ at: 7, label: 'i', tone: 'orange' }],
            marks: [{ from: 1, to: 7, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'glue', value: '"" + acc×3', tone: 'green' },
              { label: 'cur', value: 'accaccacc', tone: 'blue' },
            ],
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
        'The walk ends with both stacks empty, and cur holds the whole message: [[pink|accaccacc]].',
        'It is “acc” three times, and each “acc” is a then two c’s.',
      ],
      note: 'Answer: "accaccacc".',
      scene: {
        kind: 'array',
        headline: '3 × (a + 2 × c)',
        rows: [{ label: 'message', values: ['a', 'c', 'c', 'a', 'c', 'c', 'a', 'c', 'c'] }],
        frames: [
          {
            hint: 'Three copies of “acc”. Inside each one, the “cc” came from 2[c].',
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { from: 1, to: 2, tone: 'yellow', style: 'fill' },
              { from: 4, to: 5, tone: 'yellow', style: 'fill' },
              { from: 7, to: 8, tone: 'yellow', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'accaccacc', tone: 'pink' }],
            say: { text: 'return cur ✓', tone: 'green' },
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
        'cntStack and strStack are the two rows of slots. The [ branch pushes and resets; the ] branch pops both and glues saved text + cur × k.',
      ],
      note: 'strings.Repeat writes cur k times in a row.',
      scene: {
        kind: 'code',
        code: "import \"strings\"\n\nfunc decodeString(s string) string {\n\tvar cntStack []int\n\tvar strStack []string\n\tcur := \"\"\n\tnum := 0\n\tfor i := 0; i < len(s); i++ {\n\t\tc := s[i]\n\t\tif c >= '0' && c <= '9' {\n\t\t\tnum = num*10 + int(c-'0')\n\t\t} else if c == '[' {\n\t\t\tcntStack = append(cntStack, num)\n\t\t\tstrStack = append(strStack, cur)\n\t\t\tnum, cur = 0, \"\"\n\t\t} else if c == ']' {\n\t\t\tk := cntStack[len(cntStack)-1]\n\t\t\tcntStack = cntStack[:len(cntStack)-1]\n\t\t\tprev := strStack[len(strStack)-1]\n\t\t\tstrStack = strStack[:len(strStack)-1]\n\t\t\tcur = prev + strings.Repeat(cur, k)\n\t\t} else {\n\t\t\tcur += string(c)\n\t\t}\n\t}\n\treturn cur\n}\n",
        notes: [
          {
            match: 'var cntStack []int',
            note: 'saved counts',
            tone: 'purple',
            role: 'setup',
            why: 'One slot per open [ — groups nest, so the newest is on top.',
          },
          {
            match: 'var strStack []string',
            note: 'saved texts from before each [',
            tone: 'purple',
            role: 'setup',
            why: 'Grows and shrinks together with cntStack.',
          },
          {
            match: 'cur := ""',
            note: 'the text of the group we are in',
            tone: 'blue',
            role: 'setup',
            why: 'Starts blank; ends as the whole message.',
          },
          {
            match: 'num := 0',
            note: 'the count being read',
            tone: 'orange',
            role: 'setup',
            why: 'A count like 12 could have several digits.',
          },
          {
            match: 'for i := 0; i < len(s)',
            note: 'one walk, left to right',
            tone: 'teal',
            role: 'loop',
            why: 'No rewriting of the note — each character is read once.',
          },
          {
            match: 'c := s[i]',
            note: 'the current character',
            tone: 'teal',
            role: 'lookup',
            why: 'A digit, a bracket, or a letter.',
          },
          {
            match: "if c >= '0' && c <= '9'",
            note: 'a digit?',
            tone: 'orange',
            role: 'branch',
            why: 'Digits build the repeat count for the next [.',
          },
          {
            match: "num = num*10 + int(c-'0')",
            note: 'grow the count digit by digit',
            tone: 'orange',
            role: 'update',
            why: '3, then later 2.',
          },
          {
            match: "} else if c == '['",
            note: 'an opening bracket?',
            tone: 'purple',
            role: 'branch',
            why: 'A new group starts; the outside must be saved.',
          },
          {
            match: 'cntStack = append(cntStack, num)',
            note: '[ : save the count…',
            tone: 'purple',
            role: 'push',
            why: 'Saves 3, then 2.',
          },
          {
            match: 'strStack = append(strStack, cur)',
            note: '…and the text so far',
            tone: 'purple',
            role: 'push',
            why: 'Saves "", then "a" — the text in front of each group.',
          },
          {
            match: 'num, cur = 0, ""',
            note: 'a blank page inside the group',
            tone: 'purple',
            role: 'setup',
            why: 'The inside is built on its own before it is repeated.',
          },
          {
            match: "} else if c == ']'",
            note: 'a closing bracket?',
            tone: 'green',
            role: 'branch',
            why: 'The inside is finished, so it can be repeated and glued on.',
          },
          {
            match: 'k := cntStack[len(cntStack)-1]',
            note: '] : pop the count',
            tone: 'green',
            role: 'pop',
            why: 'The top count belongs to this group: 2 first, then 3.',
          },
          {
            match: 'cntStack = cntStack[:len(cntStack)-1]',
            note: 'remove it',
            tone: 'green',
            role: 'pop',
            why: 'This group is done.',
          },
          {
            match: 'prev := strStack[len(strStack)-1]',
            note: 'and the text from before the [',
            tone: 'green',
            role: 'pop',
            why: '"a" for the inner group, "" for the outer.',
          },
          {
            match: 'strStack = strStack[:len(strStack)-1]',
            note: 'remove it',
            tone: 'green',
            role: 'pop',
            why: 'Keeps the two stacks the same height.',
          },
          {
            match: 'cur = prev + strings.Repeat(cur, k)',
            note: 'glue: before + inside × k',
            tone: 'green',
            role: 'update',
            why: '"a" + "c"×2 = "acc", then "" + "acc"×3 = "accaccacc".',
          },
          {
            match: 'cur += string(c)',
            note: 'a letter: write it on the page',
            tone: 'blue',
            role: 'update',
            why: 'Letters go into the group we are inside.',
          },
          {
            match: 'return cur',
            note: 'the whole message',
            tone: 'pink',
            role: 'result',
            why: 'Both stacks are empty, so cur is the fully unzipped note.',
          },
        ],
        cost: {
          time: 'O(n·N), n = input, N = output: each step may copy cur',
          space: 'O(N + n): the decoded text plus one slot per open [',
        },
      },
    },
  ],
};

export default spec;
