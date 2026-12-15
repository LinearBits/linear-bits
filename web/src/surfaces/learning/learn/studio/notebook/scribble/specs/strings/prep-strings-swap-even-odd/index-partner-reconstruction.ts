import type { ArrayFrame, ScribbleSpec, SpecCell, SpecTone } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abcdefg" → "badcfeg" (same as the main explainer).
 * Instrumented trace of the Go alternate (result starts blank; source is only read):
 *   index 0 even → partner 1 → b   | index 1 odd → partner 0 → a
 *   index 2 even → partner 3 → d   | index 3 odd → partner 2 → c
 *   index 4 even → partner 5 → f   | index 5 odd → partner 4 → e
 *   index 6 even → partner 7, past the end → copies itself → g      → "badcfeg"
 * Trap, also run: the same partner rule written into ONE line gives "bbddffg".
 * Edge cases run: "" → "", "a" → "a", "ab" → "ba", "abcdef" → "badcfe".
 */

const s0: SpecCell[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const out: SpecCell[] = ['b', 'a', 'd', 'c', 'f', 'e', 'g'];
const partnerOf = [1, 0, 3, 2, 5, 4, 7];
const PAIR_TONES: SpecTone[] = ['blue', 'blue', 'purple', 'purple', 'pink', 'pink', 'orange'];
const blank = (): SpecCell[] => Array<SpecCell>(7).fill('');
const upTo = (k: number): SpecCell[] => out.map((v, i) => (i <= k ? v : ''));

/** One loop pass: result spot `index` copies source spot `partner` (or itself). */
function fill(index: number, hint: string): ArrayFrame {
  const partner = partnerOf[index] ?? index;
  const inside = partner < s0.length;
  const from = inside ? partner : index;
  const tone = PAIR_TONES[index] ?? 'blue';
  return {
    hint,
    values: [s0, upTo(index)],
    pointers: [
      ...(inside ? [] : [{ row: 0, at: partner, label: 'spot 7', tone: 'red' as const }]),
      { row: 0, at: from, label: 'from', tone },
      { row: 1, at: index, label: 'index', tone: 'teal' },
    ],
    marks: [
      ...(index > 0
        ? [{ row: 1, from: 0, to: index - 1, tone: 'green' as const, style: 'done' as const }]
        : []),
      { row: 0, from, tone, style: 'ring' },
      { row: 1, from: index, tone, style: 'fill' },
    ],
    links: [{ from: [0, from], to: [1, index], tone }],
    board: [
      { label: 'index', value: `${index} (${index % 2 === 0 ? 'even' : 'odd'})` },
      {
        label: 'partner',
        value: index % 2 === 0 ? `${index} + 1 = ${partner}` : `${index} − 1 = ${partner}`,
        tone: inside ? tone : 'red',
      },
      { label: 'copy', value: String(s0[from]), tone },
    ],
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-strings-swap-even-odd',
  solution: {
    approachId: 'index-partner-reconstruction',
    label: 'Index-partner reconstruction',
    file: 'variants/index-partner-reconstruction.go',
  },
  title: 'Swap Even Odd by asking partners',
  kicker: 'A fresh line of spots, and each spot copies the letter of its partner',
  steps: [
    {
      id: 'story',
      label: 'The dance line',
      title: 'Partners, swap places!',
      tone: 'teal',
      body: [
        'Seven dancers stand in a line, wearing letters **a b c d e f g**. They dance in pairs: the first two, the next two, and so on.',
        'When the music says “swap!”, each pair trades places. The last dancer, [[orange|g]], has no partner and stays still. What does the line read now?',
      ],
      note: 'Pairs are spots 0 and 1, 2 and 3, 4 and 5: an even spot and the odd spot after it.',
      scene: {
        kind: 'story',
        headline: 'abcdefg after every pair swaps?',
        props: [
          {
            icon: 'person',
            label: 'Seven dancers',
            sub: 'a b c d e f g',
            tone: 'blue',
            badge: '7',
          },
          { icon: 'puzzle', label: 'Pairs swap', sub: 'ab cd ef', tone: 'purple' },
          { icon: 'person', label: 'g stays', sub: 'no partner', tone: 'orange' },
        ],
        arrows: [{ from: 0, to: 1, label: 'pair up', tone: 'faint', dashed: true }],
        footer: 'This time: a new line, where each spot copies its partner.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Swap the pairs, or copy partners?',
      tone: 'pink',
      body: [
        'The main way hops a finger two spots at a time and swaps the two partners right inside the line.',
        'This way never swaps. It sets up a [[green|blank new line]] and fills it spot by spot: each spot asks “who is my partner?” and copies that dancer’s letter from the [[purple|old line]].',
      ],
      note: 'Both are one pass. This way keeps two lines — the old one is only read, the new one only written.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the new line',
        cards: [
          {
            title: 'Swap in place',
            lines: ['hop i by 2', 'swap the two partners', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Copy partners',
            lines: [
              'start a blank line',
              'each spot finds its partner',
              'copy the partner’s letter',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Here we follow the partner copy.',
      },
    },
    {
      id: 'partners',
      label: 'Who is my partner?',
      title: 'Even spots look right, odd spots left',
      tone: 'purple',
      body: [
        'An [[blue|even]] spot (0, 2, 4, 6) has its partner just to its right: index + 1. An [[pink|odd]] spot (1, 3, 5) has its partner just to its left: index − 1.',
        'Spot 6 is even, so its partner would be 7 — but there is no spot 7. A spot with no partner just keeps its **own** letter.',
      ],
      scene: {
        kind: 'array',
        headline: 'Each spot’s partner',
        rows: [
          { label: 'line', values: s0 },
          { label: 'partner', values: partnerOf },
        ],
        frames: [
          {
            hint: 'Even spots 0, 2, 4, 6: partner = index + 1.',
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 6, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'even', value: 'index + 1', tone: 'blue' }],
          },
          {
            hint: 'Odd spots 1, 3, 5: partner = index − 1.',
            marks: [
              { row: 1, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'even', value: 'index + 1', tone: 'blue' },
              { label: 'odd', value: 'index − 1', tone: 'pink' },
            ],
          },
          {
            hint: 'Spot 6’s partner is 7, past the end of the line. So spot 6 keeps its own g.',
            pointers: [{ row: 0, at: 7, label: 'spot 7', tone: 'red' }],
            marks: [
              { row: 1, from: 6, tone: 'red', style: 'cross' },
              { row: 0, from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'even', value: 'index + 1', tone: 'blue' },
              { label: 'odd', value: 'index − 1', tone: 'pink' },
              { label: 'spot 6', value: 'keeps g', tone: 'orange' },
            ],
            say: { text: 'no partner → copy yourself', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the new line',
      title: 'Fill the new line, spot by spot',
      tone: 'blue',
      body: [
        '[[teal|index]] walks the blank new line from 0 to 6. At each spot, find the partner and copy the partner’s letter from the old line.',
        'The old line never changes, so every copy reads the **original** letters. The arrow **from** marks the letter being copied.',
      ],
      note: 'A tick means that spot of the new line is finished.',
      scene: {
        kind: 'array',
        headline: 'Old line on top, new line below',
        rows: [
          { label: 'source', values: s0 },
          { label: 'result', values: blank() },
        ],
        frames: [
          {
            hint: 'Start: the result line has 7 blank spots. source is only ever read.',
            board: [{ label: 'result', value: '7 blanks' }],
          },
          fill(0, 'index 0 is even: partner 1. Copy b into spot 0.'),
          fill(1, 'index 1 is odd: partner 0. Copy a into spot 1.'),
          fill(2, 'index 2 is even: partner 3. Copy d into spot 2.'),
          fill(3, 'index 3 is odd: partner 2. Copy c into spot 3.'),
          fill(4, 'index 4 is even: partner 5. Copy f into spot 4.'),
          fill(5, 'index 5 is odd: partner 4. Copy e into spot 5.'),
          {
            ...fill(6, 'index 6 is even: partner 7 is past the end. Spot 6 copies its own g.'),
            say: { text: 'the new line reads badcfeg', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'why-two',
      label: 'Why a new line?',
      title: 'Why not copy inside the old line?',
      tone: 'red',
      body: [
        'Try the same partner rule while writing into the **same** line. Spot 0 copies b, so the line is bbcdefg. Then spot 1 copies its partner, spot 0 — which is now b, not a!',
        'The a was [[red|overwritten]] before anyone read it. A separate new line means writes can never spoil a later read.',
      ],
      note: 'Both lines were run: one line gives bbddffg, two lines give badcfeg.',
      scene: {
        kind: 'cards',
        headline: 'The partner rule on abcdefg',
        cards: [
          {
            title: 'One line',
            lines: ['spot 0 becomes b', 'spot 1 reads that b', 'every a, c, e is lost'],
            value: 'bbddffg ✗',
            tone: 'red',
          },
          {
            title: 'Two lines',
            lines: ['read only from source', 'write only to result', 'nothing gets lost'],
            value: 'badcfeg ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'That is why the code reads source and writes result.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line reads badcfeg',
      tone: 'pink',
      body: [
        'Every spot copied its partner: ab became **ba**, cd became **dc**, ef became **fe**, and g kept its own letter. Read left to right: badcfeg.',
      ],
      note: 'Answer: "badcfeg".',
      scene: {
        kind: 'array',
        headline: 'Old line and new line',
        rows: [
          { label: 'source', values: s0 },
          { label: 'result', values: out },
        ],
        frames: [
          {
            hint: 'Each new spot holds its partner’s letter. Spot 6 holds its own g.',
            links: [
              { from: [0, 1], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [1, 1], tone: 'blue' },
              { from: [0, 3], to: [1, 2], tone: 'purple' },
              { from: [0, 2], to: [1, 3], tone: 'purple' },
              { from: [0, 5], to: [1, 4], tone: 'pink' },
              { from: [0, 4], to: [1, 5], tone: 'pink' },
              { from: [0, 6], to: [1, 6], tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 6, tone: 'green', style: 'done' }],
            board: [{ label: 'answer', value: 'badcfeg', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Short lines',
      title: 'Tiny lines, same rule',
      tone: 'orange',
      body: [
        'One dancer alone has no partner, so it copies itself. Two dancers copy each other. An **even** length leaves nobody alone.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each one run through this solution',
        cards: [
          {
            title: '"a"',
            lines: ['partner 1 is past', 'the end: keep a'],
            value: 'a',
            tone: 'purple',
          },
          {
            title: '"ab"',
            lines: ['spot 0 copies b', 'spot 1 copies a'],
            value: 'ba',
            tone: 'blue',
          },
          {
            title: '"abcdef"',
            lines: ['every spot has', 'a partner'],
            value: 'badcfe',
            tone: 'green',
          },
        ],
        footer: 'An empty string makes an empty result.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'source is the old line and result the blank new one. For each index, partner starts as index − 1 and switches to index + 1 on even spots; a partner outside the line means “copy yourself”.',
      ],
      scene: {
        kind: 'code',
        code: 'func swapEvenOdd(s string) string {\n\tsource := []byte(s)\n\tresult := make([]byte, len(source))\n\tfor index := range source {\n\t\tpartner := index - 1\n\t\tif index%2 == 0 {\n\t\t\tpartner = index + 1\n\t\t}\n\t\tif partner >= 0 && partner < len(source) {\n\t\t\tresult[index] = source[partner]\n\t\t} else {\n\t\t\tresult[index] = source[index]\n\t\t}\n\t}\n\treturn string(result)\n}\n',
        notes: [
          {
            match: 'source := []byte(s)',
            note: 'the old line, only read',
            tone: 'purple',
            role: 'setup',
            why: 'Reading from the old line and writing to a new one means no letter is overwritten before it is copied.',
          },
          {
            match: 'result := make([]byte, len(source))',
            note: 'a blank new line, same length',
            tone: 'green',
            role: 'setup',
            why: 'Costs a second line of n bytes; swapping in place would not. Writing into ONE line gives bbddffg.',
          },
          {
            match: 'for index := range source',
            note: 'fill every spot, left to right',
            tone: 'teal',
            role: 'loop',
            why: 'Each new spot asks “who is my partner?” and copies their letter.',
          },
          {
            match: 'partner := index - 1',
            note: 'odd spot: partner on the left',
            tone: 'pink',
            role: 'setup',
            why: 'Start with the odd-spot answer; the even case overrides it.',
          },
          {
            match: 'if index%2 == 0',
            note: 'an even spot?',
            tone: 'blue',
            role: 'compare',
            why: 'Spots 0, 2, 4, 6 look right; 1, 3, 5 look left.',
          },
          {
            match: 'partner = index + 1',
            note: 'even spot: partner on the right',
            tone: 'blue',
            role: 'update',
            why: 'Spot 0’s partner is spot 1, so it gets b.',
          },
          {
            match: 'if partner >= 0 && partner < len(source)',
            note: 'is the partner inside the line?',
            tone: 'teal',
            role: 'branch',
            why: 'An odd-length line leaves the last spot with no partner: spot 6 looks for spot 7.',
          },
          {
            match: 'result[index] = source[partner]',
            note: 'copy the partner’s letter',
            tone: 'blue',
            role: 'store',
            why: 'Read from the old line, so earlier writes never get in the way.',
          },
          {
            match: 'result[index] = source[index]',
            note: 'no partner: copy yourself',
            tone: 'orange',
            role: 'store',
            why: 'g stays where it is.',
          },
          {
            match: 'return string(result)',
            note: 'read the new line as text',
            tone: 'green',
            role: 'result',
            why: 'badcfeg.',
          },
        ],
        cost: {
          time: 'one copy per spot → O(n)',
          space: 'the old line’s bytes plus the new line → O(n)',
        },
      },
    },
  ],
};

export default spec;
