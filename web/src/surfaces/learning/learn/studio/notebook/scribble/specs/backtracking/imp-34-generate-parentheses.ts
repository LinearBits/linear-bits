import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 3 → ((())), (()()), (())(), ()(()), ()()() (5 strings).
 * Trace from the catalog solution (22 calls; ( is always tried before )):
 *   ((( → ((())) save 1 · back to (( → (() → (()( → (()()) save 2
 *   back to (() → (()) (close = open, only ( allowed) → (())() save 3
 *   back to ( → () → ()(( → ()(()) save 4 · back to ()( → ()() → ()()() save 5
 *   back to "": ) is never allowed while close = open = 0. Done.
 * Check: of all 64 strings of six brackets, exactly 5 are balanced.
 */

type Board = NonNullable<ArrayFrame['board']>;
const state = (open: number, close: number, saved: number, last?: string): Board => [
  { label: 'open', value: `${open}`, tone: 'blue' },
  { label: 'close', value: `${close}`, tone: 'orange' },
  { label: 'saved', value: `${saved} of 5`, tone: saved === 5 ? 'green' : 'pink' },
  ...(last ? [{ label: 'new', value: last, tone: 'green' as const }] : []),
];

const p = (text: string) => [...text.padEnd(6, ' ')].map((c) => (c === ' ' ? '' : c));

const spec: ScribbleSpec = {
  itemId: 'imp-34-generate-parentheses',
  title: 'How Generate Parentheses works',
  kicker: 'Three pairs of brackets, and every way to keep them balanced',
  steps: [
    {
      id: 'story',
      label: 'The brackets',
      title: 'Every balanced row of brackets',
      tone: 'teal',
      body: [
        'You have **3** opening brackets [[blue|(]] and **3** closing brackets [[orange|)]]. Line all six up in a row.',
        'A row is **balanced** when every ( gets its own ) later on, like (()()). List every balanced row.',
      ],
      note: 'Think of ( as opening a box and ) as shutting the newest open box. You can’t shut a box that isn’t open.',
      scene: {
        kind: 'story',
        headline: 'n = 3 pairs: which rows are balanced?',
        props: [
          { icon: 'box', label: 'Three (', sub: 'open a box', tone: 'blue', badge: '3' },
          { icon: 'lock', label: 'Three )', sub: 'shut a box', tone: 'orange', badge: '3' },
          { icon: 'scroll', label: 'Balanced rows', sub: 'list them all', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Every row uses all 6 brackets.',
      },
    },
    {
      id: 'brute',
      label: 'Try every row?',
      title: '64 rows, only 5 balanced',
      tone: 'pink',
      body: [
        'Each of the 6 spots holds ( or ). That makes 2 × 2 × 2 × 2 × 2 × 2 = **64** rows. Checking each one works, but only **5** pass.',
        'Better: never build a row that is already broken. Stop the moment a bracket would break the rules.',
      ],
      note: 'Checked: of all 64 six-bracket rows, exactly 5 are balanced.',
      scene: {
        kind: 'cards',
        headline: 'Check everything, or build only good rows?',
        cards: [
          {
            title: 'Make all, check',
            lines: ['build all 64 rows', 'check each one', '59 thrown away'],
            value: '64 built',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Build only good',
            lines: ['add a bracket only', 'when it is still legal', 'nothing thrown away'],
            value: '5 built',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'The trick: know which bracket is legal at each spot.',
      },
    },
    {
      id: 'balance',
      label: 'Count open boxes',
      title: 'Count how many boxes are open',
      tone: 'blue',
      body: [
        'Walk the row and keep a count: ( adds 1, ) takes 1 away. The count is how many boxes are open right now.',
        'A row is balanced when the count **never drops below 0** and ends at **0**.',
      ],
      note: 'Dropping below 0 means shutting a box that was never opened.',
      scene: {
        kind: 'array',
        headline: 'Open boxes after each bracket',
        rows: [
          { label: 'row', values: ['(', '(', ')', '(', ')', ')'] },
          { label: 'open now', values: [1, 2, 1, 2, 1, 0] },
        ],
        frames: [
          {
            hint: '(()()): the count goes 1, 2, 1, 2, 1, 0. Never below 0, ends at 0.',
            marks: [{ row: 1, from: 5, tone: 'green', style: 'ring' }],
            say: { text: 'balanced', tone: 'green' },
          },
          {
            hint: '())(((: at spot 2 the count drops to −1. Broken already!',
            fresh: true,
            values: [
              ['(', ')', ')', '(', '(', '('],
              [1, 0, -1, 0, 1, 2],
            ],
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 0, from: 3, to: 5, tone: 'faint', style: 'cross' },
            ],
            say: { text: 'no need to look past the bad )', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'Two rules',
      title: 'Two rules decide every bracket',
      tone: 'orange',
      body: [
        'Count the brackets placed so far: **open** = how many (, **close** = how many ).',
        'Add [[blue|(]] only while open < 3: you have only 3. Add [[orange|)]] only while close < open: some box must be open to shut.',
      ],
      note: 'Follow both rules and every finished row of 6 is balanced. No checking at the end.',
      scene: {
        kind: 'cards',
        headline: 'Which bracket may go next?',
        cards: [
          {
            title: 'Add (',
            lines: ['only while open < 3', 'you have just 3 of them'],
            value: 'open < n',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Add )',
            lines: ['only while close < open', 'a box must be open'],
            value: 'close<open',
            tone: 'orange',
            icon: 'lock',
          },
        ],
        footer: 'At each spot try ( first, then ).',
      },
    },
    {
      id: 'walk',
      label: 'Build the rows',
      title: 'Try (, then ), and back up',
      tone: 'green',
      body: [
        'Each spot tries [[blue|(]] first, then [[orange|)]], if the rules allow. A full row of 6 gets **saved**, then we back up to the last spot that still has a road to try.',
        'Crossed-out brackets are the ones we just backed out of.',
      ],
      note: 'In all, the search makes 22 calls to reach the 5 rows. None is wasted on a broken row.',
      scene: {
        kind: 'array',
        headline: 'The row being built',
        rows: [{ label: 'path', values: p('') }],
        frames: [
          {
            hint: 'Start: an empty row. open = 0, close = 0.',
            pointers: [{ at: 0, label: 'next', tone: 'purple' }],
            board: state(0, 0, 0),
          },
          {
            hint: '( three times: (((. open = 3, so no more ( are allowed.',
            values: [p('(((')],
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            pointers: [{ at: 3, label: 'next', tone: 'purple' }],
            board: state(3, 0, 0),
          },
          {
            hint: 'Only ) is legal now, three times: ((())). Six long: save it.',
            values: [p('((()))')],
            marks: [{ from: 3, to: 5, tone: 'orange', style: 'fill' }],
            board: state(3, 3, 1, '((()))'),
          },
          {
            hint: 'Back up to ((, whose ( road is done. Try ) there: (().',
            values: [p('(()')],
            marks: [{ from: 2, tone: 'orange', style: 'ring' }],
            pointers: [{ at: 3, label: 'next', tone: 'purple' }],
            board: state(2, 1, 1),
          },
          {
            hint: '( is legal again: (()(. Then ) twice: (()()). Save it.',
            values: [p('(()())')],
            marks: [{ from: 3, to: 5, tone: 'green', style: 'fill' }],
            board: state(3, 3, 2, '(()())'),
          },
          {
            hint: 'Back up to (() and try ): (()). close = open, so only ( is legal.',
            values: [p('(())')],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            pointers: [{ at: 4, label: 'next', tone: 'purple' }],
            board: state(2, 2, 2),
          },
          {
            hint: '( then ): (())(). Save it.',
            values: [p('(())()')],
            marks: [{ from: 4, to: 5, tone: 'green', style: 'fill' }],
            board: state(3, 3, 3, '(())()'),
          },
          {
            hint: 'Back up all the way to ( and try ) there: ().',
            values: [p('()')],
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            pointers: [{ at: 2, label: 'next', tone: 'purple' }],
            board: state(1, 1, 3),
          },
          {
            hint: '( twice: ()((. open = 3, so ) twice: ()(()). Save it.',
            values: [p('()(())')],
            marks: [{ from: 2, to: 5, tone: 'green', style: 'fill' }],
            board: state(3, 3, 4, '()(())'),
          },
          {
            hint: 'Back up to ()( and try ): ()(). close = open again.',
            values: [p('()()')],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            pointers: [{ at: 4, label: 'next', tone: 'purple' }],
            board: state(2, 2, 4),
          },
          {
            hint: '( then ): ()()(). Save it.',
            values: [p('()()()')],
            marks: [{ from: 4, to: 5, tone: 'green', style: 'fill' }],
            board: state(3, 3, 5, '()()()'),
          },
          {
            hint: 'Back up to the empty row. ) is never legal first (close = open = 0). Done!',
            values: [p('')],
            pointers: [{ at: 0, label: 'next', tone: 'purple' }],
            board: [
              { label: 'saved', value: '5 of 5', tone: 'green' },
              { label: 'calls', value: '22' },
            ],
            say: { text: 'five balanced rows, zero broken ones built', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The five balanced rows',
      tone: 'pink',
      body: [
        'In the order they were saved: [[pink|((())), (()()), (())(), ()(()), ()()()]].',
        'Each row starts with ( and ends with ), because the rules forbid anything else there.',
      ],
      note: 'Answer for n = 3: these 5 rows, in any order.',
      scene: {
        kind: 'grid',
        headline: 'One balanced row per line',
        rowLabels: ['1', '2', '3', '4', '5'],
        colLabels: ['0', '1', '2', '3', '4', '5'],
        cells: [
          ['(', '(', '(', ')', ')', ')'],
          ['(', '(', ')', '(', ')', ')'],
          ['(', '(', ')', ')', '(', ')'],
          ['(', ')', '(', '(', ')', ')'],
          ['(', ')', '(', ')', '(', ')'],
        ],
        frames: [
          {
            hint: 'Five rows, saved top to bottom.',
            marks: [{ r: 0, c: 0, r2: 4, c2: 5, tone: 'green', style: 'done' }],
            board: [{ label: 'rows', value: '5', tone: 'pink' }],
          },
          {
            hint: 'Column 0 is always ( and column 5 is always ).',
            marks: [
              { r: 0, c: 0, r2: 4, c2: 0, tone: 'blue', style: 'fill' },
              { r: 0, c: 5, r2: 4, c2: 5, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'rows', value: '5', tone: 'pink' }],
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
        'btParen is one spot of the row: if the row is full, save it; otherwise try ( if open < n, then ) if close < open.',
      ],
      note: 'path+"(" makes a new string, so backing up needs no undo: the old path is untouched.',
      scene: {
        kind: 'code',
        code: 'func genValidParen(n int) []string {\n\tres := make([]string, 0)\n\tbtParen(n, 0, 0, "", &res)\n\treturn res\n}\n\nfunc btParen(n, open, close int, path string, res *[]string) {\n\tif len(path) == 2*n {\n\t\t*res = append(*res, path)\n\t\treturn\n\t}\n\tif open < n {\n\t\tbtParen(n, open+1, close, path+"(", res)\n\t}\n\tif close < open {\n\t\tbtParen(n, open, close+1, path+")", res)\n\t}\n}\n',
        notes: [
          {
            match: 'res := make([]string, 0)',
            note: 'the saved rows',
            tone: 'pink',
            role: 'setup',
            why: 'Every balanced row reaching length 6 is added here, in the order the walk finds it.',
          },
          {
            match: 'btParen(n, 0, 0, "", &res)',
            note: 'empty row, open = close = 0',
            tone: 'purple',
            role: 'recurse',
            why: 'The walk starts before any bracket is placed, so both counts are 0 and only ( is allowed.',
          },
          {
            match: 'return res',
            note: 'the five balanced rows',
            tone: 'pink',
            role: 'result',
            why: 'Trying ( before ) at every spot hands back ((())) first and ()()() last.',
          },
          {
            match: 'if len(path) == 2*n {',
            note: 'all 6 brackets placed?',
            tone: 'green',
            role: 'guard',
            why: 'The two rules never let a row break, so any row that reaches 2n brackets is already balanced.',
          },
          {
            match: '*res = append(*res, path)',
            note: 'save the balanced row',
            tone: 'green',
            role: 'push',
            why: 'path is a string, which never changes, so it can be saved without copying.',
          },
          {
            match: 'return',
            note: 'back up to the last open choice',
            tone: 'green',
            role: 'guard',
            why: 'A full row has no spots left, so the walk goes back to the last spot that still has a road.',
          },
          {
            match: 'if open < n {',
            note: 'rule 1: a ( is left to use',
            tone: 'blue',
            role: 'guard',
            why: 'We only own n opening brackets; a fourth ( could never be closed in a 6-bracket row.',
          },
          {
            match: 'path+"(", res)',
            note: 'place ( and go on',
            tone: 'blue',
            role: 'recurse',
            why: 'Tried first, so rows with more ( at the front, like ((())), are saved first.',
          },
          {
            match: 'if close < open {',
            note: 'rule 2: some box is open',
            tone: 'orange',
            role: 'guard',
            why: 'A ) needs an open box to shut. This stops the count from ever dropping below 0.',
          },
          {
            match: 'path+")", res)',
            note: 'place ) and go on',
            tone: 'orange',
            role: 'recurse',
            why: 'Tried after the ( branch is fully explored: this is the back-up-and-try-the-other-road step.',
          },
        ],
        cost: {
          time: 'one call per legal prefix, each copy O(n) (Catalan-sized)',
          space: 'O(n) call depth, plus the saved rows',
        },
      },
    },
  ],
};

export default spec;
