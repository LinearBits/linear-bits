import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abcde", goal = "cdeab" → true.
 * Rotations of abcde: abcde, bcdea, cdeab, deabc, eabcd (then abcde again).
 * Trace from the catalog solution:
 *   lengths 5 = 5; double = "abcdeabcde".
 *   i=0 abcde ≠, i=1 bcdea ≠, i=2 cdeab = → true.
 * Second check, goal = "abced": windows i=0..5 are abcde, bcdea, cdeab, deabc,
 *   eabcd, abcde — none match → false.
 * Length guard: "abc" sits inside abcdeabcde, but 3 ≠ 5 → false before any search.
 */

const s = ['a', 'b', 'c', 'd', 'e'];
const double = ['a', 'b', 'c', 'd', 'e', 'a', 'b', 'c', 'd', 'e'];
const goal = ['c', 'd', 'e', 'a', 'b'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-rotate-string',
  title: 'How Rotate String works',
  kicker: 'A ring of letter beads: turn it, or just lay two copies side by side',
  steps: [
    {
      id: 'story',
      label: 'The bead ring',
      title: 'Can turning the ring spell the goal?',
      tone: 'teal',
      body: [
        'Five letter beads read [[teal|a b c d e]]. One turn moves the **first** bead to the **end**: abcde becomes bcdea.',
        'Can some number of turns make the beads read [[pink|c d e a b]]?',
      ],
      note: 'Zero turns counts too: a string is always a rotation of itself.',
      scene: {
        kind: 'story',
        headline: 'Does turning abcde ever give cdeab?',
        props: [
          { icon: 'gem', label: 'Beads s', sub: 'a b c d e', tone: 'teal', badge: '5' },
          { icon: 'roller', label: 'One turn', sub: 'first bead to end', tone: 'orange' },
          { icon: 'flag', label: 'Goal', sub: 'c d e a b', tone: 'pink', badge: '5' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'some turns?', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'turn',
      label: 'Turn by turn',
      title: 'Turn the ring and look',
      tone: 'orange',
      body: [
        'Turn once: the a jumps to the end, giving **bcdea**. Turn again: the b jumps, giving [[green|cdeab]]. That is the goal!',
        'Turning works, but each turn builds a whole new string, and five beads can need up to four turns, each checked bead by bead.',
      ],
      note: 'After five turns the ring is back to abcde, so there are only five different rotations.',
      scene: {
        kind: 'array',
        headline: 'The ring after each turn',
        rows: [{ label: 's', values: s }],
        frames: [
          {
            hint: 'Zero turns: abcde. Not the goal.',
            board: [{ label: 'turns', value: '0' }],
          },
          {
            hint: 'Turn 1: a moves from the front to the end. bcdea. Not yet.',
            values: [['b', 'c', 'd', 'e', 'a']],
            hops: [{ from: 0, to: 4, tone: 'orange', label: 'a to end' }],
            board: [{ label: 'turns', value: '1' }],
          },
          {
            hint: 'Turn 2: b moves to the end. cdeab: the goal!',
            values: [goal],
            hops: [{ from: 0, to: 4, tone: 'orange', label: 'b to end' }],
            marks: [{ from: 0, to: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'turns', value: '2' },
              { label: 'match', value: 'yes', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-copies',
      label: 'Two copies',
      title: 'Every turn hides in s + s',
      tone: 'pink',
      body: [
        'Lay two copies of the ring side by side: [[purple|abcdeabcde]]. Now slide a five-bead window along it.',
        'Each window position is one rotation, already built for you. So: goal is a rotation exactly when goal is a **window** of s + s.',
      ],
      note: 'Turning k times = starting to read at bead k and wrapping around. The second copy is the wrap-around.',
      scene: {
        kind: 'array',
        headline: 's + s = abcdeabcde',
        rows: [{ label: 'double', values: double }],
        frames: [
          {
            hint: 'Window at 0: abcde, zero turns.',
            marks: [{ from: 0, to: 4, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'window 0', value: 'abcde' }],
          },
          {
            hint: 'Window at 1: bcdea, one turn.',
            marks: [{ from: 1, to: 5, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'window 1', value: 'bcdea' }],
          },
          {
            hint: 'Window at 2: cdeab, two turns.',
            marks: [{ from: 2, to: 6, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'window 2', value: 'cdeab' }],
          },
          {
            hint: 'Window at 3: deabc, three turns.',
            marks: [{ from: 3, to: 7, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'window 3', value: 'deabc' }],
          },
          {
            hint: 'Window at 4: eabcd, four turns. All five rotations, no turning needed.',
            marks: [{ from: 4, to: 8, tone: 'purple', style: 'bracket' }],
            board: [{ label: 'window 4', value: 'eabcd' }],
            say: { text: 'every rotation is a window of s + s', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Slide the window',
      title: 'Look for goal inside s + s',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] marks where the window starts. Compare the five beads in the window with goal.',
        'Different? Slide one bead right. Same? Answer **true** straight away.',
      ],
      note: 'The loop runs while the window still fits: i + 5 ≤ 10, so i goes at most to 5.',
      scene: {
        kind: 'array',
        headline: 'Window vs goal',
        rows: [
          { label: 'double', values: double },
          { label: 'goal', values: goal },
        ],
        frames: [
          {
            hint: 'i = 0: window abcde vs goal cdeab. The first beads already differ (a vs c).',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 1: window bcdea vs cdeab. First beads differ (b vs c).',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, to: 5, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 2: window cdeab vs cdeab. Same! Return true.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 2, to: 6, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'return', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'length',
      label: 'Same length first',
      title: 'Why check the lengths first?',
      tone: 'red',
      body: [
        'A short goal like [[red|abc]] also sits inside abcdeabcde, but it is **not** a rotation: turning never removes beads.',
        'So the code first checks that s and goal have the same length. Only then is "window of s + s" the same as "rotation".',
      ],
      note: 'Equal length means the window is exactly one full ring of beads.',
      scene: {
        kind: 'cards',
        headline: 'Inside s + s is not enough',
        cards: [
          {
            title: 'goal = abc',
            lines: ['inside abcdeabcde', 'but 3 beads, not 5', 'not a rotation'],
            value: 'false',
            tone: 'red',
            icon: 'gem',
          },
          {
            title: 'goal = cdeab',
            lines: ['5 beads, same as s', 'inside abcdeabcde', 'a real rotation'],
            value: 'true',
            tone: 'green',
            icon: 'gem',
            wins: true,
          },
        ],
        footer: 'Lengths differ → false, without searching at all.',
      },
    },
    {
      id: 'no-match',
      label: 'A goal that misses',
      title: 'When no window matches',
      tone: 'purple',
      body: [
        'Try goal [[purple|abced]] instead: same five beads, but d and e swapped. The window slides through every spot, i = 0 to 5.',
        'No window matches, so the answer is **false**. Turning the ring can never swap two beads.',
      ],
      note: 'Window 5 is abcde again: it repeats window 0, so nothing new is missed.',
      scene: {
        kind: 'array',
        headline: 'Window vs abced',
        rows: [
          { label: 'double', values: double },
          { label: 'goal', values: ['a', 'b', 'c', 'e', 'd'] },
        ],
        frames: [
          {
            hint: 'i = 0: abcde vs abced. The last two beads differ.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { from: 3, to: 4, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 1 to 4: bcdea, cdeab, deabc, eabcd. None match; at i = 4, e vs a.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 4, to: 8, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 5: abcde again, no match. The window cannot slide further: false.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 5, to: 9, tone: 'blue', style: 'bracket' },
              { from: 8, to: 9, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'return', value: 'false', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'cdeab is abcde turned twice',
      tone: 'pink',
      body: [
        'For goal **cdeab**, the lengths match and the window at i = 2 matches. So the answer is [[pink|true]].',
        'And i = 2 tells you the number of turns: two.',
      ],
      note: 'Answer: true (and abced would be false).',
      scene: {
        kind: 'array',
        headline: 'cdeab found at i = 2',
        rows: [{ label: 'double', values: double }],
        frames: [
          {
            hint: 'Window 2 of abcdeabcde reads cdeab: two turns of the ring.',
            marks: [{ from: 2, to: 6, tone: 'pink', style: 'fill' }],
            pointers: [{ at: 2, label: 'i', tone: 'pink' }],
            board: [
              { label: 'turns', value: '2' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: 'same length + window of s + s ✓', tone: 'green' },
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
        'rotateString does the length check and lays out two copies. containsSubstr is finger i, sliding the window and comparing.',
      ],
      note: 'Comparing a window costs up to len(goal) bead checks, so the slide is O(n²) in the worst case.',
      scene: {
        kind: 'code',
        code: 'func rotateString(s, goal string) bool {\n\tif len(s) != len(goal) {\n\t\treturn false\n\t}\n\tdouble := s + s\n\treturn containsSubstr(double, goal)\n}\n\nfunc containsSubstr(s, sub string) bool {\n\tif len(sub) == 0 {\n\t\treturn true\n\t}\n\tfor i := 0; i+len(sub) <= len(s); i++ {\n\t\tif s[i:i+len(sub)] == sub {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'if len(s) != len(goal) {',
            note: 'different lengths: never a rotation',
            tone: 'red',
            role: 'guard',
            why: 'abc sits inside abcdeabcde but is not a rotation: turning never removes beads.',
          },
          {
            match: 'return false',
            note: 'lengths differ: false',
            tone: 'red',
            role: 'result',
            why: 'No number of turns can change how many beads there are.',
          },
          {
            match: 'double := s + s',
            note: 'two copies side by side',
            tone: 'purple',
            role: 'setup',
            why: 'abcdeabcde already holds every rotation as a 5-bead window.',
          },
          {
            match: 'return containsSubstr(double, goal)',
            note: 'is goal a window of s + s?',
            tone: 'blue',
            role: 'result',
            why: 'With equal lengths, "window of s + s" means exactly "some rotation".',
          },
          {
            match: 'if len(sub) == 0 {',
            note: 'an empty goal?',
            tone: 'teal',
            role: 'guard',
            why: 'An empty goal fits anywhere, so the answer is true without sliding at all.',
          },
          {
            match: 'return true',
            note: 'empty fits anywhere',
            tone: 'teal',
            role: 'result',
            why: 'Two empty strings are rotations of each other.',
          },
          {
            match: 'for i := 0; i+len(sub) <= len(s); i++ {',
            note: 'finger i: slide while the window fits',
            tone: 'blue',
            role: 'loop',
            why: 'i + 5 ≤ 10, so the window starts at 0 through 5.',
          },
          {
            match: 'if s[i:i+len(sub)] == sub {',
            note: 'window equals goal?',
            tone: 'green',
            role: 'compare',
            why: 'abcde and bcdea differ; at i = 2 the window reads cdeab.',
          },
          {
            match: 'return true',
            note: 'found: some turns give goal',
            tone: 'green',
            role: 'result',
            why: 'i = 2 means two turns turn abcde into cdeab.',
          },
          {
            match: 'return false',
            note: 'no window matched',
            tone: 'purple',
            role: 'result',
            why: 'For abced every window differs: turning can never swap two beads.',
          },
        ],
        cost: {
          time: 'n + 1 windows × n bead checks → O(n²)',
          space: 'the doubled string → O(n)',
        },
      },
    },
  ],
};

export default spec;
