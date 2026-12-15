import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: text = "banana", words = ["nab", "band", "anna", "baba"] → ["nab", "anna"].
 * Trace from the catalog solution:
 *   cnt after "ban": b1 a1 n1; after all: b1 a3 n2.
 *   nab:  n 1≤2, a 1≤3, b 1≤1 → fits.
 *   band: b 1≤1, a 1≤3, n 1≤2, d 1>0 → stop, no.
 *   anna: a 1≤3, n 1≤2, n 2≤2, a 2≤3 → fits.
 *   baba: b 1≤1, a 1≤3, b 2>1 → stop, no.
 */

const text = ['b', 'a', 'n', 'a', 'n', 'a'];
const letters = ['a', 'b', 'd', 'n'];
const have = [3, 1, 0, 2];
const none = [0, 0, 0, 0];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-all-subset-words',
  title: 'How Find All Subset Words works',
  kicker: 'Six fridge magnets, four words, and a tally that says “not enough”',
  steps: [
    {
      id: 'story',
      label: 'The fridge magnets',
      title: 'Which words can the magnets spell?',
      tone: 'teal',
      body: [
        'Your fridge has six letter magnets: **b a n a n a**. Friends shout out words: nab, band, anna, baba.',
        'For each word, can you spell it with the magnets? Each magnet is used [[pink|at most once]] per word. After each try, all the magnets go back.',
      ],
      note: 'Every word is checked on its own against all six magnets.',
      scene: {
        kind: 'story',
        headline: 'Spell it with b a n a n a?',
        props: [
          {
            icon: 'letters',
            label: 'Fridge magnets',
            sub: 'b a n a n a',
            tone: 'orange',
            badge: '6',
          },
          { icon: 'envelope', label: 'Shouted words', sub: 'nab band anna baba', tone: 'blue' },
          { icon: 'trophy', label: 'Spellable', sub: 'which ones?', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'try', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A word fits if it never needs more of a letter than you own.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to check',
      title: 'Hunt for magnets, or count them?',
      tone: 'pink',
      body: [
        'The obvious way: for each letter of a word, hunt along the fridge for a free magnet and slide it aside. Every letter means another hunt, and the magnets go back for the next word.',
        'The smart way: [[green|count]] the magnets once. Then a word only has to count its own letters and compare.',
      ],
      note: 'The fridge is counted once, no matter how many words are shouted.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test a word',
        cards: [
          {
            title: 'Hunt each letter',
            lines: ['search the fridge per letter', 'slide magnets aside', 'reset for every word'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tally once',
            lines: ['count the magnets once', 'count the word’s letters', 'need ≤ have? it fits'],
            value: 'fast',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Count the magnets',
      title: 'Tally the fridge once',
      tone: 'blue',
      body: [
        'Walk along the magnets and add one to each letter’s tally. This is the [[blue|have]] row.',
        'd is in the drawing even though no magnet is a d: looking up a letter you do not have just gives 0.',
      ],
      note: 'banana: three a’s, one b, two n’s.',
      scene: {
        kind: 'array',
        headline: 'Magnets onto the have tally',
        rows: [
          { label: 'magnets', values: text },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'have', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Six magnets. Every tally starts at zero.',
          },
          {
            hint: 'After b, a, n: one of each.',
            values: [text, letters, [1, 1, 0, 1]],
            pointers: [{ row: 0, at: 2, label: 'here', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'All six counted: a 3, b 1, d 0, n 2.',
            values: [text, letters, have],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'nab-band',
      label: 'nab and band',
      title: 'Count the word, letter by letter',
      tone: 'green',
      body: [
        'For a word, start a fresh [[orange|need]] tally. Read the word one letter at a time and add one to that letter’s need.',
        'The moment a need is bigger than its have, the word [[red|cannot fit]]: stop right there.',
      ],
      note: 'Each word gets its own empty need row, because the magnets go back after every word.',
      scene: {
        kind: 'array',
        headline: 'need must never pass have',
        rows: [
          { label: 'letter', values: letters, showIndex: false },
          { label: 'have', values: have, showIndex: false },
          { label: 'need', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'First word: nab. The need row is empty.',
            board: [{ label: 'word', value: 'nab', tone: 'orange' }],
          },
          {
            hint: 'n: need 1, have 2. Fine.',
            values: [letters, have, [0, 0, 0, 1]],
            pointers: [{ at: 3, label: 'n', tone: 'orange' }],
            board: [
              { label: 'word', value: 'nab', tone: 'orange' },
              { label: 'n', value: 'need 1 ≤ have 2' },
            ],
          },
          {
            hint: 'a: need 1, have 3. Fine.',
            values: [letters, have, [1, 0, 0, 1]],
            pointers: [{ at: 0, label: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'nab', tone: 'orange' },
              { label: 'a', value: 'need 1 ≤ have 3' },
            ],
          },
          {
            hint: 'b: need 1, have 1. Just enough! nab fits.',
            values: [letters, have, [1, 1, 0, 1]],
            pointers: [{ at: 1, label: 'b', tone: 'orange' }],
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'word', value: 'nab', tone: 'orange' },
              { label: 'b', value: 'need 1 ≤ have 1' },
              { label: 'out', value: '[nab]', tone: 'green' },
            ],
            say: { text: 'nab fits ✓', tone: 'green' },
          },
          {
            hint: 'Next word: band. A fresh need row. b: need 1, have 1. Fine.',
            values: [letters, have, [0, 1, 0, 0]],
            fresh: true,
            pointers: [{ at: 1, label: 'b', tone: 'orange' }],
            board: [
              { label: 'word', value: 'band', tone: 'orange' },
              { label: 'b', value: 'need 1 ≤ have 1' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'a: need 1, have 3. Fine.',
            values: [letters, have, [1, 1, 0, 0]],
            pointers: [{ at: 0, label: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'band', tone: 'orange' },
              { label: 'a', value: 'need 1 ≤ have 3' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'n: need 1, have 2. Fine.',
            values: [letters, have, [1, 1, 0, 1]],
            pointers: [{ at: 3, label: 'n', tone: 'orange' }],
            board: [
              { label: 'word', value: 'band', tone: 'orange' },
              { label: 'n', value: 'need 1 ≤ have 2' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'd: need 1, but have 0. No d magnet! band does not fit.',
            values: [letters, have, [1, 1, 1, 1]],
            pointers: [{ at: 2, label: 'd', tone: 'red' }],
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 2, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'word', value: 'band', tone: 'orange' },
              { label: 'd', value: 'need 1 > have 0', tone: 'red' },
              { label: 'out', value: '[nab]' },
            ],
            say: { text: 'band ✗ — no d on the fridge', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'anna-baba',
      label: 'anna and baba',
      title: 'Enough letters, or too many?',
      tone: 'purple',
      body: [
        'anna needs two n’s, and the fridge has exactly two. Equal is fine: need may **reach** have, just not pass it.',
        'baba needs two b’s, but there is only one b magnet. The second b pushes need past have: [[red|stop]].',
      ],
      note: 'baba stops at its third letter. Its last a is never even looked at.',
      scene: {
        kind: 'array',
        headline: 'need must never pass have',
        rows: [
          { label: 'letter', values: letters, showIndex: false },
          { label: 'have', values: have, showIndex: false },
          { label: 'need', values: none, showIndex: false },
        ],
        frames: [
          {
            hint: 'Next word: anna. A fresh, empty need row.',
            board: [
              { label: 'word', value: 'anna', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'a: need 1, have 3. Fine.',
            values: [letters, have, [1, 0, 0, 0]],
            pointers: [{ at: 0, label: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'anna', tone: 'orange' },
              { label: 'a', value: 'need 1 ≤ have 3' },
            ],
          },
          {
            hint: 'n: need 1, have 2. Fine.',
            values: [letters, have, [1, 0, 0, 1]],
            pointers: [{ at: 3, label: 'n', tone: 'orange' }],
            board: [
              { label: 'word', value: 'anna', tone: 'orange' },
              { label: 'n', value: 'need 1 ≤ have 2' },
            ],
          },
          {
            hint: 'n again: need 2, have 2. Exactly enough, still fine.',
            values: [letters, have, [1, 0, 0, 2]],
            pointers: [{ at: 3, label: 'n', tone: 'orange' }],
            marks: [
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'word', value: 'anna', tone: 'orange' },
              { label: 'n', value: 'need 2 ≤ have 2' },
            ],
          },
          {
            hint: 'a again: need 2, have 3. Fine. anna fits!',
            values: [letters, have, [2, 0, 0, 2]],
            pointers: [{ at: 0, label: 'a', tone: 'orange' }],
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'word', value: 'anna', tone: 'orange' },
              { label: 'a', value: 'need 2 ≤ have 3' },
              { label: 'out', value: '[nab, anna]', tone: 'green' },
            ],
            say: { text: 'anna fits ✓', tone: 'green' },
          },
          {
            hint: 'Last word: baba. Fresh need row. b: need 1, have 1. Fine.',
            values: [letters, have, [0, 1, 0, 0]],
            fresh: true,
            pointers: [{ at: 1, label: 'b', tone: 'orange' }],
            board: [
              { label: 'word', value: 'baba', tone: 'orange' },
              { label: 'b', value: 'need 1 ≤ have 1' },
            ],
          },
          {
            hint: 'a: need 1, have 3. Fine.',
            values: [letters, have, [1, 1, 0, 0]],
            pointers: [{ at: 0, label: 'a', tone: 'orange' }],
            board: [
              { label: 'word', value: 'baba', tone: 'orange' },
              { label: 'a', value: 'need 1 ≤ have 3' },
            ],
          },
          {
            hint: 'b again: need 2, but have 1. One b too many! baba does not fit.',
            values: [letters, have, [1, 2, 0, 0]],
            pointers: [{ at: 1, label: 'b', tone: 'red' }],
            marks: [
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'word', value: 'baba', tone: 'orange' },
              { label: 'b', value: 'need 2 > have 1', tone: 'red' },
              { label: 'out', value: '[nab, anna]' },
            ],
            say: { text: 'baba ✗ — only one b magnet', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two words fit on the fridge',
      tone: 'pink',
      body: [
        '**nab** and **anna** can be spelled with b a n a n a. band needs a d, and baba needs a second b.',
        'So the answer is [[green|nab, anna]], in the order the words were shouted.',
      ],
      note: 'Answer: ["nab", "anna"].',
      scene: {
        kind: 'array',
        headline: 'Fits or not?',
        showIndex: false,
        rows: [
          { label: 'word', values: ['nab', 'band', 'anna', 'baba'] },
          { label: 'stopped', values: ['—', 'd', '—', 'b'] },
        ],
        frames: [
          {
            hint: 'nab and anna made it all the way. band stopped at d, baba at its second b.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '[nab, anna]', tone: 'green' }],
            say: { text: 'need never passed have ✓', tone: 'green' },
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
        'cnt is the have tally, filled once from the fridge. tmp is the need tally, made fresh for every word.',
      ],
      note: 'Looking up a letter that is not on the fridge (like d) in cnt gives 0, so the check fails at once.',
      scene: {
        kind: 'code',
        code: 'func findAllSubsetWords(text string, words []string) []string {\n\tcnt := map[byte]int{}\n\tfor i := 0; i < len(text); i++ {\n\t\tcnt[text[i]]++\n\t}\n\tout := []string{}\n\tfor _, w := range words {\n\t\ttmp := map[byte]int{}\n\t\tok := true\n\t\tfor i := 0; i < len(w); i++ {\n\t\t\ttmp[w[i]]++\n\t\t\tif tmp[w[i]] > cnt[w[i]] {\n\t\t\t\tok = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tif ok {\n\t\t\tout = append(out, w)\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'cnt := map[byte]int{}',
            note: 'the have tally',
            tone: 'blue',
            role: 'setup',
            why: 'The fridge never changes, so we count its magnets once and reuse the [[blue|have]] row for every word.',
          },
          {
            match: 'for i := 0; i < len(text); i++ {',
            note: 'walk the six magnets',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over b a n a n a is all the fridge ever needs.',
          },
          {
            match: 'cnt[text[i]]++',
            note: 'count each magnet once',
            tone: 'blue',
            role: 'update',
            why: 'After all six: b1 a3 n2. A letter never seen, like d, reads as 0 later.',
          },
          {
            match: 'out := []string{}',
            note: 'the list of words that fit',
            tone: 'green',
            role: 'setup',
            why: 'Words that pass get appended here in the order they were shouted.',
          },
          {
            match: 'for _, w := range words {',
            note: 'try each shouted word',
            tone: 'green',
            role: 'loop',
            why: 'The magnets go back after every word, so each word is checked on its own.',
          },
          {
            match: 'tmp := map[byte]int{}',
            note: 'a fresh need tally for this word',
            tone: 'orange',
            role: 'setup',
            why: "A new empty [[orange|need]] row per word stops one word's letters leaking into the next.",
          },
          {
            match: 'ok := true',
            note: 'assume it fits until proven wrong',
            tone: 'green',
            role: 'setup',
            why: 'The word fits unless some letter runs out, so we start hopeful and flip to false on a shortage.',
          },
          {
            match: 'for i := 0; i < len(w); i++ {',
            note: 'read the word letter by letter',
            tone: 'orange',
            role: 'loop',
            why: 'Checking as we go lets us stop at the first letter that runs short.',
          },
          {
            match: 'tmp[w[i]]++',
            note: 'one more of this letter needed',
            tone: 'orange',
            role: 'update',
            why: 'For anna the n need goes 1, then 2, matching the two n magnets.',
          },
          {
            match: 'if tmp[w[i]] > cnt[w[i]] {',
            note: 'need passed have? it cannot fit',
            tone: 'red',
            role: 'compare',
            why: "Need may reach have but not pass it: baba's second b makes need 2 > have 1.",
          },
          {
            match: 'ok = false',
            note: 'mark the word as not fitting',
            tone: 'red',
            role: 'update',
            why: 'band (no d) and baba (one b) end up here, so they are not added.',
          },
          {
            match: 'break',
            note: 'stop reading this word',
            tone: 'red',
            role: 'guard',
            why: "One short letter already rules the word out; baba's last a is never looked at.",
          },
          {
            match: 'if ok {',
            note: 'did every letter have a magnet?',
            tone: 'green',
            role: 'branch',
            why: 'Only words that never ran short reach the answer list.',
          },
          {
            match: 'out = append(out, w)',
            note: 'it fits: keep the word',
            tone: 'green',
            role: 'push',
            why: 'nab and anna are kept, in the order they were shouted.',
          },
          {
            match: 'return out',
            note: 'the words that fit: nab, anna',
            tone: 'pink',
            role: 'result',
            why: 'The answer is ["nab", "anna"].',
          },
        ],
        cost: {
          time: 'text once, then each word’s letters → O(t + all letters)',
          space: 'two small tallies → O(distinct letters)',
        },
      },
    },
  ],
};

export default spec;
