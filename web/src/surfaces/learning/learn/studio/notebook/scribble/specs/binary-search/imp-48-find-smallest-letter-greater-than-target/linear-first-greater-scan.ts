import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: letters = [b, d, f, f, j, m, p]. target f → j, target p → b (wrap)
 * (the reference spec's letter blocks).
 * Instrumented trace of the walk:
 *   target f: b > f? no · d? no · f? no · f? no · j > f? yes → return j (5 checks).
 *   target p: b, d, f, f, j, m, p > p? all no → loop ends → letters[0] = b (7 checks).
 */

const blocks = ['b', 'd', 'f', 'f', 'j', 'm', 'p'];

const spec: ScribbleSpec = {
  itemId: 'imp-48-find-smallest-letter-greater-than-target',
  solution: {
    approachId: 'linear-first-greater-scan',
    label: 'Linear first-greater scan',
    file: 'variants/linear-first-greater-scan.go',
  },
  title: 'Next Greater Letter by walking',
  kicker: 'Seven letter blocks: walk from the left until one comes after yours',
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
        footer: 'This time: walk the blocks from the left, one at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Halve the row, or walk along it?',
      tone: 'pink',
      body: [
        'The main way peeks at the middle block, writes down any block after f as a maybe, and keeps halving to the left.',
        'This way just [[green|walks]] from the first block to the right and stops at the first one later than f. No fingers, no maybe: because the blocks are sorted, the first one after f is also the smallest one after f.',
      ],
      note: 'The walk is simpler, but it may check every block: O(N) instead of O(log N).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the next letter',
        cards: [
          {
            title: 'Halve the row',
            lines: ['peek at the middle', 'write it down, look left', 'the main way'],
            value: 'O(log N)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Walk from left',
            lines: ['check b, d, f, f …', 'stop at the first after f', 'none? take the first'],
            value: 'O(N)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the walk.',
      },
    },
    {
      id: 'key-idea',
      label: 'First is smallest',
      title: 'The first one after f is the smallest',
      tone: 'purple',
      body: [
        'In alphabet order, every block that is f or earlier sits on the [[red|left]], and every block after f sits on the [[green|right]].',
        'So walking from the left, the first block that is after f is the smallest such block. And the two f blocks do not count: f is not later than f.',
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
            hint: 'b, d, f, f are not after f. j, m, p are. The first of those is j, in spot 4.',
            marks: [
              { from: 0, to: 3, tone: 'red', style: 'fill' },
              { from: 4, to: 6, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            say: { text: 'no, no, no, no, yes: stop at the first yes', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-f',
      label: 'Walk for f',
      title: 'Walk until a block comes after f',
      tone: 'green',
      body: [
        'Check each block in turn: is it later than f? No? Step right. Yes? Stop, that block is the answer.',
        'Watch the two f blocks: they are **equal** to f, not later, so the walk steps past them too.',
      ],
      note: 'Go compares the strings letter by letter, so "j" > "f" is true and "f" > "f" is false.',
      scene: {
        kind: 'array',
        headline: 'Holding f',
        rows: [{ label: 'blocks', values: blocks }],
        frames: [
          {
            hint: 'Holding f. Start at the first block, spot 0.',
            pointers: [{ at: 0, label: 'here', tone: 'blue' }],
            board: [{ label: 'target', value: 'f', tone: 'pink' }],
          },
          {
            hint: 'Spot 0 is b. Is b after f? No. Step right.',
            pointers: [{ at: 0, label: 'here', tone: 'blue' }],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'b > f?', value: 'no', tone: 'red' }],
          },
          {
            hint: 'Spot 1 is d. Is d after f? No. Step right.',
            pointers: [{ at: 1, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'd > f?', value: 'no', tone: 'red' }],
          },
          {
            hint: 'Spot 2 is f. Equal is not after: no. Step right.',
            pointers: [{ at: 2, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'f > f?', value: 'no: equal', tone: 'red' }],
          },
          {
            hint: 'Spot 3 is another f. Still not after f. Step right.',
            pointers: [{ at: 3, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'f > f?', value: 'no: equal', tone: 'red' }],
          },
          {
            hint: 'Spot 4 is j. Is j after f? Yes! Stop and return j.',
            pointers: [{ at: 4, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'j > f?', value: 'yes', tone: 'green' },
              { label: 'answer', value: 'j', tone: 'green' },
              { label: 'checks', value: '5' },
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
        'Now you hold [[pink|p]], the last letter on the shelf. Every block says “not after p”, so the walk runs off the end without stopping.',
        'Then the code returns the first block, [[orange|b]]: no block comes after p, so the answer wraps round.',
      ],
      note: 'This is the worst case: all 7 blocks get checked.',
      scene: {
        kind: 'array',
        headline: 'Holding p',
        rows: [{ label: 'blocks', values: blocks }],
        frames: [
          {
            hint: 'Holding p. Walk from spot 0 again.',
            pointers: [{ at: 0, label: 'here', tone: 'blue' }],
            board: [{ label: 'target', value: 'p', tone: 'pink' }],
          },
          {
            hint: 'b, d, f and f all come before p. Keep walking.',
            pointers: [{ at: 3, label: 'here', tone: 'blue' }],
            marks: [{ from: 0, to: 3, tone: 'red', style: 'cross' }],
            board: [{ label: 'checked', value: '4 blocks, all no', tone: 'red' }],
          },
          {
            hint: 'j and m come before p too. Keep walking.',
            pointers: [{ at: 5, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'checked', value: '6 blocks, all no', tone: 'red' }],
          },
          {
            hint: 'Spot 6 is p. Equal is not after. The walk runs off the end.',
            pointers: [{ at: 7, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'p > p?', value: 'no: equal', tone: 'red' },
              { label: 'checked', value: '7 blocks, all no', tone: 'red' },
            ],
          },
          {
            hint: 'No block was after p, so return letters[0]: wrap round to b.',
            hops: [{ from: 6, to: 0, tone: 'orange', label: 'wrap round' }],
            marks: [
              { from: 1, to: 6, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'orange', style: 'done' },
            ],
            board: [
              { label: 'answer', value: 'b', tone: 'orange' },
              { label: 'checks', value: '7' },
            ],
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
        'Holding f, the first block later than f is **j** in spot 4, found after 5 checks. Both f blocks were skipped, because equal is not later.',
        'Holding p, nothing is later, so after checking all 7 blocks the answer wraps to the first block, **b**.',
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
              { row: 1, from: 1, to: 6, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, tone: 'orange', style: 'done' },
            ],
            board: [
              { label: 'after f', value: 'j (5 checks)', tone: 'green' },
              { label: 'after p', value: 'b (wrapped)', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'Short rows are fine, long rows are not',
      tone: 'purple',
      body: [
        'The walk may check every block, so N blocks cost up to N checks. On 7 blocks that is nothing.',
        'On a million blocks, the walk can need a million checks, while halving needs about 20.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Most checks: walk vs halve',
        rows: [
          { left: '7 blocks', right: '7 vs 3 checks' },
          { left: '1,000 blocks', right: '1,000 vs 10 checks' },
          { left: '1 million', right: '1 million vs 20' },
        ],
        mood: 'worried',
        footer: 'Fine for a short row; halving wins on a long one.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The loop is the walk from the left. The first letter later than the target is returned straight away. If the loop ends, nothing was later, so wrap to letters[0].',
      ],
      scene: {
        kind: 'code',
        code: 'func findSmallestLetterGreaterThanTarget(letters []string, target string) string {\n\tfor _, letter := range letters {\n\t\tif letter > target {\n\t\t\treturn letter\n\t\t}\n\t}\n\treturn letters[0]\n}',
        notes: [
          {
            match: 'for _, letter := range letters',
            note: 'walk the blocks from the left',
            tone: 'blue',
            role: 'loop',
            why: 'This method checks blocks one by one instead of halving: simple, but O(n) — 7 checks for target p.',
          },
          {
            match: 'if letter > target',
            note: 'strictly later? equal does not count',
            tone: 'orange',
            role: 'compare',
            why: 'The answer must be greater than the target, so both f blocks are passed for target f.',
          },
          {
            match: 'return letter',
            note: 'the first one after is the smallest',
            tone: 'green',
            role: 'result',
            why: 'Blocks are sorted, so the first later letter met is the smallest one: j.',
          },
          {
            match: 'return letters[0]',
            note: 'nothing later: wrap to the first block',
            tone: 'purple',
            role: 'result',
            why: 'The letters wrap around, so for target p the answer is the first block, b.',
          },
        ],
        cost: {
          time: 'one check per block, up to N blocks → O(N)',
          space: 'just the loop’s letter → O(1)',
        },
      },
    },
  ],
};

export default spec;
