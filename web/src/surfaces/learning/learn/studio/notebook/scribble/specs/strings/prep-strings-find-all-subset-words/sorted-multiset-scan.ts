import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: text = "banana", words = ["nab", "band", "anna", "baba"] → ["nab", "anna"].
 * Sorted magnets: a a a b n n (spots 0–5). Trace of the Go variant (finger = availableIndex):
 *   nab  → a b n:   a@0, skip 1 2, b@3, n@4 → finger 5, fits.
 *   band → a b d n: a@0, skip 1 2, b@3, d: finger on 4 is n ≠ d → no.
 *   anna → a a n n: a@0, a@1, skip 2 3, n@4, n@5 → finger 6, fits.
 *   baba → a a b b: a@0, a@1, skip 2, b@3, b: finger on 4 is n ≠ b → no.
 */

const fridge = ['b', 'a', 'n', 'a', 'n', 'a'];
const sorted = ['a', 'a', 'a', 'b', 'n', 'n'];
const blank = ['', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-all-subset-words',
  solution: {
    approachId: 'sorted-multiset-scan',
    label: 'Sorted multiset scan',
    file: 'variants/sorted-multiset-scan.go',
  },
  title: 'Subset Words by lining letters up',
  kicker: 'Sort the magnets once, sort each word, and match them with one finger',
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
        footer: 'This time: line the magnets up from a to z first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count the letters, or line them up?',
      tone: 'pink',
      body: [
        'The main way **counts**: one tally for the magnets, a fresh tally for each word, and a word fits while its need never passes the have.',
        'This way **lines things up** instead: sort the magnets a to z once, sort each word’s letters the same way, then match them with [[green|one finger]] that only walks right.',
      ],
      note: 'Sorting costs a little more, and every word walks the magnet line again, but no tally is needed. Same answer.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test a word',
        cards: [
          {
            title: 'Tally once',
            lines: ['count the magnets once', 'count each word’s letters', 'need ≤ have? it fits'],
            value: 'one tally',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sorted scan',
            lines: ['sort the magnets a to z', 'sort each word the same', 'one finger walks right'],
            value: 'sort + walk',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted scan.',
      },
    },
    {
      id: 'line-up',
      label: 'Line them up',
      title: 'Line the magnets up, a to z',
      tone: 'blue',
      body: [
        'Slide the magnets into **a to z** order once: b a n a n a becomes [[blue|a a a b n n]]. Equal letters now sit side by side.',
        'Each word gets the same treatment. Then a word fits if every one of its letters can grab its [[green|own]] magnet while one finger walks left to right.',
      ],
      note: 'The finger never walks back: once a sorted word wants a b, it will never want an a again.',
      scene: {
        kind: 'array',
        headline: 'The fridge, sorted once',
        rows: [
          { label: 'fridge', values: fridge },
          { label: 'sorted', values: blank },
        ],
        frames: [
          {
            hint: 'The magnets in fridge order: b a n a n a.',
          },
          {
            hint: 'Sorted a to z: a a a b n n. Three a’s, then the b, then two n’s.',
            values: [fridge, sorted],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { row: 1, from: 3, tone: 'blue', style: 'bracket' },
              { row: 1, from: 4, to: 5, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'sorted', value: 'a a a b n n', tone: 'blue' }],
          },
          {
            hint: 'One finger starts on the first sorted magnet and only ever moves right.',
            pointers: [{ row: 1, at: 0, label: 'finger', tone: 'blue' }],
            marks: [{ row: 1, from: 0, to: 5, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'sorted', value: 'a a a b n n', tone: 'blue' }],
            say: { text: 'a magnet behind the finger is never used again', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'nab-band',
      label: 'nab and band',
      title: 'Match the letters with one finger',
      tone: 'green',
      body: [
        'Sort the word: nab becomes **a b n**. For each letter, slide the finger past smaller magnets, then look: is the magnet under the finger that letter?',
        'Yes: that magnet is used, and the finger steps past it. No: the word [[red|cannot fit]], because every magnet further right is bigger still.',
      ],
      note: 'For every new word the finger goes back to magnet 0: each word is checked against all six.',
      scene: {
        kind: 'array',
        headline: 'Sorted word against sorted magnets',
        rows: [
          { label: 'magnets', values: sorted },
          { label: 'word', values: ['a', 'b', 'n', ''] },
        ],
        frames: [
          {
            hint: 'Word nab, sorted: a b n. The finger starts on magnet 0.',
            pointers: [
              { row: 0, at: 0, label: 'finger', tone: 'blue' },
              { row: 1, at: 0, label: 'want', tone: 'orange' },
            ],
            board: [{ label: 'word', value: 'nab → a b n', tone: 'orange' }],
          },
          {
            hint: 'a: magnet 0 is an a. It is used, and the finger steps on to 1.',
            pointers: [
              { row: 0, at: 1, label: 'finger', tone: 'blue' },
              { row: 1, at: 0, label: 'want', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'done' }],
            links: [{ from: [1, 0], to: [0, 0], tone: 'green' }],
            board: [{ label: 'word', value: 'nab → a b n', tone: 'orange' }],
          },
          {
            hint: 'b: skip magnets 1 and 2 (an a is smaller than b). Magnet 3 is a b: used.',
            pointers: [
              { row: 0, at: 4, label: 'finger', tone: 'blue' },
              { row: 1, at: 1, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 1], to: [0, 3], tone: 'green' }],
            board: [{ label: 'word', value: 'nab → a b n', tone: 'orange' }],
          },
          {
            hint: 'n: magnet 4 is an n: used. All three letters found a magnet, so nab fits!',
            pointers: [
              { row: 0, at: 5, label: 'finger', tone: 'blue' },
              { row: 1, at: 2, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [1, 2], to: [0, 4], tone: 'green' }],
            board: [
              { label: 'word', value: 'nab → a b n', tone: 'orange' },
              { label: 'out', value: '[nab]', tone: 'green' },
            ],
            say: { text: 'nab fits ✓', tone: 'green' },
          },
          {
            hint: 'Next word band, sorted: a b d n. The finger goes back to magnet 0.',
            values: [sorted, ['a', 'b', 'd', 'n']],
            fresh: true,
            pointers: [
              { row: 0, at: 0, label: 'finger', tone: 'blue' },
              { row: 1, at: 0, label: 'want', tone: 'orange' },
            ],
            board: [
              { label: 'word', value: 'band → a b d n', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'a uses magnet 0. b skips the two a’s and uses magnet 3, just like before.',
            pointers: [
              { row: 0, at: 4, label: 'finger', tone: 'blue' },
              { row: 1, at: 1, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
            ],
            links: [
              { from: [1, 0], to: [0, 0], tone: 'green' },
              { from: [1, 1], to: [0, 3], tone: 'green' },
            ],
            board: [
              { label: 'word', value: 'band → a b d n', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'd: the finger is on magnet 4, an n. n comes after d, so no d is left: band fails.',
            pointers: [
              { row: 0, at: 4, label: 'finger', tone: 'red' },
              { row: 1, at: 2, label: 'want', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'word', value: 'band → a b d n', tone: 'orange' },
              { label: 'magnet 4', value: 'n, not d', tone: 'red' },
              { label: 'out', value: '[nab]' },
            ],
            say: { text: 'band ✗ — there is no d magnet', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'anna-baba',
      label: 'anna and baba',
      title: 'Enough magnets, or one too few?',
      tone: 'purple',
      body: [
        'anna sorted is **a a n n**. Each a takes its own magnet, and so does each n: the finger moves on after every use, so no magnet is used twice.',
        'baba sorted is **a a b b**. The first b takes the only b magnet. The second b finds the finger already on an n: [[red|stop]].',
      ],
      note: 'A used magnet is behind the finger, so it can never be picked again. That is how “at most once” is kept.',
      scene: {
        kind: 'array',
        headline: 'Sorted word against sorted magnets',
        rows: [
          { label: 'magnets', values: sorted },
          { label: 'word', values: ['a', 'a', 'n', 'n'] },
        ],
        frames: [
          {
            hint: 'Word anna, sorted: a a n n. The finger starts on magnet 0 again.',
            pointers: [
              { row: 0, at: 0, label: 'finger', tone: 'blue' },
              { row: 1, at: 0, label: 'want', tone: 'orange' },
            ],
            board: [
              { label: 'word', value: 'anna → a a n n', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'a uses magnet 0, the second a uses magnet 1. The finger is now on 2.',
            pointers: [
              { row: 0, at: 2, label: 'finger', tone: 'blue' },
              { row: 1, at: 1, label: 'want', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'done' }],
            links: [
              { from: [1, 0], to: [0, 0], tone: 'green' },
              { from: [1, 1], to: [0, 1], tone: 'green' },
            ],
            board: [
              { label: 'word', value: 'anna → a a n n', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'n: skip magnet 2 (an a) and magnet 3 (the b). Magnet 4 is an n: used.',
            pointers: [
              { row: 0, at: 5, label: 'finger', tone: 'blue' },
              { row: 1, at: 2, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
            ],
            links: [{ from: [1, 2], to: [0, 4], tone: 'green' }],
            board: [
              { label: 'word', value: 'anna → a a n n', tone: 'orange' },
              { label: 'out', value: '[nab]' },
            ],
          },
          {
            hint: 'Second n: magnet 5 is an n too. Used. All four letters found one: anna fits!',
            pointers: [
              { row: 0, at: 6, label: 'finger', tone: 'blue' },
              { row: 1, at: 3, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [1, 3], to: [0, 5], tone: 'green' }],
            board: [
              { label: 'word', value: 'anna → a a n n', tone: 'orange' },
              { label: 'out', value: '[nab, anna]', tone: 'green' },
            ],
            say: { text: 'anna fits ✓', tone: 'green' },
          },
          {
            hint: 'Last word baba, sorted: a a b b. The finger goes back to magnet 0.',
            values: [sorted, ['a', 'a', 'b', 'b']],
            fresh: true,
            pointers: [
              { row: 0, at: 0, label: 'finger', tone: 'blue' },
              { row: 1, at: 0, label: 'want', tone: 'orange' },
            ],
            board: [
              { label: 'word', value: 'baba → a a b b', tone: 'orange' },
              { label: 'out', value: '[nab, anna]' },
            ],
          },
          {
            hint: 'a, a use magnets 0 and 1. b skips magnet 2 and uses magnet 3, the only b.',
            pointers: [
              { row: 0, at: 4, label: 'finger', tone: 'blue' },
              { row: 1, at: 2, label: 'want', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
            ],
            links: [
              { from: [1, 0], to: [0, 0], tone: 'green' },
              { from: [1, 1], to: [0, 1], tone: 'green' },
              { from: [1, 2], to: [0, 3], tone: 'green' },
            ],
            board: [
              { label: 'word', value: 'baba → a a b b', tone: 'orange' },
              { label: 'out', value: '[nab, anna]' },
            ],
          },
          {
            hint: 'Second b: the finger is on magnet 4, an n. No b is left: baba fails.',
            pointers: [
              { row: 0, at: 4, label: 'finger', tone: 'red' },
              { row: 1, at: 3, label: 'want', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'word', value: 'baba → a a b b', tone: 'orange' },
              { label: 'magnet 4', value: 'n, not b', tone: 'red' },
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
        '**nab** and **anna** found a magnet for every letter. band met an n where it wanted a d, and baba wanted a second b.',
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
            say: { text: 'every letter found its own magnet ✓', tone: 'green' },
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
        'available is the magnet line, sorted once. letters is the word, sorted fresh each time. availableIndex is the finger: the inner for loop slides it past smaller magnets.',
      ],
      note: 'If the finger runs off the end (availableIndex == len(available)), no magnets are left, so the word fails too.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findAllSubsetWords(text string, words []string) []string {\n\tavailable := []byte(text)\n\tsort.Slice(available, func(left, right int) bool {\n\t\treturn available[left] < available[right]\n\t})\n\tresult := make([]string, 0)\n\tfor _, word := range words {\n\t\tletters := []byte(word)\n\t\tsort.Slice(letters, func(left, right int) bool {\n\t\t\treturn letters[left] < letters[right]\n\t\t})\n\t\tavailableIndex := 0\n\t\tfits := true\n\t\tfor _, letter := range letters {\n\t\t\tfor availableIndex < len(available) && available[availableIndex] < letter {\n\t\t\t\tavailableIndex++\n\t\t\t}\n\t\t\tif availableIndex == len(available) || available[availableIndex] != letter {\n\t\t\t\tfits = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tavailableIndex++\n\t\t}\n\t\tif fits {\n\t\t\tresult = append(result, word)\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'available := []byte(text)',
            note: 'copy out the magnets',
            tone: 'blue',
            role: 'setup',
            why: 'The fridge text banana is copied into bytes so it can be sorted without touching the original.',
          },
          {
            match: 'sort.Slice(available',
            note: 'sort the magnets a to z, once',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted once up front, a a a b n n, so every word can be checked with one left-to-right finger.',
          },
          {
            match: 'return available[left] < available[right]',
            note: 'smaller magnet goes first',
            tone: 'blue',
            role: 'compare',
            why: 'Plain byte order, so equal letters sit side by side and a word’s letters can be found in the same order.',
          },
          {
            match: 'result := make([]string, 0)',
            note: 'the words that fit',
            tone: 'green',
            role: 'setup',
            why: 'Starts empty, not nil, so no fitting words still gives an empty list.',
          },
          {
            match: 'for _, word := range words',
            note: 'check each word',
            tone: 'orange',
            role: 'loop',
            why: 'Each word gets its own fresh pass over the same sorted magnets: nab, band, anna, baba.',
          },
          {
            match: 'letters := []byte(word)',
            note: 'copy out the word’s letters',
            tone: 'orange',
            role: 'setup',
            why: 'The word’s letters are copied so they can be sorted to match the magnets’ order.',
          },
          {
            match: 'sort.Slice(letters',
            note: 'sort this word’s letters too',
            tone: 'orange',
            role: 'sort',
            why: 'With both sides sorted, one finger can only move right. That costs a sort per word, which counting would skip.',
          },
          {
            match: 'return letters[left] < letters[right]',
            note: 'a to z, same as the magnets',
            tone: 'orange',
            role: 'compare',
            why: 'Same rule as the magnets, so band becomes a b d n and is matched letter by letter in order.',
          },
          {
            match: 'availableIndex := 0',
            note: 'the finger starts on magnet 0',
            tone: 'blue',
            role: 'setup',
            why: 'Every word starts its search from the first magnet again.',
          },
          {
            match: 'fits := true',
            note: 'fits until a letter fails',
            tone: 'green',
            role: 'setup',
            why: 'Assume the word fits; one missing letter is enough to flip this to false.',
          },
          {
            match: 'for _, letter := range letters',
            note: 'each sorted letter in turn',
            tone: 'orange',
            role: 'loop',
            why: 'Letters come smallest first, so the magnet for each one can only be at or right of the finger.',
          },
          {
            match: 'for availableIndex < len(available) && available[availableIndex] < letter',
            note: 'a smaller magnet: skip it',
            tone: 'purple',
            role: 'loop',
            why: 'Magnets smaller than the letter can never be used by it or by any later letter, so the finger slides past.',
          },
          {
            match: 'availableIndex++',
            note: 'finger slides one magnet right',
            tone: 'purple',
            role: 'move',
            why: 'Skipping is safe because the word’s later letters are bigger too.',
          },
          {
            match: 'if availableIndex == len(available) || available[availableIndex] != letter',
            note: 'no magnet for this letter: fail',
            tone: 'red',
            role: 'compare',
            why: 'Ran out, or landed on a bigger magnet: band’s d meets n, so there is no d left.',
          },
          {
            match: 'fits = false',
            note: 'mark the word as not fitting',
            tone: 'red',
            role: 'update',
            why: 'Remembered so the word is not added after the letter loop ends.',
          },
          {
            match: 'break',
            note: 'stop checking this word',
            tone: 'red',
            role: 'guard',
            why: 'One missing letter is enough; the rest of the word is not worth checking.',
          },
          {
            match: 'availableIndex++',
            note: 'magnet used: step past it',
            tone: 'green',
            role: 'move',
            why: 'Each magnet can be used once, so a matched one is stepped over. That is how anna uses both n’s.',
          },
          {
            match: 'if fits',
            note: 'did every letter find a magnet?',
            tone: 'green',
            role: 'branch',
            why: 'Only words with no failed letter are kept: nab and anna.',
          },
          {
            match: 'result = append(result, word)',
            note: 'every letter matched: keep it',
            tone: 'green',
            role: 'push',
            why: 'The original word, not its sorted copy, goes in the answer, in the order the words were given.',
          },
          {
            match: 'return result',
            note: 'nab and anna',
            tone: 'green',
            role: 'result',
            why: 'The words that can be spelled from banana’s magnets.',
          },
        ],
        cost: {
          time: 'sorts + one walk per word → O(T log T + mT + Σ w log w)',
          space: 'sorted magnets, one sorted word, the list → O(T + w + m)',
        },
      },
    },
  ],
};

export default spec;
