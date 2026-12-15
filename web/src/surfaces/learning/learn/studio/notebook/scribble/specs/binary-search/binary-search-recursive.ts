import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [-1, 0, 3, 5, 9, 12]. target 5 → 3, target 2 → -1.
 * Trace from the catalog solution (instrumented; Go rec = Python visit):
 *   target 5: rec(0,5) mid 2 (3 < 5) → rec(3,5) mid 4 (9 > 5) → rec(3,3) mid 3 (5) → 3;
 *             3 is handed back through rec(3,5) and rec(0,5).
 *   target 2: rec(0,5) mid 2 (3 > 2) → rec(0,1) mid 0 (−1 < 2) → rec(1,1) mid 1 (0 < 2)
 *             → rec(2,1): lo > hi → −1, handed back through rec(1,1), rec(0,1), rec(0,5).
 * In the doodles a call rec(lo, hi) is written "lo-hi".
 */

const jars = [-1, 0, 3, 5, 9, 12];

const spec: ScribbleSpec = {
  itemId: 'binary-search-recursive',
  title: 'How recursive Binary Search works',
  kicker: 'A shelf of jars, a line of helpers, and each one hands on half the shelf',
  steps: [
    {
      id: 'story',
      label: 'The helpers',
      title: 'Pass half the shelf to a helper',
      tone: 'teal',
      body: [
        'Six jars stand in order: **−1, 0, 3, 5, 9, 12**. You want the spot of the jar with [[pink|5]], or −1 if there is none.',
        'You peek at the middle jar only. Then you hand the half that could still hold the 5 to a **helper**, who does exactly the same thing. The last helper calls out the answer.',
      ],
      note: 'Each helper is one call of the same function, with its own lo and hi.',
      scene: {
        kind: 'story',
        headline: 'Each helper peeks once, then passes it on',
        props: [
          { icon: 'shelf', label: 'Six jars', sub: '−1 0 3 5 9 12', tone: 'orange', badge: '6' },
          { icon: 'person', label: 'You', sub: 'peek, then pass', tone: 'blue' },
          { icon: 'robot', label: 'Helper', sub: 'gets half', tone: 'purple' },
          { icon: 'flag', label: 'Answer', sub: 'spot, or −1', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'half', tone: 'faint', dashed: true },
          { from: 2, to: 3, tone: 'faint', dashed: true },
        ],
        footer: 'Looking for 5 in a sorted row of six jars.',
      },
    },
    {
      id: 'loop-or-calls',
      label: 'Loop or helpers?',
      title: 'Same peeks, two ways to write them',
      tone: 'pink',
      body: [
        'A loop keeps **one** pair of fingers and slides them. The recursive version gives each smaller window to a **new call**, with its own lo and hi.',
        'Both peek at exactly the same jars. The calls just stack up while they wait for the answer to come back.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to halve the shelf',
        cards: [
          {
            title: 'One loop',
            lines: ['slide lo and hi', 'in the same place', 'until found'],
            value: 'loop',
            tone: 'blue',
            icon: 'roller',
          },
          {
            title: 'A line of calls',
            lines: ['each call gets', 'its own half', 'and asks the next'],
            value: 'calls',
            tone: 'purple',
            icon: 'robot',
          },
        ],
        footer: 'Same peeks, but each waiting call takes up stack space.',
      },
    },
    {
      id: 'rules',
      label: 'Three rules',
      title: 'What every call does',
      tone: 'purple',
      body: [
        'A call is handed a window **lo to hi**. If lo is past hi, the window is empty: answer [[red|−1]].',
        'Otherwise peek at mid. Equal? Answer [[green|mid]]. Not equal? Ask a new call about the [[blue|half]] that can still hold the target, and pass its answer back.',
      ],
      note: 'The empty-window rule is the base case. It is what stops the calls.',
      scene: {
        kind: 'cards',
        headline: 'Every call follows the same three rules',
        cards: [
          {
            title: 'Empty window',
            lines: ['lo > hi', 'nothing to peek', 'at'],
            value: '−1',
            tone: 'red',
          },
          {
            title: 'Equal',
            lines: ['lid at mid', 'is the target'],
            value: 'mid',
            tone: 'green',
          },
          {
            title: 'Not equal',
            lines: ['ask a new call', 'about one half', 'pass it back'],
            value: 'ask',
            tone: 'blue',
          },
        ],
        footer: 'Too small → ask about mid+1..hi. Too big → lo..mid−1.',
      },
    },
    {
      id: 'walk-five',
      label: 'Find the 5',
      title: 'Calls pile up on the way down',
      tone: 'green',
      body: [
        'Each new call goes on top of the **stack** of calls that are still waiting. A call written **3-5** means "search spots 3 to 5".',
        'Watch the window shrink: 0-5, then 3-5, then 3-3.',
      ],
      note: 'The calls below the top are paused, waiting for an answer.',
      scene: {
        kind: 'array',
        headline: 'Looking for 5',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'The first call gets the whole shelf: 0-5.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['0-5'] },
            board: [{ label: 'call', value: 'rec(0, 5)', tone: 'blue' }],
          },
          {
            hint: 'mid = 2, lid 3. 3 < 5, too small, so ask a new call about 3-5.',
            pointers: [
              { at: 2, label: 'mid', tone: 'orange' },
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-5', '3-5'] },
            board: [
              { label: 'peek', value: 'lid 3 < 5', tone: 'orange' },
              { label: 'call', value: 'rec(3, 5)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 4, lid 9. 9 > 5, too big, so ask a new call about 3-3.',
            pointers: [
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'purple' },
              { at: 4, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-5', '3-5', '3-3'] },
            board: [
              { label: 'peek', value: 'lid 9 > 5', tone: 'orange' },
              { label: 'call', value: 'rec(3, 3)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 3, lid 5. Equal! The top call answers 3.',
            pointers: [{ at: 3, label: 'mid', tone: 'orange' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['0-5', '3-5', '3-3'] },
            board: [
              { label: 'peek', value: 'lid 5 = 5', tone: 'green' },
              { label: 'answer', value: '3', tone: 'green' },
            ],
            say: { text: 'three calls deep, three peeks', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'back-up',
      label: 'Answers ride up',
      title: 'The answer climbs back up',
      tone: 'blue',
      body: [
        'Here every call is a circle, with an arrow to the call it asked. The top call found **3**. It hands 3 to the call that asked it, and that one hands it on.',
        'Nobody changes the answer on the way up. Each waiting call just returns whatever its helper said.',
      ],
      note: 'The tag ↑ shows what each call returns.',
      scene: {
        kind: 'graph',
        headline: 'The calls for “find 5”',
        directed: true,
        nodes: [
          { id: '0-5', x: 50, y: 10 },
          { id: '3-5', x: 50, y: 50 },
          { id: '3-3', x: 50, y: 90 },
        ],
        edges: [
          { from: '0-5', to: '3-5' },
          { from: '3-5', to: '3-3' },
        ],
        frames: [
          {
            hint: '0-5 asked 3-5, and 3-5 asked 3-3. Both are waiting.',
            nodes: { '0-5': 'frontier', '3-5': 'frontier', '3-3': 'current' },
            edges: [
              { from: '0-5', to: '3-5', tone: 'blue', style: 'bold' },
              { from: '3-5', to: '3-3', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: 'waiting', value: '0-5, 3-5' }],
          },
          {
            hint: '3-3 peeks at spot 3, sees the 5 and returns 3.',
            nodes: { '0-5': 'frontier', '3-5': 'frontier', '3-3': 'done' },
            tags: { '3-3': '↑3' },
            board: [{ label: '3-3 gives', value: '3', tone: 'green' }],
          },
          {
            hint: '3-5 gets 3 back and returns it unchanged.',
            nodes: { '0-5': 'frontier', '3-5': 'done', '3-3': 'done' },
            tags: { '3-3': '↑3', '3-5': '↑3' },
            edges: [{ from: '3-5', to: '3-3', tone: 'green', style: 'bold' }],
            board: [{ label: '3-5 gives', value: '3', tone: 'green' }],
          },
          {
            hint: '0-5, the first call, returns 3 too. The search answers spot 3.',
            nodes: { '0-5': 'done', '3-5': 'done', '3-3': 'done' },
            tags: { '3-3': '↑3', '3-5': '↑3', '0-5': '↑3' },
            edges: [
              { from: '0-5', to: '3-5', tone: 'green', style: 'bold' },
              { from: '3-5', to: '3-3', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'answer', value: '3', tone: 'green' }],
            say: { text: 'the 5 is in spot 3 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-two',
      label: 'A missing number',
      title: 'Looking for a 2 that is not there',
      tone: 'orange',
      body: [
        'Now look for [[pink|2]]. The windows shrink until a call is handed an **empty** one: lo has walked past hi.',
        'That call cannot peek at anything, so it answers −1 straight away. That is the base case.',
      ],
      note: 'The call 2-1 means lo = 2, hi = 1: zero jars.',
      scene: {
        kind: 'array',
        headline: 'Looking for 2',
        rows: [{ label: 'lids', values: jars }],
        frames: [
          {
            hint: 'The first call gets the whole shelf: 0-5.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            strip: { label: 'stack', items: ['0-5'] },
            board: [{ label: 'call', value: 'rec(0, 5)', tone: 'blue' }],
          },
          {
            hint: 'mid = 2, lid 3. 3 > 2, too big, so ask a new call about 0-1.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-5', '0-1'] },
            board: [
              { label: 'peek', value: 'lid 3 > 2', tone: 'orange' },
              { label: 'call', value: 'rec(0, 1)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 0, lid −1. −1 < 2, too small, so ask a new call about 1-1.',
            pointers: [
              { at: 0, label: 'mid', tone: 'orange' },
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 1, label: 'hi', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'blue', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-5', '0-1', '1-1'] },
            board: [
              { label: 'peek', value: 'lid −1 < 2', tone: 'orange' },
              { label: 'call', value: 'rec(1, 1)', tone: 'blue' },
            ],
          },
          {
            hint: 'mid = 1, lid 0. 0 < 2, too small, so ask a new call about 2-1.',
            pointers: [
              { at: 1, label: 'mid', tone: 'orange' },
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'lo', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, to: 5, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['0-5', '0-1', '1-1', '2-1'] },
            board: [
              { label: 'peek', value: 'lid 0 < 2', tone: 'orange' },
              { label: 'call', value: 'rec(2, 1)', tone: 'blue' },
            ],
          },
          {
            hint: '2-1 has lo past hi: an empty window. It answers −1 without peeking.',
            pointers: [
              { at: 1, label: 'hi', tone: 'purple' },
              { at: 2, label: 'lo', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 5, tone: 'faint', style: 'cross' }],
            strip: { label: 'stack', items: ['0-5', '0-1', '1-1', '2-1'] },
            board: [
              { label: 'lo > hi', value: '2 > 1', tone: 'red' },
              { label: 'answer', value: '−1', tone: 'red' },
            ],
            say: { text: 'base case: nothing left to look at', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'minus-one-up',
      label: '−1 rides up',
      title: 'The −1 climbs back up too',
      tone: 'red',
      body: [
        'This time four calls are stacked. The empty call 2-1 says **−1**, and every waiting call passes that −1 back up.',
        'The first call, 0-5, hands it to you: no jar holds a 2.',
      ],
      scene: {
        kind: 'graph',
        headline: 'The calls for “find 2”',
        directed: true,
        nodes: [
          { id: '0-5', x: 50, y: 8 },
          { id: '0-1', x: 50, y: 36 },
          { id: '1-1', x: 50, y: 64 },
          { id: '2-1', x: 50, y: 92 },
        ],
        edges: [
          { from: '0-5', to: '0-1' },
          { from: '0-1', to: '1-1' },
          { from: '1-1', to: '2-1' },
        ],
        frames: [
          {
            hint: 'Four calls deep. 0-5, 0-1 and 1-1 are waiting on 2-1.',
            nodes: { '0-5': 'frontier', '0-1': 'frontier', '1-1': 'frontier', '2-1': 'current' },
            edges: [
              { from: '0-5', to: '0-1', tone: 'blue', style: 'bold' },
              { from: '0-1', to: '1-1', tone: 'blue', style: 'bold' },
              { from: '1-1', to: '2-1', tone: 'blue', style: 'bold' },
            ],
            board: [{ label: 'waiting', value: '3 calls' }],
          },
          {
            hint: '2-1 is empty and returns −1. 1-1 passes it on.',
            nodes: { '0-5': 'frontier', '0-1': 'frontier', '1-1': 'done', '2-1': 'dim' },
            tags: { '2-1': '↑−1', '1-1': '↑−1' },
            edges: [{ from: '1-1', to: '2-1', tone: 'red', style: 'bold' }],
            board: [{ label: '1-1 gives', value: '−1', tone: 'red' }],
          },
          {
            hint: '0-1 and then 0-5 return −1 as well. The search answers −1.',
            nodes: { '0-5': 'done', '0-1': 'done', '1-1': 'done', '2-1': 'dim' },
            tags: { '2-1': '↑−1', '1-1': '↑−1', '0-1': '↑−1', '0-5': '↑−1' },
            edges: [
              { from: '0-5', to: '0-1', tone: 'red', style: 'bold' },
              { from: '0-1', to: '1-1', tone: 'red', style: 'bold' },
              { from: '1-1', to: '2-1', tone: 'red', style: 'bold' },
            ],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: 'no jar has a 2', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Spot 3 for the 5, −1 for the 2',
      tone: 'pink',
      body: [
        'Finding 5 used a stack of **3** calls and gave spot **3**. Finding 2 used **4** calls, the last one empty, and gave **−1**.',
        'Each call halves the window, so the stack only grows to about log₂ n calls. Six jars never need more than four.',
      ],
      scene: {
        kind: 'array',
        headline: 'What each search peeked at',
        rows: [
          { label: 'find 5', values: jars },
          { label: 'find 2', values: jars },
        ],
        frames: [
          {
            hint: 'Find 5 peeked at 3, 9, 5. Find 2 peeked at 3, −1, 0, then hit an empty window.',
            marks: [
              { row: 0, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'find 5', value: 'spot 3, 3 calls', tone: 'green' },
              { label: 'find 2', value: '−1, 4 calls', tone: 'red' },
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
        'rec is one helper. Its first line is the empty-window rule. The switch peeks at mid and either answers or returns what a new call on one half says.',
      ],
      note: 'rec is declared first with var so it can call itself.',
      scene: {
        kind: 'code',
        code: 'func search(nums []int, target int) int {\n\tvar rec func(lo, hi int) int\n\trec = func(lo, hi int) int {\n\t\tif lo > hi {\n\t\t\treturn -1\n\t\t}\n\t\tmid := lo + (hi-lo)/2\n\t\tswitch {\n\t\tcase nums[mid] == target:\n\t\t\treturn mid\n\t\tcase nums[mid] < target:\n\t\t\treturn rec(mid+1, hi)\n\t\tdefault:\n\t\t\treturn rec(lo, mid-1)\n\t\t}\n\t}\n\treturn rec(0, len(nums)-1)\n}\n',
        notes: [
          {
            match: 'var rec func(lo, hi int) int',
            note: 'name rec first: each helper is one call',
            tone: 'purple',
            role: 'setup',
            why: 'A Go closure cannot call itself by a name that does not exist yet, so rec is declared here and filled in on the next line.',
          },
          {
            match: 'rec = func(lo, hi int) int',
            note: 'search spots lo to hi',
            tone: 'purple',
            role: 'recurse',
            why: 'Each call gets its own lo and hi — the window it was handed.',
          },
          {
            match: 'if lo > hi',
            note: 'empty window: the base case',
            tone: 'red',
            role: 'guard',
            why: 'Without it the calls would never stop; rec(2, 1) has no jars to peek at.',
          },
          {
            match: 'return -1',
            note: 'nothing to peek at → −1',
            tone: 'red',
            role: 'result',
            why: 'The −1 then climbs back up through every waiting call.',
          },
          {
            match: 'mid := lo + (hi-lo)/2',
            note: 'the middle jar, rounded down',
            tone: 'orange',
            role: 'setup',
            why: 'rec(3, 5) peeks at spot 4.',
          },
          {
            match: 'switch {',
            note: 'peek: equal, too small, or too big',
            tone: 'orange',
            role: 'branch',
            why: 'Same three outcomes as the loop version.',
          },
          {
            match: 'case nums[mid] == target',
            note: 'equal?',
            tone: 'green',
            role: 'compare',
            why: 'rec(3, 3) finds the 5 at spot 3.',
          },
          {
            match: 'return mid',
            note: 'equal: answer the spot',
            tone: 'green',
            role: 'result',
            why: 'This answer climbs back up unchanged.',
          },
          {
            match: 'case nums[mid] < target',
            note: 'too small?',
            tone: 'blue',
            role: 'compare',
            why: 'Then the target can only be to the right.',
          },
          {
            match: 'return rec(mid+1, hi)',
            note: 'too small: ask about the right half',
            tone: 'blue',
            role: 'recurse',
            why: 'rec(0, 5) hands spots 3–5 to a new call and returns whatever it says.',
          },
          {
            match: 'return rec(lo, mid-1)',
            note: 'too big: ask about the left half',
            tone: 'blue',
            role: 'recurse',
            why: 'rec(3, 5) sees 9 > 5 and hands on spots 3–3.',
          },
          {
            match: 'return rec(0, len(nums)-1)',
            note: 'the first call gets the whole shelf',
            tone: 'teal',
            role: 'result',
            why: 'Its answer is whatever the last helper called out: 3, or −1 for the 2.',
          },
        ],
        cost: {
          time: 'one peek per call, log n calls → O(log n)',
          space: 'the stack of waiting calls → O(log n)',
        },
      },
    },
  ],
};

export default spec;
