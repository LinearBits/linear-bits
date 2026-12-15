import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: strs = ["eat", "tea", "tan", "ate", "nat", "bat"]
 *   → [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]] (groups in any order).
 * Trace from the catalog solution (letter counts, only non-zero letters shown):
 *   eat {a1 e1 t1} → new group      [[eat]]
 *   tea {a1 e1 t1} → same key       [[eat, tea]]
 *   tan {a1 n1 t1} → new group      [[eat, tea], [tan]]
 *   ate {a1 e1 t1} → same key       [[eat, tea, ate], [tan]]
 *   nat {a1 n1 t1} → same key       [[eat, tea, ate], [tan, nat]]
 *   bat {a1 b1 t1} → new group      [[eat, tea, ate], [tan, nat], [bat]]
 * Go walks the groups map in random order, so the groups come back in any order;
 * inside a group the words keep their input order.
 */

const blank = ['', '', '', '', '', ''];
const eat = [1, 0, 1, 0, 1];
const tan = [1, 0, 0, 1, 1];
const bat = [1, 1, 0, 0, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-group-anagrams',
  title: 'How Group Anagrams works',
  kicker: 'Six word cards, a letter-count fingerprint, and a pile for each',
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
          { icon: 'letters', label: 'Letter count', sub: 'a fingerprint', tone: 'blue' },
          { icon: 'box', label: 'Piles', sub: 'same fingerprint', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'drop in', tone: 'faint', dashed: true },
        ],
        footer: 'All the words use only lowercase a to z.',
      },
    },
    {
      id: 'ideas',
      label: 'Three ideas',
      title: 'How do we tell two anagrams apart?',
      tone: 'red',
      body: [
        'Checking **every pair** of cards by shuffling letters is slow: six cards already make 15 pairs.',
        'Better: give each word a [[blue|fingerprint]] that anagrams share. Sorting the letters works (eat → aet). Counting the letters works too, and counting needs only one pass over the word.',
      ],
      scene: {
        kind: 'cards',
        headline: 'What makes two words land together?',
        cards: [
          {
            title: 'Every pair',
            lines: ['compare all pairs', '6 cards: 15 pairs', 'grows like n × n'],
            value: 'slow',
            tone: 'red',
          },
          {
            title: 'Sort letters',
            lines: ['eat → aet', 'tea → aet', 'sorting costs'],
            value: 'ok',
            tone: 'orange',
          },
          {
            title: 'Count letters',
            lines: ['26 tally slots', 'one pass a word', 'same counts, pile'],
            value: 'fast',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'The Go solution counts letters.',
      },
    },
    {
      id: 'fingerprint',
      label: 'The fingerprint',
      title: 'Shuffling never changes the counts',
      tone: 'blue',
      body: [
        'Give every word 26 tally slots, one per letter a to z. Each letter adds one to its slot.',
        '**eat** and **tea** have their letters in a different order, but the tallies come out the same: one a, one e, one t. That row of 26 numbers is the [[blue|key]] of the pile.',
      ],
      note: 'Only the slots a, b, e, n, t are drawn. The other 21 slots stay 0 for every word here.',
      scene: {
        kind: 'grid',
        headline: 'Letter tallies of eat and tea',
        rowLabels: ['eat', 'tea'],
        colLabels: ['a', 'b', 'e', 'n', 't'],
        cells: [eat, eat],
        frames: [
          {
            hint: 'Two different spellings, one identical row of counts.',
            marks: [
              { r: 0, c: 0, c2: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, c2: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'eat', value: 'a1 e1 t1' },
              { label: 'tea', value: 'a1 e1 t1' },
            ],
            say: { text: 'same counts → same key → same pile', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'near-miss',
      label: 'Near miss',
      title: 'One different slot means a different pile',
      tone: 'orange',
      body: [
        '**tan** and **bat** both have an a and a t. But tan has an n where bat has a b.',
        'Their rows differ in two slots, so their keys differ and they land on different piles. Keys must match in **all 26** slots.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Letter tallies of tan and bat',
        rowLabels: ['tan', 'bat'],
        colLabels: ['a', 'b', 'e', 'n', 't'],
        cells: [tan, bat],
        frames: [
          {
            hint: 'Slots a and t agree. Slots b and n do not.',
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 4, r2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 1, r2: 1, tone: 'red', style: 'ring' },
              { r: 0, c: 3, r2: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'tan', value: 'a1 n1 t1' },
              { label: 'bat', value: 'a1 b1 t1' },
            ],
            say: { text: 'different keys → different piles', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Card by card',
      title: 'Tally each card, drop it on its pile',
      tone: 'green',
      body: [
        'Take the cards in order. Tally the letters, then look the tally up in the map of piles.',
        'If a pile already has that tally, the card joins it. If not, the card starts a **new pile**.',
      ],
      note: 'The map is groups: key → the list of words with that key.',
      scene: {
        kind: 'grid',
        headline: 'Letter tallies, card by card',
        rowLabels: ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'],
        colLabels: ['a', 'b', 'e', 'n', 't', 'pile'],
        gaps: { cols: [4] },
        cells: [blank, blank, blank, blank, blank, blank],
        frames: [
          {
            hint: 'Six cards, no tallies, no piles yet.',
            board: [{ label: 'piles', value: '0' }],
          },
          {
            hint: 'eat: a1 e1 t1. No pile has that key yet: start pile A.',
            values: [[...eat, 'A'], blank, blank, blank, blank, blank],
            marks: [{ r: 0, c: 0, c2: 5, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'piles', value: '1' },
              { label: 'A', value: 'eat', tone: 'pink' },
            ],
          },
          {
            hint: 'tea: a1 e1 t1, the same key as eat. Onto pile A.',
            values: [[...eat, 'A'], [...eat, 'A'], blank, blank, blank, blank],
            marks: [
              { r: 0, c: 5, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, c2: 5, tone: 'pink', style: 'fill' },
            ],
            arrows: [{ from: [1, 5], to: [0, 5], tone: 'pink', label: 'same' }],
            board: [
              { label: 'piles', value: '1' },
              { label: 'A', value: 'eat tea', tone: 'pink' },
            ],
          },
          {
            hint: 'tan: a1 n1 t1. The n is new, so the key is new: start pile B.',
            values: [[...eat, 'A'], [...eat, 'A'], [...tan, 'B'], blank, blank, blank],
            marks: [
              { r: 0, c: 5, r2: 1, tone: 'pink', style: 'fill' },
              { r: 2, c: 0, c2: 5, tone: 'blue', style: 'fill' },
              { r: 2, c: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'piles', value: '2' },
              { label: 'A', value: 'eat tea', tone: 'pink' },
              { label: 'B', value: 'tan', tone: 'blue' },
            ],
          },
          {
            hint: 'ate: a1 e1 t1 again. Pile A grows to three.',
            values: [[...eat, 'A'], [...eat, 'A'], [...tan, 'B'], [...eat, 'A'], blank, blank],
            marks: [
              { r: 0, c: 5, r2: 1, tone: 'pink', style: 'fill' },
              { r: 2, c: 5, tone: 'blue', style: 'fill' },
              { r: 3, c: 0, c2: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'piles', value: '2' },
              { label: 'A', value: 'eat tea ate', tone: 'pink' },
              { label: 'B', value: 'tan', tone: 'blue' },
            ],
          },
          {
            hint: 'nat: a1 n1 t1, the same key as tan. Onto pile B.',
            values: [
              [...eat, 'A'],
              [...eat, 'A'],
              [...tan, 'B'],
              [...eat, 'A'],
              [...tan, 'B'],
              blank,
            ],
            marks: [
              { r: 0, c: 5, r2: 1, tone: 'pink', style: 'fill' },
              { r: 3, c: 5, tone: 'pink', style: 'fill' },
              { r: 2, c: 5, tone: 'blue', style: 'fill' },
              { r: 4, c: 0, c2: 5, tone: 'blue', style: 'fill' },
            ],
            arrows: [{ from: [4, 5], to: [2, 5], tone: 'blue', label: 'same' }],
            board: [
              { label: 'piles', value: '2' },
              { label: 'A', value: 'eat tea ate', tone: 'pink' },
              { label: 'B', value: 'tan nat', tone: 'blue' },
            ],
          },
          {
            hint: 'bat: a1 b1 t1. Nobody else has a b: start pile C.',
            values: [
              [...eat, 'A'],
              [...eat, 'A'],
              [...tan, 'B'],
              [...eat, 'A'],
              [...tan, 'B'],
              [...bat, 'C'],
            ],
            marks: [
              { r: 0, c: 5, r2: 1, tone: 'pink', style: 'fill' },
              { r: 3, c: 5, tone: 'pink', style: 'fill' },
              { r: 2, c: 5, tone: 'blue', style: 'fill' },
              { r: 4, c: 5, tone: 'blue', style: 'fill' },
              { r: 5, c: 0, c2: 5, tone: 'orange', style: 'fill' },
              { r: 5, c: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'piles', value: '3' },
              { label: 'A', value: 'eat tea ate', tone: 'pink' },
              { label: 'B', value: 'tan nat', tone: 'blue' },
              { label: 'C', value: 'bat', tone: 'orange' },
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
        'Every card is on a pile. The map holds three keys, so the answer has **three** groups.',
        'Go reads a map in a **random** order, so the three piles may come back in any order. Inside a pile, the words keep the order they arrived in.',
      ],
      note: 'Answer: three groups, (eat, tea, ate), (tan, nat) and (bat), in any order.',
      scene: {
        kind: 'array',
        headline: 'The map: key → pile',
        showIndex: false,
        rows: [
          { label: 'a1 e1 t1', values: ['eat', 'tea', 'ate'] },
          { label: 'a1 n1 t1', values: ['tan', 'nat'] },
          { label: 'a1 b1 t1', values: ['bat'] },
        ],
        frames: [
          {
            hint: 'One row per key, the words in the order they were dropped.',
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
        'cnt is one row of 26 tally slots. string(cnt) turns the row into a map key, groups is the table of piles, and the last loop hands every pile back.',
      ],
      note: 'Each slot is one byte. A word would need 256 copies of one letter before a slot wraps around.',
      scene: {
        kind: 'code',
        code: "func groupAnagrams(strs []string) [][]string {\n\tgroups := map[string][]string{}\n\tfor _, s := range strs {\n\t\tcnt := make([]byte, 26)\n\t\tfor i := 0; i < len(s); i++ {\n\t\t\tcnt[s[i]-'a']++\n\t\t}\n\t\tkey := string(cnt)\n\t\tgroups[key] = append(groups[key], s)\n\t}\n\tout := make([][]string, 0, len(groups))\n\tfor _, v := range groups {\n\t\tout = append(out, v)\n\t}\n\treturn out\n}\n",
        notes: [
          {
            match: 'groups := map[string][]string{}',
            note: 'the piles: key → words',
            tone: 'pink',
            role: 'setup',
            why: "Looking a fingerprint up in a map finds a card's pile in one step instead of checking every pair.",
          },
          {
            match: 'for _, s := range strs {',
            note: 'take the cards in order',
            tone: 'green',
            role: 'loop',
            why: 'Each card is fingerprinted once; going in order keeps words in arrival order inside a pile.',
          },
          {
            match: 'cnt := make([]byte, 26)',
            note: '26 empty tally slots, a to z',
            tone: 'blue',
            role: 'setup',
            why: "A fresh row per word, so one card's letters never mix into the next card's tally.",
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'read each letter of the card',
            tone: 'blue',
            role: 'loop',
            why: 'Counting needs only one pass over the word, cheaper than sorting its letters.',
          },
          {
            match: "cnt[s[i]-'a']++",
            note: 'one tick in this letter’s slot',
            tone: 'blue',
            role: 'update',
            why: 'eat and tea both end with one a, one e, one t: shuffling never changes counts.',
          },
          {
            match: 'key := string(cnt)',
            note: 'the tally row becomes the key',
            tone: 'blue',
            role: 'setup',
            why: 'A Go slice cannot be a map key, but a string of the 26 counts can.',
          },
          {
            match: 'groups[key] = append(groups[key], s)',
            note: 'drop the card on its pile',
            tone: 'green',
            role: 'store',
            why: "A known key joins its pile; a new key (like tan's or bat's) starts a new one.",
          },
          {
            match: 'out := make([][]string, 0, len(groups))',
            note: 'room for every pile',
            tone: 'pink',
            role: 'setup',
            why: 'We know there are 3 piles, so the answer list is sized once up front.',
          },
          {
            match: 'for _, v := range groups {',
            note: 'hand back every pile (any order)',
            tone: 'pink',
            role: 'loop',
            why: 'Go reads maps in random order, so the three piles may come back in any order.',
          },
          {
            match: 'out = append(out, v)',
            note: 'add this pile to the answer',
            tone: 'pink',
            role: 'push',
            why: 'Each pile keeps its words in arrival order: (eat, tea, ate), (tan, nat), (bat).',
          },
          {
            match: 'return out',
            note: 'three piles of anagrams',
            tone: 'pink',
            role: 'result',
            why: 'Three different keys, so three groups come back.',
          },
        ],
        cost: {
          time: 'n words of up to k letters, each tallied once → O(n·k)',
          space: 'one 26-slot key per pile plus the words → O(n·k)',
        },
      },
    },
  ],
};

export default spec;
