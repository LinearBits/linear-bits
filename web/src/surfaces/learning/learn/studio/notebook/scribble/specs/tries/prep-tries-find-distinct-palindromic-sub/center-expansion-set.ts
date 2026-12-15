import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "aaba" → 4 (a, aa, b, aba).
 * Instrumented variant, each call addPalindromesAround(left, right):
 *   center 0: (0,0) a ADD [1] · (-1,1) off the end | (0,1) aa ADD [2] · (-1,2) off the end
 *   center 1: (1,1) a again [2] · (0,2) a≠b stop  | (1,2) a≠b stop
 *   center 2: (2,2) b ADD [3] · (1,3) aba ADD [4] · (0,4) off the end | (2,3) b≠a stop
 *   center 3: (3,3) a again [4] · (2,4) off the end | (3,4) off the end
 *   → 6 mirror pieces found (a, aa, a, b, aba, a), 4 different: len(palindromes) = 4.
 * Worst case (cost step, same code on all-a strings): 4 a's hash 20 letters,
 * 10 → 220, 100 → 171,700, 1,000 → 167,167,000; the set holds only n words.
 */

const word = ['a', 'a', 'b', 'a'];

const L = (at: number) => ({ at, label: 'left', tone: 'blue' as const });
const R = (at: number) => ({ at, label: 'right', tone: 'orange' as const });

/** The set, as the code holds it after this move. */
const setChip = (items: string[]): NonNullable<ArrayFrame['board']>[number] => ({
  label: 'set',
  value: items.length ? items.join(', ') : '{ }',
  tone: 'purple',
});

const spec: ScribbleSpec = {
  itemId: 'prep-tries-find-distinct-palindromic-sub',
  solution: {
    approachId: 'center-expansion-set',
    label: 'Center expansion set',
    file: 'variants/center-expansion-set.go',
  },
  title: 'Distinct palindromes, grown from middles',
  kicker: 'Stand in the middle of every mirror word and grow it outwards, pair by pair',
  steps: [
    {
      id: 'story',
      label: 'Mirror words',
      title: 'How many different mirror words?',
      tone: 'teal',
      body: [
        'Leo has a bead string that spells [[teal|aaba]]. He cuts out pieces of neighbouring beads and keeps the ones that read the same forwards and backwards, like “aba”.',
        'Those mirror words are called **palindromes**. How many **different** ones can he find?',
      ],
      note: 'A piece is any run of neighbouring letters: “aab” is a piece, “aa a” with a gap is not.',
      scene: {
        kind: 'story',
        headline: 'Pieces of aaba that read the same both ways',
        props: [
          { icon: 'letters', label: 'Bead string', sub: 'a a b a', tone: 'teal', badge: '4' },
          { icon: 'magnifier', label: 'Mirror test', sub: 'same both ways?', tone: 'orange' },
          { icon: 'trophy', label: 'Different ones', sub: 'count each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut pieces', tone: 'faint' },
          { from: 1, to: 2, label: 'keep', tone: 'faint', dashed: true },
        ],
        footer: 'This time: grow mirror words outwards from every middle.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Test every piece, or grow mirrors?',
      tone: 'pink',
      body: [
        'The main way stores every tail of aaba in a trie, so each different piece gets one node, then runs the mirror test on every node.',
        'This way only ever builds mirror words. Stand on a [[green|middle]], and while the letters just outside match, step one further out on both sides. A [[purple|set]] keeps each word once.',
      ],
      note: 'Still O(n³) in the worst case: 2n middles, up to n steps out, each piece hashed letter by letter. But no trie: the set holds at most n words.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the mirror words',
        cards: [
          {
            title: 'Suffix trie',
            lines: ['put every tail in a trie', 'test each node’s piece', 'the main way'],
            value: 'O(n³)',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'From middles',
            lines: ['try every middle', 'grow while ends match', 'a set keeps each once'],
            value: 'O(n³)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Same answer, 4. Here we follow the middles.',
      },
    },
    {
      id: 'middles',
      label: 'Every mirror’s middle',
      title: 'Every mirror word has a middle',
      tone: 'orange',
      body: [
        'Fold a mirror word in half and the halves match. The fold is its **middle**: one letter for odd lengths (the b in aba), or the [[orange|gap between two letters]] for even ones (aa).',
        'Grow outwards from a middle: if the two letters just outside are equal, the bigger piece is a mirror word too. The first time they differ, nothing wider can be.',
      ],
      note: 'aaba has 4 letters and 4 gaps after them, so the code tries 8 middles. The last gap is past the end.',
      scene: {
        kind: 'array',
        headline: 'Middles in aaba',
        rows: [{ label: 's', values: word }],
        frames: [
          {
            hint: 'An odd mirror word folds on a letter: aba has b in the middle.',
            marks: [
              { from: 1, to: 3, tone: 'green', style: 'bracket' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'middle', value: 'letter 2', tone: 'orange' }],
          },
          {
            hint: 'An even mirror word folds on a gap: aa folds between spots 0 and 1.',
            pointers: [L(0), R(1)],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'bracket' }],
            board: [{ label: 'middle', value: 'gap 0|1', tone: 'orange' }],
          },
          {
            hint: 'So try every letter and every gap after it as a middle: 4 + 4 = 8 tries.',
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'letters', value: '4' },
              { label: 'gaps', value: '4' },
              { label: 'middles', value: '8', tone: 'orange' },
            ],
            say: { text: 'grow from each one while the ends match', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'grow-0-1',
      label: 'Middles 0 and 1',
      title: 'Grow from letters 0 and 1',
      tone: 'green',
      body: [
        'left and right start on the middle. Each round: if they point at equal letters, [[purple|add the piece]] between them to the set, then step left one back and right one on.',
        'Stop when they [[red|differ]] or either falls off the string.',
      ],
      note: 'Adding a word the set already holds changes nothing: that is how repeats count once.',
      scene: {
        kind: 'array',
        headline: 'aaba, middles 0 and 1',
        rows: [{ label: 's', values: word }],
        frames: [
          {
            hint: 'Middle: letter 0. left and right both stand on it. a = a, so add a.',
            pointers: [L(0), R(0)],
            marks: [{ from: 0, tone: 'green', style: 'bracket' }],
            board: [{ label: 'middle', value: 'letter 0', tone: 'orange' }, setChip(['a'])],
          },
          {
            hint: 'Step out: left falls off the front of the string. Stop.',
            pointers: [L(-1), R(1)],
            board: [{ label: 'middle', value: 'letter 0', tone: 'orange' }, setChip(['a'])],
            say: { text: 'off the end → stop', tone: 'faint' },
          },
          {
            hint: 'Middle: the gap after letter 0. Spots 0 and 1 are a and a: add aa.',
            pointers: [L(0), R(1)],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'bracket' }],
            board: [{ label: 'middle', value: 'gap 0|1', tone: 'orange' }, setChip(['a', 'aa'])],
          },
          {
            hint: 'Step out: left falls off the front again. Stop.',
            pointers: [L(-1), R(2)],
            board: [{ label: 'middle', value: 'gap 0|1', tone: 'orange' }, setChip(['a', 'aa'])],
            say: { text: 'off the end → stop', tone: 'faint' },
          },
          {
            hint: 'Middle: letter 1, another a. The set already holds a, so nothing new.',
            pointers: [L(1), R(1)],
            marks: [{ from: 1, tone: 'faint', style: 'bracket' }],
            board: [{ label: 'middle', value: 'letter 1', tone: 'orange' }, setChip(['a', 'aa'])],
            say: { text: 'a is already in the set', tone: 'purple' },
          },
          {
            hint: 'Step out: spot 0 is a, spot 2 is b. They differ: stop.',
            pointers: [L(0), R(2)],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'middle', value: 'letter 1', tone: 'orange' }, setChip(['a', 'aa'])],
            say: { text: 'a ≠ b → stop', tone: 'red' },
          },
          {
            hint: 'Middle: the gap after letter 1. Spots 1 and 2 are a and b: they differ at once.',
            pointers: [L(1), R(2)],
            marks: [
              { from: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'middle', value: 'gap 1|2', tone: 'orange' }, setChip(['a', 'aa'])],
            say: { text: 'a ≠ b → nothing added', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'grow-2-3',
      label: 'Middles 2 and 3',
      title: 'Grow from letters 2 and 3',
      tone: 'blue',
      body: [
        'Middle 2 is where the action is: b on its own is a mirror word, and the a’s on both sides of it match, so the piece grows to [[green|aba]].',
        'The last middles are near the end, so they run off the string quickly.',
      ],
      note: 'A ghost box past either end means that pointer fell off the string.',
      scene: {
        kind: 'array',
        headline: 'aaba, middles 2 and 3',
        rows: [{ label: 's', values: word }],
        frames: [
          {
            hint: 'Middle: letter 2, the b. One letter is a mirror word: add b.',
            pointers: [L(2), R(2)],
            marks: [{ from: 2, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'middle', value: 'letter 2', tone: 'orange' },
              setChip(['a', 'aa', 'b']),
            ],
          },
          {
            hint: 'Step out: spots 1 and 3 are both a. The piece grows to aba: add it!',
            pointers: [L(1), R(3)],
            marks: [{ from: 1, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'middle', value: 'letter 2', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: 'a = a → aba is a mirror word', tone: 'green' },
          },
          {
            hint: 'Step out again: right falls off the end of the string. Stop.',
            pointers: [L(0), R(4)],
            board: [
              { label: 'middle', value: 'letter 2', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: 'off the end → stop', tone: 'faint' },
          },
          {
            hint: 'Middle: the gap after letter 2. Spots 2 and 3 are b and a: they differ.',
            pointers: [L(2), R(3)],
            marks: [
              { from: 2, tone: 'red', style: 'cross' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'middle', value: 'gap 2|3', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: 'b ≠ a → nothing added', tone: 'red' },
          },
          {
            hint: 'Middle: letter 3, an a. The set already has a.',
            pointers: [L(3), R(3)],
            marks: [{ from: 3, tone: 'faint', style: 'bracket' }],
            board: [
              { label: 'middle', value: 'letter 3', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: 'a is already in the set', tone: 'purple' },
          },
          {
            hint: 'Step out: right falls off the end. Stop.',
            pointers: [L(2), R(4)],
            board: [
              { label: 'middle', value: 'letter 3', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: 'off the end → stop', tone: 'faint' },
          },
          {
            hint: 'Middle: the gap after letter 3. right already starts past the end: nothing to test.',
            pointers: [L(3), R(4)],
            board: [
              { label: 'middle', value: 'gap 3|4', tone: 'orange' },
              setChip(['a', 'aa', 'b', 'aba']),
            ],
            say: { text: '8 middles tried, the set holds 4 words', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four different mirror words',
      tone: 'pink',
      body: [
        'The growing found six mirror pieces: a, aa, a, b, aba, a. The a’s at spots 1 and 3 were [[purple|already in the set]], so they changed nothing.',
        'The set ends with [[green|a, aa, b and aba]], and the code returns its size: **4**.',
      ],
      note: 'findDistinctPalindromicSub("aaba") → 4.',
      scene: {
        kind: 'array',
        headline: 'Six finds, four different',
        showIndex: false,
        rows: [
          { label: 'found', values: ['a', 'aa', 'a', 'b', 'aba', 'a'] },
          { label: 'set', values: ['a', 'aa', 'b', 'aba'] },
        ],
        frames: [
          {
            hint: 'Every piece added, in the order the middles found them.',
            marks: [{ row: 0, from: 0, to: 5, tone: 'yellow', style: 'fill' }],
            board: [{ label: 'added', value: '6 times' }],
          },
          {
            hint: 'The second and third a were already in the set: they don’t count again.',
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'added', value: '6 times' },
              { label: 'answer', value: '4', tone: 'green' },
            ],
            say: { text: 'len(palindromes) = 4', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The worst case',
      title: 'When every letter is the same',
      tone: 'purple',
      body: [
        'On a string like aaaa every middle grows all the way to an end, and every grown piece is hashed into the set letter by letter, even when it is already there.',
        'That work grows like n³. Yet the set never holds more than [[purple|n words]]: a, aa, aaa, …',
      ],
      note: 'A string of n letters has at most n different mirror words, so the set stays small.',
      scene: {
        kind: 'growth',
        headline: 'Letters hashed on aaa…a',
        rows: [
          { left: '4 a’s', right: '20 letters hashed' },
          { left: '10 a’s', right: '220 letters hashed' },
          { left: '100 a’s', right: '171,700 letters' },
          { left: '1,000 a’s', right: '167 million letters' },
        ],
        mood: 'worried',
        footer: 'For aaba it was only 9 letters, in 6 adds.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'addPalindromesAround is the grower: it adds the piece and steps out while the ends match. The loop calls it twice per letter, once with a letter as the middle and once with the gap after it.',
      ],
      note: 'text[left:right+1] is the piece from left to right, both ends included.',
      scene: {
        kind: 'code',
        code: 'func findDistinctPalindromicSub(text string) int {\n\tpalindromes := make(map[string]bool)\n\taddPalindromesAround := func(left int, right int) {\n\t\tfor left >= 0 && right < len(text) && text[left] == text[right] {\n\t\t\tpalindromes[text[left:right+1]] = true\n\t\t\tleft--\n\t\t\tright++\n\t\t}\n\t}\n\tfor center := 0; center < len(text); center++ {\n\t\taddPalindromesAround(center, center)\n\t\taddPalindromesAround(center, center+1)\n\t}\n\treturn len(palindromes)\n}\n',
        notes: [
          {
            match: 'palindromes := make(map[string]bool)',
            note: 'the set: each word kept once',
            tone: 'purple',
            role: 'setup',
            why: 'A set does the “different” part: the a found at spots 1 and 3 changes nothing. No trie needed.',
          },
          {
            match: 'addPalindromesAround := func(left int, right int) {',
            note: 'grow mirrors from one middle',
            tone: 'green',
            role: 'setup',
            why: 'Only mirror words are ever built, instead of testing every piece like the main way.',
          },
          {
            match: 'for left >= 0 && right < len(text) && text[left] == text[right] {',
            note: 'on the string and the ends match?',
            tone: 'green',
            role: 'loop',
            why: 'Equal outer letters around a mirror word make a bigger one: a + b + a = aba.',
          },
          {
            match: 'palindromes[text[left:right+1]] = true',
            note: 'add the piece (a repeat changes nothing)',
            tone: 'purple',
            role: 'store',
            why: 'Each add hashes the whole piece, which is why all-a strings cost n³.',
          },
          {
            match: 'left--',
            note: 'step one out on the left…',
            tone: 'blue',
            role: 'move',
            why: 'The piece grows by one letter on each side.',
          },
          {
            match: 'right++',
            note: '…and one out on the right',
            tone: 'orange',
            role: 'move',
            why: 'From b at 2, the next try is spots 1 and 3: a and a, so aba.',
          },
          {
            match: 'for center := 0; center < len(text); center++ {',
            note: 'try every middle',
            tone: 'orange',
            role: 'loop',
            why: 'Every mirror word has a middle, so trying all of them finds every one.',
          },
          {
            match: 'addPalindromesAround(center, center)',
            note: 'a letter as the middle (aba)',
            tone: 'orange',
            role: 'recurse',
            why: 'Odd lengths fold on a letter: b grows to aba.',
          },
          {
            match: 'addPalindromesAround(center, center+1)',
            note: 'a gap as the middle (aa)',
            tone: 'orange',
            role: 'recurse',
            why: 'Even lengths fold between letters: the gap after spot 0 gives aa.',
          },
          {
            match: 'return len(palindromes)',
            note: 'different mirror words: 4',
            tone: 'pink',
            role: 'result',
            why: 'Six pieces were found, but the set holds a, aa, b and aba.',
          },
        ],
        cost: {
          time: 'n middles × n steps out × hashing a piece → O(n³)',
          space: 'at most n different mirror words → O(n) entries',
        },
      },
    },
  ],
};

export default spec;
