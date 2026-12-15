import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: words ["bca", "a", "bdca", "ba", "bda", "b"] → 4 (a → ba → bda → bdca). */

const empty = '';
const shuffled = ['bca', 'a', 'bdca', 'ba', 'bda', 'b'];
const sorted = ['a', 'b', 'ba', 'bca', 'bda', 'bdca'];
const final = [1, 1, 2, 3, 3, 4];
const upTo = (k: number): SpecCell[] => final.map((v, i) => (i <= k ? v : empty));

const chart: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'words', values: sorted },
    { label: 'chain', values: upTo(-1) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-68-longest-string-chain',
  title: 'How Longest String Chain works',
  kicker: 'Six words, and a word that grows by slipping in one letter at a time',
  steps: [
    {
      id: 'story',
      label: 'Growing words',
      title: 'Grow a word one letter at a time',
      tone: 'teal',
      body: [
        'Your word game has six words: bca, a, bdca, ba, bda, b. A word [[teal|grows]] when you slip **exactly one** new letter in anywhere — the old letters stay in order.',
        'How long a [[pink|chain]] of growing words can you build from the list?',
      ],
      note: 'A single word on its own is already a chain of length 1.',
      scene: {
        kind: 'story',
        headline: 'Longest chain of growing words?',
        props: [
          { icon: 'letters', label: 'Six words', sub: 'bca a bdca ba…', tone: 'teal' },
          { icon: 'puzzle', label: 'Slip in 1 letter', sub: 'anywhere', tone: 'orange' },
          { icon: 'trophy', label: 'Longest chain', sub: 'how many words?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Every word in the chain must come from the list.',
      },
    },
    {
      id: 'rules',
      label: 'What is one step?',
      title: 'What counts as one step?',
      tone: 'blue',
      body: [
        'ba → bda is a step: a [[green|d]] slipped into the middle, and b, a keep their order.',
        'Moving letters around is [[red|not]] a step, and neither is adding two letters at once.',
      ],
      note: 'One step = one new letter, nothing moved.',
      scene: {
        kind: 'cards',
        headline: 'Steps and not-steps',
        cards: [
          {
            title: 'Slip one in',
            lines: ['ba → bda', 'd slipped into', 'the middle'],
            value: '✓',
            tone: 'green',
            wins: true,
          },
          {
            title: 'Moved letters',
            lines: ['bda → bad', 'same letters,', 'new order'],
            value: '✗',
            tone: 'red',
          },
          {
            title: 'Two at once',
            lines: ['ba → bdca', 'two new letters', 'in one go'],
            value: '✗',
            tone: 'red',
          },
        ],
      },
    },
    {
      id: 'backwards',
      label: 'Shrink, don’t grow',
      title: 'Look backwards, not forwards',
      tone: 'orange',
      body: [
        'Growing a word means trying all 26 letters in every gap — 130 tries for a 4-letter word.',
        'Shrinking is way easier: take out [[orange|one letter at a time]]. A 4-letter word has only **4** shorter versions. If one is in the list, our chain can step from it.',
      ],
      note: 'best(word) = 1 + best(shorter version), over every shorter version in the list.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to link the words',
        cards: [
          {
            title: 'Grow forwards',
            lines: ['try 26 letters', 'in each of 5 gaps', '= 130 tries'],
            value: 'slow',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Shrink backwards',
            lines: ['take out each letter', 'dca, bca, bda, bdc', '= just 4 tries'],
            value: 'fast',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'A notebook remembers the best chain ending at each word.',
      },
    },
    {
      id: 'sort',
      label: 'Shortest first',
      title: 'Line the words up, shortest first',
      tone: 'purple',
      body: [
        'A word’s shorter version is always one letter shorter. So handle the words [[purple|shortest first]]: when we reach a word, everything it could shrink to is already in the notebook.',
      ],
      note: 'Words of the same length can go in any order — they never feed each other.',
      scene: {
        kind: 'array',
        headline: 'Sort the words by length',
        rows: [{ label: 'words', values: shuffled }],
        frames: [
          {
            hint: 'The words as given: lengths 3, 1, 4, 2, 3, 1.',
            marks: [{ from: 0, to: 5, tone: 'faint', style: 'bracket' }],
          },
          {
            hint: 'Sorted by length: 1-letter words, then 2, then 3, then 4.',
            values: [sorted],
            fresh: true,
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'purple', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fill the notebook',
      title: 'Fill the notebook word by word',
      tone: 'green',
      body: [
        'Each word starts as a chain of [[green|1]]. Then take out each letter in turn; if the shorter word is in the notebook, this word can be [[green|its chain + 1]].',
      ],
      note: 'Keep the best: a word can have more than one shorter version in the list.',
      scene: {
        ...chart,
        headline: 'chain = longest chain ending at this word',
        frames: [
          {
            hint: '“a”: taking out its letter leaves nothing. Chain of 1.',
            values: [sorted, upTo(0)],
            pointers: [{ at: 0, label: 'w', tone: 'teal' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'no a', value: '(empty) ✗', tone: 'red' }],
          },
          {
            hint: '“b”: same — a chain of 1.',
            values: [sorted, upTo(1)],
            pointers: [{ at: 1, label: 'w', tone: 'teal' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'no b', value: '(empty) ✗', tone: 'red' }],
          },
          {
            hint: '“ba”: take out b → “a” (chain 1), so ba gets 2. Taking out a → “b” also gives 2.',
            values: [sorted, upTo(2)],
            pointers: [{ at: 2, label: 'w', tone: 'teal' }],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 2, tone: 'green', label: '+1' },
              { row: 1, from: 1, to: 2, tone: 'green', label: '+1' },
            ],
            board: [
              { label: 'no b', value: 'a (1) ✓', tone: 'green' },
              { label: 'no a', value: 'b (1) ✓', tone: 'green' },
            ],
          },
          {
            hint: '“bca”: take out c → “ba” (chain 2). bca gets 3. “ca” and “bc” aren’t words.',
            values: [sorted, upTo(3)],
            pointers: [{ at: 3, label: 'w', tone: 'teal' }],
            marks: [{ row: 1, from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 3, tone: 'green', label: '+1' }],
            board: [
              { label: 'no b', value: 'ca ✗', tone: 'red' },
              { label: 'no c', value: 'ba (2) ✓', tone: 'green' },
              { label: 'no a', value: 'bc ✗', tone: 'red' },
            ],
          },
          {
            hint: '“bda”: take out d → “ba” (chain 2). bda gets 3 too.',
            values: [sorted, upTo(4)],
            pointers: [{ at: 4, label: 'w', tone: 'teal' }],
            marks: [{ row: 1, from: 4, tone: 'orange', style: 'fill' }],
            hops: [{ row: 1, from: 2, to: 4, tone: 'green', label: '+1' }],
            board: [
              { label: 'no b', value: 'da ✗', tone: 'red' },
              { label: 'no d', value: 'ba (2) ✓', tone: 'green' },
              { label: 'no a', value: 'bd ✗', tone: 'red' },
            ],
          },
          {
            hint: '“bdca”: “bca” and “bda” both have chain 3. bdca gets 3 + 1 = 4!',
            values: [sorted, upTo(5)],
            pointers: [{ at: 5, label: 'w', tone: 'teal' }],
            marks: [
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 3, to: 5, tone: 'green', label: '+1' },
              { row: 1, from: 4, to: 5, tone: 'green', label: '+1' },
            ],
            board: [
              { label: 'no b', value: 'dca ✗', tone: 'red' },
              { label: 'no d', value: 'bca (3) ✓', tone: 'green' },
              { label: 'no c', value: 'bda (3) ✓', tone: 'green' },
              { label: 'no a', value: 'bdc ✗', tone: 'red' },
            ],
            say: { text: 'The longest chain ends at bdca: 4 words', tone: 'pink' },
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
        'The biggest number in the notebook is [[pink|4]]. Follow the hops back from bdca: bdca ← bda ← ba ← a.',
        'So one longest chain is **a → ba → bda → bdca**. (b → ba → bca → bdca works too.)',
      ],
      note: 'Answer: a chain of 4 words.',
      scene: {
        ...chart,
        headline: 'One longest chain',
        frames: [
          {
            hint: 'a → ba → bda → bdca: one new letter each step.',
            values: [sorted, final],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 2, tone: 'pink', label: '+b' },
              { from: 2, to: 4, tone: 'pink', label: '+d' },
              { from: 4, to: 5, tone: 'pink', label: '+c' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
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
        'The notebook is a Go map from each word to its best chain. The rest is: sort, then shrink every word one letter at a time.',
      ],
      note: 'Looking a word up in the map is instant.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc longestStrChain(words []string) int {\n\tsort.Slice(words, func(i, j int) bool { return len(words[i]) < len(words[j]) })\n\tdp := map[string]int{}\n\tres := 1\n\tfor _, w := range words {\n\t\tdp[w] = 1\n\t\tfor i := 0; i < len(w); i++ {\n\t\t\tpred := w[:i] + w[i+1:]\n\t\t\tif v, ok := dp[pred]; ok && v+1 > dp[w] {\n\t\t\t\tdp[w] = v + 1\n\t\t\t}\n\t\t}\n\t\tif dp[w] > res {\n\t\t\tres = dp[w]\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'sort.Slice',
            note: 'shortest words first',
            tone: 'purple',
            role: 'sort',
            why: 'A word’s shorter versions are one letter shorter, so sorting by length means they are already in the notebook.',
          },
          {
            match: 'dp := map',
            note: 'the notebook: word → best chain',
            tone: 'green',
            role: 'setup',
            why: 'Looking up a shorter word by its spelling is instant with a map.',
          },
          {
            match: 'res := 1',
            note: 'one word alone is a chain of 1',
            tone: 'pink',
            role: 'setup',
            why: 'Any single word is already a chain, so the answer is at least 1.',
          },
          {
            match: 'for _, w := range words',
            note: 'visit every word, shortest first',
            tone: 'purple',
            role: 'loop',
            why: 'Each word is handled after all shorter words, so its chain can build on theirs.',
          },
          {
            match: 'dp[w] = 1',
            note: 'every word starts as a chain of 1',
            tone: 'green',
            role: 'store',
            why: 'Before looking at shorter words, w is at least a chain by itself.',
          },
          {
            match: 'i < len(w)',
            note: 'take out each letter in turn',
            tone: 'orange',
            role: 'loop',
            why: 'Shrinking is cheap: a 4-letter word like bdca has only 4 shorter versions to check.',
          },
          {
            match: 'pred := ',
            note: 'the word with letter i taken out',
            tone: 'orange',
            role: 'setup',
            why: 'bdca without its c is bda — the word one step down the chain.',
          },
          {
            match: 'dp[pred]; ok',
            note: 'in the notebook, and a longer chain?',
            tone: 'green',
            role: 'lookup',
            why: 'Only words in the list count, and we keep the shorter word with the longest chain.',
          },
          {
            match: 'dp[w] = v + 1',
            note: 'its chain + 1',
            tone: 'green',
            role: 'store',
            why: 'bda has a chain of 3, so bdca can be the 4th word on top of it.',
          },
          {
            match: 'if dp[w] > res',
            note: 'longer than the best so far?',
            tone: 'pink',
            role: 'compare',
            why: 'The longest chain can end at any word, so we check every one.',
          },
          {
            match: 'res = dp[w]',
            note: 'remember the longest chain',
            tone: 'pink',
            role: 'update',
            why: 'bdca reaches 4 — the longest chain in the list.',
          },
          {
            match: 'return res',
            note: 'the longest chain: 4 words',
            tone: 'pink',
            role: 'result',
            why: 'a → ba → bda → bdca is [[pink|4]] words long.',
          },
        ],
        cost: {
          time: 'sort, then n words × L cuts × L letters → O(n log n + n·L²)',
          space: 'the notebook holds every word → O(n)',
        },
      },
    },
  ],
};

export default spec;
