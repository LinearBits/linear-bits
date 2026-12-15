import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): a = [4, 9, 3], target = 10 → 4.
 * Trace of the breakpoint variant (instrumented Go):
 *   ordered = [3, 4, 9], prefix = 0.
 *   index 0, value 3, remaining 3: 0 + 3 × 3 = 9 < 10 → prefix = 3.
 *   index 1, value 4, remaining 2: 3 + 4 × 2 = 11 ≥ 10 →
 *     needed = 10 − 3 = 7, x = (7 + 2 − 1) / 2 = 4; 4 < 3 is false → return 4.
 *   (target = 1: index 0 already passes, x = 1 < 3 → return 3, the shortest tower.)
 */

const sorted = [3, 4, 9];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-x-to-make-array-sum-to-k',
  solution: {
    approachId: 'sorted-prefix-breakpoint-search',
    label: 'Sorted prefix breakpoint search',
    file: 'variants/prefix-breakpoints.go',
  },
  title: 'Find X to Sum to K by solving for x',
  kicker: 'Line the towers up, keep the short ones whole, and work out x with one division',
  steps: [
    {
      id: 'story',
      label: 'The towers',
      title: 'How low can the ceiling go?',
      tone: 'teal',
      body: [
        'Three towers of blocks stand **4**, **9** and **3** blocks tall. You slide a ceiling down to height **x**. Any tower taller than x gets squashed down to exactly x.',
        'You need at least **10** blocks left standing. What is the [[pink|lowest]] ceiling x that still keeps 10?',
      ],
      note: 'x must stay between the shortest tower (3) and the tallest (9).',
      scene: {
        kind: 'story',
        headline: 'Squash to x, keep at least 10 blocks',
        props: [
          {
            icon: 'box',
            label: 'Three towers',
            sub: '4, 9, 3 blocks',
            tone: 'orange',
            badge: '16',
          },
          { icon: 'flag', label: 'Need', sub: 'at least 10 left', tone: 'blue' },
          { icon: 'magnifier', label: 'Lowest x', sub: 'between 3 and 9', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'squash to x', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort the towers, then work x out directly.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Guess and halve, or work it out?',
      tone: 'pink',
      body: [
        'The main way guesses a ceiling in the middle of 3 to 9, counts the blocks left, and throws away the half that cannot win. Every guess walks over all the towers again.',
        'This way sorts the towers once, walks them [[green|short to tall]], and the moment it knows which towers get squashed, it **solves** for x with one division. No guessing.',
      ],
      note: 'Both start with a sort, so both are O(n log n) or a bit more. This one adds a single pass instead of a pass per guess.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the lowest x',
        cards: [
          {
            title: 'Halve the range',
            lines: ['guess the middle x', 'count all the towers', 'keep the good half'],
            value: 'many passes',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Solve for x',
            lines: ['sort short to tall', 'find where squashing starts', 'one division gives x'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow the solve-for-x way.',
      },
    },
    {
      id: 'key-idea',
      label: 'Whole, then squashed',
      title: 'Short towers stay whole, the rest equal x',
      tone: 'purple',
      body: [
        'Sort the towers short to tall. Under any ceiling, the short towers on the left fit and stay [[blue|whole]]. Every tower from some point on is taller, and each one counts as exactly [[orange|x]].',
        'So the blocks kept are just: **whole towers + x × how many are squashed**.',
      ],
      note: 'The whole towers on the left are the prefix: their heights added up.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Sort the towers, then try a ceiling at 6',
        showIndex: false,
        rows: [{ values: [4, 9, 3] }],
        frames: [
          {
            hint: 'Three towers, 4, 9 and 3 blocks: 16 in all.',
            board: [{ label: 'blocks', value: '16' }],
          },
          {
            hint: 'Sort them short to tall: 3, 4, 9. The code works on this sorted copy.',
            values: [sorted],
            fresh: true,
            board: [{ label: 'blocks', value: '16' }],
          },
          {
            hint: 'Ceiling at 6: the 3 and the 4 fit and stay whole. Only the 9 is squashed to 6.',
            values: [[3, 4, 6]],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'whole', value: '3 + 4 = 7', tone: 'blue' },
              { label: 'squashed', value: '1 × 6', tone: 'orange' },
              { label: 'kept', value: '7 + 6 = 13' },
            ],
            say: { text: 'kept = prefix + x × squashed', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Find the breakpoint',
      title: 'Where does squashing have to start?',
      tone: 'green',
      body: [
        'Walk the sorted towers. At each one, ask: if the ceiling sat **right at this tower’s height**, squashing it and every taller one, would we keep 10?',
        'If not, even this tower must stay whole, so add it to the [[blue|prefix]] and move on. The first “yes” is the breakpoint.',
      ],
      note: 'remaining = how many towers, from this one on, would be squashed.',
      scene: {
        kind: 'array',
        headline: 'Sorted towers, short to tall',
        rows: [{ label: 'tower', values: sorted }],
        frames: [
          {
            hint: 'Towers 3, 4, 9. prefix = 0: no tower is known to stay whole yet.',
            pointers: [{ at: 0, label: 'value', tone: 'green' }],
            board: [
              { label: 'prefix', value: '0', tone: 'blue' },
              { label: 'target', value: '10' },
            ],
          },
          {
            hint: 'Ceiling at 3: every tower counts as 3. 0 + 3 × 3 = 9, less than 10. Too few.',
            pointers: [{ at: 0, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'prefix', value: '0', tone: 'blue' },
              { label: 'remaining', value: '3' },
              { label: 'test', value: '0 + 3 × 3 = 9', tone: 'red' },
            ],
            say: { text: '9 < 10: the 3 must stay whole', tone: 'red' },
          },
          {
            hint: 'So the 3 is whole for sure: prefix = 0 + 3 = 3. Move to the 4.',
            pointers: [{ at: 1, label: 'value', tone: 'green' }],
            marks: [{ from: 0, tone: 'blue', style: 'done' }],
            board: [
              { label: 'prefix', value: '3', tone: 'blue' },
              { label: 'target', value: '10' },
            ],
          },
          {
            hint: 'Ceiling at 4: the 3 stays whole, the other 2 count as 4. 3 + 4 × 2 = 11 ≥ 10. Enough!',
            pointers: [{ at: 1, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, tone: 'blue', style: 'done' },
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'prefix', value: '3', tone: 'blue' },
              { label: 'remaining', value: '2' },
              { label: 'test', value: '3 + 4 × 2 = 11', tone: 'green' },
            ],
            say: { text: 'breakpoint: squashing starts at the 4', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'solve',
      label: 'Solve for x',
      title: 'Two towers of height x must give 7',
      tone: 'orange',
      body: [
        'Now we know the shape: the 3 stays whole, and the 4 and the 9 both become [[orange|x]]. The two x towers must make up the rest: 10 − 3 = **7** blocks.',
        'Two towers of x give 2 × x, so we need 2 × x ≥ 7, which means x ≥ 3.5. Heights are whole numbers, so round **up** to 4.',
      ],
      note: '(needed + remaining − 1) / remaining is a whole-number trick for “divide, then round up”.',
      scene: {
        kind: 'array',
        headline: 'Kept blocks with the ceiling at x',
        showIndex: false,
        rows: [
          { label: 'tower', values: sorted },
          { label: 'keeps', values: [3, 'x', 'x'] },
        ],
        frames: [
          {
            hint: 'The 3 keeps all 3 blocks. The 4 and the 9 both keep x blocks.',
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'prefix', value: '3', tone: 'blue' },
              { label: 'remaining', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'The x towers must give the rest: needed = 10 − 3 = 7. So 2 × x ≥ 7.',
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'needed', value: '10 − 3 = 7', tone: 'orange' },
              { label: 'rule', value: '2 × x ≥ 7' },
            ],
          },
          {
            hint: '7 / 2 = 3.5, rounded up to 4. In code: (7 + 2 − 1) / 2 = 8 / 2 = 4.',
            values: [sorted, [3, 4, 4]],
            marks: [
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'needed', value: '7', tone: 'orange' },
              { label: 'x', value: '(7 + 1) / 2 = 4', tone: 'green' },
            ],
          },
          {
            hint: 'Check: 3 + 4 + 4 = 11 ≥ 10. And 4 is not below the shortest tower, 3. Return 4.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'kept', value: '11 ≥ 10', tone: 'green' },
              { label: 'x < 3?', value: 'no' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: 'one division, no guessing', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The ceiling sits at 4',
      tone: 'pink',
      body: [
        'At x = 4 the 9-block tower is squashed to 4. Blocks left: 3 + 4 + 4 = [[green|11]], enough.',
        'One lower, at x = 3, the 4 would be squashed too: 3 + 3 + 3 = [[red|9]], too few. So **4** is the lowest ceiling that works, the same answer the halving search finds.',
      ],
      note: 'Answer: 4. If the target were tiny, say 1, the division would give x = 1, and the code lifts it to the shortest tower: 3.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Squashed to 4, then to 3',
        showIndex: false,
        rows: [{ values: [3, 4, 4] }],
        frames: [
          {
            hint: 'x = 4: towers 3, 4, 4 keep 11 blocks. That is at least 10.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'x', value: '4', tone: 'green' },
              { label: 'kept', value: '11 ≥ 10', tone: 'green' },
            ],
          },
          {
            hint: 'x = 3: towers 3, 3, 3 keep only 9 blocks. Not enough.',
            values: [[3, 3, 3]],
            marks: [{ from: 0, to: 2, tone: 'red', style: 'fill' }],
            board: [
              { label: 'x', value: '3', tone: 'red' },
              { label: 'kept', value: '9 < 10', tone: 'red' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: 'the lowest ceiling that still keeps 10 is 4', tone: 'pink' },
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
        'ordered is a sorted copy of the towers. The loop is the walk short to tall: prefix holds the whole towers, and the if is the breakpoint test. Inside it, one division solves for x.',
      ],
      note: 'The last return only runs if no tower passes the test, which cannot happen while target ≤ the total.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findXToMakeArraySumToK(a []int, target int) int {\n\tordered := append([]int(nil), a...)\n\tsort.Ints(ordered)\n\tprefix := 0\n\tfor index, value := range ordered {\n\t\tremaining := len(ordered) - index\n\t\tif prefix+value*remaining >= target {\n\t\t\tneeded := target - prefix\n\t\t\tx := (needed + remaining - 1) / remaining\n\t\t\tif x < ordered[0] {\n\t\t\t\treturn ordered[0]\n\t\t\t}\n\t\t\treturn x\n\t\t}\n\t\tprefix += value\n\t}\n\treturn ordered[len(ordered)-1]\n}\n',
        notes: [
          {
            match: 'ordered := append([]int(nil), a...)',
            note: 'a copy of the towers',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting a copy leaves the caller’s [4, 9, 3] as it was.',
          },
          {
            match: 'sort.Ints(ordered)',
            note: 'line the towers up short to tall',
            tone: 'blue',
            role: 'sort',
            why: 'Sorted, every tower left of a ceiling stays whole and every tower right of it is squashed — one breakpoint.',
          },
          {
            match: 'prefix := 0',
            note: 'sum of the towers kept whole',
            tone: 'green',
            role: 'setup',
            why: 'A running sum of the short towers replaces trying every x and re-adding the whole row.',
          },
          {
            match: 'for index, value := range ordered',
            note: 'try each tower as the ceiling',
            tone: 'purple',
            role: 'loop',
            why: 'The answer lies between two neighbouring towers, so testing each tower’s height finds the break.',
          },
          {
            match: 'remaining := len(ordered) - index',
            note: 'towers that would be squashed',
            tone: 'orange',
            role: 'setup',
            why: 'With the ceiling at this tower, it and all taller ones are cut down to it: 2 towers at index 1.',
          },
          {
            match: 'if prefix+value*remaining >= target {',
            note: 'ceiling here keeps enough? breakpoint',
            tone: 'orange',
            role: 'compare',
            why: 'At 4 the total is 3 + 4 × 2 = 11 ≥ 10, so the answer is at most 4 and above 3.',
          },
          {
            match: 'needed := target - prefix',
            note: 'what the x towers must give',
            tone: 'orange',
            role: 'setup',
            why: 'The whole towers give 3, so the squashed ones must give 7 between them.',
          },
          {
            match: 'x := (needed + remaining - 1) / remaining',
            note: 'divide and round up',
            tone: 'pink',
            role: 'setup',
            why: '7 shared by 2 towers is 3.5; rounding up to 4 reaches the target with the smallest whole x.',
          },
          {
            match: 'if x < ordered[0] {',
            note: 'never below the shortest tower',
            tone: 'red',
            role: 'guard',
            why: 'The main way only tries heights from the shortest tower up, so a smaller x is lifted to that height to give the same answer.',
          },
          {
            match: 'return ordered[0]',
            note: 'the shortest tower’s height',
            tone: 'red',
            role: 'result',
            why: 'For target 1 the sum reaches it at once, and the answer is 3.',
          },
          {
            match: 'return x',
            note: 'the ceiling: 4',
            tone: 'pink',
            role: 'result',
            why: 'This x is found in one sort plus one pass — no guessing over a range.',
          },
          {
            match: 'prefix += value',
            note: 'too few: this tower stays whole',
            tone: 'green',
            role: 'update',
            why: 'Tower 3 cannot reach 10 as a ceiling (9 < 10), so it joins the whole towers: prefix 3.',
          },
          {
            match: 'return ordered[len(ordered)-1]',
            note: 'never enough: the tallest tower',
            tone: 'red',
            role: 'result',
            why: 'Even no cut at all falls short, so the ceiling stays at the tallest height.',
          },
        ],
        cost: {
          time: 'the sort is O(n log n), then one pass → O(n log n)',
          space: 'a sorted copy of the towers → O(n)',
        },
      },
    },
  ],
};

export default spec;
