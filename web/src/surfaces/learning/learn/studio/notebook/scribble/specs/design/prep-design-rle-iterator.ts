import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: Constructor([3, 8, 0, 9, 2, 5]) — the roll 8 8 8 5 5 — then
 * next(2) next(1) next(1) next(2) → 8, 8, 5, -1.
 * Label and finger after each call, from the catalog solution (Go agrees):
 *   [1 8 0 9 2 5] idx 0 · [0 8 0 9 2 5] idx 0 ·
 *   [0 8 0 9 1 5] idx 4 (jumped 0 → 2 → 4) · [0 8 0 9 1 5] idx 6 (off the end).
 * The second row (the unrolled roll) is a drawing aid only; the code never builds it.
 */

const roll = [8, 8, 8, 5, 5];

type Frame = ArrayScene['frames'][number];

const torn = (to: number): NonNullable<Frame['marks']> => [
  { row: 1, from: 0, to, tone: 'faint', style: 'cross' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-rle-iterator',
  title: 'How the RLE Iterator works',
  kicker: 'A sticker roll written in short-hand, and a finger that tears them off',
  steps: [
    {
      id: 'story',
      label: 'The sticker roll',
      title: 'A roll written in short-hand',
      tone: 'teal',
      body: [
        'A roll of number stickers comes with a short label: [[orange|3, 8, 0, 9, 2, 5]]. It means: three 8s, then zero 9s, then two 5s.',
        'So the real roll is 8 8 8 5 5. A row of the same sticker is a **run**. Writing each run as “how many, then which” is called **run-length encoding**, or RLE.',
      ],
      note: 'Yes, “zero 9s” is allowed. That run has no stickers in it at all.',
      scene: {
        kind: 'story',
        headline: 'Tear off stickers, say the last one',
        props: [
          { icon: 'scroll', label: 'Short label', sub: '3 8 · 0 9 · 2 5', tone: 'orange' },
          { icon: 'cards', label: 'Real roll', sub: '8 8 8 5 5', tone: 'purple', badge: '5' },
          { icon: 'person', label: 'You', sub: 'tear off n', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'means', tone: 'faint' },
          { from: 2, to: 1, label: 'tear', tone: 'faint', dashed: true },
        ],
        footer: 'Not enough stickers left? Say −1.',
      },
    },
    {
      id: 'pairs',
      label: 'Read the label',
      title: 'Pairs: how many, then which',
      tone: 'orange',
      body: [
        'Read the label two boxes at a time: [[blue|how many]], then [[pink|which sticker]]. Each pair is a **pack**, named after its sticker: the 8-pack, the 9-pack and the 5-pack.',
        'So the how-many boxes sit at 0, 2 and 4, and the sticker boxes at 1, 3 and 5.',
      ],
      note: 'A pack with a count of 0 has no stickers at all.',
      scene: {
        kind: 'array',
        headline: 'The label: three packs',
        rows: [{ values: [3, 8, 0, 9, 2, 5] }],
        frames: [
          {
            hint: 'Boxes 0 and 1 are the first pack: three 8s. Call it the 8-pack.',
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [{ label: '8-pack', value: 'three 8s', tone: 'orange' }],
          },
          {
            hint: 'Boxes 2 and 3: the 9-pack, with zero 9s. An empty pack!',
            marks: [
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [{ label: '9-pack', value: 'zero 9s', tone: 'orange' }],
          },
          {
            hint: 'Boxes 4 and 5: the 5-pack, with two 5s.',
            marks: [{ from: 4, to: 5, tone: 'orange', style: 'bracket' }],
            board: [{ label: '5-pack', value: 'two 5s', tone: 'orange' }],
          },
          {
            hint: 'Blue boxes say how many. Pink boxes say which sticker.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 3, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
            ],
            say: { text: 'the real roll: 8 8 8 5 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'buttons',
      label: 'The buttons',
      title: 'Hand it the label, then tear',
      tone: 'blue',
      body: [
        '[[purple|Constructor(encoding)]] is handed the short label.',
        '[[green|next(n)]] tears off the next n stickers and says the **last** one it tore off. If fewer than n are left, it says −1, and the roll is finished.',
      ],
      note: 'Torn stickers are gone for good. Each next(n) starts where the last one stopped.',
      scene: {
        kind: 'cards',
        headline: 'One setup, one button',
        cards: [
          {
            title: 'Constructor',
            lines: ['takes the short label', 'keeps it short', 'starts at the 1st pack'],
            tone: 'purple',
            icon: 'scroll',
          },
          {
            title: 'next(n)',
            lines: ['tear off n stickers', 'say the last one torn', 'too few left? say −1'],
            tone: 'green',
            icon: 'person',
          },
        ],
        footer: 'Our presses: next(2), next(1), next(1), next(2).',
      },
    },
    {
      id: 'slow-way',
      label: 'Unroll it?',
      title: 'Why not unroll the whole roll?',
      tone: 'pink',
      body: [
        'Tempting: unroll the label into the real roll, 8 8 8 5 5, and walk along it one sticker at a time.',
        'But two boxes can say “a billion stickers of 8”. Unrolled, that is a billion boxes: it takes ages to write and won’t fit in memory.',
      ],
      note: 'Keep the short label. Never unroll it.',
      scene: {
        kind: 'growth',
        headline: 'One pack on the label → boxes unrolled',
        icon: 'clock',
        rows: [
          { left: 'three 8s', right: '3 boxes' },
          { left: '1 million 8s', right: '1 million boxes' },
          { left: '1 billion 8s', right: 'won’t fit!' },
        ],
        mood: 'dizzy',
        footer: 'The label stays two boxes per pack, however big.',
      },
    },
    {
      id: 'rule',
      label: 'Enough, or too few?',
      title: 'Enough in this pack, or too few?',
      tone: 'purple',
      body: [
        'Keep a finger, **idx**, on the how-many box of the pack you are tearing from. Each next(n) looks at that pack.',
        '[[green|Enough?]] Take n off its count and say its sticker. [[orange|Too few?]] Use the whole pack, take its count off n, and jump 2 boxes to the next pack. Off the end? Say **−1**.',
      ],
      note: 'The finger only ever moves forward, two boxes at a time.',
      scene: {
        kind: 'cards',
        headline: 'Two cases at the finger',
        cards: [
          {
            title: 'Enough here',
            lines: ['count ≥ n', 'count = count − n', 'say this pack’s sticker'],
            tone: 'green',
            icon: 'cards',
          },
          {
            title: 'Too few here',
            lines: ['count < n', 'n = n − count', 'jump 2 boxes, try again'],
            tone: 'orange',
            icon: 'stairs',
          },
        ],
        footer: 'Ran past the last pack? Not enough stickers: −1.',
      },
    },
    {
      id: 'walk-easy',
      label: 'Two easy tears',
      title: 'Tearing from the first pack',
      tone: 'green',
      body: [
        'Press play. The [[blue|idx]] finger sits on the label. Under it, the real roll is drawn only to help you see: torn stickers are crossed out, and [[pink|last]] marks the last one torn.',
        'Both presses find enough in the 8-pack, so the finger stays put, even when the 8-pack’s count drops to 0.',
      ],
      note: 'The count box changes, but the label never gets longer.',
      scene: {
        kind: 'array',
        headline: 'Constructor([3, 8, 0, 9, 2, 5])',
        rows: [
          { label: 'label', values: [3, 8, 0, 9, 2, 5] },
          { label: 'real roll', values: roll, showIndex: false },
        ],
        frames: [
          {
            hint: 'Constructor: the finger idx starts on box 0, the 8-pack’s how-many box. Nothing torn yet.',
            pointers: [{ row: 0, at: 0, label: 'idx', tone: 'blue' }],
            board: [
              { label: 'call', value: 'Constructor', tone: 'purple' },
              { label: 'idx', value: '0: the 8-pack', tone: 'blue' },
            ],
          },
          {
            hint: 'next(2): the 8-pack has 3, enough for 2. Its count drops 3 → 1. The last one torn: 8.',
            values: [[1, 8, 0, 9, 2, 5], roll],
            pointers: [
              { row: 0, at: 0, label: 'idx', tone: 'blue' },
              { row: 1, at: 1, label: 'last', tone: 'pink' },
            ],
            marks: [...torn(1), { row: 0, from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'gives', value: '8', tone: 'pink' },
              { label: '8-pack', value: '3 − 2 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'next(1): the 8-pack has 1, enough for 1. Its count drops 1 → 0. Another 8.',
            values: [[0, 8, 0, 9, 2, 5], roll],
            pointers: [
              { row: 0, at: 0, label: 'idx', tone: 'blue' },
              { row: 1, at: 2, label: 'last', tone: 'pink' },
            ],
            marks: [...torn(2), { row: 0, from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'gives', value: '8', tone: 'pink' },
              { label: '8-pack', value: '1 − 1 = 0', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-tricky',
      label: 'The tricky tears',
      title: 'Empty packs and a short roll',
      tone: 'orange',
      body: [
        'Now the 8-pack is used up, and the 9-pack was empty from the start. Watch the [[orange|orange jumps]]: each one is the finger hopping 2 boxes to the next pack.',
        'The last press asks for 2 stickers when only 1 is left. The finger runs off the end of the label, so the answer is [[red|−1]]. The 5-pack’s box still says 1, but nobody will read it again.',
      ],
      note: 'After a −1 the finger is past the label for good: the roll is finished.',
      scene: {
        kind: 'array',
        headline: 'Carrying on: idx is still 0',
        rows: [
          { label: 'label', values: [0, 8, 0, 9, 2, 5] },
          { label: 'real roll', values: roll, showIndex: false },
        ],
        frames: [
          {
            hint: 'next(1): the 8-pack and the 9-pack have 0, too few: jump, jump. 5-pack: 2 → 1. Say 5.',
            values: [[0, 8, 0, 9, 1, 5], roll],
            pointers: [
              { row: 0, at: 4, label: 'idx', tone: 'blue' },
              { row: 1, at: 3, label: 'last', tone: 'pink' },
            ],
            hops: [
              { row: 0, from: 0, to: 2, tone: 'orange', label: 'empty' },
              { row: 0, from: 2, to: 4, tone: 'orange', label: 'empty' },
            ],
            marks: [...torn(3), { row: 0, from: 5, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'call', value: 'next(1)', tone: 'green' },
              { label: 'gives', value: '5', tone: 'pink' },
              { label: 'jumps', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'next(2): the 5-pack has only 1. Take it: n = 2 − 1 = 1. Jump… off the end! Say −1.',
            pointers: [{ row: 0, at: 6, label: 'idx', tone: 'red' }],
            marks: [
              ...torn(3),
              { row: 1, from: 4, tone: 'red', style: 'cross' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next(2)', tone: 'green' },
              { label: 'gives', value: '−1', tone: 'red' },
              { label: 'n left', value: '2 − 1 = 1', tone: 'orange' },
            ],
            say: { text: 'the finger left the label: the roll is finished', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What next(n) said',
      tone: 'pink',
      body: [
        'Four presses asked for 2 + 1 + 1 + 2 = 6 stickers, but the roll only had 5. The first three found enough; the last one ran out.',
      ],
      note: 'Answers: 8, 8, 5, −1.',
      scene: {
        kind: 'array',
        headline: 'Each press and its answer',
        showIndex: false,
        rows: [
          { label: 'next(n)', values: [2, 1, 1, 2] },
          { label: 'answer', values: [8, 8, 5, -1] },
        ],
        frames: [
          {
            hint: 'Green: enough stickers were left. Red: fewer than n were left.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'asked for', value: '6 stickers', tone: 'orange' },
              { label: 'roll had', value: '5 stickers', tone: 'purple' },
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
        'enc is the short label, kept as it is. idx is the finger on a how-many box. Next is the two cases in a loop: enough here, or too few and jump.',
      ],
      note: 'The finger never moves back, so over all the calls it crosses each pack at most once.',
      scene: {
        kind: 'code',
        code: 'type RLEIterator struct {\n\tenc []int\n\tidx int\n}\n\nfunc Constructor(encoding []int) RLEIterator { return RLEIterator{enc: encoding} }\n\nfunc (it *RLEIterator) Next(n int) int {\n\tfor it.idx < len(it.enc) {\n\t\tif it.enc[it.idx] >= n {\n\t\t\tit.enc[it.idx] -= n\n\t\t\treturn it.enc[it.idx+1]\n\t\t}\n\t\tn -= it.enc[it.idx]\n\t\tit.idx += 2\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'enc []int',
            note: 'the short label, never unrolled',
            tone: 'orange',
            role: 'setup',
            why: 'Counts can be huge, so writing out every sticker would waste time and memory.',
          },
          {
            match: 'idx int',
            note: 'the finger: which pack we are on',
            tone: 'blue',
            role: 'setup',
            why: 'It always sits on a pack’s how-many box: 0, 2, 4…',
          },
          {
            match: 'func Constructor(encoding []int)',
            note: 'keep the label; the finger starts at 0',
            tone: 'purple',
            role: 'setup',
            why: 'Nothing is torn yet, so we start at the 8-pack.',
          },
          {
            match: 'for it.idx < len(it.enc) {',
            note: 'while the finger is still on the label',
            tone: 'blue',
            role: 'loop',
            why: 'One call may jump over several packs, like the empty 9-pack.',
          },
          {
            match: 'if it.enc[it.idx] >= n {',
            note: 'enough stickers in this pack?',
            tone: 'green',
            role: 'compare',
            why: 'next(2) on the 8-pack: 3 is enough.',
          },
          {
            match: 'it.enc[it.idx] -= n',
            note: 'tear n off this pack’s count',
            tone: 'green',
            role: 'update',
            why: 'The count drops 3 → 1, so the next call knows only one 8 is left.',
          },
          {
            match: 'return it.enc[it.idx+1]',
            note: 'say this pack’s sticker',
            tone: 'pink',
            role: 'result',
            why: 'The last sticker torn is from this pack: 8.',
          },
          {
            match: 'n -= it.enc[it.idx]',
            note: 'too few: take them all, need fewer now',
            tone: 'orange',
            role: 'update',
            why: 'next(2) with one 5 left takes it, so only 1 more is needed.',
          },
          {
            match: 'it.idx += 2',
            note: 'jump to the next pack',
            tone: 'orange',
            role: 'move',
            why: 'Packs are pairs, so the next how-many box is two steps on.',
          },
          {
            match: 'return -1',
            note: 'ran off the label: not enough stickers',
            tone: 'red',
            role: 'result',
            why: 'The last next(2) runs out after one 5, so it says −1.',
          },
        ],
        cost: {
          time: 'each pack is jumped over at most once → O(packs + calls)',
          space: 'only the label and a finger → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
