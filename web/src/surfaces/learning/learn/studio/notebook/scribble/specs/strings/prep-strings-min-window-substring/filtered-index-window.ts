import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-strings-min-window-substring/filtered-index-windowPart2';

/*
 * Example: s = "ADOBECODEBANC", t = "ABC" → "BANC", the main explainer's street.
 * Filtered list (spot, stall): (0 A) (3 B) (5 C) (9 B) (10 A) (12 C).
 * Trace (Go, instrumented); right walks the list, left is a list position:
 *   add A formed 1 · add B formed 2 · add C formed 3
 *     window spots 0..5 = 6 RECORD; drop A → formed 2, left 1
 *   add B (spot 9): B 2, formed 2 · add A (spot 10): formed 3
 *     window spots 3..10 = 8; drop B → B still 1, formed 3, left 2
 *     window spots 5..10 = 6 (tie, no record); drop C → formed 2, left 3
 *   add C (spot 12): formed 3
 *     window spots 9..12 = 4 RECORD; drop B → formed 2, left 4. List over.
 *   return s[9:13] = "BANC". 4 windows measured (the main way measures 10).
 */

const street = ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'];
const stalls = ['A', 'B', 'C', 'B', 'A', 'C'];
const spots = [0, 3, 5, 9, 10, 12];
const rows = [
  { label: 'stall', values: stalls },
  { label: 'spot', values: spots },
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-min-window-substring',
  solution: {
    approachId: 'filtered-index-window',
    label: 'Filtered-index window',
    file: 'variants/filtered-window.go',
  },
  title: 'Minimum Window over useful stalls',
  kicker: 'Cross off every stall that sells nothing on the list, then slide over the rest',
  steps: [
    {
      id: 'story',
      label: 'The market street',
      title: 'The shortest stroll for your list',
      tone: 'teal',
      body: [
        'A street has 13 stalls in a row. Each stall sells one thing, written as a letter: **A D O B E C O D E B A N C**.',
        'Your list says **A, B, C**. Find the [[pink|shortest stretch]] of stalls side by side that sells everything on the list.',
      ],
      note: 'If the list said B twice, the stretch would need two B stalls. If two stretches tie, take the one further left.',
      scene: {
        kind: 'story',
        headline: 'Shortest stretch with A, B and C?',
        props: [
          {
            icon: 'building',
            label: 'Market street',
            sub: 'ADOBECODEBANC',
            tone: 'blue',
            badge: '13',
          },
          { icon: 'scroll', label: 'Shopping list', sub: 'A, B, C', tone: 'orange' },
          { icon: 'map', label: 'Shortest stroll', sub: 'stalls in a row', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: first skip every stall not on the list.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Every stall, or only the useful ones?',
      tone: 'pink',
      body: [
        'The main way slides a window over **all 13** stalls, and its left edge stops on every D, O, E and N it passes.',
        'This way first writes a short list of the [[green|useful stalls]], the ones selling A, B or C, each with its spot. The window slides over that list instead, and measures its length from the spots.',
      ],
      note: 'Both are O(|s| + |t|). This one pays for the short list, up to |s| entries, but its left edge never stops on a useless stall.',
      scene: {
        kind: 'cards',
        headline: 'Two streets to slide along',
        cards: [
          {
            title: 'Every stall',
            lines: ['window over all 13', 'left stops on D, O, E…', 'the main way'],
            value: '13 stalls',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Useful stalls',
            lines: ['keep A, B, C stalls only', 'slide over those 6', 'length from their spots'],
            value: '6 stalls',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the short list of useful stalls.',
      },
    },
    {
      id: 'filter',
      label: 'Useful stalls',
      title: 'Keep only stalls on the list',
      tone: 'orange',
      body: [
        'Walk the street once. Copy every stall that sells something on the list into a short list, together with its [[purple|spot]] on the street.',
        '7 of the 13 stalls sell D, O, E or N. They can never help, so they never enter the window.',
      ],
      note: 'The best stretch always starts and ends on a useful stall, so the short list loses nothing.',
      scene: {
        kind: 'array',
        headline: 'Which stalls sell A, B or C?',
        rows: [{ values: street }],
        frames: [
          {
            hint: 'The street: 13 stalls. The list wants one A, one B and one C.',
            board: [{ label: 'need', value: 'A, B, C', tone: 'orange' }],
          },
          {
            hint: 'Keep spots 0, 3, 5, 9, 10 and 12. Cross off the other 7.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
              { from: 9, to: 10, tone: 'green', style: 'fill' },
              { from: 12, tone: 'green', style: 'fill' },
              { from: 1, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 6, to: 8, tone: 'faint', style: 'cross' },
              { from: 11, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'need', value: 'A, B, C', tone: 'orange' },
              { label: 'kept', value: '6 of 13', tone: 'green' },
            ],
            say: { text: 'short list: A0 B3 C5 B9 A10 C12', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'first-window',
      label: 'Grow to cover',
      title: 'Grow along the short list',
      tone: 'green',
      body: [
        'Now the window is a stretch of the short list. [[green|right]] adds the next useful stall to the basket. When A, B and C are all covered, formed = 3.',
        'Its real length on the street is **last spot − first spot + 1**, read off the spot row.',
      ],
      note: 'The box numbers are places in the short list. The spot row says where each stall stands on the street.',
      scene: {
        kind: 'array',
        headline: 'Window from left to right, on the short list',
        rows,
        frames: [
          {
            hint: 'left starts at the first useful stall. The basket is empty.',
            pointers: [{ at: 0, label: 'left', tone: 'blue' }],
            strip: { label: 'basket', items: ['A:0', 'B:0', 'C:0'] },
            board: [
              { label: 'formed', value: '0 of 3' },
              { label: 'best', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'right adds A, from spot 0. A is covered: formed = 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'teal', style: 'bracket' }],
            strip: { label: 'basket', items: ['A:1', 'B:0', 'C:0'] },
            board: [
              { label: 'formed', value: '1 of 3' },
              { label: 'best', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'right adds B, from spot 3: formed = 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:0'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'right adds C, from spot 5: formed = 3! Spots 0 to 5: 5 − 0 + 1 = 6 stalls. Best so far.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'left drops A. Now A is missing: formed = 2. left moves to list place 1, spot 3.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:0', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'slide-on',
      label: 'Grow, shrink, repeat',
      title: 'Hop from useful stall to useful stall',
      tone: 'green',
      body: [
        'Same two moves as before: right grows until formed = 3, then left shrinks while it stays 3, measuring each window from its spots.',
        'Watch left: it hops from spot 3 straight to 5, then to 9. It never stops on the E, O, D and E in between.',
      ],
      note: 'Only 4 windows get measured on the whole walk. The main way, stopping at every stall, measures 10.',
      scene: {
        kind: 'array',
        headline: 'Window from left to right, on the short list',
        rows,
        frames: [
          {
            hint: 'right adds B, from spot 9. Two B’s now, but still no A: formed = 2.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:0', 'B:2', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'right adds A, from spot 10: formed = 3. Spots 3 to 10: 8 stalls, longer than 6.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:2', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'window', value: '8 stalls' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'left drops the spare B: B is still 1, formed stays 3. Spots 5 to 10: 6 stalls, a tie.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'window', value: '6 stalls' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'left drops C. C is missing: formed = 2. Grow again.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:0'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'right adds C, from spot 12: formed = 3. Spots 9 to 12: 4 stalls. A new best!',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'teal', style: 'bracket' },
              { from: 3, to: 5, tone: 'pink', style: 'fill' },
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 1, from: 5, tone: 'purple', style: 'ring' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
          },
          {
            hint: 'left drops B: formed = 2. right is at the end of the short list, so the walk is over.',
            pointers: [
              { at: 4, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:0', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
            say: { text: 'only 4 windows were measured', tone: 'faint' },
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
        'The best window starts at stall **9** and is **4** stalls long: [[pink|B A N C]].',
        'The code cuts it out of the real street, so the N at spot 11 is in the answer too, even though it was never on the short list.',
      ],
      note: 'Answer: "BANC".',
      scene: {
        kind: 'array',
        headline: 'Stalls 9 to 12',
        rows: [{ values: street }],
        frames: [
          {
            hint: 'B A N C: every item on the list, in just 4 stalls.',
            marks: [
              { from: 9, to: 12, tone: 'pink', style: 'fill' },
              { from: 9, to: 12, tone: 'pink', style: 'bracket' },
              { from: 0, to: 5, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'first try', value: 'ADOBEC (6)' },
              { label: 'answer', value: 'BANC (4)', tone: 'pink' },
            ],
            say: { text: 'bestStart = 9, bestLength = 4 → s[9 : 13]', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
