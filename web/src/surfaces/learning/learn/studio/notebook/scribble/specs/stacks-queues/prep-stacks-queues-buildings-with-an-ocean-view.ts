import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: heights = [4, 2, 3, 3, 1] → [0, 3, 4]. The ocean is on the right.
 *
 * Instrumented trace of the catalog solution (right to left):
 *   i=4 h=1 > maxH 0 → view, res [4], maxH 1
 *   i=3 h=3 > 1      → view, res [4, 3], maxH 3
 *   i=2 h=3, not > 3 → blocked (a tie still blocks)
 *   i=1 h=2, not > 3 → blocked
 *   i=0 h=4 > 3      → view, res [4, 3, 0], maxH 4
 *   reverse: i=0, j=2 swap → [0, 3, 4]; i=1, j=1 stops.
 */

const street = [4, 2, 3, 3, 1];

const streetRow: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  display: 'bars',
  rows: [{ values: street }],
};

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-buildings-with-an-ocean-view',
  title: 'How Buildings With an Ocean View works',
  kicker: 'Five buildings face the sea; walk back from the water to see who wins',
  steps: [
    {
      id: 'story',
      label: 'Sea views',
      title: 'Which buildings can see the sea?',
      tone: 'teal',
      body: [
        'Five buildings stand in a row with heights 4, 2, 3, 3, 1. The [[blue|ocean]] is on the right, past the last one.',
        'A building has a sea view only if **every** building to its right is strictly shorter. Which ones? Give their positions from left to right.',
      ],
      note: 'Strictly shorter: a building of the same height blocks the view.',
      scene: {
        kind: 'story',
        headline: 'Who sees the ocean on the right?',
        props: [
          { icon: 'building', label: 'Five buildings', sub: '4 2 3 3 1', tone: 'orange' },
          { icon: 'water', label: 'The ocean', sub: 'to the right', tone: 'blue' },
          { icon: 'magnifier', label: 'Sea views', sub: 'which positions?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look right', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer with positions in increasing order.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Look right, or walk back from the sea?',
      tone: 'pink',
      body: [
        'The obvious way: stand on each building and check everything to its right. Building 0 checks four others, building 1 checks three… that is 10 checks for five buildings, and about [[red|n²/2]] for n.',
        'The smart way: start at the water and walk left, remembering only the [[orange|tallest building so far]].',
      ],
      note: 'Everything between a building and the sea is “to its right”.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the sea views',
        cards: [
          {
            title: 'Look right',
            lines: ['each building checks', 'all the ones to its right', '5 buildings → 10 checks'],
            value: 'n²/2',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Walk from sea',
            lines: ['start at the water', 'remember the tallest', 'one check per building'],
            value: 'n',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Tallest so far',
      title: 'Only the tallest one matters',
      tone: 'orange',
      body: [
        'Walking from the sea, keep [[orange|maxH]]: the tallest building between you and the water. A building sees the sea exactly when it is **taller than maxH**.',
        'Building 2 is 3 tall, but building 3 is also 3 tall. Not taller, so its view is blocked.',
      ],
      note: 'One number replaces all the looking to the right.',
      scene: {
        ...streetRow,
        headline: 'Building 2 vs. the tallest to its right',
        frames: [
          {
            hint: 'To the right of building 2 the tallest is building 3, height 3. So maxH = 3.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'maxH', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Building 2 is 3 tall. 3 is not more than 3: the view is blocked.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'maxH', value: '3', tone: 'orange' },
              { label: 'check', value: '3 > 3? no', tone: 'red' },
            ],
            say: { text: 'a tie blocks the view', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk from the sea',
      title: 'Walk right to left',
      tone: 'green',
      body: [
        'For each building from the right: taller than maxH? It has a [[green|view]] — write its position in res and make it the new maxH. Otherwise it is blocked.',
        'Green = sea view. Crossed = blocked.',
      ],
      note: 'res fills up right to left: 4 first.',
      scene: {
        ...streetRow,
        headline: 'Taller than everything to the right?',
        frames: [
          {
            hint: 'Start at the water: nothing is in the way yet, so maxH = 0.',
            pointers: [{ at: 5, label: 'sea', tone: 'blue' }],
            strip: { label: 'res', items: [] },
            board: [{ label: 'maxH', value: '0', tone: 'orange' }],
          },
          {
            hint: 'i = 4, height 1. 1 > 0: sea view! Write 4. maxH = 1.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [{ from: 4, tone: 'green', style: 'done' }],
            strip: { label: 'res', items: ['4'] },
            board: [
              { label: 'check', value: '1 > 0? yes', tone: 'green' },
              { label: 'maxH', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 3, height 3. 3 > 1: sea view! Write 3. maxH = 3.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [{ from: 3, to: 4, tone: 'green', style: 'done' }],
            strip: { label: 'res', items: ['4', '3'] },
            board: [
              { label: 'check', value: '3 > 1? yes', tone: 'green' },
              { label: 'maxH', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 2, height 3. 3 > 3? No — building 3 blocks it.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'res', items: ['4', '3'] },
            board: [
              { label: 'check', value: '3 > 3? no', tone: 'red' },
              { label: 'maxH', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 1, height 2. 2 > 3? No — blocked.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'res', items: ['4', '3'] },
            board: [
              { label: 'check', value: '2 > 3? no', tone: 'red' },
              { label: 'maxH', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'i = 0, height 4. 4 > 3: sea view! Write 0. maxH = 4.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            strip: { label: 'res', items: ['4', '3', '0'] },
            board: [
              { label: 'check', value: '4 > 3? yes', tone: 'green' },
              { label: 'maxH', value: '4', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip the list',
      title: 'Flip the list to read left to right',
      tone: 'purple',
      body: [
        'Walking from the sea wrote the positions backwards: 4, 3, 0. The answer wants them in increasing order.',
        'Two fingers start at the two ends, [[purple|swap]], and step inward until they meet.',
      ],
      note: 'Reversing at the end is cheaper than adding each new one at the front.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, move inward',
        rows: [{ label: 'res', values: [4, 3, 0] }],
        frames: [
          {
            hint: 'res = 4, 3, 0. Fingers i at 0 and j at 2.',
            pointers: [
              { at: 0, label: 'i', tone: 'purple' },
              { at: 2, label: 'j', tone: 'purple' },
            ],
          },
          {
            hint: 'Swap res[0] and res[2]: now 0, 3, 4.',
            values: [[0, 3, 4]],
            pointers: [
              { at: 0, label: 'i', tone: 'purple' },
              { at: 2, label: 'j', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 2, tone: 'purple', label: 'swap', both: true }],
          },
          {
            hint: 'Both fingers meet at 1, so i < j is false. The flip is done.',
            pointers: [{ at: 1, label: 'i·j', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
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
        'Three buildings can see the sea, at positions [[pink|0, 3 and 4]]. The answer is the list 0, 3, 4.',
        'Building 0 is the tallest of all. Building 3 only has the little one in front. Buildings 1 and 2 are hidden behind building 3.',
      ],
      note: 'The last building always has a view.',
      scene: {
        ...streetRow,
        headline: 'Green buildings see the ocean',
        frames: [
          {
            hint: 'Views at 0, 3 and 4. Buildings 1 and 2 are blocked by building 3.',
            pointers: [{ at: 5, label: 'sea', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '[0, 3, 4]', tone: 'pink' }],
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
        'maxH is the tallest-so-far. The first loop walks from the sea and writes the views backwards; the second loop is the two-finger flip.',
      ],
      note: 'Heights are positive, so maxH = 0 lets the last building always win.',
      scene: {
        kind: 'code',
        code: 'func findBuildings(heights []int) []int {\n\tvar res []int\n\tmaxH := 0\n\tfor i := len(heights) - 1; i >= 0; i-- {\n\t\tif heights[i] > maxH {\n\t\t\tres = append(res, i)\n\t\t\tmaxH = heights[i]\n\t\t}\n\t}\n\tfor i, j := 0, len(res)-1; i < j; i, j = i+1, j-1 {\n\t\tres[i], res[j] = res[j], res[i]\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'var res []int',
            note: 'positions with a view',
            tone: 'green',
            role: 'setup',
            why: 'Filled from the sea side, so it comes out backwards.',
          },
          {
            match: 'maxH := 0',
            note: 'tallest seen so far, from the sea',
            tone: 'orange',
            role: 'setup',
            why: 'Only the tallest building between you and the water can block the view.',
          },
          {
            match: 'for i := len(heights) - 1',
            note: 'walk from the sea, right to left',
            tone: 'blue',
            role: 'loop',
            why: 'Walking from the water means maxH already knows everything to the right.',
          },
          {
            match: 'if heights[i] > maxH',
            note: 'taller than all to its right? a view',
            tone: 'green',
            role: 'compare',
            why: 'Strictly taller: building 2 (3 tall) ties building 3, so it is blocked.',
          },
          {
            match: 'res = append(res, i)',
            note: 'write it down (backwards order)',
            tone: 'green',
            role: 'push',
            why: 'Writes 4, 3, 0 as they are found.',
          },
          {
            match: 'maxH = heights[i]',
            note: 'it now blocks everyone behind it',
            tone: 'orange',
            role: 'update',
            why: 'Building 3 becomes the wall for buildings 2 and 1.',
          },
          {
            match: 'for i, j := 0, len(res)-1; i < j',
            note: 'two fingers from both ends',
            tone: 'purple',
            role: 'loop',
            why: 'The answer wants increasing positions, so the list is flipped in place.',
          },
          {
            match: 'res[i], res[j] = res[j], res[i]',
            note: 'flip to left-to-right order',
            tone: 'purple',
            role: 'move',
            why: 'Swapping the ends turns 4, 3, 0 into 0, 3, 4.',
          },
          {
            match: 'return res',
            note: 'positions 0, 3, 4',
            tone: 'pink',
            role: 'result',
            why: 'The three buildings that can see the sea.',
          },
        ],
        cost: {
          time: 'one walk plus one flip → O(n)',
          space: 'just maxH beyond the answer list → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
