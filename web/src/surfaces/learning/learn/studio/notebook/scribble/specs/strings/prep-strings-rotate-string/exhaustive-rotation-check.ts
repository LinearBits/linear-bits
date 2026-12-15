import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abcde", goal = "cdeab" → true.
 * Trace of the exhaustive rotation check (Go, instrumented; bead = (index + shift) % 5):
 *   lengths 5 = 5, not empty.
 *   shift=0: index 0 s[0]=a vs c ✗ (stop this shift).
 *   shift=1: index 0 s[1]=b vs c ✗.
 *   shift=2: s[2]=c=c, s[3]=d=d, s[4]=e=e, s[0]=a=a (wrap), s[1]=b=b → all match → true.
 * Second check, goal = "abced": shift=0 a, b, c match, index 3 d vs e ✗;
 *   shifts 1..4 read b, c, d, e first, but goal starts with a ✗ → false.
 * Also run: goal "abc" → false (lengths differ); s = goal = "" → true.
 */

const s = ['a', 'b', 'c', 'd', 'e'];
const goal = ['c', 'd', 'e', 'a', 'b'];
const missGoal = ['a', 'b', 'c', 'e', 'd'];
const E = '';

const spec: ScribbleSpec = {
  itemId: 'prep-strings-rotate-string',
  solution: {
    approachId: 'exhaustive-rotation-check',
    label: 'Exhaustive rotation check',
    file: 'variants/exhaustive-rotations.go',
  },
  title: 'Rotate String by trying every start',
  kicker: 'Start reading the bead ring at each bead in turn, wrapping around the end',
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
        footer: 'This time: try reading the ring from every bead.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two copies, or read around the ring?',
      tone: 'pink',
      body: [
        'The main way lays two copies side by side, abcdeabcde, and slides a five-bead window along them.',
        'This way builds nothing. For each starting bead it reads [[green|around the ring itself]], wrapping from the last bead back to the first, and compares bead by bead with goal.',
      ],
      note: 'Both can need about n × n bead checks. The difference is memory: no doubled string here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a rotation',
        cards: [
          {
            title: 'Double string',
            lines: ['build s + s, 10 beads', 'slide a window along it', 'extra copy: O(n) space'],
            value: 'O(n²)',
            tone: 'blue',
            icon: 'gem',
          },
          {
            title: 'Every start',
            lines: ['start at each bead', 'read around the ring', 'no copy: O(1) space'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'Here we follow the every-start check.',
      },
    },
    {
      id: 'key-idea',
      label: 'Read with a wrap',
      title: 'Turning = starting later and wrapping',
      tone: 'purple',
      body: [
        'Turning the ring twice gives the same beads as starting to read at **bead 2** and wrapping around: c, d, e, then back to a, b.',
        'The wrap is the [[purple|%]] (remainder) trick. The bead to read is (index + shift) % 5, and 5 % 5 = 0 sends you back to bead 0.',
      ],
      note: 'shift is how many turns we try; index walks along goal.',
      scene: {
        kind: 'array',
        headline: 'shift = 2: read from bead 2',
        rows: [
          { label: 's', values: s },
          { label: 'read', values: [E, E, E, E, E] },
        ],
        frames: [
          {
            hint: 'shift = 2 means: start reading the ring at bead 2.',
            pointers: [{ at: 2, label: 'shift', tone: 'purple' }],
            board: [{ label: 'shift', value: '2', tone: 'purple' }],
          },
          {
            hint: 'index 0, 1, 2 read beads 2, 3, 4: c, d, e.',
            values: [s, ['c', 'd', 'e', E, E]],
            pointers: [{ at: 2, label: 'shift', tone: 'purple' }],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'purple' },
              { from: [0, 3], to: [1, 1], tone: 'purple' },
              { from: [0, 4], to: [1, 2], tone: 'purple' },
            ],
            board: [{ label: 'shift', value: '2', tone: 'purple' }],
          },
          {
            hint: 'index 3: (3 + 2) % 5 = 0, so wrap to bead 0. index 4 reads bead 1. cdeab!',
            values: [s, goal],
            pointers: [{ at: 2, label: 'shift', tone: 'purple' }],
            links: [
              { from: [0, 0], to: [1, 3], tone: 'orange' },
              { from: [0, 1], to: [1, 4], tone: 'orange' },
            ],
            board: [
              { label: 'index 3', value: '(3 + 2) % 5 = 0', tone: 'orange' },
              { label: 'index 4', value: '(4 + 2) % 5 = 1', tone: 'orange' },
            ],
            say: { text: 'the same beads as turning the ring twice', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Try every start',
      title: 'Try shift 0, 1, 2… against goal',
      tone: 'blue',
      body: [
        'For each [[purple|shift]], walk [[blue|index]] along goal and compare it with the bead read from the ring.',
        'One bead differs? That shift fails: stop and try the next one. All five match? Answer **true**.',
      ],
      note: 'A failing shift usually stops at its first bead, so most tries are short.',
      scene: {
        kind: 'array',
        headline: 's = abcde, goal = cdeab',
        rows: [
          { label: 's', values: s },
          { label: 'goal', values: goal },
        ],
        frames: [
          {
            hint: 'Start: shift = 0 reads the ring from bead 0.',
            pointers: [{ at: 0, label: 'shift', tone: 'purple' }],
            board: [{ label: 'shift', value: '0', tone: 'purple' }],
          },
          {
            hint: 'index 0: bead 0 is a, goal[0] is c. Different: shift 0 fails.',
            pointers: [
              { at: 0, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'red' }],
            board: [
              { label: 'shift', value: '0', tone: 'purple' },
              { label: 'match', value: 'no', tone: 'red' },
            ],
          },
          {
            hint: 'shift = 1, index 0: bead 1 is b, not c. Fails at once.',
            pointers: [
              { at: 1, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 0], tone: 'red', label: 'b vs c' }],
            board: [
              { label: 'shift', value: '1', tone: 'purple' },
              { label: 'match', value: 'no', tone: 'red' },
            ],
          },
          {
            hint: 'shift = 2, index 0: bead 2 is c, and goal[0] is c. Same! Keep going.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'green' }],
            board: [
              { label: 'shift', value: '2', tone: 'purple' },
              { label: 'matched', value: '1 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'index 1: bead 3 is d, goal[1] is d. Same.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 1, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 1], tone: 'green' }],
            board: [
              { label: 'shift', value: '2', tone: 'purple' },
              { label: 'matched', value: '2 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'index 2: bead 4 is e, goal[2] is e. Same.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 2, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 4], to: [1, 2], tone: 'green' }],
            board: [
              { label: 'shift', value: '2', tone: 'purple' },
              { label: 'matched', value: '3 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'index 3: (3 + 2) % 5 = 0, so wrap to bead 0: a. goal[3] is a. Same.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 3, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 3], tone: 'orange', label: 'wrap' }],
            board: [
              { label: 'shift', value: '2', tone: 'purple' },
              { label: 'matched', value: '4 of 5', tone: 'green' },
            ],
          },
          {
            hint: 'index 4: bead 1 is b, goal[4] is b. All five match: return true.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 4, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 1], to: [1, 4], tone: 'orange' }],
            board: [
              { label: 'shift', value: '2', tone: 'purple' },
              { label: 'matched', value: '5 of 5', tone: 'green' },
              { label: 'return', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'no-match',
      label: 'A goal that misses',
      title: 'When no start works',
      tone: 'purple',
      body: [
        'Try goal [[purple|abced]] instead: the same beads, but d and e swapped. Every shift from 0 to 4 gets a try.',
        'None makes it all the way, so the answer is **false**. Turning the ring can never swap two beads.',
      ],
      note: 'There is no shift 5: it would read the ring from bead 0 again, just like shift 0.',
      scene: {
        kind: 'array',
        headline: 's = abcde, goal = abced',
        rows: [
          { label: 's', values: s },
          { label: 'goal', values: missGoal },
        ],
        frames: [
          {
            hint: 'Start: shift = 0 reads the ring from bead 0.',
            pointers: [{ at: 0, label: 'shift', tone: 'purple' }],
            board: [{ label: 'shift', value: '0', tone: 'purple' }],
          },
          {
            hint: 'shift 0: a, b, c match… then index 3 reads d, but goal[3] is e. Fails.',
            pointers: [
              { at: 0, label: 'shift', tone: 'purple' },
              { row: 1, at: 3, label: 'index', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 3], tone: 'red', label: 'd vs e' }],
            board: [
              { label: 'shift', value: '0', tone: 'purple' },
              { label: 'matched', value: '3 of 5' },
            ],
          },
          {
            hint: 'shift 1 reads b first, but goal starts with a. Fails at once.',
            pointers: [
              { at: 1, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 0], tone: 'red', label: 'b vs a' }],
            board: [{ label: 'shift', value: '1', tone: 'purple' }],
          },
          {
            hint: 'shift 2 reads c first: not a. Fails at once.',
            pointers: [
              { at: 2, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'red', label: 'c vs a' }],
            board: [{ label: 'shift', value: '2', tone: 'purple' }],
          },
          {
            hint: 'shift 3 reads d first: not a. Fails at once.',
            pointers: [
              { at: 3, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 3], to: [1, 0], tone: 'red', label: 'd vs a' }],
            board: [{ label: 'shift', value: '3', tone: 'purple' }],
          },
          {
            hint: 'shift 4 reads e first: not a. Every start failed, so return false.',
            pointers: [
              { at: 4, label: 'shift', tone: 'purple' },
              { row: 1, at: 0, label: 'index', tone: 'blue' },
            ],
            marks: [
              { from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 4], to: [1, 0], tone: 'red', label: 'e vs a' }],
            board: [
              { label: 'shift', value: '4', tone: 'purple' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'guards',
      label: 'Two quick checks',
      title: 'Before trying any start',
      tone: 'red',
      body: [
        'If the lengths differ, like [[red|abc]] against abcde, no turning can ever help: answer **false** with no bead checks at all.',
        'If both strings are empty, the answer is **true** (zero turns). Without that line the shift loop would never run and the code would wrongly say false.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Answered without the loop',
        cards: [
          {
            title: 'goal = abc',
            lines: ['3 beads, s has 5', 'turning keeps 5 beads', 'no checks needed'],
            value: 'false',
            tone: 'red',
            icon: 'gem',
          },
          {
            title: 'both empty',
            lines: ['no beads at all', 'zero turns works', 'the loop would not run'],
            value: 'true',
            tone: 'green',
            icon: 'gem',
          },
        ],
        footer: 'Both were run through the solution.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'cdeab is abcde turned twice',
      tone: 'pink',
      body: [
        'For goal **cdeab**, shift 2 matched all five beads, so the answer is [[pink|true]].',
        'The winning shift is the number of turns: two.',
      ],
      note: 'Answer: true (and abced would be false).',
      scene: {
        kind: 'array',
        headline: 'Read from bead 2, wrapping around',
        rows: [
          { label: 's', values: s },
          { label: 'goal', values: goal },
        ],
        frames: [
          {
            hint: 'Starting at bead 2 and wrapping reads c d e a b: goal, after two turns.',
            pointers: [{ at: 2, label: 'shift', tone: 'pink' }],
            marks: [{ row: 1, from: 0, to: 4, tone: 'pink', style: 'fill' }],
            links: [
              { from: [0, 2], to: [1, 0], tone: 'pink' },
              { from: [0, 0], to: [1, 3], tone: 'pink' },
            ],
            board: [
              { label: 'turns', value: '2' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: 'one shift matched every bead ✓', tone: 'green' },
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
        'The two guards come first. Then shift picks the starting bead, index walks along goal, and % wraps the reading around the ring.',
      ],
      note: 'matches starts true and flips to false at the first bead that differs.',
      scene: {
        kind: 'code',
        code: 'func rotateString(s, goal string) bool {\n\tif len(s) != len(goal) {\n\t\treturn false\n\t}\n\tif len(s) == 0 {\n\t\treturn true\n\t}\n\tfor shift := 0; shift < len(s); shift++ {\n\t\tmatches := true\n\t\tfor index := 0; index < len(s); index++ {\n\t\t\tif s[(index+shift)%len(s)] != goal[index] {\n\t\t\t\tmatches = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tif matches {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'if len(s) != len(goal)',
            note: 'different lengths: never a rotation',
            tone: 'red',
            role: 'guard',
            why: 'Turning the ring never adds or removes beads.',
          },
          {
            match: 'return false',
            note: 'cannot match',
            tone: 'red',
            role: 'result',
            why: 'abc can never be a turn of abcde.',
          },
          {
            match: 'if len(s) == 0',
            note: 'both empty: zero turns works',
            tone: 'green',
            role: 'guard',
            why: 'Without it the shift loop never runs and false comes back, yet two empty rings do match.',
          },
          {
            match: 'return true',
            note: 'empty equals empty',
            tone: 'green',
            role: 'result',
            why: 'Two empty rings are the same.',
          },
          {
            match: 'for shift := 0; shift < len(s); shift++',
            note: 'try every starting bead',
            tone: 'purple',
            role: 'loop',
            why: 'No doubled string: every possible start is simply tried, up to n × n bead checks.',
          },
          {
            match: 'matches := true',
            note: 'this start matches so far',
            tone: 'green',
            role: 'setup',
            why: 'One wrong bead flips it.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'walk along goal',
            tone: 'blue',
            role: 'loop',
            why: 'Compare goal bead by bead with the ring read from this start.',
          },
          {
            match: 'if s[(index+shift)%len(s)] != goal[index]',
            note: 'read around the ring with %',
            tone: 'orange',
            role: 'compare',
            why: '% wraps past the end back to spot 0: at shift 2, index 3 reads s[0] = a.',
          },
          {
            match: 'matches = false',
            note: 'one bead differs: this start fails',
            tone: 'red',
            role: 'update',
            why: 'shift 0 fails at once: a vs c.',
          },
          {
            match: 'break',
            note: 'stop this start',
            tone: 'red',
            role: 'guard',
            why: 'No need to check the other beads once one differs.',
          },
          {
            match: 'if matches',
            note: 'all beads matched…',
            tone: 'green',
            role: 'branch',
            why: 'Every bead lined up for this start.',
          },
          {
            match: 'return true',
            note: '…so some turns give goal',
            tone: 'green',
            role: 'result',
            why: 'Shift 2 reads c d e a b, which is goal.',
          },
          {
            match: 'return false',
            note: 'no start worked',
            tone: 'purple',
            role: 'result',
            why: 'Every start failed, so goal is not a turn of s: abced.',
          },
        ],
        cost: {
          time: 'up to n starts × n bead checks → O(n²)',
          space: 'just shift and index, no copy → O(1)',
        },
      },
    },
  ],
};

export default spec;
