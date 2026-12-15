import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: strs = ["eat", "tea", "tan", "ate", "nat", "bat"]
 *   → [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]].
 * Trace of the Go variant (signature = the word's bytes sorted):
 *   eat → aet  new   order [aet]            aet: eat
 *   tea → aet  seen                         aet: eat tea
 *   tan → ant  new   order [aet, ant]       ant: tan
 *   ate → aet  seen                         aet: eat tea ate
 *   nat → ant  seen                         ant: tan nat
 *   bat → abt  new   order [aet, ant, abt]  abt: bat
 * The result follows order, so the piles always come back aet, ant, abt
 * (unlike the reference, which reads the map in random order).
 */

const cards = ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-group-anagrams',
  solution: {
    approachId: 'sorted-byte-signature',
    label: 'Sorted-byte signature',
    file: 'variants/sorted-signature.go',
  },
  title: 'Group Anagrams by sorted letters',
  kicker: 'Sort each card’s letters a to z, and twins end up with the same key',
  steps: [
    {
      id: 'story',
      label: 'The word cards',
      title: 'Which words are made of the same letters?',
      tone: 'teal',
      body: [
        'Six word cards lie on the table: **eat, tea, tan, ate, nat, bat**.',
        'Sort them into piles. Two words share a pile when one is the other with its letters **shuffled**: same letters, same number of each.',
      ],
      note: 'Shuffled-letter twins are called anagrams. The piles may come out in any order.',
      scene: {
        kind: 'story',
        headline: 'Sort the cards into anagram piles',
        props: [
          {
            icon: 'cards',
            label: 'Word cards',
            sub: 'eat tea tan ate…',
            tone: 'orange',
            badge: '6',
          },
          { icon: 'letters', label: 'Sorted letters', sub: 'eat → aet', tone: 'blue' },
          { icon: 'box', label: 'Piles', sub: 'same sorted key', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'sort', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'drop in', tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort each word’s letters instead of counting.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count the letters, or sort them?',
      tone: 'pink',
      body: [
        'The main way counts each word’s letters into 26 slots, and that row of counts is the pile’s key.',
        'This way **sorts** each word’s letters a to z: eat becomes aet. Shuffled twins sort into the very same line, so the [[green|sorted word]] itself is the key. Sorting costs a little more than counting, but the key is short and easy to read.',
      ],
      note: 'This Go code also remembers the order the piles were started in, so they always come back in that order.',
      scene: {
        kind: 'cards',
        headline: 'Two fingerprints for a word',
        cards: [
          {
            title: 'Count letters',
            lines: ['26 tally slots', 'one pass over the word', 'same counts → same pile'],
            value: 'O(n·k)',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Sort letters',
            lines: ['eat → aet', 'tea → aet', 'the sorted word is the key'],
            value: 'O(n·k log k)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted letters.',
      },
    },
    {
      id: 'sorted-key',
      label: 'The sorted key',
      title: 'Sorting undoes the shuffle',
      tone: 'blue',
      body: [
        'Line up a word’s letters from a to z. **eat** becomes a e t, and **tea** becomes a e t too.',
        'However the letters were shuffled, sorting puts them back in one fixed order. Anagrams always sort to the same line, and that line is the [[blue|key]] of their pile.',
      ],
      note: 'Words with different letters can never sort to the same line.',
      scene: {
        kind: 'array',
        headline: 'eat and tea, sorted a to z',
        rows: [
          { label: 'eat', values: ['e', 'a', 't'] },
          { label: 'sorted', values: ['', '', ''] },
          { label: 'tea', values: ['t', 'e', 'a'] },
        ],
        frames: [
          {
            hint: 'Two cards: eat and tea. Same letters, shuffled differently.',
          },
          {
            hint: 'Sort eat’s letters a to z: e a t → a e t.',
            values: [
              ['e', 'a', 't'],
              ['a', 'e', 't'],
              ['t', 'e', 'a'],
            ],
            links: [
              { from: [0, 0], to: [1, 1], tone: 'blue' },
              { from: [0, 1], to: [1, 0], tone: 'blue' },
              { from: [0, 2], to: [1, 2], tone: 'blue' },
            ],
            board: [{ label: 'eat', value: 'a e t', tone: 'blue' }],
          },
          {
            hint: 'Sort tea’s letters: t e a → a e t. The very same line!',
            links: [
              { from: [2, 0], to: [1, 2], tone: 'pink' },
              { from: [2, 1], to: [1, 1], tone: 'pink' },
              { from: [2, 2], to: [1, 0], tone: 'pink' },
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'eat', value: 'a e t', tone: 'blue' },
              { label: 'tea', value: 'a e t', tone: 'pink' },
            ],
            say: { text: 'same sorted letters → same key → same pile', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'near-miss',
      label: 'Near miss',
      title: 'One different letter, a different pile',
      tone: 'orange',
      body: [
        '**tan** sorts to a n t, and **bat** sorts to a b t. Both start with a and end with t.',
        'But the middle letters differ, n against b, so the keys differ and the cards land on different piles. Keys must match in [[orange|every]] spot.',
      ],
      scene: {
        kind: 'array',
        headline: 'tan and bat, sorted',
        rows: [
          { label: 'tan sorted', values: ['a', 'n', 't'] },
          { label: 'bat sorted', values: ['a', 'b', 't'] },
        ],
        frames: [
          {
            hint: 'tan sorts to a n t. bat sorts to a b t.',
          },
          {
            hint: 'Spots 0 and 2 agree, a and t. Spot 1 does not: n against b.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'tan', value: 'key ant' },
              { label: 'bat', value: 'key abt' },
            ],
            say: { text: 'different keys → different piles', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Card by card',
      title: 'Sort each card, drop it on its pile',
      tone: 'green',
      body: [
        'Take the cards in order. Sort each word’s letters to get its key, then look the key up in the map of piles.',
        'A known key: the card joins that pile. A new key: the card starts a pile, and the key goes on the end of [[purple|order]], the list of keys in the order they were first seen.',
      ],
      note: 'groups is the map key → words. order only remembers which key came first.',
      scene: {
        kind: 'array',
        headline: 'Each card and its sorted key',
        rows: [
          { label: 'card', values: cards },
          { label: 'key', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Six cards, no keys, no piles yet.',
          },
          {
            hint: 'eat sorts to aet. No pile has that key yet: start one, and write aet in order.',
            values: [cards, ['aet', '', '', '', '', '']],
            pointers: [{ at: 0, label: 'card', tone: 'green' }],
            marks: [{ row: 1, from: 0, tone: 'pink', style: 'fill' }],
            strip: { label: 'order', items: ['aet'] },
            board: [{ label: 'aet', value: 'eat', tone: 'pink' }],
          },
          {
            hint: 'tea sorts to aet too. That pile exists: tea joins it.',
            values: [cards, ['aet', 'aet', '', '', '', '']],
            pointers: [{ at: 1, label: 'card', tone: 'green' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' }],
            hops: [{ row: 1, from: 1, to: 0, tone: 'pink', label: 'same' }],
            strip: { label: 'order', items: ['aet'] },
            board: [{ label: 'aet', value: 'eat tea', tone: 'pink' }],
          },
          {
            hint: 'tan sorts to ant. A new key: a second pile starts, and order grows.',
            values: [cards, ['aet', 'aet', 'ant', '', '', '']],
            pointers: [{ at: 2, label: 'card', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'order', items: ['aet', 'ant'] },
            board: [
              { label: 'aet', value: 'eat tea', tone: 'pink' },
              { label: 'ant', value: 'tan', tone: 'blue' },
            ],
          },
          {
            hint: 'ate sorts to aet. Onto the first pile, which now holds three.',
            values: [cards, ['aet', 'aet', 'ant', 'aet', '', '']],
            pointers: [{ at: 3, label: 'card', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'order', items: ['aet', 'ant'] },
            board: [
              { label: 'aet', value: 'eat tea ate', tone: 'pink' },
              { label: 'ant', value: 'tan', tone: 'blue' },
            ],
          },
          {
            hint: 'nat sorts to ant, the same key as tan. Onto the second pile.',
            values: [cards, ['aet', 'aet', 'ant', 'aet', 'ant', '']],
            pointers: [{ at: 4, label: 'card', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
            ],
            hops: [{ row: 1, from: 4, to: 2, tone: 'blue', label: 'same' }],
            strip: { label: 'order', items: ['aet', 'ant'] },
            board: [
              { label: 'aet', value: 'eat tea ate', tone: 'pink' },
              { label: 'ant', value: 'tan nat', tone: 'blue' },
            ],
          },
          {
            hint: 'bat sorts to abt. Nobody else has a b: a third pile, last in order.',
            values: [cards, ['aet', 'aet', 'ant', 'aet', 'ant', 'abt']],
            pointers: [{ at: 5, label: 'card', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 5, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'order', items: ['aet', 'ant', 'abt'] },
            board: [
              { label: 'aet', value: 'eat tea ate', tone: 'pink' },
              { label: 'ant', value: 'tan nat', tone: 'blue' },
              { label: 'abt', value: 'bat', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The piles',
      title: 'Three piles of anagrams',
      tone: 'pink',
      body: [
        'Every card is on a pile. The last loop walks **order**, so the piles come back as aet, ant, abt: the order in which each one was started.',
        'Inside a pile, the words keep the order they arrived in.',
      ],
      note: 'Answer: three groups, (eat, tea, ate), (tan, nat) and (bat). Any order is accepted; this code always gives this one.',
      scene: {
        kind: 'array',
        headline: 'The piles, in first-seen order',
        showIndex: false,
        rows: [
          { label: 'aet', values: ['eat', 'tea', 'ate'] },
          { label: 'ant', values: ['tan', 'nat'] },
          { label: 'abt', values: ['bat'] },
        ],
        frames: [
          {
            hint: 'One row per key, top to bottom in order, the words as they were dropped.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 2, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'cards', value: '6' },
              { label: 'piles', value: '3', tone: 'green' },
            ],
            say: { text: 'a lonely word is still a pile of one ✓', tone: 'green' },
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
        'sort.Slice lines up the letters, and string(bytes) turns them into the key. groups holds the piles, order the keys as first seen, and the last loop hands the piles back in that order.',
      ],
      note: 'bytes is a copy of the word, so sorting it never changes the card itself: tea stays tea in its pile.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc groupAnagrams(strs []string) [][]string {\n\tgroups := make(map[string][]string)\n\torder := make([]string, 0)\n\tfor _, value := range strs {\n\t\tbytes := []byte(value)\n\t\tsort.Slice(bytes, func(left, right int) bool {\n\t\t\treturn bytes[left] < bytes[right]\n\t\t})\n\t\tsignature := string(bytes)\n\t\tif _, exists := groups[signature]; !exists {\n\t\t\torder = append(order, signature)\n\t\t}\n\t\tgroups[signature] = append(groups[signature], value)\n\t}\n\tresult := make([][]string, 0, len(order))\n\tfor _, signature := range order {\n\t\tresult = append(result, groups[signature])\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'groups := make(map[string][]string)',
            note: 'the piles: key → words',
            tone: 'pink',
            role: 'setup',
            why: 'Words with the same sorted key are anagrams, so the map files each word under that key.',
          },
          {
            match: 'order := make([]string, 0)',
            note: 'keys in the order first seen',
            tone: 'purple',
            role: 'setup',
            why: 'Go walks maps in random order; this list makes the piles come back aet, ant, abt every time.',
          },
          {
            match: 'for _, value := range strs',
            note: 'take each word card',
            tone: 'green',
            role: 'loop',
            why: 'One pass over the words: eat, tea, tan, ate, nat, bat.',
          },
          {
            match: 'bytes := []byte(value)',
            note: 'copy the letters out',
            tone: 'blue',
            role: 'setup',
            why: 'Strings cannot be changed in Go, so the letters are copied into bytes the sort may move.',
          },
          {
            match: 'sort.Slice(bytes',
            note: 'sort the letters a to z',
            tone: 'blue',
            role: 'sort',
            why: 'Sorting erases letter order, so eat, tea and ate all become aet. It costs L log L per word, more than counting.',
          },
          {
            match: 'return bytes[left] < bytes[right]',
            note: 'smaller letter first',
            tone: 'blue',
            role: 'compare',
            why: 'Plain byte order, so the same letters always sort to the same key.',
          },
          {
            match: 'signature := string(bytes)',
            note: 'the sorted word is the key',
            tone: 'blue',
            role: 'setup',
            why: 'A string can be a map key: tan and nat both give ant.',
          },
          {
            match: 'if _, exists := groups[signature]; !exists',
            note: 'a key nobody has had yet?',
            tone: 'orange',
            role: 'lookup',
            why: 'Only a brand-new key starts a pile, so it is added to order exactly once.',
          },
          {
            match: 'order = append(order, signature)',
            note: 'remember when its pile started',
            tone: 'purple',
            role: 'push',
            why: 'aet at eat, ant at tan, abt at bat.',
          },
          {
            match: 'groups[signature] = append(groups[signature], value)',
            note: 'drop the card on its pile',
            tone: 'green',
            role: 'store',
            why: 'The original word goes on the pile, not the sorted key: aet holds eat, tea, ate.',
          },
          {
            match: 'result := make([][]string, 0, len(order))',
            note: 'room for every pile',
            tone: 'pink',
            role: 'setup',
            why: 'One slot per key, sized up front.',
          },
          {
            match: 'for _, signature := range order',
            note: 'hand the piles back, first seen first',
            tone: 'pink',
            role: 'loop',
            why: 'Walking order, not the map, is what makes the answer’s pile order fixed.',
          },
          {
            match: 'result = append(result, groups[signature])',
            note: 'add this pile',
            tone: 'pink',
            role: 'push',
            why: 'Each pile goes in once, in first-seen order.',
          },
          {
            match: 'return result',
            note: 'three piles',
            tone: 'pink',
            role: 'result',
            why: '[eat tea ate], [tan nat], [bat].',
          },
        ],
        cost: {
          time: 'sort each word’s letters → O(Σ l log l)',
          space: 'the keys plus the piled words → O(Σ l + n)',
        },
      },
    },
  ],
};

export default spec;
