import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: target = 6 → 5 (A A A R A), as in the main explainer.
 * moves[d] = fewest presses to drive d from a standstill (speed +1, facing the goal).
 * k A's in a row drive 2^k − 1: 1, 3, 7. Trace of the table:
 *   d=1: 1 A lands exactly → 1
 *   d=2: past (3): 2+1+moves[1] = 4; short q=0: 1+1+0+1+moves[1] = 4 → 4
 *   d=3: 2 A's land exactly → 2
 *   d=4: past (7): 3+1+moves[3] = 6; q=0: 2+1+0+1+moves[1] = 5; q=1: 2+1+1+1+moves[2] = 9 → 5
 *   d=5: past: 3+1+moves[2] = 8; q=0: 2+1+0+1+moves[2] = 8; q=1: 2+1+1+1+moves[3] = 7 → 7
 *   d=6: past: 3+1+moves[1] = 5; q=0: 2+1+0+1+moves[3] = 6; q=1: 2+1+1+1+moves[4] = 10 → 5
 * moves = [0, 1, 4, 2, 5, 7, 5] → return 5.
 */

const track: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [{ label: 'track', values: [0, 1, 2, 3, 4, 5, 6, 7] }],
};

const table = (values: number[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [{ label: 'moves', values }],
});

const spec: ScribbleSpec = {
  itemId: 'imp-80-race-car',
  solution: {
    approachId: 'distance-decomposition-dp',
    label: 'Distance decomposition DP',
    file: 'variants/distance-decomposition-dp.go',
  },
  title: 'Race Car by building up distances',
  kicker: 'Solve every short trip first, then glue runs of A’s to the answers you know',
  steps: [
    {
      id: 'story',
      label: 'The toy car',
      title: 'Park the car on 6',
      tone: 'teal',
      body: [
        'A toy car sits at [[teal|position 0]] on a long straight track, speed +1. Button [[orange|A]] moves it by its speed, then **doubles** the speed. Button [[purple|R]] turns it around: speed becomes −1 (or +1 if it was going backwards).',
        'What is the shortest list of presses that stops the car exactly at [[pink|position 6]]?',
      ],
      note: 'R never moves the car. It only flips the direction and resets the speed to 1.',
      scene: {
        kind: 'story',
        headline: 'Fewest presses to reach 6',
        props: [
          { icon: 'car', label: 'Race car', sub: 'at 0, speed +1', tone: 'teal' },
          { icon: 'rocket', label: 'A = go', sub: 'move, speed × 2', tone: 'orange' },
          { icon: 'stairs', label: 'R = reverse', sub: 'flip, speed 1', tone: 'purple' },
          { icon: 'flag', label: 'Finish', sub: 'position 6', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 3, tone: 'faint', dashed: true }],
        footer: 'This time: solve every distance from 1 up to 6.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ripple out, or build up distances?',
      tone: 'pink',
      body: [
        'The main way ripples out from the start, one press at a time, remembering every (position, speed) state it reaches.',
        'This way never tracks speeds. It answers [[green|“fewest presses to drive d”]] for d = 1, 2, 3 … 6 in order, and builds each answer from **smaller** answers already in its table.',
      ],
      note: 'Both take about T log T steps for target T. The table keeps only T + 1 numbers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the fewest presses',
        cards: [
          {
            title: 'Ripple out',
            lines: ['states: position + speed', 'one press at a time', 'the main way'],
            value: 'BFS',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Build distances',
            lines: ['best for 1, 2, 3 … 6', 'reuse smaller answers', 'a table of T + 1 numbers'],
            value: 'table',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the table of distances.',
      },
    },
    {
      id: 'runs',
      label: 'Runs of A’s',
      title: 'A run of A’s goes 1, 3, 7…',
      tone: 'orange',
      body: [
        'From a standstill, A A A moves the car 1, then 2, then 4. So a run of k A’s drives [[orange|2^k − 1]] boxes: 1, 3, 7, 15…',
        'Any press list is just runs of A’s with an R between them. Each R turns the car and resets its speed to 1, so the next run starts fresh — like a brand-new, smaller trip.',
      ],
      note: 'After an R the car is at speed 1 again: a smaller copy of the same puzzle.',
      scene: {
        ...track,
        headline: 'Runs from a standstill',
        frames: [
          {
            hint: '1 A: the car rolls 1 box.',
            pointers: [{ at: 1, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '1 A' }],
            board: [{ label: 'run', value: '1 A → 1', tone: 'orange' }],
          },
          {
            hint: '2 A’s: 1 + 2 = 3 boxes.',
            pointers: [{ at: 3, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [{ from: 0, to: 3, tone: 'orange', label: '2 A’s' }],
            board: [{ label: 'run', value: '2 A’s → 3', tone: 'orange' }],
          },
          {
            hint: '3 A’s: 1 + 2 + 4 = 7 boxes — past 6!',
            pointers: [{ at: 7, label: 'car', tone: 'teal' }],
            marks: [
              { from: 6, tone: 'pink', style: 'ring' },
              { from: 7, tone: 'red', style: 'fill' },
            ],
            hops: [{ from: 0, to: 7, tone: 'orange', label: '3 A’s' }],
            board: [{ label: 'run', value: '3 A’s → 7', tone: 'orange' }],
            say: { text: 'no run lands on 6 exactly', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-plans',
      label: 'Two plans',
      title: 'Overshoot, or stop short?',
      tone: 'purple',
      body: [
        'For a distance d, pick the smallest run that reaches it. If it lands exactly, that is the answer. If it flies past, there are two kinds of plan.',
        '[[orange|Overshoot]]: do that run, R, then drive the leftover back. [[purple|Stop short]]: do one A fewer, R, roll back with q A’s (maybe none), R again, then drive the rest.',
      ],
      note: 'The leftover is always a shorter trip — and its best press count is already in the table.',
      scene: {
        kind: 'cards',
        headline: 'When a run flies past d',
        cards: [
          {
            title: 'Overshoot',
            lines: ['k A’s: fly past d', 'R: turn around', 'drive the leftover back'],
            tone: 'orange',
            icon: 'car',
          },
          {
            title: 'Stop short',
            lines: ['k − 1 A’s, then R', 'q A’s back, then R', 'drive the rest forward'],
            tone: 'purple',
            icon: 'stairs',
          },
        ],
        footer: 'Try the overshoot and every q; keep the fewest presses.',
      },
    },
    {
      id: 'table',
      label: 'Fill the table',
      title: 'Distances 1 to 5, shortest first',
      tone: 'green',
      body: [
        'Box d of the table holds the fewest presses to drive d. Go fills it with 0s, and driving 0 really does take 0 presses.',
        'Each new box tries its plans and reuses [[purple|smaller boxes]] for the leftover part of the trip.',
      ],
      note: 'past = overshoot plan. q = how many A’s the stop-short plan rolls back.',
      scene: {
        ...table([0, 0, 0, 0, 0, 0, 0]),
        headline: 'Box d = fewest presses to drive d',
        frames: [
          {
            hint: 'Seven boxes, d = 0 to 6, all 0. Driving 0 takes 0 presses.',
            marks: [{ from: 0, tone: 'green', style: 'done' }],
          },
          {
            hint: 'd = 1: one A lands exactly on 1. moves[1] = 1.',
            values: [[0, 1, 0, 0, 0, 0, 0]],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'run', value: '1 A → 1 ✓', tone: 'orange' }],
          },
          {
            hint: 'd = 2: 2 A’s fly to 3. Past: 2 + R + moves[1] = 4. Short: A R R, then moves[1] = 4.',
            values: [[0, 1, 4, 0, 0, 0, 0]],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', label: 'reuse' }],
            board: [
              { label: 'past', value: '2+1+1 = 4', tone: 'orange' },
              { label: 'q = 0', value: '1+1+0+1+1 = 4', tone: 'purple' },
              { label: 'best', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'd = 3: two A’s land exactly on 3. moves[3] = 2.',
            values: [[0, 1, 4, 2, 0, 0, 0]],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'run', value: '2 A’s → 3 ✓', tone: 'orange' }],
          },
          {
            hint: 'd = 4: 3 A’s fly to 7. Best plan: A A R R, then the last 1 (moves[1]). 5 presses.',
            values: [[0, 1, 4, 2, 5, 0, 0]],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 1, to: 4, tone: 'purple', label: 'reuse' }],
            board: [
              { label: 'past', value: '3+1+2 = 6', tone: 'orange' },
              { label: 'q = 0', value: '2+1+0+1+1 = 5', tone: 'purple' },
              { label: 'q = 1', value: '2+1+1+1+4 = 9', tone: 'purple' },
            ],
            say: { text: 'moves[4] = 5', tone: 'green' },
          },
          {
            hint: 'd = 5: best is A A, R, A back to 2, R, then the last 3 (moves[3]). 7 presses.',
            values: [[0, 1, 4, 2, 5, 7, 0]],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 3, to: 5, tone: 'purple', label: 'reuse' }],
            board: [
              { label: 'past', value: '3+1+4 = 8', tone: 'orange' },
              { label: 'q = 0', value: '2+1+0+1+4 = 8', tone: 'purple' },
              { label: 'q = 1', value: '2+1+1+1+2 = 7', tone: 'purple' },
            ],
            say: { text: 'moves[5] = 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'distance-6',
      label: 'Three plans for 6',
      title: 'Distance 6: three plans, keep the best',
      tone: 'blue',
      body: [
        'For 6, the smallest run that reaches it is 3 A’s, and it flies to 7. So the code tries the [[orange|overshoot]] and two [[purple|stop-short]] plans (q = 0 and q = 1).',
      ],
      note: 'Each plan = its own presses + one box from the table for the leftover trip.',
      scene: {
        ...track,
        headline: 'Three ways to drive 6',
        frames: [
          {
            hint: 'The car waits at 0. Goal: 6. Boxes 0 to 5 of the table are already filled.',
            pointers: [{ at: 0, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            board: [{ label: 'known', value: '0 1 4 2 5 7', tone: 'green' }],
          },
          {
            hint: 'Overshoot: A A A to 7, R, then drive 1 back (moves[1] = 1). 3 + 1 + 1 = 5.',
            pointers: [{ at: 6, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [
              { from: 0, to: 7, tone: 'orange', label: 'A A A' },
              { from: 7, to: 6, tone: 'orange', label: 'R + 1' },
            ],
            board: [{ label: 'past', value: '3+1+1 = 5', tone: 'orange' }],
          },
          {
            hint: 'Short, q = 0: A A to 3, R R (no roll back), then drive 3 (moves[3] = 2). 6.',
            pointers: [{ at: 6, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [
              { from: 0, to: 3, tone: 'purple', label: 'A A' },
              { from: 3, to: 6, tone: 'purple', label: 'R R + 3' },
            ],
            board: [
              { label: 'past', value: '5', tone: 'orange' },
              { label: 'q = 0', value: '2+1+0+1+2 = 6', tone: 'purple' },
            ],
          },
          {
            hint: 'Short, q = 1: A A to 3, R, A back to 2, R, then drive 4 (moves[4] = 5). 10.',
            pointers: [{ at: 6, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [
              { from: 0, to: 3, tone: 'purple', label: 'A A' },
              { from: 3, to: 2, tone: 'purple', label: 'R A' },
              { from: 2, to: 6, tone: 'purple', label: 'R + 4' },
            ],
            board: [
              { label: 'past', value: '5', tone: 'orange' },
              { label: 'q = 0', value: '6', tone: 'purple' },
              { label: 'q = 1', value: '2+1+1+1+5 = 10', tone: 'purple' },
            ],
          },
          {
            hint: 'Fewest of 5, 6 and 10 is 5: the overshoot plan wins. moves[6] = 5.',
            pointers: [{ at: 6, label: 'car', tone: 'teal' }],
            marks: [
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 7, tone: 'orange', label: 'A A A' },
              { from: 7, to: 6, tone: 'orange', label: 'R A' },
            ],
            board: [
              { label: 'past', value: '5 ✓', tone: 'pink' },
              { label: 'q = 0', value: '6', tone: 'purple' },
              { label: 'q = 1', value: '10', tone: 'purple' },
            ],
            say: { text: 'moves[6] = 5', tone: 'pink' },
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
        'Box 6 says [[pink|5]]: A A A R A, the same answer the ripple search found.',
        'The table also knows every shorter trip on the way: 4 presses to drive 2 (A R R A), 7 presses to drive 5.',
      ],
      note: 'Answer: 5. The code only counts presses; we read the list off the winning plan.',
      scene: {
        ...table([0, 1, 4, 2, 5, 7, 5]),
        headline: 'The last box is the target',
        frames: [
          {
            hint: '0, 1, 4, 2, 5, 7, 5 — box 6 holds the answer for the target.',
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'presses', value: 'A A A R A', tone: 'teal' },
            ],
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
        'moves is the table. For each distance the code finds the smallest run that reaches it, tries the overshoot, then every stop-short roll-back, and keeps the fewest presses.',
      ],
      note: 'The two + 1s in candidate are the two R presses.',
      scene: {
        kind: 'code',
        code: 'func racecar(target int) int {\n\tif target == 0 {\n\t\treturn 0\n\t}\n\tmoves := make([]int, target+1)\n\tfor distance := 1; distance <= target; distance++ {\n\t\taccelerations := 1\n\t\tfor (1<<accelerations)-1 < distance {\n\t\t\taccelerations++\n\t\t}\n\t\tfullDistance := (1 << accelerations) - 1\n\t\tif fullDistance == distance {\n\t\t\tmoves[distance] = accelerations\n\t\t\tcontinue\n\t\t}\n\t\tbest := accelerations + 1 + moves[fullDistance-distance]\n\t\tforwardAccelerations := accelerations - 1\n\t\tforwardDistance := (1 << forwardAccelerations) - 1\n\t\tfor reverseAccelerations := 0; reverseAccelerations < forwardAccelerations; reverseAccelerations++ {\n\t\t\tbackwardDistance := (1 << reverseAccelerations) - 1\n\t\t\tremaining := distance - forwardDistance + backwardDistance\n\t\t\tcandidate := forwardAccelerations + 1 + reverseAccelerations + 1 + moves[remaining]\n\t\t\tif candidate < best {\n\t\t\t\tbest = candidate\n\t\t\t}\n\t\t}\n\t\tmoves[distance] = best\n\t}\n\treturn moves[target]\n}',
        notes: [
          {
            match: 'if target == 0',
            note: 'already there: 0 presses',
            tone: 'teal',
            role: 'guard',
            why: 'No driving needed, and the loop below starts at distance 1.',
          },
          {
            match: 'return 0',
            note: 'already there: 0 presses',
            tone: 'teal',
            role: 'result',
            why: 'Target 0 needs no presses, so the answer comes back before a table whose loop starts at distance 1 is built.',
          },
          {
            match: 'moves := make([]int, target+1)',
            note: 'the table: best presses for 0 … target',
            tone: 'green',
            role: 'setup',
            why: 'Instead of the reference’s search over (position, speed), each distance from a standstill gets one box, solved once.',
          },
          {
            match: 'for distance := 1; distance <= target; distance++',
            note: 'solve distances shortest first',
            tone: 'blue',
            role: 'loop',
            why: 'Every plan ends with a shorter leftover trip, whose box is already filled.',
          },
          {
            match: 'accelerations := 1',
            note: 'start with one A',
            tone: 'orange',
            role: 'setup',
            why: 'Count A’s until the run reaches the distance.',
          },
          {
            match: 'for (1<<accelerations)-1 < distance',
            note: 'smallest run of A’s that reaches d',
            tone: 'orange',
            role: 'loop',
            why: 'k A’s drive 1 + 2 + … = 2^k − 1; we want the first k that gets to d or past it.',
          },
          {
            match: 'accelerations++',
            note: 'one more A',
            tone: 'orange',
            role: 'update',
            why: 'The run doubles its speed each A, so it soon reaches d.',
          },
          {
            match: 'fullDistance := (1 << accelerations) - 1',
            note: 'that run drives 2^k − 1',
            tone: 'orange',
            role: 'setup',
            why: 'For d = 6, 3 A’s drive 7: one past the goal.',
          },
          {
            match: 'if fullDistance == distance',
            note: 'lands exactly: just k A’s',
            tone: 'green',
            role: 'compare',
            why: 'd = 1 or 3 is hit dead on by a pure run of A’s — nothing beats that.',
          },
          {
            match: 'moves[distance] = accelerations',
            note: 'write k in box d',
            tone: 'green',
            role: 'store',
            why: 'Box 3 = 2 presses (A A).',
          },
          {
            match: 'continue',
            note: 'done with this distance',
            tone: 'green',
            role: 'guard',
            why: 'No other plan can be shorter than a pure run, so skip the tries below.',
          },
          {
            match: 'best := accelerations + 1 + moves[fullDistance-distance]',
            note: 'overshoot: k A’s, R, leftover back',
            tone: 'orange',
            role: 'setup',
            why: 'd = 6: AAA drives 7, R turns around, then drive 1 back — 3 + 1 + 1 = 5.',
          },
          {
            match: 'forwardAccelerations := accelerations - 1',
            note: 'stop short: one A fewer',
            tone: 'purple',
            role: 'setup',
            why: 'The other kind of plan stops before d, backs up a little, then turns again.',
          },
          {
            match: 'forwardDistance := (1 << forwardAccelerations) - 1',
            note: 'how far the short run gets',
            tone: 'purple',
            role: 'setup',
            why: 'For d = 6, two A’s reach 3.',
          },
          {
            match: 'for reverseAccelerations := 0; reverseAccelerations < forwardAccelerations;',
            note: 'try rolling back q = 0, 1, … A’s',
            tone: 'purple',
            role: 'loop',
            why: 'Backing up a bit can set up a cheaper final run; each amount of backing up is one try.',
          },
          {
            match: 'backwardDistance := (1 << reverseAccelerations) - 1',
            note: 'how far q A’s roll back',
            tone: 'purple',
            role: 'setup',
            why: 'q = 0 rolls back nothing (R R just resets speed), q = 1 rolls back 1.',
          },
          {
            match: 'remaining := distance - forwardDistance + backwardDistance',
            note: 'the trip still left to drive',
            tone: 'teal',
            role: 'setup',
            why: 'd = 6, q = 0: reached 3, rolled back 0, so 3 is left — a shorter box.',
          },
          {
            match:
              'candidate := forwardAccelerations + 1 + reverseAccelerations + 1 + moves[remaining]',
            note: 'A’s + R + A’s + R + a table box',
            tone: 'purple',
            role: 'setup',
            why: 'd = 6, q = 0: 2 + 1 + 0 + 1 + moves[3] = 6.',
          },
          {
            match: 'if candidate < best',
            note: 'fewer presses?',
            tone: 'green',
            role: 'compare',
            why: 'Keep whichever plan uses the fewest presses.',
          },
          {
            match: 'best = candidate',
            note: 'keep the fewest presses',
            tone: 'green',
            role: 'update',
            why: 'd = 4: stopping short with q = 0 gives 5, beating overshoot at 6.',
          },
          {
            match: 'moves[distance] = best',
            note: 'write it in box d',
            tone: 'green',
            role: 'store',
            why: 'Longer distances will read this box as their leftover trip.',
          },
          {
            match: 'return moves[target]',
            note: 'the box for the target',
            tone: 'pink',
            role: 'result',
            why: 'moves = [0, 1, 4, 2, 5, 7, 5], so 6 takes [[pink|5]] presses: A A A R A.',
          },
        ],
        cost: {
          time: 'each distance tries about log T plans → O(T log T)',
          space: 'one box per distance → O(T)',
        },
      },
    },
  ],
};

export default spec;
