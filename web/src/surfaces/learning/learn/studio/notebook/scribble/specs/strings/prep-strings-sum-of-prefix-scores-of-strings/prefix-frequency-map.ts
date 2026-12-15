import type { SpecCell, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: words = ["abc", "ab", "bc", "b"] → [5, 4, 3, 2] (same as the main explainer).
 * Instrumented trace of the Go alternate (prefix counts kept in a map):
 *   fill:  abc → a 1, ab 1, abc 1;  ab → a 2, ab 2;  bc → b 1, bc 1;  b → b 2
 *   sheet: a 2, ab 2, abc 1, b 2, bc 1
 *   score: abc = 2 + 2 + 1 = 5;  ab = 2 + 2 = 4;  bc = 2 + 1 = 3;  b = 2
 * A word of length L files keys of length 1 … L, so the map reads 1 + 2 + … + L letters.
 */

const starts: SpecCell[] = ['a', 'ab', 'abc', 'b', 'bc'];
const sheet = (counts: SpecCell[]): SpecCell[][] => [starts, counts];
const FINAL: SpecCell[] = [2, 2, 1, 2, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-sum-of-prefix-scores-of-strings',
  solution: {
    approachId: 'prefix-frequency-map',
    label: 'Prefix frequency map',
    file: 'variants/prefix-frequency-map.go',
  },
  title: 'Prefix Scores with a tally sheet',
  kicker: 'Write every start on a tally sheet, then add up each word’s starts',
  steps: [
    {
      id: 'story',
      label: 'The word cards',
      title: 'Score every word by its starts',
      tone: 'teal',
      body: [
        'Four word cards: **abc, ab, bc, b**. Each word has starts (prefixes): abc starts with a, ab and abc.',
        'A start’s points = how many of the four words begin with it. A word’s [[pink|score]] adds up the points of all its starts. Find every word’s score.',
      ],
      note: 'A word counts as a start of itself: ab begins with ab.',
      scene: {
        kind: 'story',
        headline: 'Each word’s score?',
        props: [
          { icon: 'cards', label: 'Four words', sub: 'abc ab bc b', tone: 'orange', badge: '4' },
          { icon: 'letters', label: 'Every start', sub: 'a, ab, abc …', tone: 'blue' },
          { icon: 'scroll', label: 'Scores', sub: 'one per word', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'add up', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep a tally sheet of every start, no tree.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A letter tree, or a tally sheet?',
      tone: 'pink',
      body: [
        'The main way grows a **letter tree** (a trie): one node per start, and each node keeps a tally of how many words walked through it.',
        'This way skips the tree. It writes each start itself — a, ab, abc — as a key on a [[orange|tally sheet]] (a map), adds 1 for every word with that start, then adds up each word’s tallies.',
      ],
      note: 'Same tallies, same answer. The price: every key is a whole string the map must read.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the tallies',
        cards: [
          {
            title: 'Letter tree',
            lines: ['one node per start', 'tally as words pass', 'the main way'],
            value: 'O(letters)',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Tally sheet',
            lines: ['every start is a key', 'the map counts each key', 'sum each word’s keys'],
            value: 'O(Σ len²)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally sheet.',
      },
    },
    {
      id: 'keys',
      label: 'Every start a key',
      title: 'Cut a word into its starts',
      tone: 'orange',
      body: [
        'word[:length] means “the first length letters”. For abc the loop cuts three keys: [[orange|a]], [[orange|ab]] and [[orange|abc]].',
        'Cutting is free in Go — a key is just a view of the same word. But to file a key, the map has to **read every letter** of it.',
      ],
      note: 'Longer starts are longer keys: 1 letter, then 2, then 3.',
      scene: {
        kind: 'array',
        headline: 'The three keys of abc',
        rows: [{ label: 'word', values: ['a', 'b', 'c'] }],
        frames: [
          {
            hint: 'length = 1: word[:1] is “a”. The map reads 1 letter to file it.',
            marks: [{ from: 0, to: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'key', value: 'a', tone: 'orange' },
              { label: 'letters read', value: '1' },
            ],
          },
          {
            hint: 'length = 2: word[:2] is “ab”. The map reads 2 letters.',
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'key', value: 'ab', tone: 'orange' },
              { label: 'letters read', value: '1 + 2' },
            ],
          },
          {
            hint: 'length = 3: word[:3] is “abc”, the whole word. The map reads 3 letters.',
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'key', value: 'abc', tone: 'orange' },
              { label: 'letters read', value: '1 + 2 + 3 = 6' },
            ],
            say: { text: 'three keys from one 3-letter word', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Fill the sheet',
      title: 'Every key gets +1 per word',
      tone: 'blue',
      body: [
        'Take the words one by one. Cut each into its starts, and add [[orange|+1]] to each start’s count on the sheet.',
        'A start that is not on the sheet yet reads as **0**, so the first +1 makes it 1.',
      ],
      note: 'The sheet ends with 5 keys: the five different starts of these words.',
      scene: {
        kind: 'array',
        headline: 'The tally sheet: start → count',
        showIndex: false,
        rows: [
          { label: 'start', values: starts },
          { label: 'count', values: [0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Nothing counted yet: every start still reads 0.',
            board: [{ label: 'words', value: 'abc ab bc b' }],
          },
          {
            hint: 'Word abc cuts a, ab, abc: each of those keys gets +1.',
            values: sheet([1, 1, 1, 0, 0]),
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'word', value: 'abc', tone: 'orange' },
              { label: 'keys', value: 'a ab abc' },
            ],
          },
          {
            hint: 'Word ab cuts a, ab: both go up to 2.',
            values: sheet([2, 2, 1, 0, 0]),
            marks: [{ row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'word', value: 'ab', tone: 'orange' },
              { label: 'keys', value: 'a ab' },
            ],
          },
          {
            hint: 'Word bc cuts b, bc: two new keys, each up to 1.',
            values: sheet([2, 2, 1, 1, 1]),
            marks: [{ row: 1, from: 3, to: 4, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'word', value: 'bc', tone: 'orange' },
              { label: 'keys', value: 'b bc' },
            ],
          },
          {
            hint: 'Word b cuts just b: it goes up to 2. The sheet is done.',
            values: sheet(FINAL),
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'word', value: 'b', tone: 'orange' },
              { label: 'keys', value: 'b' },
            ],
            say: { text: 'count = how many words begin with that start', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'score',
      label: 'Add up the scores',
      title: 'Look up each word’s starts again',
      tone: 'green',
      body: [
        'Second pass: cut each word into its starts once more, look each one up on the finished sheet, and add the counts. That sum is the word’s [[green|score]].',
      ],
      note: 'No recounting: every count was filled in once, in the first pass.',
      scene: {
        kind: 'array',
        headline: 'Sum the counts of a word’s starts',
        showIndex: false,
        rows: [
          { label: 'start', values: starts },
          { label: 'count', values: FINAL },
        ],
        frames: [
          {
            hint: 'The finished sheet. Every count is that start’s points.',
            board: [{ label: 'words', value: 'abc ab bc b' }],
          },
          {
            hint: 'abc looks up a (2), ab (2), abc (1). Score 2 + 2 + 1 = 5.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'scores', items: ['5'] },
            board: [
              { label: 'word', value: 'abc' },
              { label: 'score', value: '2 + 2 + 1 = 5', tone: 'green' },
            ],
          },
          {
            hint: 'ab looks up a (2), ab (2). Score 2 + 2 = 4.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'scores', items: ['5', '4'] },
            board: [
              { label: 'word', value: 'ab' },
              { label: 'score', value: '2 + 2 = 4', tone: 'green' },
            ],
          },
          {
            hint: 'bc looks up b (2), bc (1). Score 2 + 1 = 3.',
            marks: [
              { row: 0, from: 3, to: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'scores', items: ['5', '4', '3'] },
            board: [
              { label: 'word', value: 'bc' },
              { label: 'score', value: '2 + 1 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'b looks up just b (2). Score 2.',
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'scores', items: ['5', '4', '3', '2'] },
            board: [
              { label: 'word', value: 'b' },
              { label: 'score', value: '2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four words, four scores',
      tone: 'pink',
      body: [
        'Scores come out in the same order as the words: abc 5, ab 4, bc 3, b 2.',
        'The long word abc scores most: it has the most starts, and its first two starts are shared with ab.',
      ],
      note: 'Answer: [5, 4, 3, 2] — the same as the letter tree gives.',
      scene: {
        kind: 'array',
        headline: 'One score per word',
        rows: [
          { label: 'word', values: ['abc', 'ab', 'bc', 'b'] },
          { label: 'score', values: [5, 4, 3, 2] },
        ],
        frames: [
          {
            hint: 'Each score is the sum of the sheet counts of that word’s starts.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '[5, 4, 3, 2]', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Long words',
      title: 'Long words make long keys',
      tone: 'purple',
      body: [
        'A word with L letters files L keys, of lengths 1, 2, … L. Reading them costs 1 + 2 + … + L letters, about L × L ÷ 2 — the [[purple|squared length]] in the cost.',
        'For short words like ours that is nothing. For very long words the letter tree wins: it takes one step per letter.',
      ],
      note: 'Memory stays small: the keys are views of the words themselves, so no letters are copied.',
      scene: {
        kind: 'growth',
        headline: 'Letters read to file one word’s keys',
        rows: [
          { left: 'abc (3)', right: '1 + 2 + 3 = 6' },
          { left: '10 letters', right: '55 letters read' },
          { left: '100 letters', right: '5,050 letters read' },
        ],
        mood: 'worried',
        footer: 'The letter tree takes 3, 10 or 100 steps for the same words.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'prefixCounts is the tally sheet. The first loop cuts every start with word[:length] and adds 1; the second loop cuts the same starts again and adds up their counts.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc sumPrefixScores(words []string) []int {\n\tprefixCounts := make(map[string]int)\n\tfor _, word := range words {\n\t\tfor length := 1; length <= len(word); length++ {\n\t\t\tprefixCounts[word[:length]]++\n\t\t}\n\t}\n\tscores := make([]int, len(words))\n\tfor index, word := range words {\n\t\tfor length := 1; length <= len(word); length++ {\n\t\t\tscores[index] += prefixCounts[word[:length]]\n\t\t}\n\t}\n\treturn scores\n}',
        notes: [
          {
            match: 'prefixCounts := make(map[string]int)',
            note: 'the tally sheet: start → count',
            tone: 'orange',
            role: 'setup',
            why: 'A map keyed by whole starts replaces the trie. Simpler, but every key is a fresh string to hash.',
          },
          {
            match: 'for _, word := range words',
            note: 'first pass: fill the sheet',
            tone: 'blue',
            role: 'loop',
            why: 'Every word must be counted before any score is read, so filling and scoring are two passes.',
          },
          {
            match: 'for length := 1; length <= len(word); length++',
            note: 'every start of this word',
            tone: 'blue',
            role: 'loop',
            why: 'abc has three starts: a, ab, abc.',
          },
          {
            match: 'prefixCounts[word[:length]]++',
            note: 'cut a start, add 1 to its count',
            tone: 'orange',
            role: 'update',
            why: 'Hashing a start reads all its letters, so a word of length L costs 1 + 2 + … + L, where a trie costs L.',
          },
          {
            match: 'scores := make([]int, len(words))',
            note: 'one score per word',
            tone: 'pink',
            role: 'setup',
            why: 'Scores line up with the words by index.',
          },
          {
            match: 'for index, word := range words',
            note: 'second pass: one word at a time',
            tone: 'green',
            role: 'loop',
            why: 'Now the sheet is complete, so each start’s count is final.',
          },
          {
            match: 'for length := 1; length <= len(word); length++',
            note: 'every start again',
            tone: 'green',
            role: 'loop',
            why: 'A word’s score is the sum over all its starts.',
          },
          {
            match: 'scores[index] += prefixCounts[word[:length]]',
            note: 'add this start’s points',
            tone: 'green',
            role: 'lookup',
            why: 'abc = a 2 + ab 2 + abc 1 = 5.',
          },
          {
            match: 'return scores',
            note: 'scores in the words’ order',
            tone: 'pink',
            role: 'result',
            why: '[5, 4, 3, 2].',
          },
        ],
        cost: {
          time: 'every start of every word is read → O(Σ |word|²)',
          space: 'one entry per start, P = all letters → O(P + n)',
        },
      },
    },
  ],
};

export default spec;
