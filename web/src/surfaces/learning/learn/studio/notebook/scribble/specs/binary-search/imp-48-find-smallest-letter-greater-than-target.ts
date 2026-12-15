import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: letters = [b, d, f, f, j, m, p]. target f → j, target p → b (wrap).
 * Trace from the catalog solution (instrumented):
 *   target f: low 0 high 6 mid 3 (f > f? no) → low = 4;
 *             low 4 high 6 mid 5 (m > f) → res = 5, high = 4;
 *             low 4 high 4 mid 4 (j > f) → res = 4, high = 3; stop → letters[4] = j.
 *   target p: mid 3 (f > p? no) → low 4; mid 5 (m) no → low 6; mid 6 (p) no → low 7;
 *             stop with res = −1 → letters[0] = b.
 */

const blocks = ['b', 'd', 'f', 'f', 'j', 'm', 'p'];

const spec: ScribbleSpec = {
  itemId: 'imp-48-find-smallest-letter-greater-than-target',
  title: 'How Next Greater Letter works',
  kicker: 'Seven letter blocks in a row, and the first one that comes after yours',
  steps: [
    {
      id: 'story',
      label: 'Letter blocks',
      title: 'Which block comes right after f?',
      tone: 'teal',
      body: [
        'Seven letter blocks sit in alphabet order: **b, d, f, f, j, m, p**. Some letters can repeat.',
        'You hold the letter [[pink|f]]. Find the **smallest** block that comes strictly after f in the alphabet. If no block comes after yours, wrap around and take the very first block.',
      ],
      note: 'Strictly after means a block with f does not count. It has to be later than f.',
      scene: {
        kind: 'story',
        headline: 'The first block that comes after f',
        props: [
          {
            icon: 'letters',
            label: 'Seven blocks',
            sub: 'b d f f j m p',
            tone: 'orange',
            badge: '7',
          },
          { icon: 'key', label: 'Your letter', sub: 'f', tone: 'pink' },
          { icon: 'flag', label: 'Answer', sub: 'first one after f', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'compare', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Nothing after it? Wrap round to the first block.',
      },
    },
    {
      id: 'trap',
      label: 'After, not equal',
      title: 'An f block is not the answer',
      tone: 'red',
      body: [
        'It is easy to stop at the first block that is **f or later**. That gives f, which is wrong: we need a block later than f.',
        'So the two f blocks count as [[red|too early]], just like b and d. The first block really after f is [[green|j]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Which block do we want?',
        cards: [
          {
            title: 'First f or later',
            lines: ['stops at the f', 'in spot 2'],
            value: 'f ✗',
            tone: 'red',
          },
          {
            title: 'First after f',
            lines: ['skips both f blocks', 'lands in spot 4'],
            value: 'j ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Repeated letters are exactly where this trap bites.',
      },
    },
    {
      id: 'key-idea',
      label: 'Two sides',
      title: 'Too early on the left, later on the right',
      tone: 'purple',
      body: [
        'Because the blocks are in order, every block that is f or earlier sits on the [[red|left]], and every block after f sits on the [[green|right]].',
        'The answer is the first green block. Halving can find that border without checking every block.',
      ],
      scene: {
        kind: 'array',
        headline: 'Compare every block with f',
        rows: [{ label: 'blocks', values: blocks }],
        frames: [
          {
            hint: 'Seven blocks in alphabet order.',
          },
          {
            hint: 'b, d, f, f are not after f. j, m, p are. The border sits between spots 3 and 4.',
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'fill' },
              { from: 4, to: 6, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            say: { text: 'no, no, no, no, yes, yes, yes: find the first yes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Halve the blocks',
      title: 'Write it down, then look further left',
      tone: 'green',
      body: [
        'Peek at [[orange|mid]]. If it is after f, it **might** be the answer: write its spot in **res**, then look left for an even earlier one (high = mid − 1).',
        'If it is f or earlier, the answer is to its right: low = mid + 1. When low passes high, res holds the first block after f.',
      ],
      note: 'res starts at −1, meaning “no block after f found yet”.',
      scene: {
        kind: 'array',
        headline: 'Looking for the first block after f',
        rows: [{ label: 'blocks', values: blocks }],
        frames: [
          {
            hint: 'Start: low at 0, high at 6, res = −1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'res', value: '−1' }],
          },
          {
            hint: 'mid = 3 is f. Not after f, so the answer is to the right: low = 4.',
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: 'f > f? no', tone: 'red' },
              { label: 'res', value: '−1' },
            ],
          },
          {
            hint: 'mid = 5 is m. After f! Write res = 5, then look left: high = 4.',
            pointers: [
              { at: 4, label: 'low', tone: 'blue' },
              { at: 4, label: 'high', tone: 'purple' },
              { at: 5, label: 'mid', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'ring' },
              { from: 4, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: 'm > f? yes', tone: 'green' },
              { label: 'res', value: '5 (m)', tone: 'green' },
            ],
          },
          {
            hint: 'mid = 4 is j. After f too, and earlier! res = 4, look left: high = 3.',
            pointers: [
              { at: 3, label: 'high', tone: 'purple' },
              { at: 4, label: 'mid', tone: 'orange' },
              { at: 4, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'mid', value: 'j > f? yes', tone: 'green' },
              { label: 'res', value: '4 (j)', tone: 'green' },
            ],
          },
          {
            hint: 'low = 4 is past high = 3, so stop. res = 4: the answer is j.',
            pointers: [
              { at: 3, label: 'high', tone: 'purple' },
              { at: 4, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'res', value: '4', tone: 'green' },
              { label: 'answer', value: 'j', tone: 'green' },
              { label: 'peeks', value: '3' },
            ],
            say: { text: 'j is the first block after f ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'Nothing after p',
      title: 'Holding p: wrap round to the start',
      tone: 'orange',
      body: [
        'Now you hold [[pink|p]], the last letter on the shelf. Every peek says “not after p”, so low keeps moving right and res is never written.',
        'res is still −1 at the end. That means no block comes after p, so the answer wraps round to the first block, [[orange|b]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Looking for the first block after p',
        rows: [{ label: 'blocks', values: blocks }],
        frames: [
          {
            hint: 'Start: low at 0, high at 6, res = −1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 6, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'res', value: '−1' }],
          },
          {
            hint: 'mid = 3 is f. Not after p: low = 4.',
            pointers: [
              { at: 3, label: 'mid', tone: 'orange' },
              { at: 4, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: 'f > p? no', tone: 'red' },
              { label: 'res', value: '−1' },
            ],
          },
          {
            hint: 'mid = 5 is m. Not after p: low = 6.',
            pointers: [
              { at: 5, label: 'mid', tone: 'orange' },
              { at: 6, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'mid', value: 'm > p? no', tone: 'red' },
              { label: 'res', value: '−1' },
            ],
          },
          {
            hint: 'mid = 6 is p. Not after p either: low = 7, off the end. Stop.',
            pointers: [
              { at: 6, label: 'high', tone: 'purple' },
              { at: 7, label: 'low', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 6, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'mid', value: 'p > p? no', tone: 'red' },
              { label: 'res', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'res is still −1: no block is after p. Wrap round to block 0, b.',
            hops: [{ from: 6, to: 0, tone: 'orange', label: 'wrap round' }],
            marks: [{ from: 0, tone: 'orange', style: 'done' }],
            board: [{ label: 'answer', value: 'b', tone: 'orange' }],
            say: { text: 'like a clock: after the last comes the first', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'After f comes j; after p, wrap to b',
      tone: 'pink',
      body: [
        'Holding f, the first block later than f is **j** in spot 4. Both f blocks were skipped, because equal is not later.',
        'Holding p, nothing is later, so the answer wraps to the first block, **b**.',
      ],
      scene: {
        kind: 'array',
        headline: 'Two letters, two answers',
        rows: [
          { label: 'after f', values: blocks },
          { label: 'after p', values: blocks },
        ],
        frames: [
          {
            hint: 'After f: j. After p: nothing, so wrap round to b.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'orange', style: 'done' },
            ],
            board: [
              { label: 'after f', value: 'j', tone: 'green' },
              { label: 'after p', value: 'b (wrapped)', tone: 'orange' },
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
        'The loop is halving. When mid is later than the target, res remembers mid and high moves left. After the loop, res = −1 means wrap to letters[0].',
      ],
      note: 'Go compares strings letter by letter, so "j" > "f" is true.',
      scene: {
        kind: 'code',
        code: 'func findSmallestLetterGreaterThanTarget(letters []string, target string) string {\n\tlow, high := 0, len(letters)-1\n\tres := -1\n\tfor low <= high {\n\t\tmid := low + (high-low)/2\n\t\tif letters[mid] > target {\n\t\t\tres = mid\n\t\t\thigh = mid - 1\n\t\t} else {\n\t\t\tlow = mid + 1\n\t\t}\n\t}\n\tif res == -1 {\n\t\treturn letters[0]\n\t}\n\treturn letters[res]\n}\n',
        notes: [
          {
            match: 'low, high := 0, len(letters)-1',
            note: 'fingers at both ends of the row',
            tone: 'blue',
            role: 'setup',
            why: 'All seven blocks are in play.',
          },
          {
            match: 'res := -1',
            note: 'no block after the target yet',
            tone: 'teal',
            role: 'setup',
            why: '−1 is the signal for "nothing later — wrap round".',
          },
          {
            match: 'for low <= high',
            note: 'while blocks are in play',
            tone: 'purple',
            role: 'loop',
            why: 'Halving finds the border between "f or earlier" and "after f".',
          },
          {
            match: 'mid := low + (high-low)/2',
            note: 'peek at the middle block',
            tone: 'orange',
            role: 'setup',
            why: 'First peek: spot 3, an f.',
          },
          {
            match: 'if letters[mid] > target',
            note: 'strictly later? equal does not count',
            tone: 'green',
            role: 'compare',
            why: 'Both f blocks are too early — the answer must be later than f.',
          },
          {
            match: 'res = mid',
            note: 'might be the answer: write it down',
            tone: 'green',
            role: 'update',
            why: 'm at spot 5, then j at spot 4.',
          },
          {
            match: 'high = mid - 1',
            note: 'look left for an earlier one',
            tone: 'purple',
            role: 'move',
            why: 'There might be a later-than-f block even closer to f.',
          },
          {
            match: 'low = mid + 1',
            note: 'too early: the answer is to the right',
            tone: 'blue',
            role: 'move',
            why: 'This block and everything left of it are f or earlier.',
          },
          {
            match: 'if res == -1',
            note: 'nothing later than the target?',
            tone: 'orange',
            role: 'guard',
            why: 'Holding p, every peek was "not later", so res was never written.',
          },
          {
            match: 'return letters[0]',
            note: 'nothing later: wrap to the first block',
            tone: 'orange',
            role: 'result',
            why: 'The row wraps around, so after p comes b.',
          },
          {
            match: 'return letters[res]',
            note: 'the first block after the target',
            tone: 'pink',
            role: 'result',
            why: 'Holding f, that is j in spot 4.',
          },
        ],
        cost: {
          time: 'the window halves each peek → O(log n)',
          space: 'low, high, mid and res → O(1)',
        },
      },
    },
  ],
};

export default spec;
