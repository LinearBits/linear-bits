import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-3-remove-invalid-parentheses/stack-index-filterPart2';
import { log } from '../_parts/imp-3-remove-invalid-parentheses/stack-index-filterShared';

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
    ...stepsPart2,
  ],
};

export default spec;
