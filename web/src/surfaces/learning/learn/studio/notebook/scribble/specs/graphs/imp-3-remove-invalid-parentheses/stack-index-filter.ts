import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): s = "(a)())" → ["(a())", "(a)()"].
 * Count pass (traced): open ( after each symbol 1 1 0 1 0 0, extra ) 0 0 0 0 0 1
 *   → erase 0 "(" and 1 ")".
 * Search (traced, erase is tried before keep):
 *   keep ( · keep a · erase ) at 2 · keep ( · keep ) · keep ) → "(a())"
 *   back to 2, keep ) · keep ( · erase ) at 4 · keep ) at 5 → "(a)()"
 *   back to 4, keep ) · erase ) at 5 → "(a)()" again (the set keeps one); keeping it is
 *   impossible (bus empty). No early give-up fires on this log.
 * Sorted: "(a())" < "(a)()" because "(" comes before ")".
 */

const e = '';
const log = ['(', 'a', ')', '(', ')', ')'];

const spec: ScribbleSpec = {
  itemId: 'imp-3-remove-invalid-parentheses',
  solution: {
    approachId: 'stack-index-filter',
    label: 'Counted-removal backtracking',
    file: 'variants/alternate.go',
  },
  title: 'Invalid Parentheses by counted erases',
  kicker: 'Count the extra brackets first, then try every keep-or-erase choice',
  steps: [
    {
      id: 'story',
      label: 'The bus log',
      title: 'Fix the bus log',
      tone: 'teal',
      body: [
        'A bus driver logs passengers: [[green|(]] means someone gets **on**, [[orange|)]] means someone gets **off**. Letters are just notes and change nothing.',
        'Today’s log says **(a)())** — impossible! Erase as **few** brackets as you can to make it possible, and list every different fixed log.',
      ],
      note: 'A log is possible when nobody ever gets off an empty bus, and the bus ends empty.',
      scene: {
        kind: 'story',
        headline: 'Fewest erases → every fixed log',
        props: [
          { icon: 'ticket', label: 'The log', sub: '(a)())', tone: 'teal' },
          { icon: 'person', label: '( on   ) off', sub: 'letters: notes', tone: 'orange' },
          { icon: 'magnifier', label: 'Fixed logs', sub: 'fewest erases', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'erase', tone: 'faint', dashed: true },
        ],
        footer: 'This time: count the extra brackets first, then choose.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Rounds of erases, or count first?',
      tone: 'pink',
      body: [
        'The main way works in rounds: every log with 1 erase, then every log with 2, and so on, with a queue and a “seen” list. The first round with a possible log wins.',
        'This way first [[purple|counts]] exactly how many ( and ) must go. Then it walks the log making [[green|keep-or-erase]] choices, using up exactly that many erases.',
      ],
      note: 'Both can blow up on a nasty log. This way holds one half-built log at a time, but can build the same fix twice — so it keeps fixes in a set and sorts them.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the fixes',
        cards: [
          {
            title: 'Round by round',
            lines: [
              '1 erase, then 2, then…',
              'queue every version',
              'stop at the first good round',
            ],
            value: 'BFS',
            tone: 'pink',
            icon: 'stairs',
          },
          {
            title: 'Count + choose',
            lines: ['count the extra ( and )', 'erase exactly that many', 'keep-or-erase choices'],
            value: 'backtrack',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Same log, same fixes. Here we count first, then choose.',
      },
    },
    {
      id: 'count',
      label: 'Count the extras',
      title: 'How many brackets must go?',
      tone: 'purple',
      body: [
        'Read the log once. Keep a count of [[blue|open (]] — people still on the bus. A ) lets one off. But a ) that arrives when the bus is **empty** can never be matched: it is an [[red|extra )]].',
        'At the end, every open ( left over is an extra ( too. Extras are exactly what must be erased.',
      ],
      note: 'This tells us HOW MANY to erase, not WHICH ones. Any of the ) could be the one that goes.',
      scene: {
        kind: 'array',
        headline: 'Open ( and extra ) after each symbol',
        rows: [
          { label: 'log', values: log },
          { label: 'open (', values: [e, e, e, e, e, e] },
          { label: 'extra )', values: [e, e, e, e, e, e] },
        ],
        frames: [
          {
            hint: '( — someone gets on: 1 open.',
            values: [log, [1, e, e, e, e, e], [0, e, e, e, e, e]],
            pointers: [{ at: 0, label: 'read', tone: 'blue' }],
          },
          {
            hint: 'a — just a note. Still 1 open.',
            values: [log, [1, 1, e, e, e, e], [0, 0, e, e, e, e]],
            pointers: [{ at: 1, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — matches the open (. 0 open.',
            values: [log, [1, 1, 0, e, e, e], [0, 0, 0, e, e, e]],
            pointers: [{ at: 2, label: 'read', tone: 'blue' }],
          },
          {
            hint: '( — 1 open again.',
            values: [log, [1, 1, 0, 1, e, e], [0, 0, 0, 0, e, e]],
            pointers: [{ at: 3, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — matched. 0 open.',
            values: [log, [1, 1, 0, 1, 0, e], [0, 0, 0, 0, 0, e]],
            pointers: [{ at: 4, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — but nobody is open! This one can never be matched: 1 extra ).',
            values: [log, [1, 1, 0, 1, 0, 0], [0, 0, 0, 0, 0, 1]],
            pointers: [{ at: 5, label: 'read', tone: 'red' }],
            marks: [{ row: 2, from: 5, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'End: 0 open ( left over and 1 extra ). Erase exactly 0 ( and 1 ).',
            marks: [
              { row: 1, from: 5, tone: 'blue', style: 'ring' },
              { row: 2, from: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'erase (', value: '0', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'red' },
            ],
            say: { text: 'fewest erases = 1, known before any search', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'The choices',
      title: 'Keep or erase, symbol by symbol',
      tone: 'orange',
      body: [
        'Now walk the log from the left. At each bracket, try [[orange|erasing]] it — if an erase of that kind is still planned — and then try [[green|keeping]] it. Letters are always kept.',
        'A ) can only be kept if someone is on the bus. At the end, a log counts only if the bus is empty **and** every planned erase was used.',
      ],
      note: 'One more shortcut: if more erases are planned than symbols are left, that branch gives up at once.',
      scene: {
        kind: 'cards',
        headline: 'What each symbol may do',
        cards: [
          {
            title: 'A (',
            lines: ['erase: if planned', 'keep: bus + 1'],
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'A )',
            lines: ['erase: if planned', 'keep: if bus > 0'],
            tone: 'orange',
            icon: 'door',
          },
          {
            title: 'A letter',
            lines: ['always kept', 'bus unchanged'],
            tone: 'teal',
            icon: 'letters',
          },
        ],
        footer: 'Erase is tried first, then keep: each choice is a branch.',
      },
    },
    {
      id: 'erase-first',
      label: 'Erase the first )',
      title: 'Branch 1: erase the ) at symbol 2',
      tone: 'green',
      body: [
        'Watch the board: [[green|kept]] is the log built so far, **bus** is how many people are on, and [[orange|erase )]] is how many ) erases are still planned.',
        'Green boxes are kept, crossed boxes are erased.',
      ],
      note: 'No ( erases are planned, so every ( is simply kept.',
      scene: {
        kind: 'array',
        headline: 'One choice per symbol',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'Start at symbol 0 with an empty bus and one ) erase planned.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            board: [
              { label: 'kept', value: 'nothing', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 0 is a (. No ( erase is planned, so keep it. Bus 1.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'kept', value: '(', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 1 is the letter a: always kept.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'kept', value: '(a', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 2 is a ), and one ) erase is planned. Try erasing it first.',
            pointers: [{ at: 2, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'orange', style: 'cross' },
            ],
            board: [
              { label: 'kept', value: '(a', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 3 is a (: keep it. Bus 2.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'orange', style: 'cross' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'kept', value: '(a(', tone: 'green' },
              { label: 'bus', value: '2', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 4 is a ). No ) erases left, but the bus has 2 people: keep it. Bus 1.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'orange', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'kept', value: '(a()', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 5 is a ). Someone is on the bus: keep it. Bus 0.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'orange', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'kept', value: '(a())', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'End of the log: the bus is empty and no erases are left. (a()) is a fix!',
            pointers: [{ at: 6, label: 'end', tone: 'pink' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'cross' },
              { from: 3, to: 5, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'kept', value: '(a())', tone: 'green' },
              { label: 'fixes', value: '(a())', tone: 'pink' },
            ],
            say: { text: 'fix found: (a())', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'keep-first',
      label: 'Keep the first )',
      title: 'Branch 2: keep the ) at symbol 2',
      tone: 'blue',
      body: [
        'Now step **back** to symbol 2 and take the other choice: keep that ). The erase is still planned, so it must land on a later ).',
        'This branch finds [[pink|(a)()]] — twice! Erasing symbol 4 or symbol 5 gives the same log.',
      ],
      note: 'The fixes go into a set, so the second (a)() is stored only once.',
      scene: {
        kind: 'array',
        headline: 'Back to symbol 2: keep it this time',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'Back at symbol 2: keep the ). Bus 0, and one ) erase is still planned.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'kept', value: '(a)', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 3 is a (: keep it. Bus 1.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'kept', value: '(a)(', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 4 is a ) and an erase is planned: try erasing it first.',
            pointers: [{ at: 4, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'fill' },
              { from: 4, tone: 'orange', style: 'cross' },
            ],
            board: [
              { label: 'kept', value: '(a)(', tone: 'green' },
              { label: 'bus', value: '1', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 5 is a ). No erases left, but the bus has 1: keep it. Bus 0. Fix: (a)()!',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'orange', style: 'cross' },
              { from: 5, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'kept', value: '(a)()', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'fixes', value: '(a()) (a)()', tone: 'pink' },
            ],
          },
          {
            hint: 'Back at symbol 4: keep the ) this time. Bus 0, one erase still planned.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'kept', value: '(a)()', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'erase )', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Symbol 5 is a ): erase it (planned). Keeping it is impossible — the bus is empty.',
            pointers: [{ at: 5, label: 'i', tone: 'orange' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 5, tone: 'orange', style: 'cross' },
            ],
            board: [
              { label: 'kept', value: '(a)()', tone: 'green' },
              { label: 'bus', value: '0', tone: 'blue' },
              { label: 'erase )', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'End: bus empty, no erases left — (a)() again! The set already has it.',
            pointers: [{ at: 6, label: 'end', tone: 'pink' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'cross' },
            ],
            board: [
              { label: 'kept', value: '(a)()', tone: 'green' },
              { label: 'fixes', value: '(a()) (a)()', tone: 'pink' },
            ],
            say: { text: 'same log twice → stored once', tone: 'purple' },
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
        'Erase the ) at symbol 2 → [[pink|(a())]]. Erase the ) at symbol 4 (or 5, same result) → [[pink|(a)()]].',
        'The set holds the two different fixes. Sorting puts (a()) first, because ( comes before ) in the computer’s letter order.',
      ],
      note: 'Answer: ["(a())", "(a)()"] — the same two fixes as the round-by-round way.',
      scene: {
        kind: 'array',
        headline: 'Two fixed logs, one erase each',
        rows: [
          { label: 'fix 1', values: log },
          { label: 'fix 2', values: log },
        ],
        frames: [
          {
            hint: 'Fix 1 erases symbol 2. Fix 2 erases symbol 4.',
            marks: [
              { row: 0, from: 2, tone: 'pink', style: 'cross' },
              { row: 1, from: 4, tone: 'pink', style: 'cross' },
            ],
            board: [
              { label: 'fix 1', value: '(a())', tone: 'pink' },
              { label: 'fix 2', value: '(a)()', tone: 'pink' },
            ],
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
        'The first loop is the count. search(index, balance, left, right) is one spot in the walk: balance is the bus, left and right are the ( and ) erases still planned, and path is the kept log.',
      ],
      note: 'path grows on a keep and shrinks back right after, so the other choice starts from the same spot.',
      scene: {
        kind: 'code',
        code: "import \"sort\"\n\nfunc removeInvalidParentheses(s string) []string {\n\tremoveLeft, removeRight := 0, 0\n\tfor index := 0; index < len(s); index++ {\n\t\tif s[index] == '(' {\n\t\t\tremoveLeft++\n\t\t} else if s[index] == ')' {\n\t\t\tif removeLeft > 0 {\n\t\t\t\tremoveLeft--\n\t\t\t} else {\n\t\t\t\tremoveRight++\n\t\t\t}\n\t\t}\n\t}\n\tresults := make(map[string]struct{})\n\tpath := make([]byte, 0, len(s))\n\tvar search func(int, int, int, int)\n\tsearch = func(index, balance, left, right int) {\n\t\tif left+right > len(s)-index {\n\t\t\treturn\n\t\t}\n\t\tif index == len(s) {\n\t\t\tif balance == 0 && left == 0 && right == 0 {\n\t\t\t\tresults[string(path)] = struct{}{}\n\t\t\t}\n\t\t\treturn\n\t\t}\n\t\tcharacter := s[index]\n\t\tif character == '(' {\n\t\t\tif left > 0 {\n\t\t\t\tsearch(index+1, balance, left-1, right)\n\t\t\t}\n\t\t\tpath = append(path, character)\n\t\t\tsearch(index+1, balance+1, left, right)\n\t\t\tpath = path[:len(path)-1]\n\t\t\treturn\n\t\t}\n\t\tif character == ')' {\n\t\t\tif right > 0 {\n\t\t\t\tsearch(index+1, balance, left, right-1)\n\t\t\t}\n\t\t\tif balance > 0 {\n\t\t\t\tpath = append(path, character)\n\t\t\t\tsearch(index+1, balance-1, left, right)\n\t\t\t\tpath = path[:len(path)-1]\n\t\t\t}\n\t\t\treturn\n\t\t}\n\t\tpath = append(path, character)\n\t\tsearch(index+1, balance, left, right)\n\t\tpath = path[:len(path)-1]\n\t}\n\tsearch(0, 0, removeLeft, removeRight)\n\tanswer := make([]string, 0, len(results))\n\tfor candidate := range results {\n\t\tanswer = append(answer, candidate)\n\t}\n\tsort.Strings(answer)\n\treturn answer\n}\n",
        notes: [
          {
            match: 'removeLeft, removeRight := 0, 0',
            note: 'how many ( and ) must go',
            tone: 'purple',
            role: 'setup',
            why: 'Counting first tells the search exactly how many erases to make, so no rounds of tries are needed.',
          },
          {
            match: 'for index := 0; index < len(s); index++ {',
            note: 'read the log once',
            tone: 'purple',
            role: 'loop',
            why: 'One pass finds the fewest erases: 0 “(” and 1 “)” here.',
          },
          {
            match: "if s[index] == '(' {",
            note: 'someone gets on',
            tone: 'blue',
            role: 'compare',
            why: 'An open ( waits for a ) to match it.',
          },
          {
            match: 'removeLeft++',
            note: 'one more open (',
            tone: 'blue',
            role: 'update',
            why: 'Any still open at the end must be erased.',
          },
          {
            match: "} else if s[index] == ')' {",
            note: 'someone gets off',
            tone: 'orange',
            role: 'compare',
            why: 'Letters fall through both tests and change nothing.',
          },
          {
            match: 'if removeLeft > 0 {',
            note: 'anyone on the bus?',
            tone: 'green',
            role: 'compare',
            why: 'A ) can only match an ( still open.',
          },
          {
            match: 'removeLeft--',
            note: 'a ) matches an open (',
            tone: 'green',
            role: 'update',
            why: 'That pair is fine and needs no erase.',
          },
          {
            match: 'removeRight++',
            note: 'nobody open: this ) must go',
            tone: 'red',
            role: 'update',
            why: 'The last ) of (a)()) finds the bus empty: 1 extra ).',
          },
          {
            match: 'results := make(map[string]struct{})',
            note: 'a set: each fix stored once',
            tone: 'purple',
            role: 'setup',
            why: 'Erasing symbol 4 or 5 gives the same (a)(), and the set keeps one.',
          },
          {
            match: 'path := make([]byte, 0, len(s))',
            note: 'the log built so far',
            tone: 'green',
            role: 'setup',
            why: 'One shared buffer, grown and shrunk as the search goes and comes back.',
          },
          {
            match: 'var search func(int, int, int, int)',
            note: 'the keep-or-erase search',
            tone: 'orange',
            role: 'setup',
            why: 'Declared first so it can call itself.',
          },
          {
            match: 'search = func(index, balance, left, right int) {',
            note: 'symbol index, bus, erases left',
            tone: 'orange',
            role: 'setup',
            why: 'Each call decides one symbol; the call stack remembers the choices so far.',
          },
          {
            match: 'if left+right > len(s)-index {',
            note: 'more erases than symbols left: give up',
            tone: 'red',
            role: 'guard',
            why: 'The planned erases can’t all fit, so this branch can never finish. It never fires on this log.',
          },
          {
            match: 'return',
            note: 'dead branch',
            tone: 'red',
            role: 'guard',
            why: 'Step back and try the other choice.',
          },
          {
            match: 'if index == len(s) {',
            note: 'end of the log',
            tone: 'pink',
            role: 'compare',
            why: 'Every symbol has been kept or erased.',
          },
          {
            match: 'if balance == 0 && left == 0 && right == 0 {',
            note: 'bus empty, every erase used: a fix!',
            tone: 'pink',
            role: 'compare',
            why: 'Exactly the planned erases, and nobody left on the bus.',
          },
          {
            match: 'results[string(path)] = struct{}{}',
            note: 'store the fixed log',
            tone: 'pink',
            role: 'store',
            why: 'First “(a())”, then “(a)()”, twice.',
          },
          {
            match: 'return',
            note: 'this branch is done',
            tone: 'pink',
            role: 'guard',
            why: 'Back up to try other choices.',
          },
          {
            match: 'character := s[index]',
            note: 'the symbol to decide',
            tone: 'orange',
            role: 'lookup',
            why: 'A (, a ), or a letter.',
          },
          {
            match: "if character == '(' {",
            note: 'an open bracket?',
            tone: 'green',
            role: 'compare',
            why: 'It can be erased (if planned) or kept.',
          },
          {
            match: 'if left > 0 {',
            note: 'an ( erase still planned?',
            tone: 'orange',
            role: 'branch',
            why: 'Here 0 are planned, so no ( is ever erased.',
          },
          {
            match: 'search(index+1, balance, left-1, right)',
            note: 'try erasing this (',
            tone: 'orange',
            role: 'recurse',
            why: 'Erase is tried before keep, which decides the order fixes are found.',
          },
          {
            match: 'path = append(path, character)',
            note: 'keep it…',
            tone: 'green',
            role: 'push',
            why: 'Writes the ( into the log.',
          },
          {
            match: 'search(index+1, balance+1, left, right)',
            note: 'keep it: one more on the bus',
            tone: 'green',
            role: 'recurse',
            why: 'The bus count rises by one.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'undo the keep before stepping back',
            tone: 'yellow',
            role: 'pop',
            why: 'The shared buffer must look as before for the caller’s next choice.',
          },
          {
            match: 'return',
            note: 'done with this (',
            tone: 'green',
            role: 'guard',
            why: 'Both choices were tried.',
          },
          {
            match: "if character == ')' {",
            note: 'a closing bracket?',
            tone: 'orange',
            role: 'compare',
            why: 'Erase if planned, keep if someone is on.',
          },
          {
            match: 'if right > 0 {',
            note: 'a ) erase still planned?',
            tone: 'orange',
            role: 'branch',
            why: '1 planned: the first branch erases the ) at symbol 2.',
          },
          {
            match: 'search(index+1, balance, left, right-1)',
            note: 'try erasing this )',
            tone: 'orange',
            role: 'recurse',
            why: 'Erasing at 2 leads to “(a())”.',
          },
          {
            match: 'if balance > 0 {',
            note: 'keep a ) only if someone is on',
            tone: 'blue',
            role: 'branch',
            why: 'A ) on an empty bus is impossible, so that branch is never tried.',
          },
          {
            match: 'path = append(path, character)',
            note: 'keep the )',
            tone: 'blue',
            role: 'push',
            why: 'Someone gets off.',
          },
          {
            match: 'search(index+1, balance-1, left, right)',
            note: 'one fewer on the bus',
            tone: 'blue',
            role: 'recurse',
            why: 'Keeping 2 then erasing 4 leads to “(a)()”.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'undo the keep',
            tone: 'yellow',
            role: 'pop',
            why: 'Restores the buffer for the step back.',
          },
          {
            match: 'return',
            note: 'done with this )',
            tone: 'orange',
            role: 'guard',
            why: 'Both choices were tried.',
          },
          {
            match: 'path = append(path, character)',
            note: 'letters are always kept',
            tone: 'teal',
            role: 'push',
            why: 'A letter changes nothing on the bus.',
          },
          {
            match: 'search(index+1, balance, left, right)',
            note: 'on to the next symbol',
            tone: 'teal',
            role: 'recurse',
            why: 'Same bus, same erases planned.',
          },
          {
            match: 'path = path[:len(path)-1]',
            note: 'undo the letter',
            tone: 'yellow',
            role: 'pop',
            why: 'Leave the buffer as the caller had it.',
          },
          {
            match: 'search(0, 0, removeLeft, removeRight)',
            note: 'start at symbol 0, bus empty',
            tone: 'orange',
            role: 'recurse',
            why: 'With exactly the counted erases, every fix found is a fewest-erase fix.',
          },
          {
            match: 'answer := make([]string, 0, len(results))',
            note: 'the set as a list',
            tone: 'pink',
            role: 'setup',
            why: 'A map has no order, so the fixes are copied out to sort.',
          },
          {
            match: 'for candidate := range results {',
            note: 'every different fix',
            tone: 'pink',
            role: 'loop',
            why: 'Two here.',
          },
          {
            match: 'answer = append(answer, candidate)',
            note: 'add it to the list',
            tone: 'pink',
            role: 'push',
            why: 'Map order is random, hence the sort next.',
          },
          {
            match: 'sort.Strings(answer)',
            note: 'fixes in sorted order',
            tone: 'pink',
            role: 'sort',
            why: '( comes before ), so “(a())” is first.',
          },
          {
            match: 'return answer',
            note: '(a()) and (a)()',
            tone: 'pink',
            role: 'result',
            why: 'The same two fixes as the main way’s rounds.',
          },
        ],
        cost: {
          time: 'up to 2ᵖ choices, n each, plus sorting → O(n²·2ᵖ)',
          space: 'one half-built log plus the fixes → O(n·R)',
        },
      },
    },
  ],
};

export default spec;
