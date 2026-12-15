import type { ArrayScene, ScribbleSpec, SpecCell, SpecStrip } from '../../../spec/scribbleSpec';

/*
 * Example: s = "catsanddog", wordDict = ["cat", "cats", "and", "sand", "dog"] → true (same as
 * the main explainer). Box k of the drawing = the cut after k letters, so canBreak(k) asks
 * “can the letters after box k be split?”. ? = seen (being worked on), ✓ / ✗ = memo.
 *
 * Instrumented trace of the Go alternate:
 *   canBreak(0): c ✗, ca ✗, cat ✓ → canBreak(3): s, sa, san ✗, sand ✓ → canBreak(7):
 *   d, do ✗, dog ✓ → canBreak(10) = end → true; memo[7] = memo[3] = memo[0] = true → true.
 * That run never reuses the memo, so the second walk uses the main explainer's other sign,
 * s = "catsandog" (same dictionary) → false:
 *   canBreak(0): cat ✓ → canBreak(3): sand ✓ → canBreak(7): o, og ✗ → memo[7] = false
 *   back in 3: sando, sandog ✗ → memo[3] = false
 *   back in 0: cats ✓ → canBreak(4): a, an ✗, and ✓ → canBreak(7): seen → memo false (hit!)
 *   back in 4: ando, andog ✗ → memo[4] = false
 *   back in 0: catsa, catsan, catsand, catsando, catsandog ✗ → memo[0] = false → false
 */

const Y = '✓';
const N = '✗';
const Q = '?';
const e = '';
const letters: SpecCell[] = [e, 'c', 'a', 't', 's', 'a', 'n', 'd', 'd', 'o', 'g'];
const short: SpecCell[] = [e, 'c', 'a', 't', 's', 'a', 'n', 'd', 'o', 'g'];
const memo = (n: number, set: Record<number, string>): SpecCell[] =>
  Array.from({ length: n }, (_, i) => set[i] ?? e);
const long = (set: Record<number, string>): SpecCell[][] => [letters, memo(11, set)];
const shortly = (set: Record<number, string>): SpecCell[][] => [short, memo(10, set)];
const stack = (...items: string[]): SpecStrip => ({ label: 'stack', items });

const sign: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'letters', values: letters },
    { label: 'memo', values: memo(11, {}) },
  ],
};

const shortSign: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'letters', values: short },
    { label: 'memo', values: memo(10, {}) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-word-break',
  solution: {
    approachId: 'memoized-dfs',
    label: 'Memoized depth-first search',
    file: 'variants/memoized-dfs.go',
  },
  title: 'Word Break by diving in with a memo',
  kicker: 'Try a first word, dive into the rest, and never redo a dead end',
  steps: [
    {
      id: 'story',
      label: 'The sign',
      title: 'A shop sign with no spaces',
      tone: 'teal',
      body: [
        'A sign painter wrote [[orange|catsanddog]] over a pet shop — and forgot every space.',
        'You own a sticker book with five words: **cat, cats, and, sand, dog**. Can you cover the whole sign with word stickers, end to end, with no letter left over? A sticker may be used again.',
      ],
      note: 'You only need to say yes or no — not list the ways.',
      scene: {
        kind: 'story',
        headline: 'Can the sign be cut into words?',
        props: [
          { icon: 'house', label: 'The sign', sub: 'catsanddog', tone: 'orange' },
          { icon: 'book', label: 'Sticker book', sub: 'cat cats and …', tone: 'purple' },
          { icon: 'magnifier', label: 'Yes or no?', sub: 'every letter used', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: dive in from the left, and remember dead ends.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill every box, or dive in?',
      tone: 'pink',
      body: [
        'The main way fills a row of boxes left to right: box k gets a ✓ when an earlier ✓ box plus one sticker reaches it. Every box gets filled.',
        'This way [[purple|dives]]: stick on a first word that fits, then ask the same question about the rest of the sign. A dead end sends it back to try a longer first word. Each box’s answer goes in a [[green|memo]], so it is worked out only once.',
      ],
      note: 'Same worst case, O(n³). The dive stops at the first full split and only visits boxes a sticker can reach — but its call stack can grow as deep as the sign.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the sign',
        cards: [
          {
            title: 'Stepping stones',
            lines: ['fill boxes left to right', 'look back at ✓ boxes', 'the main way'],
            value: 'O(n³)',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Dive + memo',
            lines: ['try a first word', 'dive into the rest', 'write each box’s answer'],
            value: 'O(n³)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the dive.',
      },
    },
    {
      id: 'idea',
      label: 'A smaller question',
      title: 'One sticker, then the same question',
      tone: 'orange',
      body: [
        'canBreak(k) asks: can the letters **after box k** be covered? Put a sticker on first — cat reaches box 3 — and what is left, sanddog, is the [[purple|same question]], just smaller: canBreak(3).',
        'The memo row keeps each box’s answer: [[green|✓]] or [[red|✗]]. A [[orange|?]] means “being worked on right now”.',
      ],
      note: 'Box 10 is the very end: nothing left to cover, so canBreak(10) is true at once.',
      scene: {
        ...sign,
        headline: 'cat, then: can “sanddog” be split?',
        frames: [
          {
            hint: 'Sticker “cat” covers letters 1–3. The rest, s a n d d o g, is canBreak(3).',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 10, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 3, tone: 'blue', label: 'cat' }],
            board: [
              { label: 'question', value: 'canBreak(0)', tone: 'teal' },
              { label: 'becomes', value: 'cat + canBreak(3)', tone: 'purple' },
            ],
            say: { text: 'same question, three letters shorter', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Dive into catsanddog',
      title: 'Dive in, one sticker at a time',
      tone: 'green',
      body: [
        'From each box, try the letters after it as a word: one letter, two letters, three… The first [[green|sticker]] found sends the dive on to the box where it ends.',
        'The **stack** shows which canBreak calls are still waiting for an answer.',
      ],
      note: 'Red arcs are tries that are not stickers; the green arc is the one that worked.',
      scene: {
        ...sign,
        headline: 'catsanddog: memo row below the letters',
        frames: [
          {
            hint: 'canBreak(0): box 0 is marked seen (?). Now try words starting right after it.',
            values: long({ 0: Q }),
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
            strip: stack('0'),
            board: [{ label: 'call', value: 'canBreak(0)', tone: 'teal' }],
          },
          {
            hint: 'From box 0: “c” ✗, “ca” ✗, “cat” ✓ — a sticker! Dive into canBreak(3).',
            values: long({ 0: Q, 3: Q }),
            marks: [
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 1, tone: 'red' },
              { row: 1, from: 0, to: 2, tone: 'red' },
              { row: 1, from: 0, to: 3, tone: 'green', label: 'cat ✓' },
            ],
            strip: stack('0', '3'),
            board: [{ label: 'call', value: 'canBreak(3)', tone: 'teal' }],
          },
          {
            hint: 'From box 3: “s”, “sa”, “san” ✗, then “sand” ✓. Dive into canBreak(7).',
            values: long({ 0: Q, 3: Q, 7: Q }),
            marks: [
              { row: 0, from: 4, to: 7, tone: 'green', style: 'bracket' },
              { row: 1, from: 7, tone: 'orange', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 3, to: 4, tone: 'red' },
              { row: 1, from: 3, to: 5, tone: 'red' },
              { row: 1, from: 3, to: 6, tone: 'red' },
              { row: 1, from: 3, to: 7, tone: 'green', label: 'sand ✓' },
            ],
            strip: stack('0', '3', '7'),
            board: [{ label: 'call', value: 'canBreak(7)', tone: 'teal' }],
          },
          {
            hint: 'From box 7: “d” ✗, “do” ✗, “dog” ✓. Dive into canBreak(10).',
            marks: [
              { row: 0, from: 8, to: 10, tone: 'green', style: 'bracket' },
              { row: 1, from: 10, tone: 'orange', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 7, to: 8, tone: 'red' },
              { row: 1, from: 7, to: 9, tone: 'red' },
              { row: 1, from: 7, to: 10, tone: 'green', label: 'dog ✓' },
            ],
            strip: stack('0', '3', '7', '10'),
            board: [{ label: 'call', value: 'canBreak(10)', tone: 'teal' }],
          },
          {
            hint: 'Box 10 is the end of the sign: no letters left, so canBreak(10) returns true.',
            pointers: [{ row: 1, at: 10, label: 'end', tone: 'pink' }],
            marks: [{ row: 1, from: 10, tone: 'pink', style: 'ring' }],
            strip: stack('0', '3', '7', '10'),
            board: [
              { label: 'start', value: '10 = len(s)', tone: 'pink' },
              { label: 'returns', value: 'true', tone: 'green' },
            ],
            say: { text: 'every letter is covered', tone: 'pink' },
          },
          {
            hint: 'The true travels back up: memo 7 ✓, then 3 ✓, then 0 ✓. canBreak(0) is true.',
            values: long({ 0: Y, 3: Y, 7: Y }),
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 7, tone: 'green', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 0, to: 3, tone: 'green', label: 'cat' },
              { row: 1, from: 3, to: 7, tone: 'green', label: 'sand' },
              { row: 1, from: 7, to: 10, tone: 'green', label: 'dog' },
            ],
            board: [
              { label: 'memo', value: '7 ✓, 3 ✓, 0 ✓', tone: 'green' },
              { label: 'return', value: 'true', tone: 'pink' },
            ],
            say: { text: 'only boxes 0, 3, 7 and 10 were ever visited', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'memo-hit',
      label: 'A dead end, remembered',
      title: 'catsandog: a dead end, remembered',
      tone: 'purple',
      body: [
        'On catsanddog the dive never got stuck, so the memo was never read. Take one d away — [[orange|catsandog]] — and it does get stuck.',
        'Box 7 turns out to be a dead end. Later, a different route (cats + and) reaches box 7 again. The memo already says [[red|✗]], so the dive turns back at once instead of searching again.',
      ],
      note: 'On long signs one box can be reached many ways. The memo means each box is searched once.',
      scene: {
        ...shortSign,
        headline: 'catsandog: memo row below the letters',
        frames: [
          {
            hint: 'canBreak(0): box 0 is seen (?). Try words after it.',
            values: shortly({ 0: Q }),
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
            strip: stack('0'),
            board: [{ label: 'call', value: 'canBreak(0)', tone: 'teal' }],
          },
          {
            hint: '“c” ✗, “ca” ✗, “cat” ✓ → canBreak(3). Then “sand” ✓ → canBreak(7).',
            values: shortly({ 0: Q, 3: Q, 7: Q }),
            marks: [{ row: 1, from: 7, tone: 'orange', style: 'ring' }],
            hops: [
              { row: 1, from: 0, to: 3, tone: 'green', label: 'cat' },
              { row: 1, from: 3, to: 7, tone: 'green', label: 'sand' },
            ],
            strip: stack('0', '3', '7'),
            board: [{ label: 'call', value: 'canBreak(7)', tone: 'teal' }],
          },
          {
            hint: 'From box 7: “o” ✗, “og” ✗. No sticker fits, so memo 7 = ✗ and it returns false.',
            values: shortly({ 0: Q, 3: Q, 7: N }),
            marks: [{ row: 1, from: 7, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 7, to: 8, tone: 'red' },
              { row: 1, from: 7, to: 9, tone: 'red' },
            ],
            strip: stack('0', '3'),
            board: [
              { label: 'memo', value: 'box 7 = ✗', tone: 'red' },
              { label: 'back to', value: 'canBreak(3)', tone: 'teal' },
            ],
            say: { text: 'a dead end — written down', tone: 'red' },
          },
          {
            hint: 'Back in box 3: “sando” ✗, “sandog” ✗. memo 3 = ✗, back to box 0.',
            values: shortly({ 0: Q, 3: N, 7: N }),
            marks: [
              { row: 1, from: 3, tone: 'red', style: 'fill' },
              { row: 1, from: 7, tone: 'red', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 3, to: 8, tone: 'red' },
              { row: 1, from: 3, to: 9, tone: 'red' },
            ],
            strip: stack('0'),
            board: [
              { label: 'memo', value: 'box 3 = ✗', tone: 'red' },
              { label: 'back to', value: 'canBreak(0)', tone: 'teal' },
            ],
          },
          {
            hint: 'Back in box 0, a longer first word: “cats” ✓. Dive into canBreak(4).',
            values: shortly({ 0: Q, 3: N, 4: Q, 7: N }),
            marks: [
              { row: 0, from: 1, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 4, tone: 'green', label: 'cats ✓' }],
            strip: stack('0', '4'),
            board: [{ label: 'call', value: 'canBreak(4)', tone: 'teal' }],
          },
          {
            hint: 'From box 4: “a” ✗, “an” ✗, “and” ✓ → canBreak(7). Box 7 was seen: memo says ✗.',
            marks: [
              { row: 0, from: 5, to: 7, tone: 'purple', style: 'bracket' },
              { row: 1, from: 7, tone: 'orange', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 4, to: 5, tone: 'red' },
              { row: 1, from: 4, to: 6, tone: 'red' },
              { row: 1, from: 4, to: 7, tone: 'purple', label: 'and' },
            ],
            strip: stack('0', '4', '7'),
            board: [
              { label: 'seen 7?', value: 'yes', tone: 'orange' },
              { label: 'memo', value: 'box 7 = ✗', tone: 'red' },
            ],
            say: { text: 'memo hit: no need to try “o”, “og” again', tone: 'purple' },
          },
          {
            hint: 'Back in box 4: “ando” ✗, “andog” ✗. memo 4 = ✗.',
            values: shortly({ 0: Q, 3: N, 4: N, 7: N }),
            marks: [{ row: 1, from: 4, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 4, to: 8, tone: 'red' },
              { row: 1, from: 4, to: 9, tone: 'red' },
            ],
            strip: stack('0'),
            board: [
              { label: 'memo', value: 'box 4 = ✗', tone: 'red' },
              { label: 'back to', value: 'canBreak(0)', tone: 'teal' },
            ],
          },
          {
            hint: 'Box 0 tries catsa … catsandog: none is a sticker. memo 0 = ✗ → false.',
            values: shortly({ 0: N, 3: N, 4: N, 7: N }),
            marks: [{ row: 1, from: 0, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 5, tone: 'red' },
              { row: 1, from: 0, to: 6, tone: 'red' },
              { row: 1, from: 0, to: 7, tone: 'red' },
              { row: 1, from: 0, to: 8, tone: 'red' },
              { row: 1, from: 0, to: 9, tone: 'red' },
            ],
            board: [
              { label: 'memo', value: 'box 0 = ✗', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
            say: { text: 'catsandog can’t be covered', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'For catsanddog the dive went 0 → 3 → 7 → 10 and came back with [[pink|true]]: **cat · sand · dog** covers the whole sign.',
        'It found the first split from the left and stopped — it never needed to try cats · and · dog.',
      ],
      note: 'Answer: true. (With one d less, catsandog, the answer is false.)',
      scene: {
        ...sign,
        headline: 'The dive’s route holds the answer',
        frames: [
          {
            hint: 'Boxes 0 → 3 → 7 → 10: cat, sand, dog. The whole sign is covered.',
            values: long({ 0: Y, 3: Y, 7: Y }),
            marks: [
              { row: 0, from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'purple', style: 'bracket' },
              { row: 0, from: 8, to: 10, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 3, tone: 'blue', label: 'cat' },
              { row: 1, from: 3, to: 7, tone: 'purple', label: 'sand' },
              { row: 1, from: 7, to: 10, tone: 'orange', label: 'dog' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'cat · sand · dog ✓', tone: 'pink' },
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
        'canBreak(start) is one dive from box start. seen marks a box as visited (the ?), memo holds its answer, and the loop tries s[start:end] for every end before diving into canBreak(end).',
      ],
      note: 'Each box is searched once, but each search tries up to n words of up to n letters.',
      scene: {
        kind: 'code',
        code: 'func wordBreak(s string, wordDict []string) bool {\n\twords := make(map[string]bool, len(wordDict))\n\tfor _, word := range wordDict {\n\t\twords[word] = true\n\t}\n\tmemo := make(map[int]bool)\n\tseen := make(map[int]bool)\n\tvar canBreak func(int) bool\n\tcanBreak = func(start int) bool {\n\t\tif start == len(s) {\n\t\t\treturn true\n\t\t}\n\t\tif seen[start] {\n\t\t\treturn memo[start]\n\t\t}\n\t\tseen[start] = true\n\t\tfor end := start + 1; end <= len(s); end++ {\n\t\t\tif words[s[start:end]] && canBreak(end) {\n\t\t\t\tmemo[start] = true\n\t\t\t\treturn true\n\t\t\t}\n\t\t}\n\t\tmemo[start] = false\n\t\treturn false\n\t}\n\treturn canBreak(0)\n}',
        notes: [
          {
            match: 'words := make(map[string]bool, len(wordDict))',
            note: 'the sticker book, for quick look-ups',
            tone: 'purple',
            role: 'setup',
            why: 'Checking “is this piece a sticker?” must be instant, since it is asked for every cut.',
          },
          {
            match: 'for _, word := range wordDict',
            note: 'file every sticker',
            tone: 'purple',
            role: 'loop',
            why: 'cat, cats, and, sand, dog.',
          },
          {
            match: 'words[word] = true',
            note: 'this word is a sticker',
            tone: 'purple',
            role: 'store',
            why: 'Only being in the map matters.',
          },
          {
            match: 'memo := make(map[int]bool)',
            note: 'each box’s answer, once known',
            tone: 'green',
            role: 'setup',
            why: 'Top-down only fills the boxes the dive actually reaches, unlike the table that fills every box.',
          },
          {
            match: 'seen := make(map[int]bool)',
            note: 'boxes already worked on',
            tone: 'orange',
            role: 'setup',
            why: 'memo alone cannot tell “false” from “not asked yet”, so a second map marks visited boxes.',
          },
          {
            match: 'var canBreak func(int) bool',
            note: 'name the helper first…',
            tone: 'teal',
            role: 'setup',
            why: 'Declared before it is written so the function can call itself.',
          },
          {
            match: 'canBreak = func(start int) bool',
            note: '…can the rest from box start split?',
            tone: 'teal',
            role: 'recurse',
            why: 'A closure sees s, words, memo and seen without passing them each time.',
          },
          {
            match: 'if start == len(s)',
            note: 'the end: every letter covered',
            tone: 'pink',
            role: 'guard',
            why: 'Nothing left to split, so this cut path works.',
          },
          {
            match: 'return true',
            note: 'nothing left: success',
            tone: 'pink',
            role: 'result',
            why: 'canBreak(10) for catsanddog.',
          },
          {
            match: 'if seen[start]',
            note: 'asked before? just read the memo',
            tone: 'orange',
            role: 'lookup',
            why: 'catsandog: box 7 is reached again through cats + and, and the memo answers false at once.',
          },
          {
            match: 'return memo[start]',
            note: 'reuse the stored answer',
            tone: 'orange',
            role: 'result',
            why: 'This is what stops the dive from redoing the same work exponentially often.',
          },
          {
            match: 'seen[start] = true',
            note: 'mark this box as seen (?)',
            tone: 'orange',
            role: 'store',
            why: 'Marked before diving, so a repeat question never starts the same work twice.',
          },
          {
            match: 'for end := start + 1; end <= len(s); end++',
            note: 'try every word that starts here',
            tone: 'blue',
            role: 'loop',
            why: 'Pieces of every length from box start: c, ca, cat, cats…',
          },
          {
            match: 'if words[s[start:end]] && canBreak(end)',
            note: 'a sticker, then dive into the rest',
            tone: 'purple',
            role: 'recurse',
            why: 'The && only dives when the piece is a sticker. The call stack keeps the path, so no explicit stack is needed.',
          },
          {
            match: 'memo[start] = true',
            note: 'found a split: ✓',
            tone: 'green',
            role: 'store',
            why: 'One working split is enough for this box.',
          },
          {
            match: 'return true',
            note: 'stop at the first success',
            tone: 'green',
            role: 'result',
            why: 'cat → sand → dog: true flows back up.',
          },
          {
            match: 'memo[start] = false',
            note: 'no sticker worked: ✗, a dead end',
            tone: 'red',
            role: 'store',
            why: 'Saved so any other path that reaches this box gives up at once.',
          },
          {
            match: 'return false',
            note: 'this box cannot split',
            tone: 'red',
            role: 'result',
            why: 'Every piece from here failed.',
          },
          {
            match: 'return canBreak(0)',
            note: 'start the dive at box 0',
            tone: 'teal',
            role: 'recurse',
            why: 'Box 0 asks about the whole sign.',
          },
        ],
        cost: {
          time: 'n boxes × n ends × hashing up to n letters → O(n³ + D)',
          space: 'memo, seen and the call stack, plus the book → O(n + D)',
        },
      },
    },
  ],
};

export default spec;
