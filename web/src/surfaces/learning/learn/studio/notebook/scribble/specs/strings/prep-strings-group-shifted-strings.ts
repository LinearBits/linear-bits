import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: strings = ["abc", "bcd", "ace", "xyz", "az", "ba", "a", "z"]
 *   → [["abc", "bcd", "xyz"], ["ace"], ["az", "ba"], ["a", "z"]] (groups in any order).
 * (The well-known example has "acef"; "ace" keeps every key short enough to draw.)
 * Trace from the catalog solution, key = gaps (s[i] − s[i−1] + 26) % 26:
 *   abc (1,1)  bcd (1,1)  ace (2,2)  xyz (1,1)
 *   az (25)    ba (25)    a ()       z ()
 * Go's getKey gives the same bytes: [1 1] [1 1] [2 2] [1 1] [25] [25] [] [].
 * Go walks the groups map in random order, so groups come back in any order.
 */

const words = ['abc', 'bcd', 'ace', 'xyz', 'az', 'ba', 'a', 'z'];
const keys = ['1,1', '1,1', '2,2', '1,1', '25', '25', '""', '""'];
const piles = ['A', 'A', 'B', 'A', 'C', 'C', 'D', 'D'];
const none = ['', '', '', '', '', '', '', ''];

const upTo = (n: number, row: string[]) => row.map((value, i) => (i < n ? value : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-group-shifted-strings',
  title: 'How Group Shifted Strings works',
  kicker: 'A letter wheel, word cards, and the gaps between letters',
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
        footer: 'Every card is non-empty and lowercase.',
      },
    },
    {
      id: 'ideas',
      label: 'Try every shift?',
      title: 'Trying every shift is slow',
      tone: 'red',
      body: [
        'One way: for every pair of cards, turn one of them 1, 2, 3 … 25 steps and see if it ever matches the other. Lots of pairs, lots of turning.',
        'Better: find something about a word that **does not change** when you shift it. Then words with the same something share a pile.',
      ],
      scene: {
        kind: 'cards',
        headline: 'What stays the same under a shift?',
        cards: [
          {
            title: 'Every pair',
            lines: ['turn one card 25 ways', '8 cards: 28 pairs', 'grows like n × n'],
            value: 'slow',
            tone: 'red',
          },
          {
            title: 'Letter gaps',
            lines: ['steps between neighbours', 'never change on a shift', 'one pass a word'],
            value: 'fast',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'Turning the wheel moves the letters, not the gaps.',
      },
    },
    {
      id: 'gaps',
      label: 'The gap key',
      title: 'Shifting keeps the gaps',
      tone: 'blue',
      body: [
        'Walk each word left to right and write down how many wheel steps take you from one letter to the next.',
        'a→b is 1 step and b→c is 1 step. x→y and y→z are also 1 step each. Both words have the key [[blue|1,1]]: they are shift-twins.',
      ],
      scene: {
        kind: 'array',
        headline: 'Gaps between neighbouring letters',
        showIndex: false,
        rows: [
          { label: 'abc', values: ['a', 'b', 'c'] },
          { label: 'xyz', values: ['x', 'y', 'z'] },
        ],
        frames: [
          {
            hint: 'Two words, three letters each.',
          },
          {
            hint: 'Step from each letter to the next: +1, +1 in both words.',
            hops: [
              { row: 0, from: 0, to: 1, tone: 'blue', label: '+1' },
              { row: 0, from: 1, to: 2, tone: 'blue', label: '+1' },
              { row: 1, from: 0, to: 1, tone: 'blue', label: '+1' },
              { row: 1, from: 1, to: 2, tone: 'blue', label: '+1' },
            ],
            board: [
              { label: 'abc key', value: '1,1', tone: 'blue' },
              { label: 'xyz key', value: '1,1', tone: 'blue' },
            ],
            say: { text: 'same gaps → same pile', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'wrap',
      label: 'Around the wheel',
      title: 'Going backwards means going around',
      tone: 'purple',
      body: [
        'Is **ba** a shift of **az**? Shift az by 1: a→b, z→a. Yes!',
        'From b to a the letter goes **down** by 1. On the wheel that is the same as going **forward 25** steps. Adding 26 and keeping the remainder, (gap + 26) % 26, turns every gap into a forward count from 0 to 25.',
      ],
      note: 'Without the wrap, az would get +25 and ba would get −1, and the twins would split up.',
      scene: {
        kind: 'array',
        headline: 'Gaps that wrap past z',
        showIndex: false,
        rows: [
          { label: 'az', values: ['a', 'z'] },
          { label: 'ba', values: ['b', 'a'] },
        ],
        frames: [
          {
            hint: 'a→z: 25 steps forward. b→a: −1 step, plus 26 is 25.',
            hops: [
              { row: 0, from: 0, to: 1, tone: 'purple', label: '+25' },
              { row: 1, from: 0, to: 1, tone: 'purple', label: '−1 + 26 = 25' },
            ],
            board: [
              { label: 'az key', value: '25', tone: 'purple' },
              { label: 'ba key', value: '25', tone: 'purple' },
            ],
            say: { text: 'the wheel makes −1 and +25 the same', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Card by card',
      title: 'Key each card, drop it on its pile',
      tone: 'green',
      body: [
        'Take the cards in order. Work out each card’s gap key and look it up in the map of piles.',
        'A known key joins its pile. A new key starts a **new pile**. One-letter cards have no gaps at all, so their key is the **empty** string "".',
      ],
      note: 'The map is groups: key → the list of words with that key.',
      scene: {
        kind: 'array',
        headline: 'Word → gap key → pile',
        rows: [
          { label: 'word', values: words },
          { label: 'key', values: none, showIndex: false },
          { label: 'pile', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Eight cards, no keys, no piles yet.',
            board: [{ label: 'piles', value: '0' }],
          },
          {
            hint: 'abc: gaps 1,1. A new key: start pile A.',
            values: [words, upTo(1, keys), upTo(1, piles)],
            pointers: [{ at: 0, label: 'card', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'pink', style: 'fill' }],
            board: [{ label: 'piles', value: '1' }],
          },
          {
            hint: 'bcd: gaps 1,1, the key of pile A. Onto pile A.',
            values: [words, upTo(2, keys), upTo(2, piles)],
            pointers: [{ at: 1, label: 'card', tone: 'green' }],
            marks: [{ row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' }],
            hops: [{ row: 1, from: 1, to: 0, tone: 'pink', label: 'same' }],
            board: [{ label: 'piles', value: '1' }],
          },
          {
            hint: 'ace: gaps 2,2. A new key: start pile B.',
            values: [words, upTo(3, keys), upTo(3, piles)],
            pointers: [{ at: 2, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'piles', value: '2' }],
          },
          {
            hint: 'xyz: gaps 1,1. It joins abc and bcd on pile A.',
            values: [words, upTo(4, keys), upTo(4, piles)],
            pointers: [{ at: 3, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
            ],
            hops: [{ row: 1, from: 3, to: 0, tone: 'pink', label: 'same' }],
            board: [{ label: 'piles', value: '2' }],
          },
          {
            hint: 'az: gap 25. A new key: start pile C.',
            values: [words, upTo(5, keys), upTo(5, piles)],
            pointers: [{ at: 4, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'piles', value: '3' }],
          },
          {
            hint: 'ba: −1 wraps to 25, the key of pile C. Onto pile C.',
            values: [words, upTo(6, keys), upTo(6, piles)],
            pointers: [{ at: 5, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, to: 5, tone: 'purple', style: 'fill' },
            ],
            hops: [{ row: 1, from: 5, to: 4, tone: 'purple', label: 'same' }],
            board: [{ label: 'piles', value: '3' }],
          },
          {
            hint: 'a: one letter, no gaps. The key is the empty string: start pile D.',
            values: [words, upTo(7, keys), upTo(7, piles)],
            pointers: [{ at: 6, label: 'card', tone: 'green' }],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 2, from: 2, tone: 'blue', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 4, to: 5, tone: 'purple', style: 'fill' },
              { row: 2, from: 6, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'piles', value: '4' }],
          },
          {
            hint: 'z: also no gaps, also "". Every one-letter card is a shift of a.',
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
            board: [{ label: 'piles', value: '4', tone: 'green' }],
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
        'Four different keys, so **four** piles. Inside a pile the cards keep the order they arrived in.',
        'Go reads a map in a **random** order, so the piles themselves may come back in any order.',
      ],
      note: 'Answer: (abc, bcd, xyz), (ace), (az, ba), (a, z), piles in any order.',
      scene: {
        kind: 'grid',
        headline: 'The map: gap key → pile',
        rowLabels: ['1,1', '2,2', '25', '""'],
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
            say: { text: 'ace has no twin: a pile of one ✓', tone: 'green' },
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
        'getKey writes down the gaps, each turned into a forward step count with + 26 and % 26. groups is the table of piles, and the first loop drops every card on its pile.',
      ],
      note: 'A one-letter word makes a key of length 0: the empty string.',
      scene: {
        kind: 'code',
        code: 'func groupStrings(strings []string) [][]string {\n\tgroups := map[string][]string{}\n\tfor _, s := range strings {\n\t\tkey := getKey(s)\n\t\tgroups[key] = append(groups[key], s)\n\t}\n\tres := make([][]string, 0, len(groups))\n\tfor _, g := range groups {\n\t\tres = append(res, g)\n\t}\n\treturn res\n}\n\nfunc getKey(s string) string {\n\tkey := make([]byte, len(s)-1)\n\tfor i := 1; i < len(s); i++ {\n\t\tkey[i-1] = byte((int(s[i]) - int(s[i-1]) + 26) % 26)\n\t}\n\treturn string(key)\n}\n',
        notes: [
          {
            match: 'groups := map[string][]string{}',
            note: 'the piles: gap key → cards',
            tone: 'pink',
            role: 'setup',
            why: 'Shift-twins share a gap key, so a map from key to cards sorts them without trying every shift.',
          },
          {
            match: 'for _, s := range strings {',
            note: 'take the cards in order',
            tone: 'green',
            role: 'loop',
            why: 'Each card is keyed once; going in order keeps cards in arrival order inside a pile.',
          },
          {
            match: 'key := getKey(s)',
            note: 'this card’s gap key',
            tone: 'blue',
            role: 'recurse',
            why: 'The helper turns abc, bcd and xyz all into [[blue|1,1]]: the thing a shift never changes.',
          },
          {
            match: 'groups[key] = append(groups[key], s)',
            note: 'drop the card on its pile',
            tone: 'green',
            role: 'store',
            why: 'A known key joins its pile; a new key starts a fresh pile.',
          },
          {
            match: 'res := make([][]string, 0, len(groups))',
            note: 'room for every pile',
            tone: 'pink',
            role: 'setup',
            why: 'There are 4 keys, so the answer list is sized for 4 piles up front.',
          },
          {
            match: 'for _, g := range groups {',
            note: 'hand back every pile (any order)',
            tone: 'pink',
            role: 'loop',
            why: 'Go reads maps in random order, so the piles may come back in any order.',
          },
          {
            match: 'res = append(res, g)',
            note: 'add this pile to the answer',
            tone: 'pink',
            role: 'push',
            why: 'Piles like (abc, bcd, xyz) and (az, ba) go into the answer whole.',
          },
          {
            match: 'return res',
            note: 'four piles of shift-twins',
            tone: 'pink',
            role: 'result',
            why: 'Four different keys give four groups.',
          },
          {
            match: 'key := make([]byte, len(s)-1)',
            note: 'one gap between each pair',
            tone: 'blue',
            role: 'setup',
            why: 'A word of n letters has n − 1 gaps; a one-letter card gets an empty key.',
          },
          {
            match: 'for i := 1; i < len(s); i++ {',
            note: 'step from each letter to the next',
            tone: 'blue',
            role: 'loop',
            why: 'Starting at 1 means every step compares a letter with the one before it.',
          },
          {
            match: 'key[i-1] = byte((int(s[i]) - int(s[i-1]) + 26) % 26)',
            note: 'wrap backwards steps around the wheel',
            tone: 'purple',
            role: 'store',
            why: 'b→a is −1; + 26 then % 26 makes it 25, the same as z after a, so az and ba match.',
          },
          {
            match: 'return string(key)',
            note: 'the gaps as a map key',
            tone: 'blue',
            role: 'result',
            why: 'A string of gap bytes can be a map key: abc gives [1 1], a and z give "".',
          },
        ],
        cost: {
          time: 'every letter of every card read once → O(total letters)',
          space: 'one key per card plus the piles → O(total letters)',
        },
      },
    },
  ],
};

export default spec;
