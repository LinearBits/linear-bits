import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: digits = "226", code book "1"→a … "26"→z → bbf, bz, vf.
 * Instrumented trace (Python, keys tried in book order 1, 2, …, 26):
 *   pos 0 rest 226: key 2 → b
 *     pos 1 rest 26: key 2 → bb
 *       pos 2 rest 6: key 6 → bbf, end → SAVE
 *     pos 1: key 26 → bz, end → SAVE
 *   pos 0: key 22 → v
 *     pos 2 rest 6: key 6 → vf, end → SAVE
 * Go ranges over a map, so its key order is random: five runs printed
 * [bz bbf vf], [vf bz bbf], [bbf bz vf], [vf bbf bz], [vf bbf bz]. Same three readings.
 * "106" → only jf: "0" and "06" are not keys.
 * Readings of n ones (counted by the solution): 5 → 8, 10 → 89, 20 → 10,946, 30 → 1,346,269.
 */

const note = ['2', '2', '6'];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '""', x: 50, y: 5 },
    { id: 'b', x: 28, y: 38 },
    { id: 'v', x: 74, y: 38 },
    { id: 'bb', x: 14, y: 70 },
    { id: 'bz', x: 42, y: 70 },
    { id: 'vf', x: 74, y: 70 },
    { id: 'bbf', x: 14, y: 100 },
  ],
  edges: [
    { from: '""', to: 'b', weight: '2' },
    { from: '""', to: 'v', weight: '22' },
    { from: 'b', to: 'bb', weight: '2' },
    { from: 'b', to: 'bz', weight: '26' },
    { from: 'bb', to: 'bbf', weight: '6' },
    { from: 'v', to: 'vf', weight: '6' },
  ],
};

/** Digits still to read at each node. */
const rest: Record<string, string> = {
  '""': '226',
  b: '26',
  v: '6',
  bb: '6',
  bz: 'done',
  vf: 'done',
  bbf: 'done',
};
const order = ['""', 'b', 'bb', 'bbf', 'bz', 'v', 'vf'];
const shown = (count: number) => order.slice(0, count);
const tagsFor = (count: number) =>
  Object.fromEntries(shown(count).map((id) => [id, rest[id] ?? '']));

type Edge = NonNullable<GraphFrame['edges']>[number];
const walk = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });

const chips = (key: string, saved: number): NonNullable<GraphFrame['board']> => [
  { label: 'key', value: key, tone: 'orange' },
  { label: 'saved', value: String(saved), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-30-decode-numbers',
  title: 'How Decode Numbers works',
  kicker: 'A secret note that says 226, a code book, and three ways to read it',
  steps: [
    {
      id: 'story',
      label: 'The secret note',
      title: 'Read a note written in numbers',
      tone: 'teal',
      body: [
        'Your friend writes in a secret code: **1** means a, **2** means b, and so on up to **26** for z.',
        'Today’s note says **226**. But nobody wrote spaces! It could be 2·2·6, or 2·26, or 22·6. List **every** way to read it.',
      ],
      note: 'No key starts with 0, so a 0 can only be read as part of 10 or 20. No reading at all? Then the answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Every way to read 226',
        props: [
          { icon: 'envelope', label: 'Secret note', sub: '226', tone: 'teal' },
          { icon: 'book', label: 'Code book', sub: '1 → a … 26 → z', tone: 'orange', badge: '26' },
          { icon: 'letters', label: 'Every reading', sub: 'all of them', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look up', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Each key is 1 or 2 digits long.',
      },
    },
    {
      id: 'one-digit',
      label: 'One digit each?',
      title: 'One digit per letter misses some',
      tone: 'pink',
      body: [
        'The quick idea: read each digit as its own letter. 2, 2, 6 → **bbf**. Done?',
        'No: 26 is z and 22 is v, so **bz** and **vf** are readings too. At every spot we must try a [[orange|1-digit]] key **and** a [[orange|2-digit]] key.',
      ],
      note: 'Trying both at every spot is what makes this a search with branches.',
      scene: {
        kind: 'cards',
        headline: 'How many readings of 226?',
        cards: [
          {
            title: 'One digit each',
            lines: ['2 2 6 → b b f', 'misses 26 = z', 'misses 22 = v'],
            value: '1',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Every key fits',
            lines: ['start: 2 or 22', 'then 2 or 26, or 6', 'every reading'],
            value: '3',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'counts',
      label: 'Readings pile up',
      title: 'Long notes have many readings',
      tone: 'orange',
      body: [
        'A note of only 1s is the worst: every 1 can stand alone or join the next 1 to make 11.',
        'The number of readings grows like the Fibonacci numbers (each is the two before it added up). A note of thirty 1s has over a million readings.',
      ],
      note: 'These counts come from running the solution on notes of 1s.',
      scene: {
        kind: 'growth',
        headline: 'A note of only 1s: how many readings?',
        rows: [
          { left: '5 ones', right: '8 readings' },
          { left: '10 ones', right: '89 readings' },
          { left: '20 ones', right: '10,946 readings' },
          { left: '30 ones', right: '1,346,269 readings' },
        ],
        mood: 'dizzy',
        footer: 'Every reading must be written out, so this is the work.',
      },
    },
    {
      id: 'fit',
      label: 'Which keys fit?',
      title: 'At each spot, try every key',
      tone: 'blue',
      body: [
        'Stand at a spot in the note. Go through the code book and keep every key the note **continues with** from here.',
        'Each key that fits gives one letter and a jump: 1 digit for keys 1–9, 2 digits for keys 10–26.',
      ],
      note: 'The code checks all 26 keys at every spot. Only the ones that match lead anywhere.',
      scene: {
        kind: 'array',
        headline: 'Standing at spot 0 of 226',
        rows: [{ label: 'note', values: note }],
        frames: [
          {
            hint: 'We stand at spot 0. Which keys does the note start with?',
            pointers: [{ at: 0, label: 'pos', tone: 'blue' }],
          },
          {
            hint: 'Key 2 fits → b. Then carry on from spot 1.',
            pointers: [
              { at: 0, label: 'pos', tone: 'blue' },
              { at: 1, label: 'next', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'key 2', value: 'b', tone: 'orange' }],
          },
          {
            hint: 'Key 22 fits too → v. Then carry on from spot 2.',
            pointers: [
              { at: 0, label: 'pos', tone: 'blue' },
              { at: 2, label: 'next', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'key 2', value: 'b', tone: 'orange' },
              { label: 'key 22', value: 'v', tone: 'orange' },
            ],
          },
          {
            hint: '226 is not a key (the book stops at 26). Two keys fit, so two branches.',
            pointers: [{ at: 0, label: 'pos', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'key 2', value: 'b', tone: 'orange' },
              { label: 'key 22', value: 'v', tone: 'orange' },
            ],
            say: { text: 'two keys fit → two branches', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'tree',
      label: 'Follow the branches',
      title: 'Follow every key that fits',
      tone: 'green',
      body: [
        'Each node is the reading so far. The line’s number is the key used, and the tag is what is left of the note.',
        'When nothing is left, the reading is complete: save it and go back to try the next key.',
      ],
      note: 'Keys are tried in book order here: 1, 2, …, 26. Go’s map gives a random order, so its list may come out shuffled.',
      scene: {
        ...tree,
        headline: 'Readings of 226',
        frames: [
          {
            hint: 'Start at spot 0 with an empty reading. Left to read: 226.',
            nodes: { '""': 'current' },
            tags: tagsFor(1),
            hide: order.slice(1),
            board: chips('-', 0),
          },
          {
            hint: 'Key 2 fits → b. Left: 26.',
            nodes: { '""': 'visited', b: 'current' },
            tags: tagsFor(2),
            hide: order.slice(2),
            edges: [walk('""', 'b')],
            board: chips('2 → b', 0),
          },
          {
            hint: 'Key 2 fits again → bb. Left: 6.',
            nodes: { '""': 'visited', b: 'visited', bb: 'current' },
            tags: tagsFor(3),
            hide: order.slice(3),
            edges: [walk('""', 'b'), walk('b', 'bb')],
            board: chips('2 → b', 0),
          },
          {
            hint: 'Key 6 → bbf. Nothing left: save reading #1.',
            nodes: { '""': 'visited', b: 'visited', bb: 'visited', bbf: 'done' },
            tags: tagsFor(4),
            hide: order.slice(4),
            edges: [walk('""', 'b'), walk('b', 'bb'), walk('bb', 'bbf')],
            board: chips('6 → f', 1),
          },
          {
            hint: 'Back at b (left: 26). Key 26 fits too → bz. Nothing left: save #2.',
            nodes: { '""': 'visited', b: 'visited', bb: 'dim', bbf: 'done', bz: 'done' },
            tags: tagsFor(5),
            hide: order.slice(5),
            edges: [walk('""', 'b'), walk('b', 'bz')],
            board: chips('26 → z', 2),
          },
          {
            hint: 'Back at the start. Key 22 fits → v. Left: 6.',
            nodes: { '""': 'visited', b: 'dim', bb: 'dim', bbf: 'done', bz: 'done', v: 'current' },
            tags: tagsFor(6),
            hide: order.slice(6),
            edges: [walk('""', 'v')],
            board: chips('22 → v', 2),
          },
          {
            hint: 'Key 6 → vf. Nothing left: save #3. No other key fits anywhere. Done!',
            nodes: {
              '""': 'done',
              b: 'dim',
              bb: 'dim',
              bbf: 'done',
              bz: 'done',
              v: 'visited',
              vf: 'done',
            },
            tags: tagsFor(7),
            edges: [walk('""', 'v'), walk('v', 'vf')],
            board: chips('6 → f', 3),
            say: { text: '3 leaves = 3 readings', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three ways to cut 226',
      tone: 'pink',
      body: [
        'Each reading is one way to cut the note into keys. Brackets show the cuts.',
        'The answer is [[pink|bbf, bz, vf]], in any order.',
      ],
      note: 'Go may list them in another order on each run. The three readings are always the same.',
      scene: {
        kind: 'array',
        headline: 'Same note, three cuts',
        rows: [
          { label: 'bbf', values: note },
          { label: 'bz', values: note },
          { label: 'vf', values: note },
        ],
        frames: [
          {
            hint: 'bbf = 2 | 2 | 6.   bz = 2 | 26.   vf = 22 | 6.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'bracket' },
              { row: 0, from: 1, tone: 'orange', style: 'bracket' },
              { row: 0, from: 2, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, to: 2, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'bbf', value: '2 · 2 · 6', tone: 'orange' },
              { label: 'bz', value: '2 · 26', tone: 'blue' },
              { label: 'vf', value: '22 · 6', tone: 'green' },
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
        'btDecode is one node of the tree. idx is the spot in the note, path the reading so far. Each key that fits makes one deeper call.',
      ],
      note: 'A map in Go has no fixed order, so the readings come out in a random order. Any order is allowed.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"strconv"\n)\n\nfunc decodeNumbers(digits string, dict map[string]byte) []string {\n\tif dict == nil {\n\t\tdict = make(map[string]byte)\n\t\tfor i := 1; i <= 26; i++ {\n\t\t\tdict[strconv.Itoa(i)] = byte(\'a\' + i - 1)\n\t\t}\n\t}\n\tres := make([]string, 0)\n\tbtDecode(digits, 0, "", dict, &res)\n\treturn res\n}\n\nfunc btDecode(s string, idx int, path string, dict map[string]byte, res *[]string) {\n\tif idx == len(s) {\n\t\t*res = append(*res, path)\n\t\treturn\n\t}\n\tfor key, ch := range dict {\n\t\tif idx+len(key) <= len(s) && s[idx:idx+len(key)] == key {\n\t\t\tbtDecode(s, idx+len(key), path+string(ch), dict, res)\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'if dict == nil {',
            note: 'no book given? write the usual one',
            tone: 'orange',
            role: 'guard',
            why: 'Callers may pass their own code book. With none, we build the standard one from the story: 1 → a up to 26 → z.',
          },
          {
            match: 'dict = make(map[string]byte)',
            note: 'an empty code book',
            tone: 'orange',
            role: 'setup',
            why: 'A map from key text to letter lets us look up "2", "22" or "26" in one step.',
          },
          {
            match: 'for i := 1; i <= 26; i++ {',
            note: 'one key for each letter',
            tone: 'orange',
            role: 'loop',
            why: 'There are exactly 26 letters, so keys 1 to 26 cover the whole book.',
          },
          {
            match: "dict[strconv.Itoa(i)] = byte('a' + i - 1)",
            note: 'the code book: "1" → a … "26" → z',
            tone: 'orange',
            role: 'store',
            why: 'Keys are stored as text so they can be compared with a slice of the note, like "22" in "226".',
          },
          {
            match: 'res := make([]string, 0)',
            note: 'an empty list of readings',
            tone: 'pink',
            role: 'setup',
            why: 'Every complete reading (bbf, bz, vf) is added here by the deeper calls.',
          },
          {
            match: 'btDecode(digits, 0, "", dict, &res)',
            note: 'start at spot 0, nothing read yet',
            tone: 'green',
            role: 'recurse',
            why: 'The root of the tree: the whole note 226 is still left and the reading is empty.',
          },
          {
            match: 'return res',
            note: 'bbf, bz, vf (in any order)',
            tone: 'pink',
            role: 'result',
            why: 'Go walks a map in random order, so the three readings may come back in any order. All three are always there.',
          },
          {
            match: 'if idx == len(s) {',
            note: 'nothing left: the reading is done',
            tone: 'green',
            role: 'guard',
            why: 'Every digit has been turned into a letter, so this path through the tree is one full reading.',
          },
          {
            match: '*res = append(*res, path)',
            note: 'save the reading',
            tone: 'green',
            role: 'push',
            why: 'path is a string, and Go strings never change, so it can be saved directly with no copy.',
          },
          {
            match: 'return',
            note: 'go back and try the next key',
            tone: 'green',
            role: 'guard',
            why: 'No digits remain, so there is nothing to try below this leaf.',
          },
          {
            match: 'for key, ch := range dict {',
            note: 'try every key (random order in Go)',
            tone: 'blue',
            role: 'loop',
            why: 'At each spot both a 1-digit and a 2-digit key may fit, like 2 and 22, so every key in the book gets a chance.',
          },
          {
            match: 'if idx+len(key) <= len(s) && s[idx:idx+len(key)] == key {',
            note: 'does the note continue with this key?',
            tone: 'purple',
            role: 'compare',
            why: 'The length check keeps the slice inside the note; the match means this key reads the next digits. "06" is never a key, so 0 can\'t start one.',
          },
          {
            match: 'btDecode(s, idx+len(key), path+string(ch), dict, res)',
            note: 'write the letter, jump past the key',
            tone: 'pink',
            role: 'recurse',
            why: 'A key of 1 digit jumps 1 spot, a key like 26 jumps 2. The deeper call reads whatever is left.',
          },
        ],
        cost: {
          time: '26 keys per spot; readings grow like Fibonacci (~1.62ⁿ)',
          space: 'n nested calls, plus every reading saved',
        },
      },
    },
  ],
};

export default spec;
