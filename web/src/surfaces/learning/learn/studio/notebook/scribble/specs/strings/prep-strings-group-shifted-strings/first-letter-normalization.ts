import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: words = ["abc", "bcd", "ace", "xyz", "az", "ba", "a", "z"]
 *   → [["abc", "bcd", "xyz"], ["ace"], ["az", "ba"], ["a", "z"]] (groups in any order).
 * Same cards as the main explainer. Trace from the instrumented Go
 * (offset = first letter − 'a', every letter turned back by it, wrapping with + 26):
 *   abc offset 0 → abc    bcd offset 1 → abc    ace offset 0 → ace
 *   xyz offset 23 → abc   az offset 0 → az      ba offset 1 → a, (0 − 1 + 26) % 26 = 25 → az
 *   a offset 0 → a        z offset 25 → a
 * groups after each card: 1, 1, 2, 2, 3, 3, 4, 4. Go walks the map in random
 * order (three runs gave two different pile orders), so groups come back in any order.
 */

const words = ['abc', 'bcd', 'ace', 'xyz', 'az', 'ba', 'a', 'z'];
const keys = ['abc', 'abc', 'ace', 'abc', 'az', 'az', 'a', 'a'];
const piles = ['A', 'A', 'B', 'A', 'C', 'C', 'D', 'D'];
const none = ['', '', '', '', '', '', '', ''];

const upTo = (n: number, row: string[]) => row.map((value, i) => (i < n ? value : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-group-shifted-strings',
  solution: {
    approachId: 'first-letter-normalization',
    label: 'First-letter normalization',
    file: 'variants/first-letter-normalization.go',
  },
  title: 'Shifted Strings by turning back to a',
  kicker: 'Turn every card back on the wheel until it starts with a, then compare',
  steps: [
    {
      id: 'story',
      label: 'The letter wheel',
      title: 'Which words are the same word, shifted?',
      tone: 'teal',
      body: [
        'Picture the alphabet on a **wheel**: after z comes a again. Shifting a word turns **every** letter forward by the same number of steps.',
        'Shift **abc** by 1 and you get **bcd**. Shift it by 23 and you get **xyz**. Put every group of shift-twins in one pile.',
      ],
      note: 'Cards: abc, bcd, ace, xyz, az, ba, a, z. The piles may come back in any order.',
      scene: {
        kind: 'story',
        headline: 'Sort the cards into shift piles',
        props: [
          {
            icon: 'cards',
            label: 'Word cards',
            sub: 'abc bcd ace xyz…',
            tone: 'orange',
            badge: '8',
          },
          { icon: 'clock', label: 'Letter wheel', sub: 'z wraps to a', tone: 'blue', badge: '26' },
          { icon: 'box', label: 'Piles', sub: 'shift-twins', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'turn', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'match?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: turn each card back until it starts with a.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count the gaps, or turn back to a?',
      tone: 'pink',
      body: [
        'The main way writes down the **gaps** between neighbouring letters: abc and xyz both get the key 1,1.',
        'This way is different: turn the whole card back on the wheel until its first letter is [[green|a]]. Every shift-twin lands on the **same spelling**, and that spelling is the key.',
      ],
      note: 'Both read every letter once: O(N) time and O(N) space, with N letters in all. Only the look of the key changes.',
      scene: {
        kind: 'cards',
        headline: 'Two keys that find the same piles',
        cards: [
          {
            title: 'Letter gaps',
            lines: ['steps between neighbours', 'abc and xyz → 1,1', 'the main way'],
            value: 'O(N)',
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'Back to a',
            lines: ['turn the card back', 'until it starts with a', 'xyz → abc'],
            value: 'O(N)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the turn-back-to-a key.',
      },
    },
    {
      id: 'turn-back',
      label: 'Turn back to a',
      title: 'Every twin turns back into the same word',
      tone: 'blue',
      body: [
        'The first letter of **xyz** is x, which sits [[orange|23 steps]] past a on the wheel. That number is the **offset**.',
        'Turn **every** letter back by the offset: x→a, y→b, z→c. The card now reads [[green|abc]]. Do the same to **bcd** (offset 1) and it reads abc too.',
      ],
      note: 'A shift moves every letter the same amount, so undoing the first letter’s shift undoes the whole word’s.',
      scene: {
        kind: 'array',
        headline: 'Undo the shift of the first letter',
        showIndex: false,
        rows: [
          { label: 'card', values: ['x', 'y', 'z'] },
          { label: 'key', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'xyz starts with x, and x is 23 steps past a. The offset is 23.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'offset', value: 'x − a = 23', tone: 'orange' }],
          },
          {
            hint: 'Turn every letter back 23 steps: x→a, y→b, z→c. The key is abc.',
            values: [
              ['x', 'y', 'z'],
              ['a', 'b', 'c'],
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green', label: '−23' },
              { from: [0, 1], to: [1, 1], tone: 'green', label: '−23' },
              { from: [0, 2], to: [1, 2], tone: 'green', label: '−23' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'offset', value: '23', tone: 'orange' },
              { label: 'key', value: 'abc', tone: 'green' },
            ],
          },
          {
            hint: 'Now bcd: b is 1 step past a. Turn every letter back 1: the key is abc again.',
            fresh: true,
            values: [
              ['b', 'c', 'd'],
              ['a', 'b', 'c'],
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green', label: '−1' },
              { from: [0, 1], to: [1, 1], tone: 'green', label: '−1' },
              { from: [0, 2], to: [1, 2], tone: 'green', label: '−1' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'offset', value: '1', tone: 'orange' },
              { label: 'key', value: 'abc', tone: 'green' },
            ],
            say: { text: 'same key → same pile', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'Around the wheel',
      title: 'Turning back past a lands on z',
      tone: 'purple',
      body: [
        'Card **ba** has offset 1. Turning b back 1 step gives a. Turning a back 1 step would fall **off the front** of the alphabet, to −1.',
        'On the wheel, one step back from a is [[purple|z]]. Adding 26 and keeping the remainder, (−1 + 26) % 26 = 25, is exactly z. So ba turns into **az**.',
      ],
      note: 'Card az has offset 0, so it stays az. The two cards are shift-twins.',
      scene: {
        kind: 'array',
        headline: 'ba turned back by 1',
        showIndex: false,
        rows: [
          { label: 'card', values: ['b', 'a'] },
          { label: 'key', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'ba starts with b, 1 step past a. The offset is 1.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
            board: [{ label: 'offset', value: 'b − a = 1', tone: 'orange' }],
          },
          {
            hint: 'b back 1 step is a. Easy.',
            values: [
              ['b', 'a'],
              ['a', ''],
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: '−1' }],
            board: [{ label: 'offset', value: '1', tone: 'orange' }],
          },
          {
            hint: 'a back 1 step is −1, off the front. Add 26: 25, which is z.',
            values: [
              ['b', 'a'],
              ['a', 'z'],
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green', label: '−1' },
              { from: [0, 1], to: [1, 1], tone: 'purple', label: '−1 → z' },
            ],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'offset', value: '1', tone: 'orange' },
              { label: 'a − 1', value: '(−1 + 26) % 26 = 25', tone: 'purple' },
              { label: 'key', value: 'az', tone: 'green' },
            ],
            say: { text: 'the wheel wraps a back round to z', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Card by card',
      title: 'Turn each card back, drop it on its pile',
      tone: 'green',
      body: [
        'Take the cards in order. Turn each one back to a and look its spelling up in the map of piles.',
        'A known key joins its pile. A new key starts a **new pile**. A one-letter card always turns into plain **a**.',
      ],
      note: 'The map is groups: key → the list of words with that key.',
      scene: {
        kind: 'array',
        headline: 'Card → turned-back key → pile',
        rows: [
          { label: 'card', values: words },
          { label: 'key', values: none, showIndex: false },
          { label: 'pile', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Eight cards, no keys, no piles yet.',
            board: [{ label: 'piles', value: '0' }],
          },
          {
            hint: 'abc: offset 0, it already starts with a. Key abc is new: start pile A.',
            values: [words, upTo(1, keys), upTo(1, piles)],
            pointers: [{ at: 0, label: 'card', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'offset', value: '0' },
              { label: 'piles', value: '1' },
            ],
          },
          {
            hint: 'bcd: offset 1 turns it into abc, the key of pile A. Onto pile A.',
            values: [words, upTo(2, keys), upTo(2, piles)],
            pointers: [{ at: 1, label: 'card', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' }],
            hops: [{ row: 1, from: 1, to: 0, tone: 'pink', label: 'same' }],
            board: [
              { label: 'offset', value: '1' },
              { label: 'piles', value: '1' },
            ],
          },
          {
            hint: 'ace: offset 0, key ace. A new key: start pile B.',
            values: [words, upTo(3, keys), upTo(3, piles)],
            pointers: [{ at: 2, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'offset', value: '0' },
              { label: 'piles', value: '2' },
            ],
          },
          {
            hint: 'xyz: offset 23 turns it into abc. It joins abc and bcd on pile A.',
            values: [words, upTo(4, keys), upTo(4, piles)],
            pointers: [{ at: 3, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
            ],
            hops: [{ row: 1, from: 3, to: 0, tone: 'pink', label: 'same' }],
            board: [
              { label: 'offset', value: '23' },
              { label: 'piles', value: '2' },
            ],
          },
          {
            hint: 'az: offset 0, key az. A new key: start pile C.',
            values: [words, upTo(5, keys), upTo(5, piles)],
            pointers: [{ at: 4, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'offset', value: '0' },
              { label: 'piles', value: '3' },
            ],
          },
          {
            hint: 'ba: offset 1, and a wraps round to z. Key az, the key of pile C.',
            values: [words, upTo(6, keys), upTo(6, piles)],
            pointers: [{ at: 5, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, to: 5, tone: 'purple', style: 'fill' },
            ],
            hops: [{ row: 1, from: 5, to: 4, tone: 'purple', label: 'same' }],
            board: [
              { label: 'offset', value: '1' },
              { label: 'piles', value: '3' },
            ],
          },
          {
            hint: 'a: offset 0, key a. A new key: start pile D.',
            values: [words, upTo(7, keys), upTo(7, piles)],
            pointers: [{ at: 6, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, to: 5, tone: 'purple', style: 'fill' },
              { row: 2, from: 6, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'offset', value: '0' },
              { label: 'piles', value: '4' },
            ],
          },
          {
            hint: 'z: offset 25 turns z back into a. Every one-letter card is a shift of a.',
            values: [words, keys, piles],
            pointers: [{ at: 7, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, to: 5, tone: 'purple', style: 'fill' },
              { row: 2, from: 6, to: 7, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 7, to: 6, tone: 'orange', label: 'same' }],
            board: [
              { label: 'offset', value: '25' },
              { label: 'piles', value: '4', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The piles',
      title: 'Four piles of shift-twins',
      tone: 'pink',
      body: [
        'Four different turned-back spellings, so **four** piles. Inside a pile the cards keep the order they arrived in.',
        'Go reads a map in a **random** order, so the piles themselves may come back in any order.',
      ],
      note: 'Answer: (abc, bcd, xyz), (ace), (az, ba), (a, z), piles in any order.',
      scene: {
        kind: 'grid',
        headline: 'The map: turned-back key → pile',
        rowLabels: ['abc', 'ace', 'az', 'a'],
        cells: [
          ['abc', 'bcd', 'xyz'],
          ['ace', '', ''],
          ['az', 'ba', ''],
          ['a', 'z', ''],
        ],
        frames: [
          {
            hint: 'One row per key, the cards in the order they were dropped.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, c2: 1, tone: 'purple', style: 'fill' },
              { r: 3, c: 0, c2: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'cards', value: '8' },
              { label: 'piles', value: '4', tone: 'green' },
            ],
            say: { text: 'each key is the pile’s a-first spelling ✓', tone: 'green' },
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
        'normalizeShift turns a card back: offset is how far its first letter sits past a, and every letter steps back by it, with + 26 and % 26 to wrap round the wheel. groups is the table of piles.',
      ],
      note: 'The first letter always turns into a: it steps back by exactly its own offset.',
      scene: {
        kind: 'code',
        code: "func groupStrings(words []string) [][]string {\n\tgroups := make(map[string][]string)\n\tfor _, word := range words {\n\t\tkey := normalizeShift(word)\n\t\tgroups[key] = append(groups[key], word)\n\t}\n\tresult := make([][]string, 0, len(groups))\n\tfor _, group := range groups {\n\t\tresult = append(result, group)\n\t}\n\treturn result\n}\n\nfunc normalizeShift(word string) string {\n\tif len(word) == 0 {\n\t\treturn \"\"\n\t}\n\tnormalized := make([]byte, len(word))\n\toffset := int(word[0] - 'a')\n\tfor index := range word {\n\t\tnormalized[index] = byte((int(word[index]-'a')-offset+26)%26) + 'a'\n\t}\n\treturn string(normalized)\n}\n",
        notes: [
          {
            match: 'groups := make(map[string][]string)',
            note: 'the piles: key → cards',
            tone: 'pink',
            role: 'setup',
            why: 'Words that turn back to the same a-word are shifts of each other, so they share a pile.',
          },
          {
            match: 'for _, word := range words',
            note: 'take each card',
            tone: 'green',
            role: 'loop',
            why: 'One pass: every card is turned back and dropped on a pile.',
          },
          {
            match: 'key := normalizeShift(word)',
            note: 'this card turned back to a',
            tone: 'blue',
            role: 'recurse',
            why: 'The helper makes the key: bcd and xyz both turn back to abc.',
          },
          {
            match: 'groups[key] = append(groups[key], word)',
            note: 'drop the card on its pile',
            tone: 'green',
            role: 'store',
            why: 'The original word goes on the pile under its key.',
          },
          {
            match: 'result := make([][]string, 0, len(groups))',
            note: 'room for every pile',
            tone: 'pink',
            role: 'setup',
            why: 'Four piles here, so four slots.',
          },
          {
            match: 'for _, group := range groups',
            note: 'hand back every pile (any order)',
            tone: 'pink',
            role: 'loop',
            why: 'Go walks maps in random order, which is fine: the groups may come back in any order.',
          },
          {
            match: 'result = append(result, group)',
            note: 'add this pile',
            tone: 'pink',
            role: 'push',
            why: 'Each pile goes into the answer once.',
          },
          {
            match: 'return result',
            note: 'four piles',
            tone: 'pink',
            role: 'result',
            why: '[abc bcd xyz], [ace], [az ba], [a z].',
          },
          {
            match: 'if len(word) == 0',
            note: 'an empty word: an empty key',
            tone: 'teal',
            role: 'guard',
            why: 'word[0] would crash on an empty word, so it gets its own key first.',
          },
          {
            match: 'return ""',
            note: 'empty key',
            tone: 'teal',
            role: 'result',
            why: 'All empty words share this one pile.',
          },
          {
            match: 'normalized := make([]byte, len(word))',
            note: 'a blank card, same length',
            tone: 'blue',
            role: 'setup',
            why: 'The turned-back letters are written here, one per spot.',
          },
          {
            match: "offset := int(word[0] - 'a')",
            note: 'how far the first letter is past a',
            tone: 'orange',
            role: 'setup',
            why: 'Turning the first letter back to a fixes the shift for the whole word: x is 23 past a.',
          },
          {
            match: 'for index := range word',
            note: 'turn back every letter',
            tone: 'purple',
            role: 'loop',
            why: 'Each letter moves back by the same offset, so the gaps between letters stay the same.',
          },
          {
            match: "normalized[index] = byte((int(word[index]-'a')-offset+26)%26) + 'a'",
            note: 'step back; wrap past a round to z',
            tone: 'purple',
            role: 'store',
            why: 'The + 26 keeps it from going below 0: ba’s a turns back to (0 − 1 + 26) % 26 = 25, a z.',
          },
          {
            match: 'return string(normalized)',
            note: 'the pile key',
            tone: 'blue',
            role: 'result',
            why: 'Every shift-twin turns back to the same a-word (abc, ace, az or a), so that word works as the pile key.',
          },
        ],
        cost: {
          time: 'every letter of every card turned once → O(N)',
          space: 'one key per card plus the piles → O(N)',
        },
      },
    },
  ],
};

export default spec;
