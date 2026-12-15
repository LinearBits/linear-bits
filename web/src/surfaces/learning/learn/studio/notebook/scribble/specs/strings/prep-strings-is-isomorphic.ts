import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "paper", t = "title" → true.
 * Also: "foo" / "bar" → false (m1 breaks), "badc" / "baba" → false (m2 breaks).
 * Trace from the catalog solution (Python and Go agree):
 *   paper/title: i=0 p,t new   i=1 a,i new   i=2 p,t m1[p]=t ✓ m2[t]=p ✓
 *                i=3 e,l new   i=4 r,e new → true
 *                m1 {p:t, a:i, e:l, r:e}  m2 {t:p, i:a, l:e, e:r}
 *   foo/bar:     i=0 f,b  i=1 o,a  i=2 o,r: m1[o] = a ≠ r → false
 *   badc/baba:   i=0 b,b  i=1 a,a  i=2 d,b: m1 has no d, but m2[b] = b ≠ d → false
 * Every pair is written into both books at once (m1[a] = b, m2[b] = a), so the
 * drawing keeps one row of pairs "p↔t" that stands for both books.
 */

const paper = ['p', 'a', 'p', 'e', 'r'];
const title = ['t', 'i', 't', 'l', 'e'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-is-isomorphic',
  title: 'How Isomorphic Strings works',
  kicker: 'A secret code where every letter has exactly one partner',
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
          { icon: 'book', label: 'Code books', sub: 's→t and t→s', tone: 'blue', badge: '2' },
          { icon: 'envelope', label: 'Word t', sub: 't i t l e', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look up', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'write', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'one-way',
      label: 'One book is not enough',
      title: 'One code book misses a clash',
      tone: 'red',
      body: [
        'Try **badc** → **baba** with one book (s→t): b→b, a→a, d→b, c→a. No letter of s ever changes partner, so one book says “fine”.',
        'But **d** and **b** both turned into b! A second book that points back (t→s) catches it: b already belongs to b, so d cannot have it.',
      ],
      scene: {
        kind: 'cards',
        headline: 'badc → baba: is it a code?',
        cards: [
          {
            title: 'Book s→t only',
            lines: ['b→b, a→a, d→b, c→a', 'nobody changed partner', 'says yes'],
            value: 'wrong ✗',
            tone: 'red',
          },
          {
            title: 'Books both ways',
            lines: ['t→s book: b→b first', 'then d wants b too', 'clash: no'],
            value: 'right ✓',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'm1 maps s → t, m2 maps t → s. Both must agree.',
      },
    },
    {
      id: 'walk',
      label: 'paper → title',
      title: 'Check both books at every letter',
      tone: 'green',
      body: [
        'Finger [[green|i]] reads one letter from each word. If either letter already has a partner, it must be **this** one. Then the pair is written into both books.',
        'Each pair below, like p↔t, means m1 says p→t **and** m2 says t→p.',
      ],
      scene: {
        kind: 'array',
        headline: 'Letter pairs in the two code books',
        rows: [
          { label: 's', values: paper },
          { label: 't', values: title },
          { label: 'pairs', values: ['', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Two empty code books.',
          },
          {
            hint: 'i = 0: p and t have no partners yet. Write p↔t.',
            values: [paper, title, ['p↔t', '', '', '']],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 1: a and i are new too. Write a↔i.',
            values: [paper, title, ['p↔t', 'a↔i', '', '']],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 2: p again, with t again. m1[p] is t ✓ and m2[t] is p ✓.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'm1[p]', value: 't ✓', tone: 'blue' },
              { label: 'm2[t]', value: 'p ✓', tone: 'blue' },
            ],
          },
          {
            hint: 'i = 3: e and l are new. Write e↔l.',
            values: [paper, title, ['p↔t', 'a↔i', 'e↔l', '']],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 2, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 4: r is new in s, and e is new in t’s book. Write r↔e.',
            values: [paper, title, ['p↔t', 'a↔i', 'e↔l', 'r↔e']],
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 3, tone: 'green', style: 'fill' }],
            say: { text: 'e in s and e in t live in different books', tone: 'faint' },
          },
          {
            hint: 'Every letter checked, no clash: the code works.',
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'done' }],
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
      title: 'A letter that wants two partners',
      tone: 'orange',
      body: [
        'Now **foo** → **bar**. The first o pairs with a. The second o shows up with r.',
        'Book m1 already says o→a, and a is not r. One letter cannot turn into two different letters: [[red|false]].',
      ],
      scene: {
        kind: 'array',
        headline: 'm1 catches the clash',
        rows: [
          { label: 's', values: ['f', 'o', 'o'] },
          { label: 't', values: ['b', 'a', 'r'] },
          { label: 'pairs', values: ['', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Two empty code books.',
          },
          {
            hint: 'i = 0: f↔b. i = 1: o↔a. Both new.',
            values: [
              ['f', 'o', 'o'],
              ['b', 'a', 'r'],
              ['f↔b', 'o↔a'],
            ],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 2: o again, but with r. m1[o] is a, not r. Stop!',
            pointers: [{ at: 2, label: 'i', tone: 'red' }],
            marks: [
              { row: 2, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'm1[o]', value: 'a ≠ r', tone: 'red' },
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
        'Back to **badc** → **baba**. b↔b and a↔a are fine: a letter may be its own partner.',
        'At i = 2, d is new in m1, so m1 alone would let it through. But m2 says b already belongs to **b**. d cannot take it: false.',
      ],
      scene: {
        kind: 'array',
        headline: 'm2 catches the clash',
        rows: [
          { label: 's', values: ['b', 'a', 'd', 'c'] },
          { label: 't', values: ['b', 'a', 'b', 'a'] },
          { label: 'pairs', values: ['', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Two empty code books.',
          },
          {
            hint: 'i = 0: b↔b. i = 1: a↔a. Letters may keep themselves.',
            values: [
              ['b', 'a', 'd', 'c'],
              ['b', 'a', 'b', 'a'],
              ['b↔b', 'a↔a'],
            ],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 2: d with b. m1 has no d, but m2[b] is b, not d. Stop!',
            pointers: [{ at: 2, label: 'i', tone: 'red' }],
            marks: [
              { row: 2, from: 0, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'm1[d]', value: 'none' },
              { label: 'm2[b]', value: 'b ≠ d', tone: 'red' },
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
        'The finished books hold four pairs: p↔t, a↔i, e↔l, r↔e. Every letter of paper has one partner, and no two letters share one.',
      ],
      note: 'Answer: true. foo/bar and badc/baba are both false.',
      scene: {
        kind: 'array',
        headline: 'The code, read off both books',
        showIndex: false,
        rows: [
          { label: 'm1: s→t', values: ['p→t', 'a→i', 'e→l', 'r→e'] },
          { label: 'm2: t→s', values: ['t→p', 'i→a', 'l→e', 'e→r'] },
        ],
        frames: [
          {
            hint: 'Each book is the other one read backwards.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
            say: { text: 'one partner each, both ways ✓', tone: 'green' },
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
        'm1 is the s→t book and m2 is the t→s book. The first check is the foo/bar clash, the second is the badc/baba clash. Then the pair goes into both books.',
      ],
      scene: {
        kind: 'code',
        code: 'func isIsomorphic(s, t string) bool {\n\tif len(s) != len(t) {\n\t\treturn false\n\t}\n\tm1, m2 := map[byte]byte{}, map[byte]byte{}\n\tfor i := 0; i < len(s); i++ {\n\t\ta, b := s[i], t[i]\n\t\tif v, ok := m1[a]; ok && v != b {\n\t\t\treturn false\n\t\t}\n\t\tif v, ok := m2[b]; ok && v != a {\n\t\t\treturn false\n\t\t}\n\t\tm1[a] = b\n\t\tm2[b] = a\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(s) != len(t) {',
            note: 'different lengths: no code fits',
            tone: 'red',
            role: 'guard',
            why: 'A letter-for-letter code keeps the length, so words of different sizes cannot match.',
          },
          {
            match: 'return false',
            note: 'lengths differ: false',
            tone: 'red',
            role: 'result',
            why: 'No pairing of letters can turn a word into one of a different length.',
          },
          {
            match: 'm1, m2 := map[byte]byte{}, map[byte]byte{}',
            note: 'two code books: s→t and t→s',
            tone: 'blue',
            role: 'setup',
            why: 'One book misses badc/baba (d and b both become b); the back book catches it.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'finger i walks both words',
            tone: 'green',
            role: 'loop',
            why: 'Each spot pairs one letter of s with one of t: p→t, a→i, p→t, e→l, r→e.',
          },
          {
            match: 'a, b := s[i], t[i]',
            note: 'finger i: one letter from each',
            tone: 'green',
            role: 'setup',
            why: 'Naming the pair a and b keeps both book checks short.',
          },
          {
            match: 'if v, ok := m1[a]; ok && v != b {',
            note: 'a already has another partner',
            tone: 'orange',
            role: 'compare',
            why: 'foo/bar: m1 says o→a, but now o meets r. One letter cannot turn into two.',
          },
          {
            match: 'return false',
            note: 'one letter, two partners: false',
            tone: 'orange',
            role: 'result',
            why: 'foo/bar stops here at i = 2.',
          },
          {
            match: 'if v, ok := m2[b]; ok && v != a {',
            note: 'b is already taken',
            tone: 'purple',
            role: 'compare',
            why: 'badc/baba: m2 says b belongs to b, so d cannot have it too.',
          },
          {
            match: 'return false',
            note: 'partner already taken: false',
            tone: 'purple',
            role: 'result',
            why: 'badc/baba stops here at i = 2.',
          },
          {
            match: 'm1[a] = b',
            note: 'write the pair in both books',
            tone: 'green',
            role: 'store',
            why: 'Writing p→t lets the second p be checked against t later.',
          },
          {
            match: 'm2[b] = a',
            note: 'and the back book: t→p',
            tone: 'green',
            role: 'store',
            why: 'The back book remembers who owns t, so no other letter can take it.',
          },
          {
            match: 'return true',
            note: 'no clash anywhere',
            tone: 'green',
            role: 'result',
            why: 'paper/title ends with four clean pairs: p↔t, a↔i, e↔l, r↔e.',
          },
        ],
        cost: {
          time: 'one pass, two quick look-ups per letter → O(n)',
          space: 'two books of at most 256 byte keys → O(1)',
        },
      },
    },
  ],
};

export default spec;
