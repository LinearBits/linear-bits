import type { GridFrame, GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): addContact 123 Ann, 129 Bo, 15 Cy, 23 Dee, then
 * lookup(129) → Bo, lookup(12) → nothing, suggest(12) → [Ann, Bo],
 * suggest(1) → [Ann, Bo, Cy], suggest(7) → [].
 * From the prefix-bucket Go, instrumented — each add files the NUMBER under every prefix,
 * from "" (length 0) to the whole number:
 *   123 → "" 1 12 123 · 129 → "" 1 12 129 · 15 → "" 1 15 · 23 → "" 2 23
 * Buckets at the end: "" [123 129 15 23] · 1 [123 129 15] · 12 [123 129] · 123 [123] ·
 *   129 [129] · 15 [15] · 2 [23] · 23 [23].
 * suggest turns each number into its name through the contacts map; "7" has no bucket → [].
 * Grid rows are the buckets (sorted by prefix for the drawing; a Go map has no order),
 * columns are places in the bucket.
 */

const _ = '';

const PREFIXES = ['', '1', '12', '123', '129', '15', '2', '23'];

const ADDS: [string, number][] = [
  ['123', 0],
  ['129', 1],
  ['15', 2],
  ['23', 3],
];

/** The bucket grid after the first `count` numbers have been filed. */
function buckets(count: number): SpecCell[][] {
  const rows: SpecCell[][] = PREFIXES.map(() => [_, _, _, _]);
  const used = PREFIXES.map(() => 0);
  for (const [number] of ADDS.slice(0, count)) {
    for (let length = 0; length <= number.length; length += 1) {
      const r = PREFIXES.indexOf(number.slice(0, length));
      rows[r]![used[r]!] = number;
      used[r]! += 1;
    }
  }
  return rows;
}

/** The boxes the `index`-th number was written into, shaded green. */
function filed(index: number): NonNullable<GridFrame['marks']> {
  const [number] = ADDS[index]!;
  const before = buckets(index);
  const marks: NonNullable<GridFrame['marks']> = [];
  for (let length = 0; length <= number.length; length += 1) {
    const r = PREFIXES.indexOf(number.slice(0, length));
    const c = before[r]!.findIndex((cell) => cell === _);
    marks.push({ r, c, tone: 'green', style: 'fill' });
  }
  return marks;
}

const grid = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: PREFIXES.map((prefix) => (prefix === '' ? '""' : prefix)),
  colLabels: ['1st', '2nd', '3rd', '4th'],
  cells,
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-phone-directory',
  solution: {
    approachId: 'prefix-bucket-directory',
    label: 'Prefix bucket directory',
    file: 'variants/prefix-bucket-directory.go',
  },
  title: 'Phone Directory by prefix buckets',
  kicker: 'File every number under each of its beginnings, then answer with one look',
  steps: [
    {
      id: 'story',
      label: 'The class phone book',
      title: 'Type a few digits, see who matches',
      tone: 'teal',
      body: [
        'Your class keeps a phone book. Each friend has a **number** made of digits, like 123, and a **name**, like Ann.',
        'You want to save friends and find the name for a whole number. And — like a real phone — you want to type the first few digits and see [[purple|everyone]] whose number starts that way.',
      ],
      note: 'The first digits are called a **prefix**. 12 is a prefix of 123 and of 129.',
      scene: {
        kind: 'story',
        headline: 'Who has a number starting with 12?',
        props: [
          { icon: 'book', label: 'Phone book', sub: '4 friends', tone: 'teal' },
          { icon: 'phone', label: 'Type 1, 2…', sub: 'a few digits', tone: 'blue' },
          { icon: 'person', label: 'Matches', sub: 'Ann 123, Bo 129', tone: 'purple' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'search', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: one labelled bucket for every prefix.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A tree of digits, or buckets?',
      tone: 'pink',
      body: [
        'The main way builds a tree of digits: suggest walks down it one digit at a time, and the circle it stops at holds a ready-made list of names.',
        'This way has no tree. A [[purple|bucket]] for every prefix, labelled with the prefix itself, holds the numbers that start that way. suggest jumps straight to the bucket with that label.',
        'The price is paid when saving: a number with L digits goes into L + 1 buckets, and every bucket label is written out in full.',
      ],
      note: 'Buckets hold **numbers**, not names: suggest looks each name up in the map at the end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to answer suggest',
        cards: [
          {
            title: 'Digit tree',
            lines: ['one digit per step down', 'each circle: a name list', 'the main way'],
            value: 'walk digits',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Prefix buckets',
            lines: ['one bucket per prefix', 'it holds the numbers', 'jump straight to it'],
            value: 'one jump',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the buckets. lookup uses the same map.',
      },
    },
    {
      id: 'prefixes',
      label: 'Every beginning',
      title: 'The four beginnings of 123',
      tone: 'orange',
      body: [
        'Every number has one beginning per length. 123 has four: nothing typed yet (written **""**), then 1, then 12, then the whole 123.',
        'addContact drops the number into the bucket for **each** of them. The "" bucket gets every number: it is the answer when nothing has been typed.',
      ],
      note: 'A 3-digit number lands in 4 buckets. A 10-digit number would land in 11.',
      scene: {
        kind: 'array',
        headline: 'Ann’s number, digit by digit',
        rows: [{ label: '123', values: ['1', '2', '3'] }],
        frames: [
          {
            hint: 'Length 0: no digits at all. The prefix is "", and its bucket gets 123.',
            board: [
              { label: 'prefix', value: '"" (nothing)', tone: 'orange' },
              { label: 'bucket gets', value: '123', tone: 'green' },
            ],
          },
          {
            hint: 'Length 1: the prefix is 1. Bucket “1” gets 123.',
            marks: [{ from: 0, to: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prefix', value: '1', tone: 'orange' },
              { label: 'bucket gets', value: '123', tone: 'green' },
            ],
          },
          {
            hint: 'Length 2: the prefix is 12. Bucket “12” gets 123.',
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prefix', value: '12', tone: 'orange' },
              { label: 'bucket gets', value: '123', tone: 'green' },
            ],
          },
          {
            hint: 'Length 3: the whole number, 123. Bucket “123” gets 123 too.',
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prefix', value: '123', tone: 'orange' },
              { label: 'bucket gets', value: '123', tone: 'green' },
            ],
            say: { text: 'four beginnings → four buckets', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'save',
      label: 'Save four friends',
      title: 'Drop each number into its buckets',
      tone: 'green',
      body: [
        'Each row is one bucket, named by its prefix on the left. A bucket is made the first time a number drops into it. New numbers join the end of a bucket, so every bucket stays in saved order.',
        'The name goes into the [[blue|map]] (number → name), not into the buckets.',
      ],
      note: 'If a number were saved again, only its name in the map would change. It is not dropped into the buckets twice.',
      scene: {
        ...grid(buckets(0)),
        headline: 'Buckets: prefix → numbers',
        frames: [
          {
            hint: 'newPhoneDirectory(): an empty map, and no buckets yet.',
            board: [
              { label: 'call', value: 'newPhoneDirectory()', tone: 'purple' },
              { label: 'gives', value: 'no buckets yet', tone: 'purple' },
            ],
          },
          {
            hint: 'addContact(123, Ann): 123 drops into buckets "", 1, 12 and 123.',
            values: buckets(1),
            marks: filed(0),
            board: [
              { label: 'call', value: 'addContact(123, Ann)', tone: 'green' },
              { label: 'map', value: '123 → Ann', tone: 'blue' },
            ],
          },
          {
            hint: 'addContact(129, Bo): 129 joins buckets "", 1 and 12, and starts bucket 129.',
            values: buckets(2),
            marks: filed(1),
            board: [
              { label: 'call', value: 'addContact(129, Bo)', tone: 'green' },
              { label: 'map', value: '129 → Bo', tone: 'blue' },
            ],
          },
          {
            hint: 'addContact(15, Cy): 15 joins "" and 1, and starts bucket 15.',
            values: buckets(3),
            marks: filed(2),
            board: [
              { label: 'call', value: 'addContact(15, Cy)', tone: 'green' },
              { label: 'map', value: '15 → Cy', tone: 'blue' },
            ],
          },
          {
            hint: 'addContact(23, Dee): 23 joins "", and starts buckets 2 and 23.',
            values: buckets(4),
            marks: filed(3),
            board: [
              { label: 'call', value: 'addContact(23, Dee)', tone: 'green' },
              { label: 'map', value: '23 → Dee', tone: 'blue' },
            ],
            say: { text: 'the "" bucket holds everyone: 123 129 15 23', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lookup',
      label: 'Lookup in the map',
      title: 'lookup only takes whole numbers',
      tone: 'blue',
      body: [
        'lookup does not need the buckets at all. It asks the [[blue|map]]: is this exact number written down? Yes → the name. No → nothing.',
        'Careful: 12 is a bucket label, the start of two numbers, but nobody’s number **is** 12.',
      ],
      note: 'In Go, lookup gives back two things: the name and ok (true or false).',
      scene: {
        kind: 'array',
        headline: 'The map: whole number → name',
        showIndex: false,
        rows: [
          { label: 'number', values: ['123', '129', '15', '23'] },
          { label: 'name', values: ['Ann', 'Bo', 'Cy', 'Dee'] },
        ],
        frames: [
          {
            hint: 'lookup("129"): the map has 129 → Bo. One look.',
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'ring' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue' }],
            board: [
              { label: 'call', value: 'lookup(129)', tone: 'blue' },
              { label: 'gives', value: 'Bo', tone: 'pink' },
            ],
          },
          {
            hint: 'lookup("12"): 123 and 129 start with 12, but no number is exactly 12.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'call', value: 'lookup(12)', tone: 'blue' },
              { label: 'gives', value: 'nothing', tone: 'red' },
            ],
            say: { text: 'lookup wants the whole number', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'suggest',
      label: 'Suggest from a bucket',
      title: 'Jump to the bucket, read the names',
      tone: 'purple',
      body: [
        'suggest jumps straight to the bucket labelled with the prefix. No walking digit by digit.',
        'Then it turns each number in the bucket into a name, using the [[blue|map]], in the bucket’s order. No bucket with that label? Nobody starts that way: an empty list.',
      ],
      note: 'The strip shows the names suggest hands back.',
      scene: {
        ...grid(buckets(4)),
        headline: 'All four friends saved',
        frames: [
          {
            hint: 'suggest("12"): bucket 12 holds 123 and 129. The map turns them into Ann and Bo.',
            marks: [{ r: 2, c: 0, c2: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'names', items: ['Ann', 'Bo'] },
            board: [
              { label: 'call', value: 'suggest(12)', tone: 'purple' },
              { label: 'gives', value: 'Ann, Bo', tone: 'pink' },
            ],
          },
          {
            hint: 'suggest("1"): bucket 1 holds 123, 129, 15 → Ann, Bo, Cy, in saved order.',
            marks: [{ r: 1, c: 0, c2: 2, tone: 'purple', style: 'ring' }],
            strip: { label: 'names', items: ['Ann', 'Bo', 'Cy'] },
            board: [
              { label: 'call', value: 'suggest(1)', tone: 'purple' },
              { label: 'gives', value: 'Ann, Bo, Cy', tone: 'pink' },
            ],
          },
          {
            hint: 'suggest("7"): there is no bucket labelled 7. Empty list.',
            strip: { label: 'names', items: [] },
            board: [
              { label: 'call', value: 'suggest(7)', tone: 'purple' },
              { label: 'gives', value: '[ ] empty', tone: 'red' },
            ],
            say: { text: 'no bucket 7 → nobody starts with 7', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answers',
      label: 'The answers',
      title: 'What the phone book said',
      tone: 'pink',
      body: [
        'Two lookups and three suggests, in the order they were pressed. The map answered the lookups; the buckets (plus the map) answered the suggests.',
      ],
      note: 'Answers: Bo, nothing, [Ann, Bo], [Ann, Bo, Cy], [ ]. The same as the digit tree.',
      scene: {
        kind: 'cards',
        headline: 'Every answer, in order',
        cards: [
          {
            title: 'lookup said',
            lines: ['129 → Bo', '12 → nothing'],
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'suggest said',
            lines: ['12 → Ann, Bo', '1 → Ann, Bo, Cy', '7 → nobody'],
            tone: 'purple',
            icon: 'box',
          },
        ],
        footer: 'addContact answers nothing — it only saves.',
      },
    },
    {
      id: 'cost',
      label: 'The price of saving',
      title: 'Long numbers mean lots of labels',
      tone: 'red',
      body: [
        'A number with L digits drops into L + 1 buckets, and their labels hold 0 + 1 + 2 + … + L digits in all. That grows like L × L.',
        'For short class numbers that is nothing. For long numbers it is a lot of writing, but each suggest is then just one jump.',
      ],
      note: 'The digit tree shares the digits 1, 2 between 123 and 129. Bucket labels write them out again for every bucket.',
      scene: {
        kind: 'growth',
        headline: 'One addContact: buckets and label digits',
        rows: [
          { left: '3-digit', right: '4 buckets, 6 digits' },
          { left: '10-digit', right: '11 buckets, 55 digits' },
          { left: '20-digit', right: '21 buckets, 210 digits' },
        ],
        mood: 'worried',
        footer: 'Twice the digits → about four times the label writing.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'contacts is the map (number → name) and prefixes is the row of buckets: a Go map from a prefix string to the numbers filed under it.',
      ],
      note: 'number[:length] is the first length digits of the number. Length 0 gives "".',
      scene: {
        kind: 'code',
        code: 'type phoneDirectory struct {\n\tcontacts map[string]string\n\tprefixes map[string][]string\n}\n\nfunc newPhoneDirectory() *phoneDirectory {\n\treturn &phoneDirectory{\n\t\tcontacts: map[string]string{},\n\t\tprefixes: map[string][]string{},\n\t}\n}\n\nfunc (pd *phoneDirectory) addContact(number string, name string) {\n\t_, known := pd.contacts[number]\n\tpd.contacts[number] = name\n\tif known {\n\t\treturn\n\t}\n\tfor length := 0; length <= len(number); length++ {\n\t\tprefix := number[:length]\n\t\tpd.prefixes[prefix] = append(pd.prefixes[prefix], number)\n\t}\n}\n\nfunc (pd *phoneDirectory) lookup(number string) (string, bool) {\n\tname, ok := pd.contacts[number]\n\treturn name, ok\n}\n\nfunc (pd *phoneDirectory) suggest(prefix string) []string {\n\tnumbers := pd.prefixes[prefix]\n\tnames := make([]string, 0, len(numbers))\n\tfor _, number := range numbers {\n\t\tnames = append(names, pd.contacts[number])\n\t}\n\treturn names\n}\n',
        notes: [
          {
            match: 'contacts map[string]string',
            note: 'the map: whole number → name',
            tone: 'blue',
            role: 'setup',
            why: 'Names live only here, so a rename changes one place and the buckets never need fixing.',
          },
          {
            match: 'prefixes map[string][]string',
            note: 'buckets: prefix → numbers',
            tone: 'purple',
            role: 'setup',
            why: "A bucket per beginning replaces the main way's digit tree: suggest becomes one jump.",
          },
          {
            match: 'return &phoneDirectory{',
            note: 'an empty map, no buckets yet',
            tone: 'purple',
            role: 'result',
            why: 'Buckets are made the first time a number drops into them.',
          },
          {
            match: 'contacts: map[string]string{},',
            note: 'no names saved',
            tone: 'blue',
            role: 'setup',
            why: 'An empty map, ready for whole numbers.',
          },
          {
            match: 'prefixes: map[string][]string{},',
            note: 'no buckets yet',
            tone: 'purple',
            role: 'setup',
            why: 'An empty table of bucket labels.',
          },
          {
            match: '_, known := pd.contacts[number]',
            note: 'saved before?',
            tone: 'orange',
            role: 'lookup',
            why: 'A number already saved is already in all its buckets, so it must not be dropped in again.',
          },
          {
            match: 'pd.contacts[number] = name',
            note: 'save (or rename) in the map',
            tone: 'blue',
            role: 'store',
            why: 'Writing the name either way handles both a new friend and a name change.',
          },
          {
            match: 'if known {',
            note: 'old number: only the name changes',
            tone: 'orange',
            role: 'guard',
            why: 'Dropping it into the buckets twice would show the friend twice in suggest.',
          },
          {
            match: 'return',
            note: 'buckets already hold it',
            tone: 'orange',
            role: 'guard',
            why: 'The name was updated in the map, which is all that changed.',
          },
          {
            match: 'for length := 0; length <= len(number); length++ {',
            note: 'every beginning, "" to the whole',
            tone: 'green',
            role: 'loop',
            why: '123 has four beginnings — "", 1, 12, 123 — so it goes into L + 1 buckets: the price paid at save time.',
          },
          {
            match: 'prefix := number[:length]',
            note: 'the first length digits',
            tone: 'green',
            role: 'setup',
            why: 'Each label is written out in full, which is why long numbers cost about L × L digits.',
          },
          {
            match: 'pd.prefixes[prefix] = append(pd.prefixes[prefix], number)',
            note: 'drop the number into that bucket',
            tone: 'green',
            role: 'push',
            why: 'Joining the end keeps every bucket in saved order; a missing bucket is created by append.',
          },
          {
            match: 'name, ok := pd.contacts[number]',
            note: 'lookup: one look in the map',
            tone: 'blue',
            role: 'lookup',
            why: "Whole numbers need no buckets: 12 is a bucket label but nobody's number.",
          },
          {
            match: 'return name, ok',
            note: 'gives: the name, or nothing',
            tone: 'blue',
            role: 'result',
            why: 'ok says whether the exact number was saved.',
          },
          {
            match: 'numbers := pd.prefixes[prefix]',
            note: 'jump straight to the bucket',
            tone: 'purple',
            role: 'lookup',
            why: "No walking digit by digit: the prefix is the bucket's label. A missing bucket reads as empty.",
          },
          {
            match: 'names := make([]string, 0, len(numbers))',
            note: 'room for every match',
            tone: 'pink',
            role: 'setup',
            why: 'One name per number in the bucket.',
          },
          {
            match: 'for _, number := range numbers {',
            note: 'each number in the bucket',
            tone: 'pink',
            role: 'loop',
            why: 'The bucket holds numbers, so each is turned into a name in saved order.',
          },
          {
            match: 'names = append(names, pd.contacts[number])',
            note: 'turn each number into its name',
            tone: 'pink',
            role: 'push',
            why: 'Reading names from the map means renamed friends show their newest name.',
          },
          {
            match: 'return names',
            note: 'in saved order; [ ] if no bucket',
            tone: 'pink',
            role: 'result',
            why: 'Nobody starting that way gives an empty list, not nil.',
          },
        ],
        cost: {
          time: 'add O(L²) for the labels; suggest O(K·L) for K names',
          space: 'every prefix label written per number → O(N·L²)',
        },
      },
    },
  ],
};

export default spec;
