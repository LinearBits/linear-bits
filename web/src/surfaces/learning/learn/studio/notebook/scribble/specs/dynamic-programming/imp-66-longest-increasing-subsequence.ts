import type { ArrayScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: nums = [3, 1, 4, 1, 5, 9, 2, 6] → 4 (e.g. 1, 4, 5, 6). tails ends as [1, 2, 5, 6]. */

const empty = '';
const roofs = [3, 1, 4, 1, 5, 9, 2, 6];
const pad = (tails: number[]): SpecCell[] => [
  ...tails,
  ...Array<SpecCell>(8 - tails.length).fill(empty),
];

const notebook: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  rows: [
    { label: 'roofs', values: roofs },
    { label: 'tails', values: pad([]) },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-66-longest-increasing-subsequence',
  title: 'How Longest Increasing Subsequence works',
  kicker: 'A rooftop runner, eight roofs, and a notebook of lowest landings',
  steps: [
    {
      id: 'story',
      label: 'The rooftop run',
      title: 'Always land higher',
      tone: 'teal',
      body: [
        'A parkour runner crosses [[teal|8 rooftops]] from left to right. She may skip any roofs she likes, but every roof she lands on must be [[orange|strictly higher]] than the last one.',
        'The roof heights are 3, 1, 4, 1, 5, 9, 2, 6. What is the **most roofs** she can land on?',
      ],
      note: 'That picked-out run is an “increasing subsequence”: in order, not always next-door, always going up.',
      scene: {
        kind: 'story',
        headline: 'Most roofs, always going up?',
        props: [
          { icon: 'person', label: 'Runner', sub: 'left to right', tone: 'teal' },
          { icon: 'building', label: '8 rooftops', sub: '3 1 4 1 5 9 2 6', tone: 'orange' },
          { icon: 'trophy', label: 'Most landings', sub: 'each one higher', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'jump', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'She can never turn back, and never land lower.',
      },
    },
    {
      id: 'rules',
      label: 'What is a run?',
      title: 'Which jumps are allowed?',
      tone: 'blue',
      body: [
        'A run keeps the roofs in their **left-to-right order**, can skip roofs, and every landing is [[green|higher]] than the one before.',
        'Jumping [[red|down]] is out, and so is landing on a roof of the **same** height.',
      ],
      note: 'Strictly higher: 1 → 1 is not allowed.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Good jumps and bad jumps',
        rows: [{ values: roofs }],
        frames: [
          {
            hint: 'A good run: 1 → 4 → 5 → 6. Four landings, skipping roofs along the way.',
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 7, tone: 'green', style: 'fill' },
            ],
            hops: [
              { from: 1, to: 2, tone: 'green' },
              { from: 2, to: 4, tone: 'green' },
              { from: 4, to: 7, tone: 'green' },
            ],
          },
          {
            hint: '4 → 1 goes down. Not allowed!',
            marks: [
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 2, to: 3, tone: 'red', label: 'down ✗' }],
          },
          {
            hint: '1 → 1 is the same height, not higher. Not allowed either.',
            marks: [
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 1, to: 3, tone: 'red', label: 'same ✗' }],
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every pick?',
      title: 'Trying every pick of roofs',
      tone: 'pink',
      body: [
        'Each roof is either picked or skipped, so 8 roofs give 2 × 2 × … × 2 = 256 picks to check.',
        'Every extra roof **doubles** that. At 60 roofs it is over a [[pink|quintillion]] picks.',
      ],
      note: 'We need to walk the roofs once and remember just the right things.',
      scene: {
        kind: 'growth',
        headline: 'Picks to check',
        rows: [
          { left: '8 roofs', right: '256 picks' },
          { left: '30 roofs', right: '1,073,741,824' },
          { left: '60 roofs', right: '1.15 quintillion' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'lowest-end',
      label: 'Lowest finish wins',
      title: 'A lower finish is a better finish',
      tone: 'orange',
      body: [
        'Two runs of the same length: 1 → 4 and 1 → 2. Which would you rather be on? The one ending [[green|lower]]: every roof above 4 is also above 2, but a 3 only works after the 2.',
        'So keep a notebook called [[purple|tails]]: box k holds the **lowest roof** that ends any run of length k + 1 so far.',
      ],
      note: 'The notebook never shows a run itself — just the best place each length can end.',
      scene: {
        kind: 'cards',
        headline: 'Two runs of length 2',
        cards: [
          {
            title: 'Ends at 4',
            lines: ['run 1 → 4', 'the next roof must', 'be higher than 4'],
            value: 'harder',
            tone: 'red',
            icon: 'building',
          },
          {
            title: 'Ends at 2',
            lines: ['run 1 → 2', 'the next roof only', 'needs to beat 2'],
            value: 'better',
            tone: 'green',
            icon: 'building',
            wins: true,
          },
        ],
        footer: 'Keep the lowest finish for every run length.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the roofs',
      title: 'Walk the roofs with the notebook',
      tone: 'green',
      body: [
        'At each roof x, find the **first tail that is ≥ x**. If there is none, x is higher than every tail, so it stretches the longest run: [[green|add a new box]]. Otherwise, x [[purple|replaces]] that tail as a lower finish.',
      ],
      note: 'The number of filled boxes is the longest run so far.',
      scene: {
        ...notebook,
        headline: 'First tail ≥ x gets replaced',
        frames: [
          {
            hint: 'Roof 3: the notebook is empty, so 3 starts a run of length 1.',
            values: [roofs, pad([3])],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: 'new box' }],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Roof 1: first tail ≥ 1 is the 3. Replace it — length-1 runs can end at 1.',
            values: [roofs, pad([1])],
            links: [{ from: [0, 1], to: [1, 0], tone: 'purple', label: 'replaces' }],
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Roof 4: higher than every tail. Add a box — a run of length 2 ends at 4.',
            values: [roofs, pad([1, 4])],
            links: [{ from: [0, 2], to: [1, 1], tone: 'green', label: 'new box' }],
            marks: [
              { from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Roof 1 again: first tail ≥ 1 is the 1. Replace 1 with 1 — nothing changes.',
            links: [{ from: [0, 3], to: [1, 0], tone: 'purple', label: 'replaces' }],
            marks: [
              { from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'longest', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Roof 5: higher than every tail. Add a box — length 3 now.',
            values: [roofs, pad([1, 4, 5])],
            links: [{ from: [0, 4], to: [1, 2], tone: 'green', label: 'new box' }],
            marks: [
              { from: 4, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Roof 9: higher than every tail. Add a box — length 4!',
            values: [roofs, pad([1, 4, 5, 9])],
            links: [{ from: [0, 5], to: [1, 3], tone: 'green', label: 'new box' }],
            marks: [
              { from: 5, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: 'Roof 2: first tail ≥ 2 is the 4. Replace it — length-2 runs can end at 2.',
            values: [roofs, pad([1, 2, 5, 9])],
            links: [{ from: [0, 6], to: [1, 1], tone: 'purple', label: 'replaces' }],
            marks: [
              { from: 6, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
          },
          {
            hint: 'Roof 6: first tail ≥ 6 is the 9. Replace it — length 4 can end at 6.',
            values: [roofs, pad([1, 2, 5, 6])],
            links: [{ from: [0, 7], to: [1, 3], tone: 'purple', label: 'replaces' }],
            marks: [
              { from: 7, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 3, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'longest', value: '4', tone: 'pink' }],
            say: { text: '4 boxes filled → the longest run is 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'binary-search',
      label: 'Find the spot fast',
      title: 'Find the spot by halving',
      tone: 'purple',
      body: [
        'The tails are always sorted from low to high. So to find the first tail ≥ x, don’t scan them all: look in the [[purple|middle]] and throw away half each time.',
        'Here is roof **2** arriving at the notebook [1, 4, 5, 9].',
      ],
      note: 'Halving finds the spot in about log₂(n) looks, even with a million tails.',
      scene: {
        kind: 'array',
        headline: 'x = 2: where does it go?',
        rows: [{ label: 'tails', values: [1, 4, 5, 9] }],
        frames: [
          {
            hint: 'Search everything: low = 0, high = 4 (one past the end).',
            pointers: [
              { at: 0, label: 'low', tone: 'green' },
              { at: 4, label: 'high', tone: 'red' },
            ],
            marks: [{ from: 0, to: 3, tone: 'purple', style: 'bracket' }],
          },
          {
            hint: 'mid = 2: tails[2] = 5 is ≥ 2, so the spot is at 2 or left of it. high = 2.',
            pointers: [
              { at: 0, label: 'low', tone: 'green' },
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 2, label: 'high', tone: 'red' },
            ],
            marks: [
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'mid = 1: tails[1] = 4 is ≥ 2. high = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'green' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 1, label: 'high', tone: 'red' },
            ],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'mid = 0: tails[0] = 1 is < 2, so the spot is right of it. low = 1 = high. Stop.',
            pointers: [
              { at: 0, label: 'mid', tone: 'purple' },
              { at: 1, label: 'low', tone: 'green' },
              { at: 1, label: 'high', tone: 'red' },
            ],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'low = 1, inside the notebook: replace tails[1] = 4 with 2.',
            values: [[1, 2, 5, 9]],
            pointers: [{ at: 1, label: 'low', tone: 'green' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            say: { text: '3 looks instead of checking every box', tone: 'purple' },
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
        'The notebook ended with [[pink|4]] boxes filled, so the longest run lands on 4 roofs — for example 1 → 4 → 5 → 6.',
        'Careful: the notebook [1, 2, 5, 6] is **not** a real run (the 2 comes after the 5). Only its length is the answer.',
      ],
      note: 'Answer: 4 roofs.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'One longest run: 1 → 4 → 5 → 6',
        rows: [{ values: roofs }],
        frames: [
          {
            hint: '1, 4, 5, 6 — four landings, each one higher.',
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 7, tone: 'pink', style: 'fill' },
            ],
            hops: [
              { from: 1, to: 2, tone: 'pink' },
              { from: 2, to: 4, tone: 'pink' },
              { from: 4, to: 7, tone: 'pink' },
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
        'tails is the notebook. The inner loop is the halving search; then x either joins the end or replaces a tail.',
      ],
      note: 'One walk over the roofs, each with a quick halving search.',
      scene: {
        kind: 'code',
        code: 'func longestIncreasingSubsequence(nums []int) int {\n\ttails := []int{}\n\tfor _, x := range nums {\n\t\tlow, high := 0, len(tails)\n\t\tfor low < high {\n\t\t\tmid := low + (high-low)/2\n\t\t\tif tails[mid] < x {\n\t\t\t\tlow = mid + 1\n\t\t\t} else {\n\t\t\t\thigh = mid\n\t\t\t}\n\t\t}\n\t\tif low == len(tails) {\n\t\t\ttails = append(tails, x)\n\t\t} else {\n\t\t\ttails[low] = x\n\t\t}\n\t}\n\treturn len(tails)\n}\n',
        notes: [
          {
            match: 'tails := []int{}',
            note: 'the notebook: lowest finish per length',
            tone: 'purple',
            role: 'setup',
            why: 'Box k holds the lowest roof that ends a run of k + 1 roofs — a lower finish leaves more room to climb.',
          },
          {
            match: 'range nums',
            note: 'walk the roofs left to right',
            tone: 'orange',
            role: 'loop',
            why: 'The runner can only move left to right, so roofs are seen in that order.',
          },
          {
            match: 'low, high := 0',
            note: 'search the whole notebook',
            tone: 'green',
            role: 'setup',
            why: 'The spot for x could be any box, or just past the last one (a new box).',
          },
          {
            match: 'for low < high {',
            note: 'halve until one spot is left',
            tone: 'purple',
            role: 'loop',
            why: 'Tails are always sorted, so halving finds the first tail ≥ x without scanning them all.',
          },
          {
            match: 'mid := low',
            note: 'look in the middle',
            tone: 'purple',
            role: 'setup',
            why: 'Checking the middle tail tells us which half to throw away.',
          },
          {
            match: 'tails[mid] < x',
            note: 'too low? the spot is to the right',
            tone: 'green',
            role: 'compare',
            why: 'A tail lower than x can be jumped from, so the spot for x is further right.',
          },
          {
            match: 'low = mid + 1',
            note: 'throw away the left half',
            tone: 'green',
            role: 'move',
            why: 'Everything up to mid is lower than x, so none of those boxes is the spot.',
          },
          {
            match: 'high = mid',
            note: 'else: the spot is here or to the left',
            tone: 'red',
            role: 'move',
            why: 'mid is ≥ x, so it might be the first such tail — keep it, drop what’s right of it.',
          },
          {
            match: 'if low == len(tails)',
            note: 'past every tail?',
            tone: 'green',
            role: 'compare',
            why: 'If no tail is ≥ x, x is higher than all of them and can stretch the longest run.',
          },
          {
            match: 'tails = append',
            note: 'higher than all: a longer run!',
            tone: 'green',
            role: 'push',
            why: 'Roof 9 lands after 1, 4, 5 — the longest run grows by one roof.',
          },
          {
            match: 'tails[low] = x',
            note: 'a lower finish for that length',
            tone: 'purple',
            role: 'store',
            why: 'Roof 2 replaces 4: a run of two can now end lower, so more roofs can follow it.',
          },
          {
            match: 'return len(tails)',
            note: 'filled boxes = longest run',
            tone: 'pink',
            role: 'result',
            why: 'The notebook ends as [1, 2, 5, 6]: [[pink|4]] boxes, so 4 roofs — only the length is a real run.',
          },
        ],
        cost: {
          time: 'n roofs × a halving search → O(n log n)',
          space: 'the notebook holds up to n tails → O(n)',
        },
      },
    },
  ],
};

export default spec;
