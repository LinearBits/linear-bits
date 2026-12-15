import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "(a)())" → ["(a())", "(a)()"].
 * Level 1 queue (traced): a)()) (a()) (a))) (a)() — erasing j = 5 repeats
 * (a)() and is skipped. a)()) is checked before anything valid, so its
 * children reach the queue but are never checked.
 */

const e = '';
const log = ['(', 'a', ')', '(', ')', ')'];

const spec: ScribbleSpec = {
  itemId: 'imp-3-remove-invalid-parentheses',
  title: 'How Remove Invalid Parentheses works',
  kicker: 'A bus log with a typo, an eraser, and one erase at a time',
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
        footer: 'Letters are never erased — only brackets.',
      },
    },
    {
      id: 'check',
      label: 'The bus check',
      title: 'Is a log possible?',
      tone: 'blue',
      body: [
        'Read the log left to right and keep a [[blue|count]] of people on the bus: +1 for (, −1 for ), letters do nothing.',
        'If the count ever drops **below 0**, someone got off an empty bus — impossible. At the end the count must be exactly 0.',
      ],
      note: 'This check is one quick walk over the log.',
      scene: {
        kind: 'array',
        headline: 'People on the bus after each symbol',
        rows: [
          { label: 'log', values: log },
          { label: 'count', values: [e, e, e, e, e, e] },
        ],
        frames: [
          {
            hint: '( — someone gets on. Count 1.',
            values: [log, [1, e, e, e, e, e]],
            pointers: [{ at: 0, label: 'read', tone: 'blue' }],
          },
          {
            hint: 'a — just a note. Still 1.',
            values: [log, [1, 1, e, e, e, e]],
            pointers: [{ at: 1, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — they get off. Count 0.',
            values: [log, [1, 1, 0, e, e, e]],
            pointers: [{ at: 2, label: 'read', tone: 'blue' }],
          },
          {
            hint: '( — someone new gets on. Count 1.',
            values: [log, [1, 1, 0, 1, e, e]],
            pointers: [{ at: 3, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — off again. Count 0.',
            values: [log, [1, 1, 0, 1, 0, e]],
            pointers: [{ at: 4, label: 'read', tone: 'blue' }],
          },
          {
            hint: ') — but the bus is empty! Count −1. This log is impossible.',
            values: [log, [1, 1, 0, 1, 0, -1]],
            pointers: [{ at: 5, label: 'read', tone: 'red' }],
            marks: [{ row: 1, from: 5, tone: 'red', style: 'ring' }],
            say: { text: 'below 0 → invalid', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Erase how?',
      title: 'Try every erase, or one at a time?',
      tone: 'pink',
      body: [
        'The log has 5 brackets. Every bracket is erased or kept, so there are 2⁵ = 32 versions. A longer log doubles that with every bracket.',
        'Smarter: try all logs with **1** erase first, then all with **2**, and so on. The first round that has a possible log has the [[pink|fewest erases]].',
      ],
      note: 'Rounds of “one more erase” are a BFS (breadth-first search): round k = logs with k brackets erased.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Every combo',
            lines: ['32 versions here', 'doubles per bracket', 'check them all'],
            value: '2ⁿ',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Round by round',
            lines: ['0 erases, then 1, 2…', 'stop at the first', 'round that works'],
            value: 'BFS',
            tone: 'pink',
            icon: 'stairs',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'round-one',
      label: 'Round 1: one erase',
      title: 'Round 0 fails, so erase one',
      tone: 'orange',
      body: [
        'Round 0 is the log itself, and it fails the bus check. So make every log with **one** bracket erased and put each new one in a [[yellow|queue]].',
        'Two erases can give the same log. A “seen” list makes sure each version is queued only once.',
      ],
      note: 'Round 1 ends up with 4 different logs, not 5.',
      scene: {
        kind: 'array',
        headline: 'Erase one symbol at a time',
        rows: [{ label: 'log', values: log }],
        frames: [
          {
            hint: 'Erase symbol 0 → a)()). New! Queue it.',
            pointers: [{ at: 0, label: 'j', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'cross' }],
            board: [
              { label: 'new log', value: 'a)())', tone: 'orange' },
              { label: 'queued', value: '1', tone: 'yellow' },
            ],
          },
          {
            hint: 'Symbol 1 is the letter a — letters are never erased. Skip.',
            pointers: [{ at: 1, label: 'j', tone: 'orange' }],
            marks: [{ from: 1, tone: 'faint', style: 'ring' }],
            board: [{ label: 'queued', value: '1', tone: 'yellow' }],
          },
          {
            hint: 'Erase symbol 2 → (a()). New! Queue it.',
            pointers: [{ at: 2, label: 'j', tone: 'orange' }],
            marks: [{ from: 2, tone: 'orange', style: 'cross' }],
            board: [
              { label: 'new log', value: '(a())', tone: 'orange' },
              { label: 'queued', value: '2', tone: 'yellow' },
            ],
          },
          {
            hint: 'Erase symbol 3 → (a))). New! Queue it.',
            pointers: [{ at: 3, label: 'j', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'cross' }],
            board: [
              { label: 'new log', value: '(a)))', tone: 'orange' },
              { label: 'queued', value: '3', tone: 'yellow' },
            ],
          },
          {
            hint: 'Erase symbol 4 → (a)(). New! Queue it.',
            pointers: [{ at: 4, label: 'j', tone: 'orange' }],
            marks: [{ from: 4, tone: 'orange', style: 'cross' }],
            board: [
              { label: 'new log', value: '(a)()', tone: 'orange' },
              { label: 'queued', value: '4', tone: 'yellow' },
            ],
          },
          {
            hint: 'Erase symbol 5 → (a)() again! Already seen, so it is not queued twice.',
            pointers: [{ at: 5, label: 'j', tone: 'orange' }],
            marks: [{ from: 5, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'new log', value: 'seen before', tone: 'red' },
              { label: 'queued', value: '4', tone: 'yellow' },
            ],
          },
        ],
      },
    },
    {
      id: 'check-round',
      label: 'Check round 1',
      title: 'Check every log in round 1',
      tone: 'green',
      body: [
        'Now take the 4 logs from the queue, in order, and run the bus check on each.',
        'Once one passes, we know **1 erase** is the minimum. We still check the rest of this round — but we stop making new erases.',
      ],
      note: 'Before anything passed, a)()) had already queued its own erases for round 2. They are never checked.',
      scene: {
        kind: 'array',
        headline: 'Round 1: the bus check on each log',
        rows: [
          { label: 'log', values: ['a', ')', '(', ')', ')'] },
          { label: 'count', values: [e, e, e, e, e] },
        ],
        frames: [
          {
            hint: 'a)()): the count hits −1 at symbol 1. Fails. Nothing has passed yet, so queue its erases.',
            values: [
              ['a', ')', '(', ')', ')'],
              [0, -1, e, e, e],
            ],
            marks: [{ row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [{ label: 'kept', value: 'none yet', tone: 'pink' }],
          },
          {
            hint: '(a()): 1, 1, 2, 1, 0 — never below 0, ends at 0. It passes!',
            fresh: true,
            values: [
              ['(', 'a', '(', ')', ')'],
              [1, 1, 2, 1, 0],
            ],
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'kept', value: '(a())', tone: 'pink' }],
            say: { text: 'found one: no more erasing', tone: 'green' },
          },
          {
            hint: '(a))): the count hits −1 at symbol 3. Fails.',
            fresh: true,
            values: [
              ['(', 'a', ')', ')', ')'],
              [1, 1, 0, -1, e],
            ],
            marks: [{ row: 1, from: 3, tone: 'red', style: 'ring' }],
            board: [{ label: 'kept', value: '(a())', tone: 'pink' }],
          },
          {
            hint: '(a)(): 1, 1, 0, 1, 0 — it passes too!',
            fresh: true,
            values: [
              ['(', 'a', ')', '(', ')'],
              [1, 1, 0, 1, 0],
            ],
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'kept', value: '(a()) (a)()', tone: 'pink' }],
          },
          {
            hint: 'Round 1 is over and something passed. Stop — round 2 is never looked at.',
            board: [
              { label: 'kept', value: '(a()) (a)()', tone: 'pink' },
              { label: 'erases', value: '1', tone: 'green' },
            ],
            say: { text: 'fewest erases = 1', tone: 'pink' },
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
        'Erase the ) at position 2 → [[pink|(a())]]. Erase the ) at position 4 (or 5, same result) → [[pink|(a)()]].',
        'No log with 0 erases works, so these two are all the fixes with the fewest erases.',
      ],
      note: 'Answer: ["(a())", "(a)()"] — any order is fine.',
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
        'The queue holds one round at a time, vis is the “seen” list, and isValid is the bus check. found stops new erases once a round has a winner.',
      ],
      note: 'In the worst case every subset of brackets is tried, each checked in one walk.',
      scene: {
        kind: 'code',
        code: "func removeInvalidParentheses(s string) []string {\n\tvis := map[string]bool{s: true}\n\tq := []string{s}\n\tvar res []string\n\tfound := false\n\tfor len(q) > 0 && !found {\n\t\tsz := len(q)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tcur := q[0]\n\t\t\tq = q[1:]\n\t\t\tif isValid(cur) {\n\t\t\t\tres = append(res, cur)\n\t\t\t\tfound = true\n\t\t\t}\n\t\t\tif found {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor j := 0; j < len(cur); j++ {\n\t\t\t\tif cur[j] != '(' && cur[j] != ')' {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tnext := cur[:j] + cur[j+1:]\n\t\t\t\tif !vis[next] {\n\t\t\t\t\tvis[next] = true\n\t\t\t\t\tq = append(q, next)\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n\nfunc isValid(s string) bool {\n\tcnt := 0\n\tfor i := 0; i < len(s); i++ {\n\t\tif s[i] == '(' {\n\t\t\tcnt++\n\t\t} else if s[i] == ')' {\n\t\t\tcnt--\n\t\t}\n\t\tif cnt < 0 {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn cnt == 0\n}\n",
        notes: [
          {
            match: 'vis := map[string]bool{s: true}',
            note: 'the “seen” list of versions',
            tone: 'purple',
            role: 'setup',
            why: 'Different erases can give the same log, like erasing position 4 or 5.',
          },
          {
            match: 'q := []string{s}',
            note: 'round 0: the log itself',
            tone: 'yellow',
            role: 'setup',
            why: 'Zero erases come first, so the original log is checked first.',
          },
          {
            match: 'var res []string',
            note: 'the fixed logs',
            tone: 'pink',
            role: 'setup',
            why: 'Every possible log in the winning round goes here.',
          },
          {
            match: 'found := false',
            note: 'no fix found yet',
            tone: 'pink',
            role: 'setup',
            why: 'Once true, no deeper rounds are started: they’d need more erases.',
          },
          {
            match: 'for len(q) > 0 && !found {',
            note: 'one round = one more erase',
            tone: 'orange',
            role: 'loop',
            why: 'Stops after the first round with a winner, so every answer has the fewest erases.',
          },
          {
            match: 'sz := len(q)',
            note: 'just this round’s logs',
            tone: 'orange',
            role: 'setup',
            why: 'Logs added now belong to the next round.',
          },
          {
            match: 'for i := 0; i < sz; i++ {',
            note: 'check each log in this round',
            tone: 'orange',
            role: 'loop',
            why: 'All four round-1 logs are checked, not just the first winner.',
          },
          {
            match: 'cur := q[0]',
            note: 'take the front log',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out keeps rounds in order.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each version is handled once.',
          },
          {
            match: 'if isValid(cur) {',
            note: 'passes the bus check? keep it',
            tone: 'green',
            role: 'compare',
            why: '(a()) and (a)() pass in round 1.',
          },
          {
            match: 'res = append(res, cur)',
            note: 'add it to the answers',
            tone: 'pink',
            role: 'push',
            why: 'Kept in the order checked.',
          },
          {
            match: 'found = true',
            note: 'this round has a winner',
            tone: 'pink',
            role: 'update',
            why: 'No more erasing; the rest of this round is still checked.',
          },
          {
            match: 'if found {',
            note: 'found one: stop erasing',
            tone: 'pink',
            role: 'compare',
            why: 'More erases can only make longer, worse fixes.',
          },
          {
            match: 'continue',
            note: 'skip making children',
            tone: 'pink',
            role: 'guard',
            why: 'Move to the next log of this round.',
          },
          {
            match: 'for j := 0; j < len(cur); j++ {',
            note: 'try erasing each position',
            tone: 'orange',
            role: 'loop',
            why: 'Each child has exactly one more bracket erased.',
          },
          {
            match: "if cur[j] != '(' && cur[j] != ')' {",
            note: 'letters are never erased',
            tone: 'blue',
            role: 'compare',
            why: 'Letters don’t change the count, so erasing them can’t help.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'blue',
            role: 'guard',
            why: 'Try the next position.',
          },
          {
            match: 'next := cur[:j] + cur[j+1:]',
            note: 'erase symbol j',
            tone: 'orange',
            role: 'setup',
            why: 'Everything before j joined to everything after it.',
          },
          {
            match: 'if !vis[next] {',
            note: 'queue only versions not seen yet',
            tone: 'purple',
            role: 'lookup',
            why: 'Erasing j = 5 repeats (a)() and is skipped.',
          },
          {
            match: 'vis[next] = true',
            note: 'mark it seen',
            tone: 'purple',
            role: 'store',
            why: 'Marked as it is queued, so a later erase can’t queue it again.',
          },
          {
            match: 'q = append(q, next)',
            note: 'queue it for the next round',
            tone: 'yellow',
            role: 'push',
            why: 'It has one more erase than cur.',
          },
          {
            match: 'return res',
            note: 'every fewest-erase fix',
            tone: 'pink',
            role: 'result',
            why: '["(a())", "(a)()"].',
          },
          {
            match: 'cnt := 0',
            note: 'people on the bus',
            tone: 'blue',
            role: 'setup',
            why: 'The bus starts empty.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'read the log left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Order matters: getting off before anyone got on is impossible.',
          },
          {
            match: "if s[i] == '(' {",
            note: 'someone gets on?',
            tone: 'green',
            role: 'compare',
            why: '( adds a passenger.',
          },
          {
            match: 'cnt++',
            note: 'someone gets on',
            tone: 'green',
            role: 'update',
            why: 'One more on the bus.',
          },
          {
            match: "} else if s[i] == ')' {",
            note: 'someone gets off?',
            tone: 'orange',
            role: 'compare',
            why: 'Letters fall through both tests and change nothing.',
          },
          {
            match: 'cnt--',
            note: 'someone gets off',
            tone: 'orange',
            role: 'update',
            why: 'One fewer on the bus.',
          },
          {
            match: 'if cnt < 0 {',
            note: 'off an empty bus: impossible',
            tone: 'red',
            role: 'guard',
            why: 'The count can never drop below 0, wherever it happens.',
          },
          {
            match: 'return false',
            note: 'this log is impossible',
            tone: 'red',
            role: 'result',
            why: 'No need to read the rest.',
          },
          {
            match: 'return cnt == 0',
            note: 'the bus must end empty',
            tone: 'blue',
            role: 'result',
            why: 'Everyone who got on must have got off.',
          },
        ],
        cost: {
          time: 'up to 2ⁿ versions, each checked in n steps → O(n · 2ⁿ)',
          space: 'the queue and the seen list → O(2ⁿ)',
        },
      },
    },
  ],
};

export default spec;
