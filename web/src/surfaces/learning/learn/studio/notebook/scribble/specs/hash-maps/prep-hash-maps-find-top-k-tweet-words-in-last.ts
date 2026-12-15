import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: tweets (word, time) cat 1, cat 2, sun 4, dog 5, sun 6, ant 7, dog 8,
 * sun 9, ant 10, cat 11; now = 10, window = 6, k = 2 → [sun, ant].
 * Trace from the catalog solution (Go's skip test: time > now || now − time > window):
 *   cat 1 skip (10 − 1 = 9 > 6), cat 2 skip (8 > 6)
 *   sun 4 keep (10 − 4 = 6, not > 6) {sun: 1}
 *   dog 5 {sun: 1, dog: 1}   sun 6 {sun: 2, dog: 1}   ant 7 {.., ant: 1}
 *   dog 8 {sun: 2, dog: 2, ant: 1}   sun 9 {sun: 3, ..}   ant 10 {sun: 3, dog: 2, ant: 2}
 *   cat 11 skip (11 > now)
 *   sorted (count desc, word asc): sun 3, ant 2, dog 2 → first 2: [sun, ant].
 * Counting every tweet instead gives cat 3, sun 3, ant 2, dog 2 → [cat, sun] (wrong).
 * Go's sort.Slice sees a total order (distinct words), so it agrees: [sun ant];
 * k = 9 is clamped to 3 → [sun ant dog] (checked by running the Go reference).
 */

const words = ['cat', 'cat', 'sun', 'dog', 'sun', 'ant', 'dog', 'sun', 'ant', 'cat'];
const times = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11];
const kept = ['sun', 'dog', 'sun', 'ant', 'dog', 'sun', 'ant'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-top-k-tweet-words-in-last',
  title: 'How Top K Recent Tweet Words works',
  kicker: 'A wall of one-word tweets, a clock, and a window that hides the rest',
  steps: [
    {
      id: 'story',
      label: 'The tweet wall',
      title: 'What is everyone talking about now?',
      tone: 'teal',
      body: [
        'Ten one-word tweets arrive, each stamped with a minute: cat 1, cat 2, sun 4, dog 5, sun 6, ant 7, dog 8, sun 9, ant 10, cat 11.',
        'It is minute **10**. Look back **6** minutes and find the **k = 2** words tweeted most. Ties go in A-to-Z order.',
      ],
      note: 'The window is minutes 10 − 6 = 4 up to 10, both ends included.',
      scene: {
        kind: 'story',
        headline: 'Top 2 words in the last 6 minutes',
        props: [
          { icon: 'phone', label: 'Ten tweets', sub: 'one word each', tone: 'orange', badge: '10' },
          { icon: 'clock', label: 'Now = 10', sub: 'look back 6', tone: 'blue' },
          { icon: 'trophy', label: 'Top 2 words', sub: 'ties: A to Z', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'keep recent', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count, rank', tone: 'faint', dashed: true },
        ],
        footer: 'Old tweets and tweets from the future do not count.',
      },
    },
    {
      id: 'two-ways',
      label: 'Why a window?',
      title: 'Counting every tweet gives the wrong top 2',
      tone: 'red',
      body: [
        'Count **all** ten tweets and cat ties sun with 3 each. cat wins the A-to-Z tie, so you get cat and sun.',
        'But two of those cats are too old and one is from the future. Inside the window, cat was **never** tweeted.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Count which tweets?',
        cards: [
          {
            title: 'All tweets',
            lines: ['cat 3, sun 3', 'ant 2, dog 2', 'old cats sneak in'],
            value: 'cat, sun ✗',
            tone: 'red',
          },
          {
            title: 'Only the window',
            lines: ['sun 3', 'ant 2, dog 2', 'cat never shows'],
            value: 'sun, ant ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'So: filter by time first, then count.',
      },
    },
    {
      id: 'window',
      label: 'Filter by time',
      title: 'Keep only minutes 4 to 10',
      tone: 'blue',
      body: [
        'Check each tweet’s minute. Skip it if it is **after** now, or if it is **more than 6** minutes old.',
        'Exactly 6 minutes old is fine: sun at minute 4 stays.',
      ],
      scene: {
        kind: 'array',
        headline: 'now = 10, window = 6',
        showIndex: false,
        rows: [
          { label: 'word', values: words },
          { label: 'minute', values: times },
        ],
        frames: [
          {
            hint: 'Ten tweets in time order. The clock says minute 10.',
            pointers: [{ row: 1, at: 8, label: 'now', tone: 'blue' }],
            board: [
              { label: 'now', value: '10' },
              { label: 'window', value: '6' },
            ],
          },
          {
            hint: 'cat at 1 and cat at 2: 9 and 8 minutes old, more than 6. Skip.',
            pointers: [{ row: 1, at: 8, label: 'now', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'now − 1', value: '9 > 6' },
              { label: 'now − 2', value: '8 > 6' },
            ],
          },
          {
            hint: 'sun at 4: 10 − 4 = 6. Not more than 6, so it stays.',
            pointers: [{ row: 1, at: 2, label: 'edge', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'now − 4', value: '6, keep', tone: 'green' }],
          },
          {
            hint: 'Minutes 5 to 10 are all newer: every one of them stays.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 8, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 8, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'kept', value: '7 tweets', tone: 'green' }],
          },
          {
            hint: 'cat at 11 is after now: from the future. Skip.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 8, tone: 'green', style: 'fill' },
              { row: 0, from: 9, tone: 'red', style: 'cross' },
            ],
            pointers: [{ row: 1, at: 9, label: '11>10', tone: 'red' }],
            board: [{ label: 'kept', value: '7 tweets', tone: 'green' }],
            say: { text: 'all three cats fell outside the window', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Count the words',
      title: 'Tally the seven kept tweets',
      tone: 'purple',
      body: ['Each kept tweet adds one to its word on the [[purple|tally]].'],
      note: 'A Go map keeps no order. We write words left to right as they first show up.',
      scene: {
        kind: 'array',
        headline: 'Kept tweets onto the tally',
        showIndex: false,
        rows: [
          { label: 'kept', values: kept },
          { label: 'word', values: ['', '', ''] },
          { label: 'count', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Seven kept tweets. The tally is empty.',
          },
          {
            hint: 'sun, dog: one each.',
            values: [kept, ['sun', 'dog', ''], [1, 1, '']],
            marks: [{ row: 0, from: 0, to: 1, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'sun again makes 2. ant is new: 1.',
            values: [kept, ['sun', 'dog', 'ant'], [2, 1, 1]],
            marks: [{ row: 0, from: 2, to: 3, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'dog again makes 2. sun again makes 3.',
            values: [kept, ['sun', 'dog', 'ant'], [3, 2, 1]],
            marks: [{ row: 0, from: 4, to: 5, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'ant again makes 2. All seven counted.',
            values: [kept, ['sun', 'dog', 'ant'], [3, 2, 2]],
            marks: [
              { row: 0, from: 6, tone: 'purple', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            say: { text: '3 + 2 + 2 = 7 tweets', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'rank',
      label: 'Rank the words',
      title: 'Most tweets first, ties A to Z',
      tone: 'orange',
      body: [
        'Turn the tally into a list and **sort** it: more tweets first. When two words tie, the one earlier in the alphabet goes first.',
        'ant and dog both have 2. a comes before d, so [[orange|ant]] goes ahead.',
      ],
      note: 'The tie rule makes the answer the same every run, even though Go reads the map in random order.',
      scene: {
        kind: 'array',
        headline: 'The word list, sorted',
        rows: [
          { label: 'word', values: ['sun', 'dog', 'ant'] },
          { label: 'count', values: [3, 2, 2] },
        ],
        frames: [
          {
            hint: 'The list straight from the tally, in no useful order.',
            board: [{ label: 'k', value: '2' }],
          },
          {
            hint: 'sun has the most: 3. ant and dog tie at 2: ant first, by the alphabet.',
            fresh: true,
            values: [
              ['sun', 'ant', 'dog'],
              [3, 2, 2],
            ],
            marks: [{ row: 1, from: 1, to: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'tie', value: 'ant < dog', tone: 'orange' },
            ],
          },
          {
            hint: 'Take the first k = 2 words. dog just misses out.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'k', value: '2' },
              { label: 'res', value: '[sun, ant]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Right now: sun and ant',
      tone: 'green',
      body: [
        'In the last 6 minutes, sun was tweeted 3 times, ant and dog twice each. ant beats dog on the alphabet.',
        'cat had three tweets in all, but **none** inside the window.',
      ],
      note: 'Answer: [sun, ant]. With k = 9 you would get all three words: [sun, ant, dog].',
      scene: {
        kind: 'array',
        headline: 'Top 2 words, minutes 4 to 10',
        showIndex: false,
        rows: [
          { label: 'top 2', values: ['sun', 'ant'] },
          { label: 'count', values: [3, 2] },
        ],
        frames: [
          {
            hint: 'sun with 3, then ant with 2 (dog also has 2, but d comes after a).',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '[sun, ant]', tone: 'green' }],
            say: { text: 'filter, count, rank: in that order', tone: 'green' },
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
        'The first loop is the time filter and the tally together. items is the word list, sort.Slice ranks it, and the last loop copies out the first k words.',
      ],
      note: 'If fewer than k words are in the window, k shrinks and you get them all.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Tweet struct {\n\tWord string\n\tTime int\n}\n\ntype wordFreq struct {\n\tword string\n\tcnt  int\n}\n\nfunc findTopKTweetWordsInLast(tweets []Tweet, now int, window int, k int) []string {\n\tcounts := make(map[string]int)\n\tfor _, tw := range tweets {\n\t\tif tw.Time > now || now-tw.Time > window {\n\t\t\tcontinue\n\t\t}\n\t\tcounts[tw.Word]++\n\t}\n\titems := make([]wordFreq, 0, len(counts))\n\tfor word, cnt := range counts {\n\t\titems = append(items, wordFreq{word, cnt})\n\t}\n\tsort.Slice(items, func(i, j int) bool {\n\t\tif items[i].cnt != items[j].cnt {\n\t\t\treturn items[i].cnt > items[j].cnt\n\t\t}\n\t\treturn items[i].word < items[j].word\n\t})\n\tif k > len(items) {\n\t\tk = len(items)\n\t}\n\tres := make([]string, k)\n\tfor i := 0; i < k; i++ {\n\t\tres[i] = items[i].word\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'counts := make(map[string]int)',
            note: 'the word tally, empty',
            tone: 'purple',
            role: 'setup',
            why: 'A map gives each word one line found instantly, so the tally takes one pass.',
          },
          {
            match: 'for _, tw := range tweets',
            note: 'look at every tweet once',
            tone: 'blue',
            role: 'loop',
            why: 'Filtering and counting happen in the same pass over the ten tweets.',
          },
          {
            match: 'if tw.Time > now || now-tw.Time > window',
            note: 'from the future, or too old: skip',
            tone: 'blue',
            role: 'compare',
            why: 'Filter first, then count: the old cats at minutes 1 and 2 and the cat at 11 must never be tallied.',
          },
          {
            match: 'continue',
            note: 'not in the window: next tweet',
            tone: 'blue',
            role: 'guard',
            why: 'Skipped tweets leave the tally untouched, so cat never shows up.',
          },
          {
            match: 'counts[tw.Word]++',
            note: 'tally a word inside the window',
            tone: 'purple',
            role: 'update',
            why: 'A new word reads 0 first, so ant needs no special case; the tally ends sun 3, dog 2, ant 2.',
          },
          {
            match: 'items := make([]wordFreq, 0, len(counts))',
            note: 'an empty list, room for every word',
            tone: 'orange',
            role: 'setup',
            why: 'Maps cannot be sorted, so the words move into a list that can.',
          },
          {
            match: 'for word, cnt := range counts',
            note: 'each line of the tally',
            tone: 'orange',
            role: 'loop',
            why: 'Map order is random, so this list comes out in no useful order yet.',
          },
          {
            match: 'items = append(items, wordFreq{word, cnt})',
            note: 'tally → list (map order is random)',
            tone: 'orange',
            role: 'push',
            why: 'Each word keeps its count beside it so the sort can rank by both.',
          },
          {
            match: 'sort.Slice(items, func(i, j int) bool',
            note: 'rank the words',
            tone: 'orange',
            role: 'sort',
            why: 'One sort with a two-part rule gives a fixed order, whatever order the map handed out.',
          },
          {
            match: 'if items[i].cnt != items[j].cnt',
            note: 'different counts?',
            tone: 'orange',
            role: 'compare',
            why: 'Count decides first; the alphabet only matters for ties.',
          },
          {
            match: 'return items[i].cnt > items[j].cnt',
            note: 'more tweets goes first',
            tone: 'orange',
            role: 'result',
            why: 'sun with 3 jumps ahead of ant and dog with 2.',
          },
          {
            match: 'return items[i].word < items[j].word',
            note: 'a tie: A to Z',
            tone: 'orange',
            role: 'result',
            why: 'ant and dog both have 2; a comes before d, so ant ranks higher and the answer is stable.',
          },
          {
            match: 'if k > len(items)',
            note: 'fewer words than k: take them all',
            tone: 'pink',
            role: 'guard',
            why: 'Asking for more words than were tweeted would read past the end of the list.',
          },
          {
            match: 'k = len(items)',
            note: 'shrink k to the word count',
            tone: 'pink',
            role: 'update',
            why: 'Then the copy below never runs off the end.',
          },
          {
            match: 'res := make([]string, k)',
            note: 'k empty answer slots',
            tone: 'green',
            role: 'setup',
            why: 'The answer has exactly k words, so the slots are made up front.',
          },
          {
            match: 'for i := 0; i < k; i++',
            note: 'the first k ranked words',
            tone: 'green',
            role: 'loop',
            why: 'After sorting, the top k are simply the first k: sun, ant.',
          },
          {
            match: 'res[i] = items[i].word',
            note: 'copy out the top k words',
            tone: 'green',
            role: 'store',
            why: 'Only the words go back; counts were just for ranking.',
          },
          {
            match: 'return res',
            note: 'right now: sun and ant',
            tone: 'green',
            role: 'result',
            why: 'dog also has 2, but d comes after a, so it just misses out.',
          },
        ],
        cost: {
          time: 'filter + tally O(n), then sort m words O(m log m)',
          space: 'the tally and the list of m words → O(m)',
        },
      },
    },
  ],
};

export default spec;
