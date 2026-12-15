import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [1, 2, 1, 3, 5, 6, 4] → 1 (the reference example; the main way returns 5,
 * and both are peaks). A climbing ridge [1, 2, 3, 4, 5, 6, 7] → 6 shows the worst case.
 * Trace from the variant (instrumented):
 *   index 0 value 1: left edge ✓, 1 > 2 ✗.   index 1 value 2: 2 > 1 ✓, 2 > 1 ✓ → return 1.
 *   climbing: indexes 0–5 all fail the right test; index 6: 7 > 6 ✓, right edge ✓ → return 6.
 */

const hills = [1, 2, 1, 3, 5, 6, 4];
const climb = [1, 2, 3, 4, 5, 6, 7];

const climbFrames: ArrayFrame[] = climb.map((height, i): ArrayFrame => {
  const last = i === climb.length - 1;
  return {
    hint: last
      ? 'Spot 6 (height 7): 7 > 6 ✓, and past the end is −∞ ✓. Both pass: return 6.'
      : i === 0
        ? 'Spot 0 (height 1): the left edge passes ✓, but 1 > 2? ✗. Keep walking.'
        : `Spot ${i} (height ${height}): ${height} > ${height - 1} ✓, but ${height} > ${height + 1}? ✗. Keep walking.`,
    pointers: [
      { at: i, label: 'index', tone: 'purple' },
      ...(last ? [{ at: climb.length, label: '−∞', tone: 'blue' as const }] : []),
    ],
    marks: [
      ...(i > 0 ? [{ from: 0, to: i - 1, tone: 'faint' as const, style: 'fill' as const }] : []),
      last ? { from: i, tone: 'pink', style: 'fill' } : { from: i + 1, tone: 'red', style: 'fill' },
    ],
    board: [
      { label: 'tested', value: `${i + 1} of 7`, tone: last ? 'red' : 'purple' },
      ...(last ? [{ label: 'peak', value: 'spot 6', tone: 'pink' as const }] : []),
    ],
    ...(last
      ? { say: { text: 'every hill was tested to find this one', tone: 'red' as const } }
      : {}),
  };
});

const spec: ScribbleSpec = {
  itemId: 'imp-54-find-peak-element',
  solution: {
    approachId: 'linear-local-maximum-scan',
    label: 'Linear local-maximum scan',
    file: 'variants/linear-local-maximum-scan.go',
  },
  title: 'Find Peak Element hill by hill',
  kicker: 'Walk the ridge from the left and stop at the first hill taller than both sides',
  steps: [
    {
      id: 'story',
      label: 'The foggy ridge',
      title: 'Find a hilltop in the fog',
      tone: 'teal',
      body: [
        'A hiker stands on a ridge of 7 hills, with heights **1, 2, 1, 3, 5, 6, 4**. The fog is so thick she can only compare one hill with the next.',
        'She wants **any** [[pink|peak]]: a hill taller than both of its neighbours. Past either end the ground drops away forever. Where is one?',
      ],
      note: 'No two neighbouring hills have the same height, so every step is either up or down.',
      scene: {
        kind: 'story',
        headline: 'Any hilltop will do',
        props: [
          { icon: 'person', label: 'Hiker', sub: 'lost in the fog', tone: 'blue' },
          { icon: 'mountain', label: '7 hills', sub: '1 2 1 3 5 6 4', tone: 'green' },
          { icon: 'flag', label: 'A peak', sub: 'taller than both', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'one step', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Beyond the ends is −∞. This time: check hill after hill.',
      },
    },
    {
      id: 'peaks',
      label: 'What is a peak',
      title: 'This ridge has two peaks',
      tone: 'blue',
      body: [
        'A peak only has to beat its **own two** neighbours. Hill 1 (height 2) beats 1 and 1. Hill 5 (height 6) beats 5 and 4.',
        'Either one is a correct answer. Because the ends count as −∞, even the very first or last hill can be a peak.',
      ],
      scene: {
        kind: 'array',
        headline: 'Two hilltops: spot 1 and spot 5',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Hill 1 (2 beats 1 and 1) and hill 5 (6 beats 5 and 4) are both peaks.',
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'peak', value: 'spot 1 (2)', tone: 'pink' },
              { label: 'peak', value: 'spot 5 (6)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Follow the slope, or check every hill?',
      tone: 'pink',
      body: [
        'The main way stands in the middle, looks one step right, and walks uphill, throwing away half the ridge each time.',
        'This way is the plain one: start at the [[blue|left end]] and test each hill against both neighbours. The [[pink|first]] hill that beats both is the answer. No halving to get right, but on a long ridge it may test every hill.',
      ],
      note: 'Same ridge, and both answers are peaks. They may just be different peaks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reach a hilltop',
        cards: [
          {
            title: 'Follow the slope',
            lines: ['look at mid and mid + 1', 'go toward the higher side', '7 hills → 3 looks'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'mountain',
          },
          {
            title: 'Check each hill',
            lines: ['compare every hill', 'with both neighbours', 'stop at the first peak'],
            value: 'O(n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the hill-by-hill check.',
      },
    },
    {
      id: 'two-tests',
      label: 'Two tests',
      title: 'A peak passes two tests',
      tone: 'orange',
      body: [
        'Each hill takes two tests: is it taller than the hill on its [[blue|left]]? Is it taller than the hill on its [[orange|right]]? A peak passes both.',
        'The first hill has no left neighbour, and the last has no right one. There the ground drops to −∞, so that test passes for free.',
      ],
      scene: {
        kind: 'array',
        headline: 'Taller than the left? Taller than the right?',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Spot 3 (height 3): taller than the 1 on its left ✓, but not the 5 on its right ✗.',
            pointers: [{ at: 3, label: 'hill', tone: 'purple' }],
            marks: [
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'left test', value: '3 > 1 ✓', tone: 'blue' },
              { label: 'right test', value: '3 > 5 ✗', tone: 'red' },
            ],
            say: { text: 'one test failed: not a peak', tone: 'red' },
          },
          {
            hint: 'Spot 0 has no left neighbour: past the end is −∞, so its left test passes.',
            pointers: [
              { at: -1, label: '−∞', tone: 'blue' },
              { at: 0, label: 'hill', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            board: [{ label: 'left test', value: 'the edge ✓', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Hill by hill',
      title: 'Test the hills one by one',
      tone: 'green',
      body: [
        'Start at spot 0 and test each hill in turn. The moment a hill passes [[green|both tests]], stop and return its spot.',
      ],
      scene: {
        kind: 'array',
        headline: 'Walk from the left end',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Start at spot 0, the left end of the ridge.',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Spot 0 (height 1): the left edge passes ✓. Right: 1 > 2? ✗. Not a peak.',
            pointers: [{ at: 0, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'left test', value: 'the edge ✓', tone: 'blue' },
              { label: 'right test', value: '1 > 2 ✗', tone: 'red' },
            ],
          },
          {
            hint: 'Spot 1 (height 2): 2 > 1 ✓ and 2 > 1 ✓. Both tests pass: return 1!',
            pointers: [{ at: 1, label: 'index', tone: 'purple' }],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 1, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'left test', value: '2 > 1 ✓', tone: 'blue' },
              { label: 'right test', value: '2 > 1 ✓', tone: 'green' },
            ],
            say: { text: 'a peak after testing only 2 hills', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Spot 1 is a peak',
      tone: 'pink',
      body: [
        'The scan returns [[pink|1]]: height 2, taller than the 1 on each side. It stopped there and never looked at the rest of the ridge.',
        'The main way returned spot 5 instead, because the slope pulled it right. Both are correct: the problem accepts **any** peak.',
      ],
      note: 'Answer: 1. Two hills tested, out of 7.',
      scene: {
        kind: 'array',
        headline: 'Height 2 beats 1 and 1',
        display: 'bars',
        rows: [{ values: hills }],
        frames: [
          {
            hint: 'Spot 1 (height 2) is the peak this scan found. Spot 5 would also be right.',
            pointers: [{ at: 1, label: 'peak', tone: 'pink' }],
            marks: [
              { from: 1, tone: 'pink', style: 'fill' },
              { from: 5, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '1', tone: 'pink' },
              { label: 'tested', value: '2 of 7 hills', tone: 'green' },
            ],
            say: { text: '2 > 1 and 2 > 1 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'climbing',
      label: 'Worst case',
      title: 'When the ridge only climbs',
      tone: 'red',
      body: [
        'Try a ridge that rises all the way: **1, 2, 3, 4, 5, 6, 7**. Every hill fails the right test, because the next one is taller.',
        'Only the last hill passes, thanks to the −∞ past the end. The scan tests [[red|all 7 hills]] to get there.',
      ],
      scene: {
        kind: 'array',
        headline: 'A ridge that rises all the way',
        display: 'bars',
        rows: [{ values: climb }],
        frames: climbFrames,
      },
    },
    {
      id: 'cost',
      label: 'How many tests',
      title: 'Each hill may need a test',
      tone: 'purple',
      body: [
        'The scan stops at the first peak, so sometimes it is very quick, like our ridge after 2 hills. But in the worst case it tests **every** hill: n tests for n hills.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Most hills the scan may test',
        rows: [
          { left: '7 hills', right: 'up to 7 tests' },
          { left: '1,000 hills', right: 'up to 1,000 tests' },
          { left: '1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'Follow the slope: about 3, 10 and 20 looks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The loop walks the hills from the left. Two true/false tests compare a hill with its neighbours, and the first hill that passes both is returned.',
      ],
      note: 'return -1 is never reached on a valid ridge: the tallest hill is always a peak.',
      scene: {
        kind: 'code',
        code: 'func findPeakElement(nums []int) int {\n\tfor index, value := range nums {\n\t\tgreaterThanLeft := index == 0 || value > nums[index-1]\n\t\tgreaterThanRight := index == len(nums)-1 || value > nums[index+1]\n\t\tif greaterThanLeft && greaterThanRight {\n\t\t\treturn index\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'for index, value := range nums',
            note: 'test the hills from the left',
            tone: 'blue',
            role: 'loop',
            why: 'This method tests hills one by one instead of halving: simple, but a climbing ridge costs all n steps.',
          },
          {
            match: 'greaterThanLeft :=',
            note: 'left test (spot 0: the edge passes)',
            tone: 'orange',
            role: 'compare',
            why: 'The edge counts as lower ground, so the first hill only needs to beat its right neighbour.',
          },
          {
            match: 'greaterThanRight :=',
            note: 'right test (last spot: the edge passes)',
            tone: 'orange',
            role: 'compare',
            why: 'The same edge rule on the right lets a climbing ridge peak at its last hill.',
          },
          {
            match: 'if greaterThanLeft && greaterThanRight',
            note: 'both pass: a peak!',
            tone: 'green',
            role: 'branch',
            why: 'A peak beats both neighbours; 2 at spot 1 beats 1 and 1.',
          },
          {
            match: 'return index',
            note: 'spot 1, height 2',
            tone: 'green',
            role: 'result',
            why: 'The first peak found is a valid answer, even though the main way returns 5.',
          },
          {
            match: 'return -1',
            note: 'never reached: a peak always exists',
            tone: 'red',
            role: 'result',
            why: 'Go needs a return here, but with the edges counting as low, some hill always passes.',
          },
        ],
        cost: {
          time: 'up to one test per hill → O(n)',
          space: 'two true/false values → O(1)',
        },
      },
    },
  ],
};

export default spec;
