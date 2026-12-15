import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: words ["bca", "a", "bdca", "ba", "bda", "b"] → 4.
 * Go's sort.Slice gives a b ba bca bda bdca. Each word checks every word
 * before it; only words exactly one letter shorter get the two-finger check:
 *   a → 1 · b → 1 (a same length) · ba: a ✓, b ✓ → 2
 *   bca: ba ✓ → 3 · bda: ba ✓ → 3 (bca same length)
 *   bdca: bca ✓ → 4, bda ✓ (4, not better)
 * chain = [1, 1, 2, 3, 3, 4]. 15 pairs looked at, 6 finger checks, all pass.
 * Finger check bca vs bdca: b=b, c≠d → skip d, c=c, a=a → true.
 */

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
  solution: {
    approachId: 'pairwise-predecessor-dynamic-programming',
    label: 'Pairwise predecessor dynamic programming',
    file: 'variants/pairwise-predecessors.go',
  },
  title: 'String chain by comparing pairs',
  kicker: 'Line the words up by length, then hold each one against every shorter word',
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
        footer: 'This time: hold two words side by side and compare them.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Shrink a word, or compare pairs?',
      tone: 'pink',
      body: [
        'The main way takes each word, cuts out one letter at a time, and looks the shorter word up in a map.',
        'This way builds no new words. It holds each word against [[green|every word before it]] and, when one is exactly one letter shorter, checks with [[orange|two fingers]] whether one slipped-in letter explains the difference.',
      ],
      note: 'No map needed — but every pair of words gets looked at, so a long list costs about n × n looks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the step before a word',
        cards: [
          {
            title: 'Shrink, look up',
            lines: ['cut out each letter', 'look it up in a map', 'the main way'],
            value: 'n · L²',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Compare pairs',
            lines: ['every earlier word', 'one letter shorter?', 'two-finger check'],
            value: 'n² · L',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the pair comparisons. Both sort first.',
      },
    },
    {
      id: 'two-fingers',
      label: 'Two fingers',
      title: 'Is bca one step before bdca?',
      tone: 'orange',
      body: [
        'Put one finger on each word. Same letter? [[green|Both fingers]] step on. Different? That letter of the longer word must be the slipped-in one: [[orange|skip it]] — but only once.',
        'If the shorter word runs out, it fits inside the longer one with one letter added.',
      ],
      note: 'A second mismatch would mean two new letters — not one step.',
      scene: {
        kind: 'array',
        headline: 'shorter: bca · longer: bdca',
        rows: [
          { label: 'shorter', values: ['b', 'c', 'a'] },
          { label: 'longer', values: ['b', 'd', 'c', 'a'] },
        ],
        frames: [
          {
            hint: 'b and b: the same letter. Both fingers step on.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'blue' },
              { row: 1, at: 0, label: 'right', tone: 'purple' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            board: [{ label: 'skipped', value: 'no', tone: 'orange' }],
          },
          {
            hint: 'c and d differ. The d must be the new letter: skip it. Only right steps on.',
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 1, label: 'right', tone: 'purple' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'skipped', value: 'yes — the d', tone: 'orange' }],
          },
          {
            hint: 'c and c: the same. Both step on.',
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'blue' },
              { row: 1, at: 2, label: 'right', tone: 'purple' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 2], tone: 'green' }],
            board: [{ label: 'skipped', value: 'yes — the d', tone: 'orange' }],
          },
          {
            hint: 'a and a: the same. Both step on.',
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'blue' },
              { row: 1, at: 3, label: 'right', tone: 'purple' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 3], tone: 'green' }],
            board: [{ label: 'skipped', value: 'yes — the d', tone: 'orange' }],
          },
          {
            hint: 'bca is used up, with just one letter skipped. bca → bdca is one step!',
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'blue' },
              { row: 1, at: 4, label: 'right', tone: 'purple' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'skipped', value: 'only the d', tone: 'orange' },
              { label: 'answer', value: 'fits ✓', tone: 'green' },
            ],
            say: { text: 'bca + d = bdca', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Shortest first',
      title: 'Line the words up, shortest first',
      tone: 'purple',
      body: [
        'The step before a word is always one letter shorter. So handle the words [[purple|shortest first]]: when we reach a word, every word that could come before it is already done.',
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
      label: 'Compare every pair',
      title: 'Each word checks every word before it',
      tone: 'green',
      body: [
        'Each word starts as a chain of [[green|1]]. Then it looks at every word before it. Not exactly one letter shorter? [[red|Skip]]. One shorter and the fingers agree? This word can be [[green|its chain + 1]].',
      ],
      note: 'Keep the best: a word can have more than one word that fits before it.',
      scene: {
        ...chart,
        headline: 'chain = longest chain ending at this word',
        frames: [
          {
            hint: '“a”: no words before it. A chain of 1.',
            values: [sorted, upTo(0)],
            pointers: [{ at: 0, label: 'word', tone: 'teal' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'pairs', value: 'none yet' }],
          },
          {
            hint: '“b”: the only word before it, “a”, is just as long. A chain of 1.',
            values: [sorted, upTo(1)],
            pointers: [{ at: 1, label: 'word', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'a', value: 'same length ✗', tone: 'red' }],
          },
          {
            hint: '“ba”: “a” fits (slip b in front) and so does “b”. Chain 1 + 1 = 2.',
            values: [sorted, upTo(2)],
            pointers: [{ at: 2, label: 'word', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 0, to: 2, tone: 'green', label: '+1' },
              { row: 1, from: 1, to: 2, tone: 'green' },
            ],
            board: [
              { label: 'a', value: 'fits ✓ (1)', tone: 'green' },
              { label: 'b', value: 'fits ✓ (1)', tone: 'green' },
            ],
          },
          {
            hint: '“bca”: “a” and “b” are two letters short. “ba” fits: chain 2 + 1 = 3.',
            values: [sorted, upTo(3)],
            pointers: [{ at: 3, label: 'word', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 3, tone: 'green', label: '+1' }],
            board: [
              { label: 'a, b', value: 'too short ✗', tone: 'red' },
              { label: 'ba', value: 'fits ✓ (2)', tone: 'green' },
            ],
          },
          {
            hint: '“bda”: again only “ba” fits, and “bca” is just as long. Chain 3.',
            values: [sorted, upTo(4)],
            pointers: [{ at: 4, label: 'word', tone: 'teal' }],
            marks: [
              { from: 0, to: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 2, to: 4, tone: 'green', label: '+1' }],
            board: [
              { label: 'a, b', value: 'too short ✗', tone: 'red' },
              { label: 'ba', value: 'fits ✓ (2)', tone: 'green' },
              { label: 'bca', value: 'same length ✗', tone: 'red' },
            ],
          },
          {
            hint: '“bdca”: “bca” and “bda” both fit, each with chain 3. bdca gets 3 + 1 = 4!',
            values: [sorted, upTo(5)],
            pointers: [{ at: 5, label: 'word', tone: 'teal' }],
            marks: [
              { from: 0, to: 2, tone: 'red', style: 'cross' },
              { from: 3, to: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 3, to: 5, tone: 'green', label: '+1' },
              { row: 1, from: 4, to: 5, tone: 'green' },
            ],
            board: [
              { label: 'a, b, ba', value: 'too short ✗', tone: 'red' },
              { label: 'bca', value: 'fits ✓ (3)', tone: 'green' },
              { label: 'bda', value: 'fits ✓ (3)', tone: 'green' },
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
        'The biggest number in the chain row is [[pink|4]]. Follow the labelled hops back from bdca: bdca ← bca ← ba ← a.',
        'So one longest chain is **a → ba → bca → bdca**. (a → ba → bda → bdca works too.)',
      ],
      note: 'Answer: a chain of 4 words.',
      scene: {
        ...chart,
        headline: 'One longest chain',
        frames: [
          {
            hint: 'a → ba → bca → bdca: one new letter each step.',
            values: [sorted, final],
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 2, to: 3, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 2, tone: 'pink', label: '+b' },
              { from: 2, to: 3, tone: 'pink', label: '+c' },
              { from: 3, to: 5, tone: 'pink', label: '+d' },
            ],
            board: [{ label: 'answer', value: '4', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many pairs',
      title: 'Every pair gets a look',
      tone: 'purple',
      body: [
        'Six words make 15 pairs. Only the 6 pairs that are exactly one letter apart need the finger check, but all 15 get looked at.',
        'The pairs grow like n × n ÷ 2, so on a long list the main way’s cut-and-look-up wins: one cut per letter.',
      ],
      note: 'Main way on these six words: 1 + 1 + 2 + 3 + 3 + 4 = 14 cuts.',
      scene: {
        kind: 'growth',
        headline: 'Pairs of words looked at',
        rows: [
          { left: '6 words', right: '15 pairs' },
          { left: '100 words', right: '4,950 pairs' },
          { left: '1,000 words', right: '499,500 pairs' },
        ],
        mood: 'worried',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'dp is the chain row, one box per sorted word. chainPredecessor is the two-finger check, with skipped remembering the one letter it may jump over.',
      ],
      note: 'The length test comes first, so most pairs never reach the finger check.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc longestStrChain(words []string) int {\n\tordered := append([]string(nil), words...)\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn len(ordered[left]) < len(ordered[right])\n\t})\n\tdp := make([]int, len(ordered))\n\tbest := 1\n\tfor current := range ordered {\n\t\tdp[current] = 1\n\t\tfor previous := 0; previous < current; previous++ {\n\t\t\tif len(ordered[previous])+1 == len(ordered[current]) && chainPredecessor(ordered[previous], ordered[current]) {\n\t\t\t\tif dp[previous]+1 > dp[current] {\n\t\t\t\t\tdp[current] = dp[previous] + 1\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tif dp[current] > best {\n\t\t\tbest = dp[current]\n\t\t}\n\t}\n\treturn best\n}\n\nfunc chainPredecessor(shorter, longer string) bool {\n\tleft, right := 0, 0\n\tskipped := false\n\tfor left < len(shorter) && right < len(longer) {\n\t\tif shorter[left] == longer[right] {\n\t\t\tleft++\n\t\t\tright++\n\t\t\tcontinue\n\t\t}\n\t\tif skipped {\n\t\t\treturn false\n\t\t}\n\t\tskipped = true\n\t\tright++\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'ordered := append([]string(nil), words...)',
            note: 'a copy of the words to reorder',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting a copy leaves the caller’s list alone.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'shortest words first',
            tone: 'purple',
            role: 'sort',
            why: 'A word can only grow from a shorter one, so after sorting every possible step-before sits to its left.',
          },
          {
            match: 'return len(ordered[left]) < len(ordered[right])',
            note: 'order by length only',
            tone: 'purple',
            role: 'compare',
            why: 'Words of the same length can never chain to each other, so their order does not matter.',
          },
          {
            match: 'dp := make([]int, len(ordered))',
            note: 'the chain row: one box per word',
            tone: 'green',
            role: 'setup',
            why: 'Box i = longest chain that ENDS on word i, the fact longer words build on.',
          },
          {
            match: 'best := 1',
            note: 'one word alone is a chain of 1',
            tone: 'pink',
            role: 'setup',
            why: 'The answer can end on any word, so the best box is tracked as we go.',
          },
          {
            match: 'for current := range ordered',
            note: 'each word in turn, short to long',
            tone: 'teal',
            role: 'loop',
            why: 'Every shorter word’s box is final before a longer word reads it.',
          },
          {
            match: 'dp[current] = 1',
            note: 'every word starts as a chain of 1',
            tone: 'green',
            role: 'store',
            why: 'Even with no step-before, like a and b, a word is a chain by itself.',
          },
          {
            match: 'for previous := 0; previous < current; previous++',
            note: 'look at every word before it',
            tone: 'teal',
            role: 'loop',
            why: 'This method compares pairs — 15 for six words — instead of the reference’s trick of deleting each letter and looking the result up.',
          },
          {
            match: 'if len(ordered[previous])+1 == len(ordered[current]) && chainPredecessor',
            note: 'one letter shorter, and it fits?',
            tone: 'orange',
            role: 'compare',
            why: 'The cheap length test runs first, so only 6 of the 15 pairs need the slower finger check.',
          },
          {
            match: 'if dp[previous]+1 > dp[current]',
            note: 'a longer chain through it?',
            tone: 'green',
            role: 'compare',
            why: 'bdca fits after both bca and bda (3 each); only a strictly longer chain changes the box.',
          },
          {
            match: 'dp[current] = dp[previous] + 1',
            note: 'its chain + 1',
            tone: 'green',
            role: 'store',
            why: 'The current word extends the best chain ending on the shorter word by one.',
          },
          {
            match: 'if dp[current] > best',
            note: 'longest chain so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Check each word’s final box against the best.',
          },
          {
            match: 'best = dp[current]',
            note: 'remember the longest chain',
            tone: 'pink',
            role: 'update',
            why: 'bdca reaches 4: a → ba → bca → bdca, so the answer is [[pink|4]].',
          },
          {
            match: 'return best',
            note: 'the longest chain of any word',
            tone: 'pink',
            role: 'result',
            why: 'A chain can end on any word, so the answer is the best box: chain row [1, 1, 2, 3, 3, 4] gives [[pink|4]].',
          },
          {
            match: 'func chainPredecessor(shorter, longer string) bool',
            note: 'the two-finger check',
            tone: 'orange',
            role: 'recurse',
            why: 'A helper answers one question: is longer exactly shorter with one letter slipped in?',
          },
          {
            match: 'left, right := 0, 0',
            note: 'a finger on each word',
            tone: 'orange',
            role: 'setup',
            why: 'Both words are read left to right together, so two fingers start at the front.',
          },
          {
            match: 'skipped := false',
            note: 'no extra letter skipped yet',
            tone: 'orange',
            role: 'setup',
            why: 'Exactly one letter of the longer word may be extra; this flag remembers if it was used.',
          },
          {
            match: 'for left < len(shorter) && right < len(longer)',
            note: 'walk both words together',
            tone: 'orange',
            role: 'loop',
            why: 'Stop when either word runs out.',
          },
          {
            match: 'if shorter[left] == longer[right]',
            note: 'same letter: both fingers step on',
            tone: 'green',
            role: 'compare',
            why: 'Like b = b in bca vs bdca: that letter is shared, so move on in both.',
          },
          {
            match: 'left++',
            note: 'step on in the short word',
            tone: 'green',
            role: 'move',
            why: 'This letter of the shorter word is matched.',
          },
          {
            match: 'right++',
            note: 'and in the long word',
            tone: 'green',
            role: 'move',
            why: 'Its partner in the longer word is used up too.',
          },
          {
            match: 'continue',
            note: 'check the next pair',
            tone: 'green',
            role: 'loop',
            why: 'A match needs no skip, so jump straight to the next letters.',
          },
          {
            match: 'if skipped',
            note: 'a second mismatch: not one step',
            tone: 'red',
            role: 'guard',
            why: 'Two extra letters means the words are more than one step apart.',
          },
          {
            match: 'return false',
            note: 'it does not fit',
            tone: 'red',
            role: 'result',
            why: 'No single slipped-in letter turns shorter into longer.',
          },
          {
            match: 'skipped = true',
            note: 'first mismatch: skip the new letter',
            tone: 'orange',
            role: 'update',
            why: 'c ≠ d in bca vs bdca: the d is the one new letter, so spend the skip on it.',
          },
          {
            match: 'right++',
            note: 'only the long word’s finger moves',
            tone: 'orange',
            role: 'move',
            why: 'The short word’s letter is still waiting to be matched against the next one.',
          },
          {
            match: 'return true',
            note: 'shorter word used up: it fits',
            tone: 'green',
            role: 'result',
            why: 'Every short letter found its partner with at most one skip — any leftover long letter is the new one.',
          },
        ],
        cost: {
          time: 'every pair × a finger check → O(n²·L + n log n)',
          space: 'the sorted copy and the chain row → O(n)',
        },
      },
    },
  ],
};

export default spec;
