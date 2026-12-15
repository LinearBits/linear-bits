import type { ArrayScene, ScribbleSpec, SpecCell, SpecStrip } from '../../spec/scribbleSpec';

/*
 * Example: s = "catsanddog", wordDict = ["cat", "cats", "and", "sand", "dog"] → true.
 * Box k of the drawing = the first k letters; box 0 is "nothing yet" (dp[0] = true).
 *
 * Instrumented trace (pythonSolution; for each i, the cuts j with dp[j] true):
 *   i=1  c          j=0 "c" ✗                                  → ✗
 *   i=2  ca         j=0 "ca" ✗                                 → ✗
 *   i=3  cat        j=0 "cat" ✓ (break)                        → ✓
 *   i=4  cats       j=0 "cats" ✓ (break)                       → ✓
 *   i=5  catsa      j=0 "catsa", j=3 "sa", j=4 "a" ✗           → ✗
 *   i=6  catsan     j=0 "catsan", j=3 "san", j=4 "an" ✗        → ✗
 *   i=7  catsand    j=0 "catsand" ✗, j=3 "sand" ✓ (break)      → ✓
 *   i=8  catsandd   j=0, 3, 4, 7: "catsandd" "sandd" "andd" "d" ✗ → ✗
 *   i=9  catsanddo  j=0, 3, 4, 7: … "do" ✗                     → ✗
 *   i=10 catsanddog j=0, 3, 4 ✗, j=7 "dog" ✓ (break)           → ✓
 *   dp = T F F T T F F T F F T → return true.
 * (Same dictionary, s = "catsandog" → false: box 9 stays ✗.)
 */

const Y = '✓';
const N = '✗';
const e = '';
const letters: SpecCell[] = [e, 'c', 'a', 't', 's', 'a', 'n', 'd', 'd', 'o', 'g'];
const final: SpecCell[] = [Y, N, N, Y, Y, N, N, Y, N, N, Y];
const upTo = (k: number): SpecCell[] => final.map((v, i) => (i <= k ? v : e));
const dict: SpecStrip = { label: 'stickers', items: ['cat', 'cats', 'and', 'sand', 'dog'] };

const sign: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'letters', values: letters },
    { label: 'can split', values: upTo(0) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-strings-word-break',
  title: 'How Word Break works',
  kicker: 'A shop sign with no spaces, a sticker book of words, and stepping stones',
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
        footer: 'Stickers go end to end, in order, and cover every letter.',
      },
    },
    {
      id: 'two-ways',
      label: 'Try every cut?',
      title: 'Try every way to cut?',
      tone: 'pink',
      body: [
        'Between any two letters you can cut or not cut. Ten letters have nine gaps, so there are 2 × 2 × … = [[red|512]] ways to cut — and every extra letter doubles it.',
        'The smart way: walk along the sign once and mark every spot where the letters **so far** can be cut cleanly into words.',
      ],
      note: 'A clean spot is a stepping stone: from there, one more sticker can reach a new stone.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the sign',
        cards: [
          {
            title: 'Every cut',
            lines: ['cut or not at 9 gaps', '2⁹ = 512 patterns', 'doubles per letter'],
            value: '512',
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'Stepping stones',
            lines: ['mark spots that split', 'build on old stones', 'one box per spot'],
            value: '11 boxes',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The stepping stone',
      title: 'A stone plus one sticker',
      tone: 'orange',
      body: [
        'Box k answers: can the [[blue|first k letters]] be split into words? Box 0 (nothing yet) is always ✓.',
        'Box k gets a ✓ when some earlier box j is a ✓ **and** the letters from j to k are one [[purple|sticker]]. A stone, plus one sticker, lands on a new stone.',
      ],
      note: 'In the code: dp[i] = true when dp[j] is true and s[j:i] is in words, for some j.',
      scene: {
        ...sign,
        headline: 'Box 3 is a stone, and “sand” reaches box 7',
        frames: [
          {
            hint: 'Box 3 is ✓ (cat). The letters after it, s a n d, are a sticker — so box 7 is ✓.',
            values: [letters, [Y, e, e, Y, e, e, e, '?', e, e, e]],
            marks: [
              { row: 0, from: 4, to: 7, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 7, tone: 'orange', style: 'fill' },
            ],
            hops: [{ row: 1, from: 3, to: 7, tone: 'purple', label: 'sand' }],
            strip: dict,
            say: { text: 'stone 3 + “sand” → stone 7', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the sign',
      title: 'Mark the stones, letter by letter',
      tone: 'green',
      body: [
        'For each box k, look back at every [[green|✓ stone]] j. Are the letters between them one sticker? The first yes makes box k a ✓, and the search **stops**.',
        'If no stone works, box k gets an [[red|✗]].',
      ],
      note: 'Only ✓ boxes are worth looking back at — an ✗ box is a dead end.',
      scene: {
        ...sign,
        headline: 'Box k: can the first k letters be split?',
        frames: [
          {
            hint: 'Start: box 0 is ✓ — splitting no letters at all always works.',
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            strip: dict,
            board: [
              { label: 'stones', value: '0', tone: 'green' },
              { label: 'box 0', value: '✓', tone: 'green' },
            ],
          },
          {
            hint: 'Box 1: from stone 0 the letters are just “c” — not a sticker. ✗',
            values: [letters, upTo(1)],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'red', label: 'c ✗' }],
            strip: dict,
            board: [
              { label: 'stones', value: '0', tone: 'green' },
              { label: 'box 1', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 2: from stone 0, “ca” is not a sticker either. ✗',
            values: [letters, upTo(2)],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'red', style: 'bracket' },
              { row: 1, from: 2, tone: 'red', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 2, tone: 'red', label: 'ca ✗' }],
            strip: dict,
            board: [
              { label: 'stones', value: '0', tone: 'green' },
              { label: 'box 2', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 3: from stone 0, “cat” IS a sticker. ✓ — a new stone.',
            values: [letters, upTo(3)],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 3, tone: 'green', label: 'cat ✓' }],
            strip: dict,
            board: [
              { label: 'stones', value: '0', tone: 'green' },
              { label: 'box 3', value: '✓', tone: 'green' },
            ],
          },
          {
            hint: 'Box 4: from stone 0, “cats” is a sticker too. ✓',
            values: [letters, upTo(4)],
            marks: [
              { row: 0, from: 1, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 1, from: 0, to: 4, tone: 'green', label: 'cats ✓' }],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3', tone: 'green' },
              { label: 'box 4', value: '✓', tone: 'green' },
            ],
          },
          {
            hint: 'Box 5: stones 0, 3, 4 give “catsa”, “sa”, “a” — none is a sticker. ✗',
            values: [letters, upTo(5)],
            marks: [{ row: 1, from: 5, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 5, tone: 'red' },
              { row: 1, from: 3, to: 5, tone: 'red', label: 'sa' },
              { row: 1, from: 4, to: 5, tone: 'red', label: 'a' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4', tone: 'green' },
              { label: 'box 5', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 6: “catsan”, “san”, “an” — still no sticker. ✗',
            values: [letters, upTo(6)],
            marks: [{ row: 1, from: 6, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 6, tone: 'red' },
              { row: 1, from: 3, to: 6, tone: 'red', label: 'san' },
              { row: 1, from: 4, to: 6, tone: 'red', label: 'an' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4', tone: 'green' },
              { label: 'box 6', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 7: “catsand” no, but from stone 3, “sand” is a sticker. ✓ — stop looking.',
            values: [letters, upTo(7)],
            marks: [
              { row: 0, from: 4, to: 7, tone: 'purple', style: 'bracket' },
              { row: 1, from: 7, tone: 'green', style: 'fill' },
            ],
            hops: [
              { row: 1, from: 0, to: 7, tone: 'red' },
              { row: 1, from: 3, to: 7, tone: 'green', label: 'sand ✓' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4', tone: 'green' },
              { label: 'box 7', value: '✓', tone: 'green' },
            ],
          },
          {
            hint: 'Box 8: stones 0, 3, 4, 7 give “catsandd”, “sandd”, “andd”, “d” — no sticker. ✗',
            values: [letters, upTo(8)],
            marks: [{ row: 1, from: 8, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 8, tone: 'red' },
              { row: 1, from: 3, to: 8, tone: 'red' },
              { row: 1, from: 4, to: 8, tone: 'red' },
              { row: 1, from: 7, to: 8, tone: 'red', label: 'd' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4 7', tone: 'green' },
              { label: 'box 8', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 9: “catsanddo”, “sanddo”, “anddo”, “do” — no sticker. ✗',
            values: [letters, upTo(9)],
            marks: [{ row: 1, from: 9, tone: 'red', style: 'fill' }],
            hops: [
              { row: 1, from: 0, to: 9, tone: 'red' },
              { row: 1, from: 3, to: 9, tone: 'red' },
              { row: 1, from: 4, to: 9, tone: 'red' },
              { row: 1, from: 7, to: 9, tone: 'red', label: 'do' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4 7', tone: 'green' },
              { label: 'box 9', value: '✗', tone: 'red' },
            ],
          },
          {
            hint: 'Box 10: stones 0, 3, 4 fail, but from stone 7, “dog” is a sticker. ✓',
            values: [letters, upTo(10)],
            marks: [
              { row: 0, from: 8, to: 10, tone: 'purple', style: 'bracket' },
              { row: 1, from: 10, tone: 'pink', style: 'fill' },
              { row: 1, from: 10, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 10, tone: 'red' },
              { row: 1, from: 3, to: 10, tone: 'red' },
              { row: 1, from: 4, to: 10, tone: 'red' },
              { row: 1, from: 7, to: 10, tone: 'green', label: 'dog ✓' },
            ],
            strip: dict,
            board: [
              { label: 'stones', value: '0 3 4 7', tone: 'green' },
              { label: 'box 10', value: '✓', tone: 'pink' },
            ],
            say: { text: 'the last box is ✓ → return true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'stop-early',
      label: 'Stop at the first yes',
      title: 'Two ways in — one is enough',
      tone: 'purple',
      body: [
        'Box 7 can be reached two ways: **cat + sand** and **cats + and**. The code tried stone 0, then stone 3, found “sand”, and stopped.',
        'It never even checked stone 4. A box only needs [[green|one]] way in to be a ✓, so the **break** saves work.',
      ],
      note: 'The stones are tried from the left: j = 0, 1, 2, … and the first match wins.',
      scene: {
        ...sign,
        headline: 'Box 7: cat + sand, or cats + and',
        frames: [
          {
            hint: 'Found first: stone 0 → “cat” → stone 3 → “sand” → box 7. Stop here.',
            values: [letters, upTo(7)],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'green', style: 'bracket' },
              { row: 1, from: 7, tone: 'green', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 3, tone: 'green', label: 'cat' },
              { row: 1, from: 3, to: 7, tone: 'green', label: 'sand' },
            ],
            strip: dict,
          },
          {
            hint: 'Never checked: stone 4 → “and” → box 7 would also work, but the search had stopped.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'purple', style: 'bracket' },
              { row: 0, from: 5, to: 7, tone: 'purple', style: 'bracket' },
              { row: 1, from: 7, tone: 'green', style: 'ring' },
            ],
            hops: [
              { row: 1, from: 0, to: 4, tone: 'purple', label: 'cats' },
              { row: 1, from: 4, to: 7, tone: 'purple', label: 'and' },
            ],
            strip: dict,
            say: { text: 'one ✓ is enough — break', tone: 'purple' },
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
        'The last box is a [[pink|✓]], so the whole sign can be covered: **cat · sand · dog** (or cats · and · dog).',
        'The stones are boxes 0, 3, 4, 7 and 10 — every one of them is where some sticker ends.',
      ],
      note: 'Answer: true. With one d less, “catsandog”, box 9 stays ✗ and the answer is false.',
      scene: {
        ...sign,
        headline: 'The last box holds the answer',
        frames: [
          {
            hint: 'Stones 0 → 3 → 7 → 10: cat, sand, dog. The whole sign is covered.',
            values: [letters, final],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'purple', style: 'bracket' },
              { row: 0, from: 8, to: 10, tone: 'orange', style: 'bracket' },
              { row: 1, from: 10, tone: 'pink', style: 'fill' },
              { row: 1, from: 10, tone: 'pink', style: 'ring' },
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
        'The sticker book is a set of words. dp is the row of boxes: dp[i] says whether the first i letters split. For each box, j runs over the earlier boxes and s[j:i] is the letters between them.',
      ],
      note: 'Each box looks back at up to n stones, and looking up s[j:i] reads up to n letters.',
      scene: {
        kind: 'code',
        code: 'func wordBreak(s string, wordDict []string) bool {\n\twords := map[string]bool{}\n\tfor _, w := range wordDict {\n\t\twords[w] = true\n\t}\n\tn := len(s)\n\tdp := make([]bool, n+1)\n\tdp[0] = true\n\tfor i := 1; i <= n; i++ {\n\t\tfor j := 0; j < i; j++ {\n\t\t\tif dp[j] && words[s[j:i]] {\n\t\t\t\tdp[i] = true\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn dp[n]\n}\n',
        notes: [
          {
            match: 'words := map[string]bool{}',
            note: 'the sticker book, for quick look-ups',
            tone: 'purple',
            role: 'setup',
            why: 'A set answers "is s[j:i] a sticker?" in one step instead of scanning all five words.',
          },
          {
            match: 'for _, w := range wordDict {',
            note: 'go through the sticker book',
            tone: 'purple',
            role: 'loop',
            why: 'Every word must be in the set before the sign is checked.',
          },
          {
            match: 'words[w] = true',
            note: 'add the sticker to the set',
            tone: 'purple',
            role: 'store',
            why: 'cat, cats, and, sand and dog are now one lookup away.',
          },
          {
            match: 'n := len(s)',
            note: '10 letters on the sign',
            tone: 'blue',
            role: 'setup',
            why: 'The boxes run from 0 to n, one per spot between letters.',
          },
          {
            match: 'dp := make([]bool, n+1)',
            note: 'one box per spot: 0 … n',
            tone: 'blue',
            role: 'setup',
            why: 'Box k answers: can the first k letters be split into stickers?',
          },
          {
            match: 'dp[0] = true',
            note: 'box 0: nothing yet always splits',
            tone: 'green',
            role: 'store',
            why: 'The empty start is the first [[green|stone]] every sticker can step from.',
          },
          {
            match: 'for i := 1; i <= n; i++ {',
            note: 'fill the boxes left to right',
            tone: 'teal',
            role: 'loop',
            why: 'Box i only needs earlier boxes, so filling left to right has them ready.',
          },
          {
            match: 'for j := 0; j < i; j++ {',
            note: 'look back at every earlier box',
            tone: 'orange',
            role: 'loop',
            why: 'Any earlier stone could be where the last sticker begins; stones are tried from the left.',
          },
          {
            match: 'if dp[j] && words[s[j:i]] {',
            note: 'a ✓ stone, then one sticker to i?',
            tone: 'purple',
            role: 'lookup',
            why: 'Box 7: stone 3 plus "sand" lands on 7. An ✗ box is a dead end and is skipped.',
          },
          {
            match: 'dp[i] = true',
            note: 'box i becomes a stone',
            tone: 'green',
            role: 'store',
            why: 'The stones end up at 0, 3, 4, 7 and 10.',
          },
          {
            match: 'break',
            note: 'one way in is enough — stop',
            tone: 'purple',
            role: 'guard',
            why: 'Box 7 found cat + sand and never checked cats + and: one way in is all it needs.',
          },
          {
            match: 'return dp[n]',
            note: 'the last box: can the whole sign split?',
            tone: 'pink',
            role: 'result',
            why: 'Box 10 is ✓ (cat · sand · dog), so the answer is true.',
          },
        ],
        cost: {
          time: 'n boxes × n stones × hashing up to n letters → O(n³)',
          space: 'n + 1 boxes, plus the word set → O(n + total dict size)',
        },
      },
    },
  ],
};

export default spec;
