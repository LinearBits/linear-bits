import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: s = "aab", p = "c*a*b" → true, as in the main explainer.
 * matches[i][j] = do the first i letters fit the first j rule pieces? (Go starts it all false.)
 * Row 0: (0,0) ✓; j=2 '*' copies (0,0) ✓; j=4 '*' copies (0,2) ✓.
 * Row 1 "a":   c ✗ · c* skip (1,0) ✗, c≠a · a fits → (0,2) ✓ · a* skip (1,2) ✗ | eat (0,4) ✓ → ✓ · b ✗
 * Row 2 "aa":  c ✗ · c* ✗ · a fits → (1,2) ✗ · a* skip (2,2) ✗ | eat (1,4) ✓ → ✓ · b ✗
 * Row 3 "aab": c ✗ · c* ✗ · a ≠ b ✗ · a* skip (3,2) ✗, can't eat b → ✗ · b fits → (2,4) ✓
 * Final rows: ✓✗✓✗✓✗ / ✗✗✗✓✓✗ / ✗✗✗✗✓✗ / ✗✗✗✗✗✓ → matches[3][5] = true.
 * (Blank = not reached by the loops yet; Go already holds false there.)
 */

const yes = '✓';
const no = '✗';

/** One string per row: T = ✓, F = ✗, space = not reached yet. */
const t = (...rows: string[]): SpecCell[][] =>
  [0, 1, 2, 3].map((r) =>
    Array.from({ length: 6 }, (_, c) => {
      const ch = rows[r]?.[c] ?? ' ';
      return ch === 'T' ? yes : ch === 'F' ? no : '';
    }),
  );

const row0 = 'TFTFTF';
const row1 = 'FFFTTF';
const row2 = 'FFFFTF';
const row3 = 'FFFFFT';

const table: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['—', 'a', 'a', 'b'],
  colLabels: ['—', 'c', '*', 'a', '*', 'b'],
};

const spec: ScribbleSpec = {
  itemId: 'imp-82-regular-expression-matching',
  solution: {
    approachId: 'bottom-up-regex-table',
    label: 'Bottom-up regex table',
    file: 'variants/bottom-up-regex-table.go',
  },
  title: 'Regex matching with a bottom-up table',
  kicker: 'Fill a yes/no table from the shortest pieces up, row by row',
  steps: [
    {
      id: 'story',
      label: 'The door robot',
      title: 'Does the name fit the rule?',
      tone: 'teal',
      body: [
        'A picky [[teal|door robot]] only lets in names that fit its rule card **exactly**. On the card, a dot means “any one letter” and a star means “the letter before me, any number of times — even zero”.',
        'The rule is [[orange|c*a*b]]. Your name is [[blue|aab]]. Do you get in?',
      ],
      note: 'The whole name must fit the whole rule — not just the start of it.',
      scene: {
        kind: 'story',
        headline: 'Name aab, rule c*a*b',
        props: [
          { icon: 'person', label: 'Name', sub: 'aab', tone: 'blue' },
          { icon: 'ticket', label: 'Rule card', sub: 'c*a*b', tone: 'orange' },
          { icon: 'robot', label: 'Door robot', sub: 'yes or no?', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: fill a table of small yes/no answers.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive in, or fill from the start?',
      tone: 'pink',
      body: [
        'The main way starts with the whole question and dives into smaller ones, jotting answers in a notebook on the way back up.',
        'This way fills the [[green|whole table]] in order instead. Box (i, j) asks: do the **first i letters** fit the **first j rule pieces**? Short pieces first, so every box it needs is already filled.',
      ],
      note: 'Same O(S·P) work. The dive asked only 8 of the 24 boxes; the table fills all 24.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the same table',
        cards: [
          {
            title: 'Dive + notebook',
            lines: ['ask the whole question', 'dive into smaller ones', 'the main way'],
            value: 'memo',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Fill the table',
            lines: ['shortest pieces first', 'row by row, left to right', 'every box gets filled'],
            value: 'table',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'Here we fill the table, row by row.',
      },
    },
    {
      id: 'box-rules',
      label: 'Where a box looks',
      title: 'Each box copies a box already filled',
      tone: 'orange',
      body: [
        'A letter or a dot: if it fits the newest letter, copy the box [[blue|up-left]] — both sides lose one letter.',
        'A star piece like a*: [[orange|skip it]] — copy the box two to the left — or, if a fits the newest letter, [[green|eat that letter]] — copy the box just above.',
      ],
      note: 'Row label = the newest letter of the name. Column label = the newest piece of the rule. — means none yet.',
      scene: {
        ...table,
        headline: 'Box (i, j): first i letters vs first j pieces',
        cells: t(),
        frames: [
          {
            hint: 'Box (1, 3) is “a” vs “c*a”. The rule’s a fits the letter a → copy box (0, 2).',
            marks: [{ r: 1, c: 3, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 3], tone: 'blue', label: 'up-left' }],
            board: [{ label: 'box (1, 3)', value: '“a” vs “c*a”', tone: 'blue' }],
          },
          {
            hint: 'Box (2, 4) is “aa” vs “c*a*”. Skip a* → box (2, 2). Or eat an a → box (1, 4).',
            marks: [{ r: 2, c: 4, tone: 'blue', style: 'ring' }],
            arrows: [
              { from: [2, 2], to: [2, 4], tone: 'orange', label: 'skip' },
              { from: [1, 4], to: [2, 4], tone: 'green', label: 'eat' },
            ],
            board: [{ label: 'box (2, 4)', value: '“aa” vs “c*a*”', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'empty-name',
      label: 'The empty name',
      title: 'Row 0: the empty name',
      tone: 'teal',
      body: [
        'Go makes the table all false. Box (0, 0) is set to ✓: an empty name fits an empty rule.',
        'With no letters, only star pieces can help: [[orange|c*]] and [[orange|c*a*]] can match nothing at all, so each copies the box two to its left.',
      ],
      note: 'Blank boxes are ones the loops haven’t reached yet — they already hold false.',
      scene: {
        ...table,
        headline: 'No letters yet',
        cells: t(),
        frames: [
          {
            hint: 'Box (0, 0) asks: does an empty name fit an empty rule?',
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'ring' }],
          },
          {
            hint: 'Yes — nothing fits nothing. Box (0, 0) = ✓.',
            values: t('T'),
            marks: [{ r: 0, c: 0, tone: 'green', style: 'ring' }],
          },
          {
            hint: '“c” needs a letter: ✗. “c*” can be zero c’s → copy box (0, 0): ✓.',
            values: t('TFT'),
            marks: [{ r: 0, c: 2, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 2], tone: 'orange', label: 'skip c*' }],
          },
          {
            hint: '“c*a” needs an a: ✗. “c*a*” copies box (0, 2): ✓. “c*a*b” needs a b: ✗.',
            values: t(row0),
            marks: [{ r: 0, c: 4, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [0, 4], tone: 'orange', label: 'skip a*' }],
          },
        ],
      },
    },
    {
      id: 'name-a',
      label: 'Row 1: “a”',
      title: 'Row 1: the name “a”',
      tone: 'blue',
      body: [
        'Now one letter, a. Go left to right along the row. Each box looks only [[blue|up-left]], [[green|up]] or [[orange|two to the left]] — all filled already.',
      ],
      note: 'Box (1, 0) is never touched by the loops: an empty rule can’t fit a letter, so it stays ✗.',
      scene: {
        ...table,
        headline: 'Name “a”',
        cells: t(row0),
        frames: [
          {
            hint: 'Row 1 checks the name “a” against longer and longer pieces of the rule.',
            marks: [{ r: 1, c: 0, c2: 5, tone: 'blue', style: 'ring' }],
          },
          {
            hint: 'Box (1, 0): no rule, one letter — stays ✗. Box (1, 1): c doesn’t fit a. ✗',
            values: t(row0, 'FF'),
            marks: [{ r: 1, c: 1, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'Box (1, 2): c*. Skip it → box (1, 0) ✗. Eat? c doesn’t fit a. ✗',
            values: t(row0, 'FFF'),
            marks: [{ r: 1, c: 2, tone: 'red', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [1, 2], tone: 'orange', label: 'skip' }],
          },
          {
            hint: 'Box (1, 3): the rule’s a fits the letter a → copy up-left, box (0, 2) ✓.',
            values: t(row0, 'FFFT'),
            marks: [{ r: 1, c: 3, tone: 'green', style: 'ring' }],
            arrows: [{ from: [0, 2], to: [1, 3], tone: 'blue', label: 'up-left' }],
          },
          {
            hint: 'Box (1, 4): a*. Skip → box (1, 2) ✗. Eat the a → box (0, 4) ✓. So ✓.',
            values: t(row0, 'FFFTT'),
            marks: [{ r: 1, c: 4, tone: 'green', style: 'ring' }],
            arrows: [
              { from: [1, 2], to: [1, 4], tone: 'orange', label: 'skip' },
              { from: [0, 4], to: [1, 4], tone: 'green', label: 'eat' },
            ],
          },
          {
            hint: 'Box (1, 5): the rule’s b doesn’t fit a. ✗',
            values: t(row0, row1),
            marks: [{ r: 1, c: 5, tone: 'red', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'rows-2-3',
      label: 'Rows 2 and 3',
      title: 'Rows 2 and 3: “aa” and “aab”',
      tone: 'green',
      body: [
        'Row 2 adds a second a; row 3 adds the b. The star piece [[green|a*]] keeps eating a’s from the box above it, and the last box [[pink|(3, 5)]] asks the real question.',
      ],
      note: 'The answer for the whole name and the whole rule is the bottom-right box.',
      scene: {
        ...table,
        headline: 'Names “aa” and “aab”',
        cells: t(row0, row1),
        frames: [
          {
            hint: 'Row 2 is the name “aa”. Row 3 is the whole name “aab”.',
            marks: [
              { r: 2, c: 0, c2: 5, tone: 'blue', style: 'ring' },
              { r: 3, c: 0, c2: 5, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: 'Row 2: c ✗, c* ✗. Box (2, 3) copies up-left (1, 2) ✗ — c*a fits just one a.',
            values: t(row0, row1, 'FFFF'),
            marks: [{ r: 2, c: 3, tone: 'red', style: 'ring' }],
            arrows: [{ from: [1, 2], to: [2, 3], tone: 'blue', label: 'up-left' }],
          },
          {
            hint: 'Box (2, 4): skip → (2, 2) ✗, eat the second a → (1, 4) ✓. So ✓. Then b ≠ a: ✗.',
            values: t(row0, row1, row2),
            marks: [{ r: 2, c: 4, tone: 'green', style: 'ring' }],
            arrows: [
              { from: [2, 2], to: [2, 4], tone: 'orange', label: 'skip' },
              { from: [1, 4], to: [2, 4], tone: 'green', label: 'eat' },
            ],
          },
          {
            hint: 'Row 3 ends in b: c, c* and a are ✗. a* can skip → (3, 2) ✗, but can’t eat a b. ✗',
            values: t(row0, row1, row2, 'FFFFF'),
            marks: [{ r: 3, c: 4, tone: 'red', style: 'ring' }],
            arrows: [{ from: [3, 2], to: [3, 4], tone: 'orange', label: 'skip' }],
          },
          {
            hint: 'Box (3, 5): b fits b → copy up-left, box (2, 4) ✓. The whole name fits!',
            values: t(row0, row1, row2, row3),
            marks: [
              { r: 3, c: 5, tone: 'pink', style: 'fill' },
              { r: 3, c: 5, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [2, 4], to: [3, 5], tone: 'blue', label: 'up-left' }],
            say: { text: 'return matches[3][5] → true', tone: 'pink' },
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
        'The bottom-right box says [[pink|✓]]. Follow the ✓ boxes from (0, 0) to it: c* took **no** c’s, a* ate **two** a’s, and b matched b.',
      ],
      note: 'Answer: true. The robot opens the door.',
      scene: {
        ...table,
        headline: 'c* = nothing, a* = aa, b = b',
        cells: t(row0, row1, row2, row3),
        frames: [
          {
            hint: 'skip c* → skip a* → a* eats a → a* eats a → b fits b.',
            path: {
              cells: [
                [0, 0],
                [0, 2],
                [0, 4],
                [1, 4],
                [2, 4],
                [3, 5],
              ],
              tone: 'teal',
            },
            marks: [{ r: 3, c: 5, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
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
        'matches is the table. One loop fills row 0, then two loops fill every other box, left to right: skip or eat at a star, copy up-left for a letter or dot that fits.',
      ],
      note: 'A box that no rule sets keeps Go’s starting value: false.',
      scene: {
        kind: 'code',
        code: "func isMatch(s string, p string) bool {\n\tmatches := make([][]bool, len(s)+1)\n\tfor index := range matches {\n\t\tmatches[index] = make([]bool, len(p)+1)\n\t}\n\tmatches[0][0] = true\n\tfor patternIndex := 2; patternIndex <= len(p); patternIndex++ {\n\t\tif p[patternIndex-1] == '*' {\n\t\t\tmatches[0][patternIndex] = matches[0][patternIndex-2]\n\t\t}\n\t}\n\tfor stringIndex := 1; stringIndex <= len(s); stringIndex++ {\n\t\tfor patternIndex := 1; patternIndex <= len(p); patternIndex++ {\n\t\t\tpatternCharacter := p[patternIndex-1]\n\t\t\tif patternCharacter == '*' && patternIndex >= 2 {\n\t\t\t\tmatches[stringIndex][patternIndex] = matches[stringIndex][patternIndex-2]\n\t\t\t\tpreviousPatternCharacter := p[patternIndex-2]\n\t\t\t\tif previousPatternCharacter == '.' || previousPatternCharacter == s[stringIndex-1] {\n\t\t\t\t\tmatches[stringIndex][patternIndex] = matches[stringIndex][patternIndex] ||\n\t\t\t\t\t\tmatches[stringIndex-1][patternIndex]\n\t\t\t\t}\n\t\t\t} else if patternCharacter == '.' || patternCharacter == s[stringIndex-1] {\n\t\t\t\tmatches[stringIndex][patternIndex] = matches[stringIndex-1][patternIndex-1]\n\t\t\t}\n\t\t}\n\t}\n\treturn matches[len(s)][len(p)]\n}",
        notes: [
          {
            match: 'matches := make([][]bool, len(s)+1)',
            note: 'the table: a row per letter count…',
            tone: 'purple',
            role: 'setup',
            why: 'Bottom-up fills every box in order instead of the reference’s recursion with a memo — no call stack, but every box is worked out.',
          },
          {
            match: 'for index := range matches',
            note: 'give each row its boxes',
            tone: 'purple',
            role: 'loop',
            why: 'Go makes the rows separately, one per letter count.',
          },
          {
            match: 'matches[index] = make([]bool, len(p)+1)',
            note: '…a column per rule length, all false',
            tone: 'purple',
            role: 'setup',
            why: 'Starting false means a box stays ✗ unless a rule below proves it fits.',
          },
          {
            match: 'matches[0][0] = true',
            note: 'nothing fits nothing: ✓',
            tone: 'green',
            role: 'store',
            why: 'The empty name and the empty rule match — every ✓ in the table traces back to this box.',
          },
          {
            match: 'for patternIndex := 2; patternIndex <= len(p); patternIndex++',
            note: 'row 0: the empty name',
            tone: 'teal',
            role: 'loop',
            why: 'Only star pieces can match an empty name, so row 0 is filled first by itself.',
          },
          {
            match: "if p[patternIndex-1] == '*'",
            note: 'a star piece here?',
            tone: 'orange',
            role: 'compare',
            why: 'c* and a* may mean zero copies; plain letters can’t match nothing.',
          },
          {
            match: 'matches[0][patternIndex] = matches[0][patternIndex-2]',
            note: 'a star can match nothing: skip it',
            tone: 'orange',
            role: 'store',
            why: 'Dropping "x*" leaves the rule two pieces shorter, so (0,2) and (0,4) copy ✓ from the left.',
          },
          {
            match: 'for stringIndex := 1; stringIndex <= len(s); stringIndex++',
            note: 'one row per letter of the name',
            tone: 'blue',
            role: 'loop',
            why: 'Each row needs the row above, so rows go top to bottom.',
          },
          {
            match: 'for patternIndex := 1; patternIndex <= len(p); patternIndex++',
            note: 'one box per rule piece',
            tone: 'blue',
            role: 'loop',
            why: 'Each box needs boxes to its left in the same row, so columns go left to right.',
          },
          {
            match: 'patternCharacter := p[patternIndex-1]',
            note: 'the rule piece for this column',
            tone: 'blue',
            role: 'lookup',
            why: 'What the piece is decides which earlier box this one copies.',
          },
          {
            match: "if patternCharacter == '*' && patternIndex >= 2",
            note: 'a star piece…',
            tone: 'orange',
            role: 'branch',
            why: 'A star has two choices — zero copies or one more copy — so it gets its own rule.',
          },
          {
            match: 'matches[stringIndex][patternIndex] = matches[stringIndex][patternIndex-2]',
            note: 'skip it: the box two to the left',
            tone: 'orange',
            role: 'store',
            why: 'Zero copies: pretend "x*" is not there.',
          },
          {
            match: 'previousPatternCharacter := p[patternIndex-2]',
            note: 'the letter the star repeats',
            tone: 'orange',
            role: 'lookup',
            why: 'a* repeats a, so we need to know which letter can be eaten.',
          },
          {
            match:
              "if previousPatternCharacter == '.' || previousPatternCharacter == s[stringIndex-1]",
            note: 'does its letter fit this letter?',
            tone: 'green',
            role: 'compare',
            why: 'a* can eat an a but not the b of "aab" — row 3 fails here.',
          },
          {
            match: 'matches[stringIndex][patternIndex] = matches[stringIndex][patternIndex] ||',
            note: 'or eat it: the box just above',
            tone: 'green',
            role: 'update',
            why: 'One more copy eats this letter; the star stays for earlier letters, so look straight up.',
          },
          {
            match: 'matches[stringIndex-1][patternIndex]',
            note: 'same rule, one letter fewer',
            tone: 'green',
            role: 'lookup',
            why: 'Row 2 "aa" with a*: (1,4) is ✓, so (2,4) becomes ✓.',
          },
          {
            match: "} else if patternCharacter == '.' || patternCharacter == s[stringIndex-1]",
            note: 'a letter or dot that fits…',
            tone: 'blue',
            role: 'branch',
            why: 'A plain piece must match exactly one letter — a dot matches any.',
          },
          {
            match: 'matches[stringIndex][patternIndex] = matches[stringIndex-1][patternIndex-1]',
            note: '…copies the box up-left',
            tone: 'blue',
            role: 'store',
            why: 'Both lose their last item: "aab" vs "c*a*b" asks about "aa" vs "c*a*", which is ✓.',
          },
          {
            match: 'return matches[len(s)][len(p)]',
            note: 'whole name vs whole rule',
            tone: 'pink',
            role: 'result',
            why: 'The bottom-right box answers the real question: [[pink|true]].',
          },
        ],
        cost: {
          time: 'every (i, j) box filled once → O(S·P)',
          space: 'the (S + 1) × (P + 1) table → O(S·P)',
        },
      },
    },
  ],
};

export default spec;
