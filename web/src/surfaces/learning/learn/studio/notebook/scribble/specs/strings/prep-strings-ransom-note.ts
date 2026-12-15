import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: note = "noon", magazine = "onion" → true.
 * Trace from the catalog solution:
 *   counts after the magazine: o 2, n 2, i 1.
 *   spend n → n 1; spend o → o 1; spend o → o 0; spend n → n 0 → true.
 * What-if, same magazine, note = "nnn" → false:
 *   spend n → n 1; spend n → n 0; third n finds n = 0 → return false.
 */

const magazine = ['o', 'n', 'i', 'o', 'n'];
const letters = ['o', 'n', 'i'];
const note = ['n', 'o', 'o', 'n'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-ransom-note',
  title: 'How Ransom Note works',
  kicker: 'A pair of scissors, one magazine, and a note made of cut-out letters',
  steps: [
    {
      id: 'story',
      label: 'Cut-out letters',
      title: 'Can the magazine spell the note?',
      tone: 'teal',
      body: [
        'You want to glue the word [[pink|noon]] onto a card, using letters cut from a magazine. The magazine only has the letters [[teal|o n i o n]].',
        'Each magazine letter can be cut out **once**. Can you spell the whole note?',
      ],
      note: 'Order does not matter: you can cut letters from anywhere in the magazine.',
      scene: {
        kind: 'story',
        headline: 'Enough letters to spell noon?',
        props: [
          { icon: 'book', label: 'Magazine', sub: 'o n i o n', tone: 'teal', badge: '5' },
          { icon: 'envelope', label: 'Note', sub: 'n o o n', tone: 'pink', badge: '4' },
          { icon: 'magnifier', label: 'Answer', sub: 'true or false', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut + glue', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A used-up letter cannot be glued twice.',
      },
    },
    {
      id: 'two-ways',
      label: 'Hunt or tally?',
      title: 'Hunt for each letter, or count once?',
      tone: 'pink',
      body: [
        'The slow way: for every note letter, flip through the **whole magazine** to find one you have not cut yet. A long note in a long magazine means a lot of flipping.',
        'The fast way: flip through the magazine **once** and write a [[blue|tally]]: how many of each letter you have. Then spend from the tally.',
      ],
      note: 'The tally is a map: letter → how many are left to cut.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the letters',
        cards: [
          {
            title: 'Hunt each letter',
            lines: ['flip the whole magazine', 'for every note letter', 'note × magazine looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tally and spend',
            lines: [
              'count the magazine once',
              'subtract one per note letter',
              'note + magazine looks',
            ],
            value: 'fast',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Counting turns the hunt into simple subtraction.',
      },
    },
    {
      id: 'tally',
      label: 'Count the magazine',
      title: 'Tally every magazine letter',
      tone: 'blue',
      body: [
        'Walk through the magazine. For each letter, add one to its line on the [[blue|tally]].',
        'onion has two o’s, two n’s and one i.',
      ],
      note: 'The tally does not care where a letter was, only how many there are.',
      scene: {
        kind: 'array',
        headline: 'Magazine onto the tally',
        rows: [
          { label: 'magazine', values: magazine },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [0, 0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'Five magazine letters. The tally starts at zero.',
          },
          {
            hint: 'After o, n, i: one of each.',
            values: [magazine, letters, [1, 1, 1]],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            pointers: [{ row: 0, at: 2, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'Then o and n again: o 2, n 2, i stays 1.',
            values: [magazine, letters, [2, 2, 1]],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 1, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'magazine', value: '5 letters' }],
          },
        ],
      },
    },
    {
      id: 'spend',
      label: 'Spend the tally',
      title: 'Each note letter spends one',
      tone: 'green',
      body: [
        'Now read the note, one letter at a time. If the tally for that letter is [[red|0]], you are out: the answer is false.',
        'Otherwise, cut one out: take **1** off its count and move on.',
      ],
      note: 'Spending is checked before taking one off, so a count never goes below 0.',
      scene: {
        kind: 'array',
        headline: 'Spending letters for noon',
        rows: [
          { label: 'note', values: note },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [2, 2, 1], showIndex: false },
        ],
        frames: [
          {
            hint: 'The tally: o 2, n 2, i 1. Start with the first note letter.',
            pointers: [{ row: 0, at: 0, label: 'c', tone: 'green' }],
          },
          {
            hint: 'c = n: count is 2, not 0. Cut one: n 2 → 1.',
            values: [note, letters, [2, 1, 1]],
            pointers: [{ row: 0, at: 0, label: 'c', tone: 'green' }],
            links: [{ from: [0, 0], to: [2, 1], tone: 'green', label: '−1' }],
          },
          {
            hint: 'c = o: count is 2. Cut one: o 2 → 1.',
            values: [note, letters, [1, 1, 1]],
            pointers: [{ row: 0, at: 1, label: 'c', tone: 'green' }],
            links: [{ from: [0, 1], to: [2, 0], tone: 'green', label: '−1' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'c = o: count is 1. Cut the last o: o 1 → 0.',
            values: [note, letters, [0, 1, 1]],
            pointers: [{ row: 0, at: 2, label: 'c', tone: 'green' }],
            links: [{ from: [0, 2], to: [2, 0], tone: 'green', label: '−1' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'done' }],
          },
          {
            hint: 'c = n: count is 1. Cut the last n: n 1 → 0.',
            values: [note, letters, [0, 0, 1]],
            pointers: [{ row: 0, at: 3, label: 'c', tone: 'green' }],
            links: [{ from: [0, 3], to: [2, 1], tone: 'green', label: '−1' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'Every note letter was paid for. The note is spelled: true.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'return', value: 'true', tone: 'green' }],
            say: { text: 'the i was never needed, and that is fine', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'run-out',
      label: 'Running out',
      title: 'What if the note asks for too many?',
      tone: 'red',
      body: [
        'Same magazine, but now the note is [[red|nnn]]. The tally only has two n’s.',
        'The first two n’s are fine. The third finds a count of **0**, and the answer is false right away.',
      ],
      note: 'We stop at the first missing letter. The rest of the note is never read.',
      scene: {
        kind: 'array',
        headline: 'Spending letters for nnn',
        rows: [
          { label: 'note', values: ['n', 'n', 'n'] },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [2, 2, 1], showIndex: false },
        ],
        frames: [
          {
            hint: 'The same tally: o 2, n 2, i 1.',
            pointers: [{ row: 0, at: 0, label: 'c', tone: 'green' }],
          },
          {
            hint: 'c = n: count 2. Cut one: n 2 → 1.',
            values: [['n', 'n', 'n'], letters, [2, 1, 1]],
            pointers: [{ row: 0, at: 0, label: 'c', tone: 'green' }],
            links: [{ from: [0, 0], to: [2, 1], tone: 'green', label: '−1' }],
          },
          {
            hint: 'c = n: count 1. Cut the last n: n 1 → 0.',
            values: [['n', 'n', 'n'], letters, [2, 0, 1]],
            pointers: [{ row: 0, at: 1, label: 'c', tone: 'green' }],
            links: [{ from: [0, 1], to: [2, 1], tone: 'green', label: '−1' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'c = n: count is 0. No n left to cut: return false.',
            pointers: [{ row: 0, at: 2, label: 'c', tone: 'red' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 2, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'return', value: 'false', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'noon can be spelled',
      tone: 'pink',
      body: [
        'For the note **noon**, every letter found a count above 0. Two o’s and two n’s were cut; the i was left over.',
        'So the answer is [[pink|true]]. (For nnn it would be false: one n short.)',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'array',
        headline: 'The tally after spelling noon',
        showIndex: false,
        rows: [
          { label: 'letter', values: letters },
          { label: 'left', values: [0, 0, 1] },
        ],
        frames: [
          {
            hint: 'o and n used up exactly; one i left over. Nothing went below 0.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'enough letters for every note letter ✓', tone: 'green' },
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
        'cnt is the tally. The first loop counts the magazine. The second loop reads the note: check for 0, then take one off.',
      ],
      note: 'A Go map gives 0 for a letter it has never seen, so a note letter missing from the magazine fails too.',
      scene: {
        kind: 'code',
        code: 'func ransomNote(ransomNote, magazine string) bool {\n\tcnt := map[byte]int{}\n\tfor i := 0; i < len(magazine); i++ {\n\t\tcnt[magazine[i]]++\n\t}\n\tfor i := 0; i < len(ransomNote); i++ {\n\t\tc := ransomNote[i]\n\t\tif cnt[c] == 0 {\n\t\t\treturn false\n\t\t}\n\t\tcnt[c]--\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'cnt := map[byte]int{}',
            note: 'the tally: letter → how many left',
            tone: 'blue',
            role: 'setup',
            why: 'Counting the magazine once replaces flipping through it for every note letter.',
          },
          {
            match: 'for i := 0; i < len(magazine); i++ {',
            note: 'walk the magazine once',
            tone: 'blue',
            role: 'loop',
            why: 'Every magazine letter is added to the [[blue|tally]] exactly once.',
          },
          {
            match: 'cnt[magazine[i]]++',
            note: 'count one magazine letter',
            tone: 'blue',
            role: 'update',
            why: 'onion ends as o 2, n 2, i 1.',
          },
          {
            match: 'for i := 0; i < len(ransomNote); i++ {',
            note: 'read the note letter by letter',
            tone: 'green',
            role: 'loop',
            why: 'Each note letter must be paid for from the tally.',
          },
          {
            match: 'c := ransomNote[i]',
            note: 'finger c on the next note letter',
            tone: 'green',
            role: 'setup',
            why: 'Naming the letter keeps the check and the spend short.',
          },
          {
            match: 'if cnt[c] == 0 {',
            note: 'none left: the note cannot be spelled',
            tone: 'red',
            role: 'guard',
            why: "Checking before spending keeps counts from going below 0; nnn's third n stops here.",
          },
          {
            match: 'return false',
            note: 'out of this letter: false',
            tone: 'red',
            role: 'result',
            why: 'One missing letter is enough; the rest of the note is never read.',
          },
          {
            match: 'cnt[c]--',
            note: 'cut one out',
            tone: 'green',
            role: 'update',
            why: "Each magazine letter is used once: noon spends both n's and both o's.",
          },
          {
            match: 'return true',
            note: 'every note letter was paid for',
            tone: 'pink',
            role: 'result',
            why: 'noon found a count above 0 every time, so the answer is true.',
          },
        ],
        cost: {
          time: 'magazine once + note once → O(m + n)',
          space: 'one count per different letter → O(1) for bytes',
        },
      },
    },
  ],
};

export default spec;
