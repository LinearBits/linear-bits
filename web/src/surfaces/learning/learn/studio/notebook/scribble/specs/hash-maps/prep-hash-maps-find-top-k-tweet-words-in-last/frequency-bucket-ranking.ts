import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): tweets (word, time) cat 1, cat 2, sun 4, dog 5, sun 6,
 * ant 7, dog 8, sun 9, ant 10, cat 11; now = 10, window = 6, k = 2 → [sun, ant].
 * Trace of the bucket variant (instrumented Go):
 *   skip cat 1, cat 2 (time < 4); keep minutes 4..10 → {sun: 3, dog: 2, ant: 2};
 *   skip cat 11 (time > 10).
 *   buckets has len(tweets) + 1 = 11 shelves (0..10). Map order is random; one run
 *   dropped sun → shelf 3, dog → shelf 2, ant → shelf 2, giving shelf 2 = [dog, ant].
 *   read shelves 10..4: empty. shelf 3: sort [sun], take sun → [sun].
 *   shelf 2: sort → [ant, dog], take ant → [sun, ant] = k words → return.
 *   (k = 9 → shelf 2 gives ant, dog, shelf 1 empty → [sun, ant, dog].)
 */

const words = ['cat', 'cat', 'sun', 'dog', 'sun', 'ant', 'dog', 'sun', 'ant', 'cat'];
const times = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11];
const shelves = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const empty = ['', '', '', '', '', '', '', '', '', '', ''];
const top = ['', '', 'dog', 'sun', '', '', '', '', '', '', ''];
const under = ['', '', 'ant', '', '', '', '', '', '', '', ''];
const tally = [
  { label: 'sun', value: '3' },
  { label: 'dog', value: '2' },
  { label: 'ant', value: '2' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-top-k-tweet-words-in-last',
  solution: {
    approachId: 'frequency-bucket-ranking',
    label: 'Frequency bucket ranking',
    file: 'variants/frequency-bucket-ranking.go',
  },
  title: 'Top K Tweet Words by count shelves',
  kicker: 'Put every word on the shelf for its count, then read from the top shelf down',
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
          { from: 1, to: 2, label: 'count, shelve', tone: 'faint', dashed: true },
        ],
        footer: 'This time: put each word on the shelf for its count.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort the whole list, or use shelves?',
      tone: 'pink',
      body: [
        'The main way keeps the tweets inside the window, tallies the words, then **sorts the whole word list**: more tweets first, ties A to Z.',
        'This way puts each word on a [[purple|shelf numbered by its count]], then reads the shelves from the top down. Only words sharing a shelf, a tie, still need sorting.',
      ],
      note: 'If every word ties, they all share one shelf and that sort costs as much as the main way’s. Same answer either way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to rank the words',
        cards: [
          {
            title: 'Sort the list',
            lines: ['filter, then tally', 'sort: count, then A to Z', 'the main way'],
            value: 'sorts all',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Count shelves',
            lines: ['a shelf for every count', 'read top shelf down', 'sort ties on a shelf'],
            value: 'sorts ties',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the shelves.',
      },
    },
    {
      id: 'key-idea',
      label: 'A shelf per count',
      title: 'The shelf number is the count',
      tone: 'purple',
      body: [
        'There are 10 tweets, so no word can be tweeted more than 10 times. Build shelves numbered [[purple|0 to 10]], one for every possible count.',
        'A word tweeted 3 times goes on shelf 3. Then the **higher** the shelf, the more popular the word. Reading from the top shelf down hands out words in rank order.',
      ],
      note: 'Shelf 0 is never read: a word with 0 tweets in the window is not in the tally at all.',
      scene: {
        kind: 'array',
        headline: 'Eleven shelves for ten tweets',
        showIndex: false,
        rows: [
          { label: 'shelf', values: shelves },
          { label: 'words', values: empty },
        ],
        frames: [
          {
            hint: 'Ten tweets, so a count is somewhere from 0 to 10. One shelf for each.',
            marks: [{ row: 0, from: 0, to: 10, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'shelves', value: 'len(tweets) + 1 = 11', tone: 'purple' }],
          },
          {
            hint: 'A word tweeted 3 times sits on shelf 3. More tweets = a higher shelf.',
            marks: [{ row: 0, from: 3, tone: 'purple', style: 'ring' }],
            pointers: [{ row: 1, at: 3, label: '3 ×', tone: 'purple' }],
          },
          {
            hint: 'Read from shelf 10 down to shelf 1: the most-tweeted words come out first.',
            hops: [{ row: 0, from: 10, to: 1, tone: 'green', label: 'read' }],
            marks: [{ row: 0, from: 0, tone: 'faint', style: 'cross' }],
            say: { text: 'top shelf first, no big sort needed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Filter and tally',
      title: 'Count only minutes 4 to 10',
      tone: 'blue',
      body: [
        'Same first pass as the main way. Skip a tweet if its minute is **before** 10 − 6 = 4, or **after** now. Every other tweet adds one to its word’s tally.',
        'Exactly minute 4 is fine: sun at 4 counts.',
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
              { label: 'window', value: '4 to 10' },
            ],
          },
          {
            hint: 'cat at 1 and cat at 2 are before minute 4: too old. Skip.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [{ label: 'too old', value: '1, 2 < 4', tone: 'red' }],
          },
          {
            hint: 'sun at 4 is right on the edge: 4 is not below 4, so it counts.',
            pointers: [{ row: 1, at: 2, label: 'edge', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'sun', value: '1' }],
          },
          {
            hint: 'dog 5, sun 6 and ant 7 are inside the window: tally them.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'sun', value: '2' },
              { label: 'dog', value: '1' },
              { label: 'ant', value: '1' },
            ],
          },
          {
            hint: 'dog 8, sun 9 and ant 10 are inside too: sun 3, dog 2, ant 2.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 8, tone: 'green', style: 'fill' },
            ],
            board: tally,
          },
          {
            hint: 'cat at 11 is after now: from the future. Skip. The tally is done.',
            pointers: [{ row: 1, at: 9, label: '11>10', tone: 'red' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, to: 8, tone: 'green', style: 'fill' },
              { row: 0, from: 9, tone: 'red', style: 'cross' },
            ],
            board: tally,
            say: { text: 'all three cats fell outside the window', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'shelve',
      label: 'Shelve the words',
      title: 'Each word goes on its count’s shelf',
      tone: 'orange',
      body: [
        'Walk the tally and put every word on the shelf with its count. sun has 3, so shelf 3. dog and ant have 2 each, so they [[orange|share shelf 2]].',
        'Go hands out map entries in a random order. Here sun came first, then dog, then ant. Another run might put ant before dog on shelf 2.',
      ],
      note: 'That random order is why a shelf with more than one word gets sorted before it is read.',
      scene: {
        kind: 'array',
        headline: 'Tally → shelves',
        showIndex: false,
        rows: [
          { label: 'shelf', values: shelves },
          { label: 'word', values: empty },
          { label: 'word', values: empty },
        ],
        frames: [
          {
            hint: 'Eleven empty shelves. The tally says sun 3, dog 2, ant 2.',
            board: tally,
          },
          {
            hint: 'sun has 3 tweets: onto shelf 3.',
            values: [shelves, ['', '', '', 'sun', '', '', '', '', '', '', ''], empty],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'ring' }],
            board: [{ label: 'sun', value: '3 → shelf 3', tone: 'orange' }],
          },
          {
            hint: 'dog has 2 tweets: onto shelf 2.',
            values: [shelves, top, empty],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
            board: [{ label: 'dog', value: '2 → shelf 2', tone: 'orange' }],
          },
          {
            hint: 'ant has 2 tweets too: it joins dog on shelf 2. That is a tie.',
            values: [shelves, top, under],
            marks: [
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'ant', value: '2 → shelf 2', tone: 'orange' }],
            say: { text: 'two words on one shelf: a tie', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'read',
      label: 'Read top down',
      title: 'Walk down the shelves, take k words',
      tone: 'green',
      body: [
        'Start at the top shelf, 10, and walk down. On each shelf, sort its words A to Z, then take them one by one into [[green|result]].',
        'The moment result holds **k = 2** words, stop. Nothing lower down is even looked at.',
      ],
      note: 'The loop also stops at shelf 1, so with a big k you just get every word in the window.',
      scene: {
        kind: 'array',
        headline: 'From shelf 10 down to shelf 1',
        showIndex: false,
        rows: [
          { label: 'shelf', values: shelves },
          { label: 'word', values: top },
          { label: 'word', values: under },
        ],
        frames: [
          {
            hint: 'Start on the top shelf, 10. result is empty.',
            pointers: [{ row: 2, at: 10, label: 'count', tone: 'green' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'result', value: '[ ]', tone: 'green' },
            ],
          },
          {
            hint: 'Shelves 10 down to 4 are empty: nothing to take.',
            pointers: [{ row: 2, at: 4, label: 'count', tone: 'green' }],
            marks: [{ row: 0, from: 4, to: 10, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'result', value: '[ ]', tone: 'green' },
            ],
          },
          {
            hint: 'Shelf 3 holds only sun. Sorting one word changes nothing. Take sun.',
            pointers: [{ row: 2, at: 3, label: 'count', tone: 'green' }],
            marks: [
              { row: 0, from: 4, to: 10, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'k', value: '2' },
              { label: 'result', value: '[sun]', tone: 'green' },
            ],
          },
          {
            hint: 'Shelf 2 holds a tie. Sort it A to Z: ant goes before dog.',
            values: [
              shelves,
              ['', '', 'ant', 'sun', '', '', '', '', '', '', ''],
              ['', '', 'dog', '', '', '', '', '', '', '', ''],
            ],
            pointers: [{ row: 2, at: 2, label: 'count', tone: 'green' }],
            marks: [
              { row: 0, from: 4, to: 10, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'k', value: '2' },
              { label: 'result', value: '[sun]', tone: 'green' },
              { label: 'sort', value: 'ant < dog', tone: 'orange' },
            ],
          },
          {
            hint: 'Take ant. result now has k = 2 words, so return at once. dog is left behind.',
            pointers: [{ row: 2, at: 2, label: 'count', tone: 'green' }],
            marks: [
              { row: 0, from: 4, to: 10, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'k', value: '2' },
              { label: 'result', value: '[sun, ant]', tone: 'green' },
            ],
            say: { text: 'len(result) == k → return', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Right now: sun and ant',
      tone: 'pink',
      body: [
        'sun sat alone on the highest filled shelf, 3. ant and dog shared shelf 2, and the A-to-Z sort put [[pink|ant]] first.',
        'Exactly the main way’s answer: the shelves did the ranking, and only the tie needed a sort.',
      ],
      note: 'Answer: [sun, ant]. With k = 9 you would get all three words: [sun, ant, dog].',
      scene: {
        kind: 'array',
        headline: 'Top 2 words, minutes 4 to 10',
        showIndex: false,
        rows: [
          { label: 'top 2', values: ['sun', 'ant'] },
          { label: 'shelf', values: [3, 2] },
        ],
        frames: [
          {
            hint: 'sun from shelf 3, then ant from shelf 2 (dog shares shelf 2, but d comes after a).',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'answer', value: '[sun, ant]', tone: 'pink' }],
            say: { text: 'highest shelf first, A to Z on a shelf', tone: 'green' },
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
        'The first loop is the time filter and the tally. buckets are the shelves, one per count from 0 to len(tweets). The last loop walks down the shelves, sorts each one, and stops at k words.',
      ],
      note: 'If the window has fewer than k words, the walk reaches shelf 1 and the last return hands back them all.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype Tweet struct {\n\tWord string\n\tTime int\n}\n\nfunc findTopKTweetWordsInLast(tweets []Tweet, now int, window int, k int) []string {\n\tif k <= 0 {\n\t\treturn []string{}\n\t}\n\tcounts := make(map[string]int)\n\tfor _, tweet := range tweets {\n\t\tif tweet.Time < now-window || tweet.Time > now {\n\t\t\tcontinue\n\t\t}\n\t\tcounts[tweet.Word]++\n\t}\n\tbuckets := make([][]string, len(tweets)+1)\n\tfor word, count := range counts {\n\t\tbuckets[count] = append(buckets[count], word)\n\t}\n\tresult := make([]string, 0, k)\n\tfor count := len(buckets) - 1; count > 0 && len(result) < k; count-- {\n\t\tsort.Strings(buckets[count])\n\t\tfor _, word := range buckets[count] {\n\t\t\tresult = append(result, word)\n\t\t\tif len(result) == k {\n\t\t\t\treturn result\n\t\t\t}\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if k <= 0 {',
            note: 'asking for no words: empty answer',
            tone: 'red',
            role: 'guard',
            why: 'With k = 0 there is nothing to rank, so no tally is needed.',
          },
          {
            match: 'counts := make(map[string]int)',
            note: 'the tally sheet',
            tone: 'green',
            role: 'setup',
            why: 'Words in the window are counted first, the same as the main way; only the ranking differs.',
          },
          {
            match: 'for _, tweet := range tweets',
            note: 'each tweet once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass decides for every tweet whether it is inside minutes 4..10.',
          },
          {
            match: 'if tweet.Time < now-window || tweet.Time > now {',
            note: 'too old, or from the future: skip',
            tone: 'red',
            role: 'guard',
            why: 'cat 1 and cat 2 are before minute 4, cat 11 is after now, so none of them count.',
          },
          {
            match: 'continue',
            note: 'not counted',
            tone: 'red',
            role: 'guard',
            why: 'Skipping here keeps out-of-window words off the tally sheet.',
          },
          {
            match: 'counts[tweet.Word]++',
            note: 'tally a word inside the window',
            tone: 'green',
            role: 'update',
            why: 'The tally ends as {sun: 3, dog: 2, ant: 2}.',
          },
          {
            match: 'buckets := make([][]string, len(tweets)+1)',
            note: 'shelves 0 to len(tweets)',
            tone: 'purple',
            role: 'setup',
            why: 'No word can be counted more times than there are tweets, so one shelf per count fits every word — no sort by count.',
          },
          {
            match: 'for word, count := range counts',
            note: 'each counted word once',
            tone: 'blue',
            role: 'loop',
            why: 'Map order is random, but each word lands on the shelf of its count either way.',
          },
          {
            match: 'buckets[count] = append(buckets[count], word)',
            note: 'put the word on its count’s shelf',
            tone: 'purple',
            role: 'push',
            why: 'sun goes on shelf 3, dog and ant on shelf 2 — ranking by count is now just shelf order.',
          },
          {
            match: 'result := make([]string, 0, k)',
            note: 'the answer, room for k',
            tone: 'green',
            role: 'setup',
            why: 'At most k words are taken.',
          },
          {
            match: 'for count := len(buckets) - 1; count > 0',
            note: 'walk down from the top shelf',
            tone: 'purple',
            role: 'loop',
            why: 'Higher shelves hold more-used words, so going down gives words in rank order; shelf 0 is never read.',
          },
          {
            match: 'sort.Strings(buckets[count])',
            note: 'a tie on one shelf: A to Z',
            tone: 'yellow',
            role: 'sort',
            why: 'Words with equal counts share a shelf; sorting it makes ant beat dog on every run.',
          },
          {
            match: 'for _, word := range buckets[count]',
            note: 'the words on this shelf',
            tone: 'purple',
            role: 'loop',
            why: 'Within a shelf, words are already in A-to-Z order.',
          },
          {
            match: 'result = append(result, word)',
            note: 'take the next word',
            tone: 'green',
            role: 'push',
            why: 'sun comes first from shelf 3, then ant from shelf 2.',
          },
          {
            match: 'if len(result) == k {',
            note: 'k words taken: stop at once',
            tone: 'green',
            role: 'guard',
            why: 'Stopping mid-shelf leaves dog out, giving [sun, ant].',
          },
          {
            match: 'return []string{}',
            note: 'nothing to rank: an empty list',
            tone: 'red',
            role: 'result',
            why: 'An empty (not nil) list is still a clean answer for k = 0.',
          },
          {
            match: 'return result',
            note: 'k words taken: [sun, ant]',
            tone: 'green',
            role: 'result',
            why: 'The answer leaves straight from inside both loops, so dog on the same shelf is never read.',
          },
          {
            match: 'return result',
            note: 'fewer than k words: all of them',
            tone: 'green',
            role: 'result',
            why: 'If the shelves run out before k words, every word in the window comes back, already ranked.',
          },
        ],
        cost: {
          time: 'tally t tweets, walk t shelves, sort ties: O(t + u log u)',
          space: 'tally, shelves and answer → O(t + u)',
        },
      },
    },
  ],
};

export default spec;
