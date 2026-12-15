import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: values = [2, -1, 4, 3, -2, 1, -3], k = 3 → 6 (the streak -1, 4, 3). */

const rounds = [2, -1, 4, 3, -2, 1, -3];

const spec: ScribbleSpec = {
  itemId: 'max-subarray-sum-k',
  title: 'How Max Subarray Sum (size k) works',
  kicker: 'Seven game rounds, a 3-round hot streak, and a frame that slides',
  steps: [
    {
      id: 'story',
      label: 'The hot streak',
      title: 'Find your best hot streak',
      tone: 'teal',
      body: [
        'Your game season had seven rounds. Your scores: 2, −1, 4, 3, −2, 1, −3 — penalties can push a round below zero.',
        'The [[orange|hot streak]] trophy goes to your best **3 rounds in a row**. What total does it show?',
      ],
      note: '“In a row” means no skipping: rounds next to each other, like 4, 3, −2.',
      scene: {
        kind: 'story',
        headline: 'Best total of 3 rounds in a row?',
        props: [
          { icon: 'chart', label: 'Seven rounds', sub: '2 −1 4 3 −2 1 −3', tone: 'blue' },
          { icon: 'clock', label: '3 in a row', sub: 'no skipping', tone: 'orange', badge: 'k=3' },
          { icon: 'trophy', label: 'Hot streak', sub: 'best total wins', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'There are only 5 streaks here — but seasons get long.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to add',
      title: 'Re-add, or slide?',
      tone: 'pink',
      body: [
        'The obvious way: for every streak, add its 3 scores from scratch. Most of those additions are ones you already did a moment ago.',
        'The smart way: lay a [[blue|frame]] over 3 rounds and slide it. Each slide, one round [[green|enters]] and one round [[red|leaves]].',
      ],
      note: 'Neighbouring streaks share all but one round on each end.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to total every streak',
        cards: [
          {
            title: 'Add from scratch',
            lines: ['every 3-round streak', 'add all 3 scores again', '5 streaks × 3 = 15 adds'],
            value: 'slow',
            tone: 'red',
            icon: 'chart',
          },
          {
            title: 'Slide the frame',
            lines: [
              'move one round right',
              'add the round that enters',
              'drop the round that leaves',
            ],
            value: '2 per move',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many-adds',
      label: 'Adds pile up',
      title: 'Re-adding piles up',
      tone: 'pink',
      body: [
        'From scratch, every streak costs k additions, and there are about n of them: roughly n × k work. Make the streak long and the season longer, and it explodes.',
      ],
      note: 'Sliding costs about 2 steps per move, no matter how long the streak is.',
      scene: {
        kind: 'growth',
        headline: 'Adding every streak from scratch',
        rows: [
          { left: '7 rounds, k=3', right: '15 adds' },
          { left: '1,000, k=100', right: '90,100 adds' },
          { left: '1M, k=1,000', right: '~1 billion adds' },
        ],
        mood: 'worried',
        footer: 'Sliding: 1M rounds is only about 2 million steps.',
      },
    },
    {
      id: 'slide',
      label: 'One in, one out',
      title: 'One round in, one round out',
      tone: 'orange',
      body: [
        'The frame over 2, −1, 4 totals 5. Slide it one round right: the [[green|3 enters]], the [[red|2 leaves]], and the −1 and 4 stay put.',
        'So the new total is just 5 + 3 − 2 = **6**. No re-adding.',
      ],
      note: 'new sum = old sum + entering − leaving',
      scene: {
        kind: 'array',
        headline: 'Slide = add one, drop one',
        rows: [{ values: rounds }],
        frames: [
          {
            hint: 'The frame covers 2, −1, 4. Their total is 5.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'sum', value: '5', tone: 'blue' }],
          },
          {
            hint: 'Slide right: 3 enters, 2 leaves. 5 + 3 − 2 = 6, and −1 and 4 were never re-added.',
            pointers: [
              { at: 0, label: 'out', tone: 'red' },
              { at: 3, label: 'in', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'in', value: '3', tone: 'green' },
              { label: 'out', value: '2', tone: 'red' },
              { label: 'sum', value: '5 + 3 − 2 = 6', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide to the end',
      title: 'Slide the frame to the end',
      tone: 'green',
      body: [
        'First total the opening 3 rounds. Then slide one round at a time, updating the sum, and keep the [[pink|best]] total you have seen.',
        'Watch the best: it only changes when a streak beats it.',
      ],
      note: 'Adding a negative score lowers the sum; dropping one raises it.',
      scene: {
        kind: 'array',
        headline: 'k = 3',
        rows: [{ values: rounds }],
        frames: [
          {
            hint: 'Start: total the first 3 rounds. 2 − 1 + 4 = 5. Best so far: 5.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'sum', value: '5', tone: 'blue' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: '3 enters, 2 leaves: 5 + 3 − 2 = 6. That beats 5 — new best!',
            pointers: [
              { at: 0, label: 'out', tone: 'red' },
              { at: 3, label: 'in', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'in', value: '3', tone: 'green' },
              { label: 'out', value: '2', tone: 'red' },
              { label: 'sum', value: '6', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: '−2 enters, −1 leaves: 6 + (−2) − (−1) = 5. Not better; best stays 6.',
            pointers: [
              { at: 1, label: 'out', tone: 'red' },
              { at: 4, label: 'in', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'in', value: '−2', tone: 'green' },
              { label: 'out', value: '−1', tone: 'red' },
              { label: 'sum', value: '5', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: '1 enters, 4 leaves: 5 + 1 − 4 = 2. Best stays 6.',
            pointers: [
              { at: 2, label: 'out', tone: 'red' },
              { at: 5, label: 'in', tone: 'green' },
            ],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 5, tone: 'green', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'in', value: '1', tone: 'green' },
              { label: 'out', value: '4', tone: 'red' },
              { label: 'sum', value: '2', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
          },
          {
            hint: '−3 enters, 3 leaves: 2 + (−3) − 3 = −4. Last streak — best is still 6.',
            pointers: [
              { at: 3, label: 'out', tone: 'red' },
              { at: 6, label: 'in', tone: 'green' },
            ],
            marks: [
              { from: 4, to: 6, tone: 'blue', style: 'bracket' },
              { from: 6, tone: 'green', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'in', value: '−3', tone: 'green' },
              { label: 'out', value: '3', tone: 'red' },
              { label: 'sum', value: '−4', tone: 'blue' },
              { label: 'best', value: '6', tone: 'pink' },
            ],
            say: { text: 'the frame reached the end: return 6', tone: 'pink' },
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
        'The hot streak is [[pink|−1, 4, 3]], worth **6**. It even contains a negative round — the 4 and 3 next to it more than make up for it.',
        'Five streaks were checked, and each round entered the frame once and left it at most once.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'array',
        headline: 'The trophy streak',
        rows: [{ values: rounds }],
        frames: [
          {
            hint: 'Indexes 1 to 3: −1 + 4 + 3 = 6, the best of all five streaks.',
            marks: [
              { from: 1, to: 3, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '6', tone: 'pink' }],
            say: { text: '−1 + 4 + 3 = 6 ✓', tone: 'green' },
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
        'One loop builds the first frame, the second loop slides it. sum is the frame’s total; best is the trophy.',
      ],
      note: 'right is the round entering; right − k is the round leaving.',
      scene: {
        kind: 'code',
        code: 'func maxSubarraySumK(values []int, k int) int {\n\tsum := 0\n\tfor i := 0; i < k; i++ {\n\t\tsum += values[i]\n\t}\n\tbest := sum\n\tfor right := k; right < len(values); right++ {\n\t\tsum += values[right] - values[right-k]\n\t\tif sum > best {\n\t\t\tbest = sum\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'sum := 0',
            note: 'the frame’s total, empty for now',
            tone: 'blue',
            role: 'setup',
            why: 'One running total is all the frame needs; it will be updated, never re-added.',
          },
          {
            match: 'for i := 0; i < k',
            note: 'first frame: total the first k rounds',
            tone: 'blue',
            role: 'loop',
            why: 'The very first frame has nothing to slide from, so its k scores are added once.',
          },
          {
            match: 'sum += values[i]',
            note: 'add this round’s score',
            tone: 'blue',
            role: 'update',
            why: 'After this loop sum is 2 − 1 + 4 = 5, the opening streak.',
          },
          {
            match: 'best := sum',
            note: 'the first streak is the best so far',
            tone: 'pink',
            role: 'setup',
            why: 'The record must start at a real streak — starting at 0 would be wrong if every streak were negative.',
          },
          {
            match: 'for right := k',
            note: 'slide the frame one round right',
            tone: 'green',
            role: 'loop',
            why: 'right is the round entering; the frame always covers rounds right − k + 1 to right.',
          },
          {
            match: 'values[right] - values[right-k]',
            note: '+ round entering, − round leaving',
            tone: 'orange',
            role: 'update',
            why: 'Only two scores change per slide: [[green|3 enters]], [[red|2 leaves]], 5 + 3 − 2 = 6. No re-adding.',
          },
          {
            match: 'if sum > best',
            note: 'beats the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'Every frame is a full streak of k rounds, so each one is checked against the record.',
          },
          {
            match: 'best = sum',
            note: 'new hot-streak record',
            tone: 'pink',
            role: 'update',
            why: 'The record jumps to 6 at the streak −1, 4, 3 and nothing beats it later.',
          },
          {
            match: 'return best',
            note: 'the hot-streak total',
            tone: 'pink',
            role: 'result',
            why: 'After the last slide every streak has been seen, so the record is the answer: 6.',
          },
        ],
        cost: {
          time: 'each round enters once and leaves once → O(n)',
          space: 'just sum and best → O(1)',
        },
      },
    },
  ],
};

export default spec;
