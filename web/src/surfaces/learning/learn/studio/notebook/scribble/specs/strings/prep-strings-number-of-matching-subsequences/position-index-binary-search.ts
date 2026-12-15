import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abcde", words = ["a", "bb", "acd", "ace"] → 3 (the reference example).
 * Trace of the position-index variant (instrumented Go):
 *   spot lists: a [0], b [1], c [2], d [3], e [4].
 *   a:   need a, first spot ≥ 0 → 0, next 1 → fits (1).
 *   bb:  need b, first ≥ 0 → 1, next 2; need b, first ≥ 2 → none (search runs off the end) → fails.
 *   acd: a ≥ 0 → 0, next 1; c ≥ 1 → 2, next 3; d ≥ 3 → 3, next 4 → fits (2).
 *   ace: a ≥ 0 → 0, next 1; c ≥ 1 → 2, next 3; e ≥ 3 → 4, next 5 → fits (3).
 *   return 3.
 * Every ribbon letter appears once here, so each halving search has a one-spot list;
 * the cost step shows why the search matters on long ribbons.
 */

const ribbon = ['a', 'b', 'c', 'd', 'e'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-number-of-matching-subsequences',
  solution: {
    approachId: 'position-index-binary-search',
    label: 'Position index binary search',
    file: 'variants/position-index-binary-search.go',
  },
  title: 'Matching Subsequences by spot lists',
  kicker: 'Write down where every letter sits, then let each card jump through the ribbon',
  steps: [
    {
      id: 'story',
      label: 'The letter ribbon',
      title: 'Which words hide inside the ribbon?',
      tone: 'teal',
      body: [
        'A ribbon reads [[teal|a b c d e]]. You hold four word cards: **a**, **bb**, **acd** and **ace**.',
        'A word hides in the ribbon if you can find its letters **in order**, left to right, skipping any letters you like. How many cards hide in it?',
      ],
      note: 'Skipping is fine. Going back to the left is not, and each ribbon letter is used once.',
      scene: {
        kind: 'story',
        headline: 'How many cards can you trace in order?',
        props: [
          { icon: 'scroll', label: 'Ribbon', sub: 'a b c d e', tone: 'teal', badge: '5' },
          {
            icon: 'cards',
            label: 'Word cards',
            sub: 'a  bb  acd  ace',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'trophy', label: 'Count', sub: 'cards that fit', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'trace', tone: 'faint', dashed: true },
          { from: 0, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'This time: list where each letter sits, then jump.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Waiting jars, or spot lists?',
      tone: 'pink',
      body: [
        'The main way reads the ribbon once while every card waits in a jar for its next letter.',
        'This way first writes a [[purple|spot list]] for each letter: where it sits on the ribbon. Then each card is checked on its own by **jumping**: from where you stand, find the first spot of the next letter that is not behind you.',
      ],
      note: 'Each jump is a halving search in one spot list, so a card never walks the ribbon letter by letter.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check many words',
        cards: [
          {
            title: 'Waiting jars',
            lines: ['cards wait by next letter', 'read the ribbon once', 'the main way'],
            value: 'O(|s| + W)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Spot lists',
            lines: [
              'list each letter’s spots',
              'each card jumps forward',
              'a halving search per jump',
            ],
            value: 'O(W log |s|)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'W = all card letters. Making the lists costs |s| more.',
      },
    },
    {
      id: 'spot-lists',
      label: 'The spot lists',
      title: 'Where does each letter sit?',
      tone: 'purple',
      body: [
        'Read the ribbon once, left to right. Each letter writes its **spot** (its index) at the end of its own list, so every list comes out [[purple|sorted]].',
        'On this ribbon every letter appears once, so each list holds just one spot.',
      ],
      note: 'On a ribbon like abacab, the list for a would be 0, 2, 4. Longer lists are where the halving search pays off.',
      scene: {
        kind: 'grid',
        headline: 'One spot list per letter',
        rowLabels: ['a', 'b', 'c', 'd', 'e'],
        colLabels: ['spot'],
        cells: [[''], [''], [''], [''], ['']],
        frames: [
          {
            hint: 'Five empty lists, one for each letter of the ribbon.',
          },
          {
            hint: 'Read a, b, c: a sits at 0, b at 1, c at 2.',
            values: [[0], [1], [2], [''], ['']],
            marks: [{ r: 0, c: 0, r2: 2, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Read d and e: d sits at 3, e at 4. Every list is ready.',
            values: [[0], [1], [2], [3], [4]],
            marks: [{ r: 3, c: 0, r2: 4, tone: 'purple', style: 'fill' }],
            board: [{ label: 'lists', value: 'built in one read' }],
          },
        ],
      },
    },
    {
      id: 'jump-a-bb',
      label: 'Cards a and bb',
      title: 'Jump to the first spot ahead',
      tone: 'blue',
      body: [
        '**next** is the first ribbon spot a card may still use. For each letter of the card, search its spot list for the first spot [[blue|≥ next]], then set next to one past it.',
        'If the search runs off the end of the list, there is no such letter ahead: the card [[red|fails]].',
      ],
      note: 'For bb the b list holds only spot 1. Nothing in it is ≥ 2, so the search lands past the end.',
      scene: {
        kind: 'array',
        headline: 'The ribbon s',
        rows: [{ label: 's', values: ribbon }],
        frames: [
          {
            hint: 'Card a: start with next = 0.',
            pointers: [{ at: 0, label: 'next', tone: 'blue' }],
            board: [
              { label: 'card', value: 'a' },
              { label: 'count', value: '0' },
            ],
          },
          {
            hint: 'Need a. Its list holds spot 0. First spot ≥ 0 is 0: next = 1. Card a fits!',
            pointers: [{ at: 1, label: 'next', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'card', value: 'a' },
              { label: 'need a', value: 'spot ≥ 0 → 0', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Card bb: next = 0 again. Need b: its list holds spot 1. First ≥ 0 is 1: next = 2.',
            pointers: [{ at: 2, label: 'next', tone: 'blue' }],
            marks: [{ from: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'card', value: 'bb' },
              { label: 'need b', value: 'spot ≥ 0 → 1', tone: 'blue' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 'Need b again. The b list holds only spot 1, and nothing in it is ≥ 2. bb fails.',
            pointers: [{ at: 2, label: 'next', tone: 'red' }],
            marks: [
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 2, to: 4, tone: 'red', style: 'bracket' },
            ],
            board: [
              { label: 'card', value: 'bb' },
              { label: 'need b', value: 'spot ≥ 2 → none', tone: 'red' },
              { label: 'count', value: '1' },
            ],
            say: { text: 'no second b ahead → bb does not fit', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'jump-acd-ace',
      label: 'Cards acd and ace',
      title: 'Jumps skip the letters in between',
      tone: 'green',
      body: [
        'Each card starts over at next = 0. A jump goes straight to the needed letter: from a to c, the [[orange|b]] is skipped without being looked at.',
        'Both acd and ace find every letter ahead of them.',
      ],
      note: 'Cards never share a cursor here: each one is checked from scratch.',
      scene: {
        kind: 'array',
        headline: 'The ribbon s',
        rows: [{ label: 's', values: ribbon }],
        frames: [
          {
            hint: 'Card acd: next = 0. Need a: first spot ≥ 0 is 0. next = 1.',
            pointers: [{ at: 1, label: 'next', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'card', value: 'acd' },
              { label: 'need a', value: 'spot ≥ 0 → 0', tone: 'blue' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 'Need c: first spot ≥ 1 is 2. The jump skips the b. next = 3.',
            pointers: [{ at: 3, label: 'next', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            hops: [{ from: 0, to: 2, tone: 'green' }],
            board: [
              { label: 'card', value: 'acd' },
              { label: 'need c', value: 'spot ≥ 1 → 2', tone: 'blue' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 'Need d: first spot ≥ 3 is 3. next = 4. acd fits! count = 2.',
            pointers: [{ at: 4, label: 'next', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ from: 2, to: 3, tone: 'green' }],
            board: [
              { label: 'card', value: 'acd' },
              { label: 'need d', value: 'spot ≥ 3 → 3', tone: 'blue' },
              { label: 'count', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Card ace: start over at next = 0. Need a: spot 0. next = 1.',
            pointers: [{ at: 1, label: 'next', tone: 'blue' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'card', value: 'ace' },
              { label: 'need a', value: 'spot ≥ 0 → 0', tone: 'blue' },
              { label: 'count', value: '2' },
            ],
          },
          {
            hint: 'Need c: first spot ≥ 1 is 2. next = 3.',
            pointers: [{ at: 3, label: 'next', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            hops: [{ from: 0, to: 2, tone: 'green' }],
            board: [
              { label: 'card', value: 'ace' },
              { label: 'need c', value: 'spot ≥ 1 → 2', tone: 'blue' },
              { label: 'count', value: '2' },
            ],
          },
          {
            hint: 'Need e: first spot ≥ 3 is 4, skipping the d. next = 5. ace fits! count = 3.',
            pointers: [{ at: 5, label: 'next', tone: 'blue' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green' }],
            board: [
              { label: 'card', value: 'ace' },
              { label: 'need e', value: 'spot ≥ 3 → 4', tone: 'blue' },
              { label: 'count', value: '3', tone: 'green' },
            ],
            say: { text: 'next = 5: one past the ribbon’s end', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three cards hide in the ribbon',
      tone: 'pink',
      body: [
        'Cards **a**, **acd** and **ace** found every letter ahead of them. Card **bb** found no second b after spot 1.',
        'So the answer is [[pink|3]].',
      ],
      note: 'Answer: 3. A word listed twice is checked twice: each copy is its own card.',
      scene: {
        kind: 'array',
        headline: 'Which cards made it',
        showIndex: false,
        rows: [
          { label: 'card', values: ['a', 'bb', 'acd', 'ace'] },
          { label: 'fits?', values: ['yes', 'no', 'yes', 'yes'] },
        ],
        frames: [
          {
            hint: 'Three yes, one no: the answer is 3.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'red', style: 'cross' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '3', tone: 'pink' }],
            say: { text: 'one jump per card letter ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many peeks',
      title: 'A halving search per letter',
      tone: 'purple',
      body: [
        'Each jump halves its spot list until one spot is left, so it costs about **log** of the list’s length in peeks. Here every list had one spot: one peek each.',
        'The jars need no searching at all, so they are a little faster. Spot lists shine when the ribbon stays the same and [[purple|new cards keep arriving]]: the lists are built only once.',
      ],
      note: 'Halving a list of a million spots takes only about 20 peeks.',
      scene: {
        kind: 'growth',
        headline: 'Peeks for one jump',
        rows: [
          { left: '1 spot', right: '1 peek' },
          { left: '1,000 spots', right: 'about 10 peeks' },
          { left: '1,000,000', right: 'about 20 peeks' },
        ],
        mood: 'happy',
        footer: 'Total: |s| to build the lists, then W jumps.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'positions holds the spot lists. The outer loop takes one card at a time; nextIndex is next, and sort.SearchInts is the halving search for the first spot ≥ next.',
      ],
      note: 'SearchInts returns len(indices) when every spot is smaller: that is the “ran off the end” case.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport "sort"\n\nfunc numMatchingSubseq(s string, words []string) int {\n\tpositions := make([][]int, 256)\n\tfor index := 0; index < len(s); index++ {\n\t\tcharacter := s[index]\n\t\tpositions[character] = append(positions[character], index)\n\t}\n\tmatched := 0\n\tfor _, word := range words {\n\t\tnextIndex := 0\n\t\tisSubsequence := true\n\t\tfor index := 0; index < len(word); index++ {\n\t\t\tindices := positions[word[index]]\n\t\t\tposition := sort.SearchInts(indices, nextIndex)\n\t\t\tif position == len(indices) {\n\t\t\t\tisSubsequence = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tnextIndex = indices[position] + 1\n\t\t}\n\t\tif isSubsequence {\n\t\t\tmatched++\n\t\t}\n\t}\n\treturn matched\n}',
        notes: [
          {
            match: 'import "sort"',
            note: 'the halving search lives here',
            tone: 'purple',
            role: 'setup',
            why: 'sort.SearchInts gives the binary search, so no hand-written halving loop is needed.',
          },
          {
            match: 'positions := make([][]int, 256)',
            note: 'one spot list per byte',
            tone: 'purple',
            role: 'setup',
            why: 'The ribbon is indexed once, so every word can jump to its letters instead of rescanning s.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'read the ribbon once',
            tone: 'purple',
            role: 'loop',
            why: 'One pass over abcde builds every list.',
          },
          {
            match: 'character := s[index]',
            note: 'the letter at this spot',
            tone: 'purple',
            role: 'lookup',
            why: 'Its byte value picks which list to write into.',
          },
          {
            match: 'positions[character] = append(positions[character], index)',
            note: 'write down where this letter sits',
            tone: 'purple',
            role: 'push',
            why: 'Spots are added left to right, so each list is already sorted for the halving search.',
          },
          {
            match: 'matched := 0',
            note: 'cards that fit',
            tone: 'green',
            role: 'setup',
            why: 'Counts the words that are subsequences of the ribbon.',
          },
          {
            match: 'for _, word := range words',
            note: 'check each card on its own',
            tone: 'orange',
            role: 'loop',
            why: 'Each word costs about its length × log(n), not a whole ribbon scan.',
          },
          {
            match: 'nextIndex := 0',
            note: 'start at the front of the ribbon',
            tone: 'blue',
            role: 'setup',
            why: 'The next letter must sit at or after this spot.',
          },
          {
            match: 'isSubsequence := true',
            note: 'fits until a letter is missing',
            tone: 'green',
            role: 'setup',
            why: 'Flipped to false as soon as one letter cannot be found.',
          },
          {
            match: 'for index := 0; index < len(word); index++',
            note: 'each letter of the card',
            tone: 'orange',
            role: 'loop',
            why: 'Letters must be found in order: a, then c, then e.',
          },
          {
            match: 'indices := positions[word[index]]',
            note: 'the needed letter’s spot list',
            tone: 'purple',
            role: 'lookup',
            why: 'Only this letter’s spots matter; every other letter is ignored.',
          },
          {
            match: 'position := sort.SearchInts(indices, nextIndex)',
            note: 'first spot ≥ next, by halving',
            tone: 'blue',
            role: 'lookup',
            why: 'Binary search finds the earliest usable spot in log time, so long ribbons stay fast.',
          },
          {
            match: 'if position == len(indices)',
            note: 'ran off the end: card fails',
            tone: 'red',
            role: 'compare',
            why: 'bb’s second b needs a spot ≥ 2, and b only sits at 1.',
          },
          {
            match: 'isSubsequence = false',
            note: 'this card does not fit',
            tone: 'red',
            role: 'update',
            why: 'Remembered so the card is not counted.',
          },
          {
            match: 'break',
            note: 'stop checking this card',
            tone: 'red',
            role: 'guard',
            why: 'One missing letter is enough.',
          },
          {
            match: 'nextIndex = indices[position] + 1',
            note: 'jump just past that spot',
            tone: 'blue',
            role: 'move',
            why: 'The next letter must come strictly later: after c at 2, e must be found at 3 or later.',
          },
          {
            match: 'if isSubsequence',
            note: 'every letter found?',
            tone: 'green',
            role: 'branch',
            why: 'Only cards with no missing letter count.',
          },
          {
            match: 'matched++',
            note: 'every letter found: count it',
            tone: 'green',
            role: 'update',
            why: 'a, acd and ace fit.',
          },
          {
            match: 'return matched',
            note: 'answer: 3',
            tone: 'green',
            role: 'result',
            why: 'Three of the four cards fit in abcde.',
          },
        ],
        cost: {
          time: 'one read + a halving search per letter → O(|s| + W log |s|)',
          space: 'every spot of s, in 256 lists → O(|s| + 256)',
        },
      },
    },
  ],
};

export default spec;
