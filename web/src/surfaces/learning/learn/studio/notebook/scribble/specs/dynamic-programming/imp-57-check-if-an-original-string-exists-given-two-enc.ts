import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-57-check-if-an-original-string-exists-given-two-enc/stepsPart2';

/* Example: s1 = "b12", s2 = "b9c2" → true ("12" read as twelve letters). */

const copies: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'copy A', values: ['b', '1', '2'] },
    { label: 'copy B', values: ['b', '9', 'c', '2'] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-57-check-if-an-original-string-exists-given-two-enc',
  title: 'How the two-copies check works',
  kicker: 'Two lazy copies of one secret word, with numbers for skipped letters',
  steps: [
    {
      id: 'story',
      label: 'Two lazy copies',
      title: 'Same word or not?',
      tone: 'teal',
      body: [
        'Two friends copied the same secret word, but both got lazy. Wherever they skipped letters, they wrote down **how many** they skipped.',
        'Copy A says [[blue|b12]]. Copy B says [[orange|b9c2]]. Could both be copies of the **same** word?',
      ],
      note: 'A number means “this many letters, I won’t say which”. Letters are real letters.',
      scene: {
        kind: 'story',
        headline: 'Could these be the same word?',
        props: [
          { icon: 'letters', label: 'Copy A', sub: 'b12', tone: 'blue' },
          { icon: 'letters', label: 'Copy B', sub: 'b9c2', tone: 'orange' },
          { icon: 'magnifier', label: 'Same word?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Digits = skipped letters. Letters = real letters.',
      },
    },
    {
      id: 'what-is-12',
      label: 'What does 12 mean?',
      title: 'What does “12” mean?',
      tone: 'purple',
      body: [
        'Here is the catch: a run of digits like [[blue|12]] can be read more than one way.',
        'It might be **1 letter, then 2 letters** (3 hidden letters), or one piece of **12 letters**. The copy doesn’t say which, so we have to try both.',
      ],
      note: 'Copy B has only single digits: b, 9 hidden, c, 2 hidden = 13 letters.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read “b12”',
        cards: [
          {
            title: '1, then 2',
            lines: ['b + 1 + 2 hidden', 'b???', '4 letters long'],
            value: '4',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'twelve',
            lines: ['b + 12 hidden', 'b????????????', '13 letters long'],
            value: '13',
            tone: 'purple',
            icon: 'letters',
          },
        ],
        footer: 'Copy B is 13 letters long… keep that in mind.',
      },
    },
    {
      id: 'guessing',
      label: 'Guessing the word',
      title: 'Spell out every word?',
      tone: 'pink',
      body: [
        'The obvious idea: write out every word Copy A could be, and check each one against Copy B.',
        'But every hidden letter has 26 choices. Copy A’s 12 hidden letters alone make 26¹² words.',
      ],
      note: 'We never need the hidden letters themselves — only **how many** are still owed.',
      scene: {
        kind: 'growth',
        headline: 'Words to try for b + hidden letters',
        icon: 'letters',
        rows: [
          { left: '3 hidden', right: '17,576 words' },
          { left: '9 hidden', right: '5.4 trillion' },
          { left: '12 hidden', right: '95 quadrillion' },
        ],
        mood: 'dizzy',
        footer: 'Don’t guess the letters — just count them.',
      },
    },
    {
      id: 'rules',
      label: 'Fingers and diff',
      title: 'Two fingers and one number',
      tone: 'orange',
      body: [
        'Put a finger on each copy and read left to right. Keep one number, [[purple|diff]]: how many hidden letters copy A is **ahead** of copy B.',
        'A number on A pushes diff up; a number on B pushes it down. A real letter can fill one hidden letter on the other side. When diff is 0, two real letters must be **equal**.',
      ],
      note: 'diff > 0: A is ahead. diff < 0: B is ahead. diff = 0: level.',
      scene: {
        kind: 'cards',
        headline: 'Three rules for the two fingers',
        cards: [
          {
            title: 'A number',
            lines: ['on A: diff + num', 'on B: diff − num', 'try every cut'],
            value: '±num',
            tone: 'purple',
          },
          {
            title: 'Letter vs gap',
            lines: ['diff is not 0:', 'a real letter', 'fills one gap'],
            value: '±1',
            tone: 'green',
          },
          {
            title: 'Two letters',
            lines: ['diff is 0:', 'two real letters', 'must match'],
            value: 'b = b',
            tone: 'teal',
          },
        ],
        footer: 'Both fingers at the end with diff 0? Same word!',
      },
    },
    {
      id: 'walk',
      label: 'Read both copies',
      title: 'Read both copies at once',
      tone: 'green',
      body: [
        'Finger [[blue|i]] walks copy A, finger [[orange|j]] walks copy B. The code always tries the **shortest** cut of a digit run first.',
        'If a guess hits a dead end, it backs up and tries the next cut. Press play to watch.',
      ],
      note: 'A number is always read before a letter is compared.',
      scene: {
        ...copies,
        headline: 'diff = how far A is ahead',
        frames: [
          {
            hint: 'Start: diff is 0 and both fingers see a real b. b = b, so move both.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 0, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'diff', value: '0', tone: 'purple' },
              { label: 'level', value: 'b = b ✓', tone: 'green' },
            ],
          },
          {
            hint: 'A shows digits. First cut: read just “1”. diff = 0 + 1 = 1.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '+1', tone: 'purple' },
              { label: 'meaning', value: 'A 1 ahead', tone: 'blue' },
            ],
          },
          {
            hint: 'Next digit “2” on its own: diff = 1 + 2 = 3. A is 3 hidden letters ahead.',
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { from: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '+3', tone: 'purple' },
              { label: 'meaning', value: 'A 3 ahead', tone: 'blue' },
            ],
          },
          {
            hint: 'Copy A is used up. B shows 9: diff = 3 − 9 = −6. Now B is 6 ahead.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '−6', tone: 'purple' },
              { label: 'meaning', value: 'B 6 ahead', tone: 'orange' },
            ],
          },
          {
            hint: 'B is 6 ahead, but A has no letters left to catch up with. Dead end ✗',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'diff', value: '−6', tone: 'purple' },
              { label: 'result', value: 'false', tone: 'red' },
            ],
            say: { text: 'Reading 1, then 2 fails. Back up!', tone: 'red' },
          },
          {
            hint: 'Back at the digits, try the next cut: “12” as one piece. diff = 0 + 12 = 12.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 1, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '+12', tone: 'purple' },
              { label: 'meaning', value: 'A 12 ahead', tone: 'blue' },
            ],
          },
          {
            hint: 'A is used up again. B shows 9: diff = 12 − 9 = 3. A is still 3 ahead.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '+3', tone: 'purple' },
              { label: 'meaning', value: 'A 3 ahead', tone: 'blue' },
            ],
          },
          {
            hint: 'B’s real c fills one of A’s hidden letters: diff = 3 − 1 = 2.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'diff', value: '+2', tone: 'purple' },
              { label: 'meaning', value: 'A 2 ahead', tone: 'blue' },
            ],
          },
          {
            hint: 'B shows 2: diff = 2 − 2 = 0. Level again!',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'diff', value: '0', tone: 'purple' },
              { label: 'meaning', value: 'level', tone: 'green' },
            ],
          },
          {
            hint: 'Both copies are used up and diff is 0. They can be the same word ✓',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 4, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'diff', value: '0', tone: 'purple' },
              { label: 'result', value: 'true', tone: 'pink' },
            ],
            say: { text: 'return true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'notebook',
      label: 'Remember dead ends',
      title: 'Every question is three numbers',
      tone: 'purple',
      body: [
        'Each moment of the search is just three numbers: where finger [[blue|i]] is, where finger [[orange|j]] is, and [[purple|diff]].',
        'The code writes the answer for every (i, j, diff) in a **memo** notebook. Long copies with many digit runs reach the same question again and again — the notebook answers it instantly.',
      ],
      note: 'In our tiny example no question repeats, but the dead end (3, 2, −6) still gets written down.',
      scene: {
        ...copies,
        headline: 'The dead end, written down',
        frames: [
          {
            hint: 'A finished (i = 3), j on the c, diff −6: the notebook stores “false”.',
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [{ row: 1, from: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'i', value: '3', tone: 'blue' },
              { label: 'j', value: '2', tone: 'orange' },
              { label: 'diff', value: '−6', tone: 'purple' },
              { label: 'memo', value: 'false', tone: 'red' },
            ],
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
        'Reading “12” as twelve letters works: both copies describe a [[pink|13-letter word]] that starts with b and has c as its 11th letter.',
        'For example, b + nine x’s + c + two x’s fits both copies.',
      ],
      note: 'Answer: true.',
      scene: {
        ...copies,
        headline: 'b + 12 hidden = b + 9 hidden + c + 2 hidden',
        frames: [
          {
            hint: 'A: 1 + 12 = 13 letters. B: 1 + 9 + 1 + 2 = 13 letters, with c at spot 11.',
            marks: [
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'Same 13-letter word ✓', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
