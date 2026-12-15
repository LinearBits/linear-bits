import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "paper", t = "title" → true.
 * Also: "foo" / "bar" → false, "badc" / "baba" → false (same as the main explainer).
 * Trace from the instrumented Go (read = the two stamps compared, then both get index + 1):
 *   paper/title: i=0 p,t 0=0 → 1   i=1 a,i 0=0 → 2   i=2 p,t 1=1 → 3
 *                i=3 e,l 0=0 → 4   i=4 r,e 0=0 → 5 → true
 *                s sheet {p:3, a:2, e:4, r:5}  t sheet {t:3, i:2, l:4, e:5}
 *   foo/bar:     i=0 f,b 0=0 → 1   i=1 o,a 0=0 → 2   i=2 o,r 2≠0 → false
 *   badc/baba:   i=0 b,b 0=0 → 1   i=1 a,a 0=0 → 2   i=2 d,b 0≠1 → false
 * The sheets are drawn as lists of the letters stamped so far, in first-seen order;
 * every other letter of the 256 slots still reads 0.
 */

const paper = ['p', 'a', 'p', 'e', 'r'];
const title = ['t', 'i', 't', 'l', 'e'];
const labels = ['s', 't', 'in s', 'in t'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-is-isomorphic',
  solution: {
    approachId: 'last-seen-pairing',
    label: 'Last-seen pairing',
    file: 'variants/last-seen-pairing.go',
  },
  title: 'Isomorphic Strings by last-seen stamps',
  kicker: 'Partner letters always turn up together, so their last sightings match',
  steps: [
    {
      id: 'story',
      label: 'The secret code',
      title: 'Can one word be coded into the other?',
      tone: 'teal',
      body: [
        'Spies swap letters to hide words. A code turns **every** copy of a letter into the same partner letter, and no two letters may share a partner.',
        'Can a code turn **paper** into **title**? Lining them up: p→t, a→i, p→t, e→l, r→e.',
      ],
      note: 'A letter may keep itself as its partner (b→b is fine). The words always have the same length here.',
      scene: {
        kind: 'story',
        headline: 'paper → title with one fixed code?',
        props: [
          { icon: 'envelope', label: 'Word s', sub: 'p a p e r', tone: 'orange' },
          {
            icon: 'clock',
            label: 'Last seen',
            sub: 'one sheet per word',
            tone: 'blue',
            badge: '2',
          },
          { icon: 'envelope', label: 'Word t', sub: 't i t l e', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'stamp', tone: 'faint', dashed: true },
          { from: 2, to: 1, label: 'stamp', tone: 'faint', dashed: true },
        ],
        footer: 'This time: compare when each letter was last seen.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Partner books, or last-seen stamps?',
      tone: 'pink',
      body: [
        'The main way keeps **two code books**: m1 says which t letter each s letter turns into, m2 says it backwards, and every new pair must agree with both.',
        'This way never writes a partner down. It keeps two [[blue|sticker sheets]], one per word, that say **where each letter was last seen**. At every spot, the s letter and the t letter must have the [[green|same last sighting]].',
      ],
      note: 'Both are one pass, O(n). Each sheet has a fixed 256 slots, one per byte, so the space is O(1).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to catch a broken code',
        cards: [
          {
            title: 'Two code books',
            lines: ['m1: s→t, m2: t→s', 'each pair must agree', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Last-seen stamps',
            lines: ['stamp each letter’s spot', 'both stamps must match', 'two sheets of 256'],
            value: 'O(n)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the last-seen stamps.',
      },
    },
    {
      id: 'same-past',
      label: 'Same past',
      title: 'Partners always turn up together',
      tone: 'orange',
      body: [
        'If p really turns into t, then **every** time p shows up in s, a t shows up at the same spot in t, and the other way round.',
        'So when the second p arrives at spot 3, look back: the last p was at spot [[orange|1]]. The last t was at spot [[orange|1]] too. Same past, so the code still holds.',
      ],
      note: 'Spots are counted from 1 here, so that 0 can mean “never seen”.',
      scene: {
        kind: 'array',
        headline: 'Looking back from the second p',
        rows: [
          { label: 's', values: paper },
          { label: 't', values: title },
        ],
        frames: [
          {
            hint: 'Spot 3 (index 2): s has p and t has t.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'Both letters were last seen at spot 1 (index 0). Same past: still a code.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 0, from: 2, to: 0, tone: 'orange', label: 'last p: 1' },
              { row: 1, from: 2, to: 0, tone: 'orange', label: 'last t: 1' },
            ],
            board: [
              { label: 'last p', value: 'spot 1', tone: 'orange' },
              { label: 'last t', value: 'spot 1', tone: 'orange' },
            ],
            say: { text: 'same last sighting ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'paper → title',
      title: 'Compare the stamps, then restamp',
      tone: 'green',
      body: [
        'Finger [[green|i]] reads one letter from each word and looks both up: the s letter on sheet “in s”, the t letter on sheet “in t”. A letter not on a sheet reads 0.',
        'Different stamps mean different pasts: false. Equal stamps mean fine, and both letters get stamped with the new spot, i + 1.',
      ],
      note: 'Each box on a sheet shows a letter and its stamp: “p 3” means p was last seen at spot 3.',
      scene: {
        kind: 'grid',
        headline: 'Two words and their two sticker sheets',
        rowLabels: labels,
        gaps: { rows: [1] },
        cells: [paper, title, ['', '', '', '', ''], ['', '', '', '', '']],
        frames: [
          {
            hint: 'Two empty sheets: every letter reads 0, never seen.',
            board: [{ label: 'stamps', value: 'all 0' }],
          },
          {
            hint: 'i = 0: p reads 0, t reads 0. Equal, so stamp both with 1.',
            values: [paper, title, ['p 1', '', '', '', ''], ['t 1', '', '', '', '']],
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 0, r2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'p in s', value: '0' },
              { label: 't in t', value: '0' },
              { label: 'stamp', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'i = 1: a reads 0, i reads 0. Equal, so stamp both with 2.',
            values: [paper, title, ['p 1', 'a 2', '', '', ''], ['t 1', 'i 2', '', '', '']],
            marks: [
              { r: 0, c: 1, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 1, r2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'a in s', value: '0' },
              { label: 'i in t', value: '0' },
              { label: 'stamp', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'i = 2: p reads 1, t reads 1. Equal! Restamp both with 3.',
            values: [paper, title, ['p 3', 'a 2', '', '', ''], ['t 3', 'i 2', '', '', '']],
            marks: [
              { r: 0, c: 2, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 0, r2: 3, tone: 'orange', style: 'fill' },
            ],
            arrows: [
              { from: [0, 2], to: [2, 0], tone: 'orange', label: 'was 1' },
              { from: [1, 2], to: [3, 0], tone: 'orange', label: 'was 1' },
            ],
            board: [
              { label: 'p in s', value: '1', tone: 'orange' },
              { label: 't in t', value: '1', tone: 'orange' },
              { label: 'stamp', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'i = 3: e reads 0, l reads 0. Equal, so stamp both with 4.',
            values: [paper, title, ['p 3', 'a 2', 'e 4', '', ''], ['t 3', 'i 2', 'l 4', '', '']],
            marks: [
              { r: 0, c: 3, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 2, r2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'e in s', value: '0' },
              { label: 'l in t', value: '0' },
              { label: 'stamp', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'i = 4: r reads 0. e is looked up on sheet t, where it is new: 0. Stamp both with 5.',
            values: [
              paper,
              title,
              ['p 3', 'a 2', 'e 4', 'r 5', ''],
              ['t 3', 'i 2', 'l 4', 'e 5', ''],
            ],
            marks: [
              { r: 0, c: 4, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 3, r2: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'r in s', value: '0' },
              { label: 'e in t', value: '0' },
              { label: 'stamp', value: '5', tone: 'green' },
            ],
            say: { text: 'e on sheet s and e on sheet t are different stamps', tone: 'faint' },
          },
          {
            hint: 'Every pair of stamps matched. The code works.',
            marks: [{ r: 2, c: 0, r2: 3, c2: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'clashes', value: '0' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'foo-bar',
      label: 'foo → bar',
      title: 'A letter whose partner changed',
      tone: 'orange',
      body: [
        'Now **foo** → **bar**. The first o arrives with a, so o and a both get stamp 2.',
        'The second o arrives with **r**. o was last seen at spot 2, but r has never been seen at all: [[red|2 ≠ 0]]. Their pasts differ, so false.',
      ],
      scene: {
        kind: 'grid',
        headline: 'The stamps catch o changing partner',
        rowLabels: labels,
        gaps: { rows: [1] },
        cells: [
          ['f', 'o', 'o'],
          ['b', 'a', 'r'],
          ['', '', ''],
          ['', '', ''],
        ],
        frames: [
          {
            hint: 'Two empty sheets.',
          },
          {
            hint: 'i = 0: f and b both read 0. Stamp both with 1.',
            values: [
              ['f', 'o', 'o'],
              ['b', 'a', 'r'],
              ['f 1', '', ''],
              ['b 1', '', ''],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 0, r2: 3, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'i = 1: o and a both read 0. Stamp both with 2.',
            values: [
              ['f', 'o', 'o'],
              ['b', 'a', 'r'],
              ['f 1', 'o 2', ''],
              ['b 1', 'a 2', ''],
            ],
            marks: [
              { r: 0, c: 1, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 1, r2: 3, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'i = 2: o reads 2, but r is not on its sheet: 0. 2 ≠ 0. Stop!',
            marks: [
              { r: 0, c: 2, r2: 1, tone: 'red', style: 'ring' },
              { r: 2, c: 1, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [2, 1], tone: 'red', label: 'o was 2' }],
            board: [
              { label: 'o in s', value: '2', tone: 'red' },
              { label: 'r in t', value: '0', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'badc-baba',
      label: 'badc → baba',
      title: 'A partner that is already taken',
      tone: 'purple',
      body: [
        'Back to **badc** → **baba**. b with b and a with a are fine: a letter may be its own partner.',
        'At i = 2, d is brand new (0), but the b under it was last seen at spot [[red|1]], as the first b’s partner. b is already taken, so d cannot have it: false.',
      ],
      note: 'One sheet per word catches both kinds of clash: a letter changing partner, and a partner already taken.',
      scene: {
        kind: 'grid',
        headline: 'The stamps catch b being taken',
        rowLabels: labels,
        gaps: { rows: [1] },
        cells: [
          ['b', 'a', 'd', 'c'],
          ['b', 'a', 'b', 'a'],
          ['', '', '', ''],
          ['', '', '', ''],
        ],
        frames: [
          {
            hint: 'Two empty sheets.',
          },
          {
            hint: 'i = 0: b and b both read 0. Stamp both with 1.',
            values: [
              ['b', 'a', 'd', 'c'],
              ['b', 'a', 'b', 'a'],
              ['b 1', '', '', ''],
              ['b 1', '', '', ''],
            ],
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 0, r2: 3, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'i = 1: a and a both read 0. Stamp both with 2.',
            values: [
              ['b', 'a', 'd', 'c'],
              ['b', 'a', 'b', 'a'],
              ['b 1', 'a 2', '', ''],
              ['b 1', 'a 2', '', ''],
            ],
            marks: [
              { r: 0, c: 1, r2: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 1, r2: 3, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'i = 2: d reads 0, but b on sheet t reads 1. 0 ≠ 1. Stop!',
            marks: [
              { r: 0, c: 2, r2: 1, tone: 'red', style: 'ring' },
              { r: 3, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [3, 0], tone: 'red', label: 'b was 1' }],
            board: [
              { label: 'd in s', value: '0', tone: 'red' },
              { label: 'b in t', value: '1', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'c is never read: one clash is enough', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'paper and title share a code',
      tone: 'pink',
      body: [
        'At all five spots the two letters had the same last sighting. The finished sheets even line up: p and t both say 3, a and i say 2, e and l say 4, r and e say 5.',
      ],
      note: 'Answer: true. foo/bar and badc/baba are both false.',
      scene: {
        kind: 'array',
        headline: 'The finished sticker sheets',
        showIndex: false,
        rows: [
          { label: 'in s', values: ['p 3', 'a 2', 'e 4', 'r 5'] },
          { label: 'in t', values: ['t 3', 'i 2', 'l 4', 'e 5'] },
        ],
        frames: [
          {
            hint: 'Partner letters carry the same stamp: p↔t, a↔i, e↔l, r↔e.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
            say: { text: 'same past at every spot ✓', tone: 'green' },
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
        'lastInSource and lastInTarget are the two sticker sheets, one slot for each of the 256 byte values, all starting at 0. The if compares the two stamps; the last two lines restamp both letters with index + 1.',
      ],
      note: 'Stamping index + 1, not index, keeps 0 free to mean “never seen”.',
      scene: {
        kind: 'code',
        code: 'func isIsomorphic(s, t string) bool {\n\tif len(s) != len(t) {\n\t\treturn false\n\t}\n\tlastInSource := [256]int{}\n\tlastInTarget := [256]int{}\n\tfor index := 0; index < len(s); index++ {\n\t\tsourceCharacter := s[index]\n\t\ttargetCharacter := t[index]\n\t\tif lastInSource[sourceCharacter] != lastInTarget[targetCharacter] {\n\t\t\treturn false\n\t\t}\n\t\tlastInSource[sourceCharacter] = index + 1\n\t\tlastInTarget[targetCharacter] = index + 1\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(s) != len(t)',
            note: 'different lengths: no code',
            tone: 'purple',
            role: 'guard',
            why: 'A letter-for-letter code needs one letter of t for every letter of s.',
          },
          {
            match: 'return false',
            note: 'not isomorphic',
            tone: 'purple',
            role: 'result',
            why: 'Answered before reading any letter.',
          },
          {
            match: 'lastInSource := [256]int{}',
            note: 'sheet for s: 0 = never seen',
            tone: 'blue',
            role: 'setup',
            why: 'Instead of a pairing map, each letter just remembers where it was last seen. One slot per byte value.',
          },
          {
            match: 'lastInTarget := [256]int{}',
            note: 'sheet for t',
            tone: 'blue',
            role: 'setup',
            why: 'A second sheet, so the two words’ sightings can be compared.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'walk both words together',
            tone: 'green',
            role: 'loop',
            why: 'The pairs are checked spot by spot: p–t, a–i, p–t, e–l, r–e.',
          },
          {
            match: 'sourceCharacter := s[index]',
            note: 'finger: one letter from each word',
            tone: 'green',
            role: 'lookup',
            why: 'The letter from s at this spot.',
          },
          {
            match: 'targetCharacter := t[index]',
            note: '…and its partner in t',
            tone: 'green',
            role: 'lookup',
            why: 'The letter from t at the same spot.',
          },
          {
            match: 'if lastInSource[sourceCharacter] != lastInTarget[targetCharacter]',
            note: 'different last sightings: no code',
            tone: 'red',
            role: 'compare',
            why: 'Paired letters must have been seen at the same spots. foo/bar: o last at 2, r never, so 2 ≠ 0.',
          },
          {
            match: 'return false',
            note: 'the pairing breaks',
            tone: 'red',
            role: 'result',
            why: 'One mismatch proves no code can turn s into t.',
          },
          {
            match: 'lastInSource[sourceCharacter] = index + 1',
            note: 'stamp both letters with this spot',
            tone: 'orange',
            role: 'store',
            why: 'index + 1, not index, so spot 0 is not confused with “never seen” (0).',
          },
          {
            match: 'lastInTarget[targetCharacter] = index + 1',
            note: 'same stamp on the partner',
            tone: 'orange',
            role: 'store',
            why: 'Both get the same stamp, so they stay in step as long as they always appear together.',
          },
          {
            match: 'return true',
            note: 'every pair of stamps matched',
            tone: 'green',
            role: 'result',
            why: 'paper and title stayed in step at every spot.',
          },
        ],
        cost: {
          time: 'one pass, two look-ups per letter → O(n)',
          space: 'two fixed sheets of 256 stamps → O(1)',
        },
      },
    },
  ],
};

export default spec;
