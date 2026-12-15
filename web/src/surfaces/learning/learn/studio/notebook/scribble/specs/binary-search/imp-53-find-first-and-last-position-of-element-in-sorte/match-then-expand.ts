import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [5, 7, 7, 8, 8, 10], target 8 → [3, 4]  (and target 6 → [-1, -1]),
 * the reference example. A row of seven 8s → [0, 6] shows where the walk gets long.
 * Trace from the variant (instrumented):
 *   target 8: low 0 high 5 middle 2 (7 < 8) → low 3; low 3 high 5 middle 4 (8) → match 4.
 *     left 4: nums[3] = 8 → left 3; nums[2] = 7 → stop. right 4: nums[5] = 10 → stop. [3, 4].
 *   target 6: middle 2 (7 > 6) → high 1; middle 0 (5 < 6) → low 1; middle 1 (7 > 6) → high 0;
 *     low 1 > high 0 → match −1 → [-1, -1].
 *   seven 8s: low 0 high 6 middle 3 (8) → match 3. left → 2, 1, 0 (stops at the wall);
 *     right → 4, 5, 6 (stops at the end) → [0, 6]. The reference's two searches take
 *     3 halvings each on that row.
 */

const lockers = [5, 7, 7, 8, 8, 10];
const eights = [8, 8, 8, 8, 8, 8, 8];

const spec: ScribbleSpec = {
  itemId: 'imp-53-find-first-and-last-position-of-element-in-sorte',
  solution: {
    approachId: 'match-then-expand',
    label: 'Match then expand',
    file: 'variants/match-then-expand.go',
  },
  title: 'First and Last by find-one-and-spread',
  kicker: 'Binary-search for any 8 at all, then walk next door while it is still 8',
  steps: [
    {
      id: 'story',
      label: 'The locker row',
      title: 'Where do the 8s start and end?',
      tone: 'teal',
      body: [
        'Six lockers stand in a row, their numbers sorted small to big: **5, 7, 7, 8, 8, 10**. Some numbers repeat.',
        'You want every locker labelled [[blue|8]]. Give the **first** and **last** spot where 8 appears — or [-1, -1] if there is no 8 at all.',
      ],
      note: 'Spots count from 0, so the leftmost locker is spot 0.',
      scene: {
        kind: 'story',
        headline: 'Find the run of 8s',
        props: [
          { icon: 'shelf', label: 'Locker row', sub: '5 7 7 8 8 10', tone: 'orange', badge: '6' },
          { icon: 'key', label: 'Target 8', sub: 'where do 8s live?', tone: 'blue' },
          { icon: 'flag', label: 'Answer', sub: '[first, last]', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Equal numbers sit together: find one 8, then look next door.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Find two edges, or find one and spread?',
      tone: 'pink',
      body: [
        'The main way runs two careful binary searches: one for the first locker ≥ 8, one for the first locker > 8.',
        'This way is simpler: binary-search for [[blue|any]] 8 at all, then [[green|walk out]] left and right while the neighbours are still 8. Quick when there are only a few 8s, but a row of K eights means about K steps of walking.',
      ],
      note: 'K = how many lockers hold the target.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the run',
        cards: [
          {
            title: 'Two edges',
            lines: ['first box ≥ 8', 'first box > 8', '2 binary searches'],
            value: 'log n',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Find one, spread',
            lines: ['binary search for an 8', 'then walk left and right', 'while it is still 8'],
            value: 'log n + K',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'Here we follow find-one-and-spread.',
      },
    },
    {
      id: 'key-idea',
      label: 'Next door',
      title: 'From any 8, the other 8s are next door',
      tone: 'purple',
      body: [
        'The row is sorted, so all the 8s sit [[green|side by side]] in one run. Land on any one of them and the rest are its neighbours.',
        'Walk left while the next locker is still 8, and you reach the first. Walk right the same way, and you reach the last.',
      ],
      scene: {
        kind: 'array',
        headline: 'Equal lockers always touch',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Sorted means equal lockers touch: the 8s form one run, at spots 3 and 4.',
            marks: [{ from: 3, to: 4, tone: 'green', style: 'bracket' }],
          },
          {
            hint: 'Stand on any 8 and walk out each way, until the next locker is not an 8.',
            pointers: [{ at: 4, label: 'here', tone: 'blue' }],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'bracket' },
              { from: 4, tone: 'blue', style: 'ring' },
              { from: 2, tone: 'red', style: 'cross' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 4, to: 3, tone: 'green', label: 'still 8' }],
            say: { text: '7 and 10 are walls: the run of 8s ends there', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'find-one',
      label: 'Find one 8',
      title: 'Binary search until it hits an 8',
      tone: 'green',
      body: [
        'low and high fence the lockers still in play. Peek at the [[orange|middle]]: too small → low = middle + 1; too big → high = middle − 1.',
        'The moment the middle locker **is** an 8, stop: that is our match. It does not have to be the first 8. Any 8 will do.',
      ],
      scene: {
        kind: 'array',
        headline: 'Hunt for any 8',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Start: low = 0, high = 5, and no match yet.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'low', value: '0', tone: 'blue' },
              { label: 'high', value: '5', tone: 'purple' },
              { label: 'match', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'middle = 2: locker 7 < 8. Too small, so look right: low = 3.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'middle', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: '2', tone: 'orange' },
              { label: 'check', value: '7 < 8', tone: 'red' },
              { label: 'move', value: 'low = 3', tone: 'blue' },
            ],
          },
          {
            hint: 'middle = 4: locker 8 is the target! match = 4, and the search stops.',
            pointers: [
              { at: 3, label: 'low', tone: 'blue' },
              { at: 4, label: 'middle', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: '4', tone: 'orange' },
              { label: 'check', value: '8 = 8', tone: 'green' },
              { label: 'match', value: '4', tone: 'green' },
            ],
            say: { text: 'found an 8, but is it the first? not sure yet', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'spread',
      label: 'Walk out',
      title: 'Walk left and right while it is still 8',
      tone: 'orange',
      body: [
        'left and right both start on the match, spot 4. [[green|left]] steps back while the locker before it is 8. [[orange|right]] steps forward while the locker after it is 8.',
      ],
      note: 'Each step costs one look. With K eights, the walk takes about K looks.',
      scene: {
        kind: 'array',
        headline: 'Spread out from spot 4',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'left = right = match = 4.',
            pointers: [
              { at: 4, label: 'left', tone: 'green' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 4, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'left', value: '4', tone: 'green' },
              { label: 'right', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'nums[3] is 8, so left steps back: left = 3.',
            pointers: [
              { at: 3, label: 'left', tone: 'green' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 3, to: 4, tone: 'green', style: 'fill' }],
            hops: [{ from: 4, to: 3, tone: 'green', label: 'still 8' }],
            board: [
              { label: 'left', value: '3', tone: 'green' },
              { label: 'right', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'nums[2] is 7, not 8. left stops at 3: the first 8.',
            pointers: [
              { at: 3, label: 'left', tone: 'green' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'left', value: '3 (stops)', tone: 'green' },
              { label: 'right', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'nums[5] is 10, not 8. right never moves: it stays at 4, the last 8.',
            pointers: [
              { at: 3, label: 'left', tone: 'green' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 2, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'left', value: '3', tone: 'green' },
              { label: 'right', value: '4 (stops)', tone: 'orange' },
            ],
            say: { text: 'the run of 8s: spots 3 to 4', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 8s live in spots 3 to 4',
      tone: 'pink',
      body: [
        'The search hit an 8 at spot 4. Walking out found one more 8 to the left and none to the right: first = [[blue|3]], last = [[orange|4]].',
        'Answer: **[3, 4]**, after 2 peeks to find an 8 and 3 looks next door.',
      ],
      note: 'Answer: [3, 4], the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'first = 3, last = 4',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'The bracket is the whole run of 8s: from spot 3 to spot 4.',
            pointers: [
              { at: 3, label: 'first', tone: 'blue' },
              { at: 4, label: 'last', tone: 'orange' },
            ],
            marks: [
              { from: 3, to: 4, tone: 'green', style: 'fill' },
              { from: 3, to: 4, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '[3, 4]', tone: 'pink' }],
            say: { text: 'two 8s, at spots 3 and 4 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'no-target',
      label: 'No such locker',
      title: 'What if the number is not there?',
      tone: 'red',
      body: [
        'Now look for a [[red|6]]. The binary search never lands on a 6: it narrows down until low passes high, and match is still −1.',
        'No match means no 6 at all: return **[-1, -1]** without any walking.',
      ],
      scene: {
        kind: 'array',
        headline: 'Hunt for any 6',
        rows: [{ label: 'lockers', values: lockers }],
        frames: [
          {
            hint: 'Target 6. Start: low = 0, high = 5, match = −1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 5, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'target', value: '6', tone: 'red' },
              { label: 'match', value: '−1', tone: 'red' },
            ],
          },
          {
            hint: 'middle = 2: locker 7 > 6. Too big, so look left: high = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 2, label: 'middle', tone: 'orange' },
              { at: 5, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '7 > 6', tone: 'red' },
              { label: 'move', value: 'high = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'middle = 0: locker 5 < 6. Too small: low = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 0, label: 'middle', tone: 'orange' },
              { at: 1, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'faint', style: 'fill' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '5 < 6', tone: 'red' },
              { label: 'move', value: 'low = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'middle = 1: locker 7 > 6. Too big: high = 0.',
            pointers: [
              { at: 1, label: 'low', tone: 'blue' },
              { at: 1, label: 'middle', tone: 'orange' },
              { at: 1, label: 'high', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 2, to: 5, tone: 'faint', style: 'fill' },
              { from: 1, tone: 'blue', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'check', value: '7 > 6', tone: 'red' },
              { label: 'move', value: 'high = 0', tone: 'purple' },
            ],
          },
          {
            hint: 'low = 1 has passed high = 0: stop. match is still −1, so return [-1, -1].',
            pointers: [
              { at: 0, label: 'high', tone: 'purple' },
              { at: 1, label: 'low', tone: 'blue' },
            ],
            marks: [{ from: 0, to: 5, tone: 'faint', style: 'fill' }],
            board: [
              { label: 'match', value: '−1', tone: 'red' },
              { label: 'answer', value: '[-1, -1]', tone: 'pink' },
            ],
            say: { text: 'no 6 anywhere, so no walking', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'many-eights',
      label: 'Lots of 8s',
      title: 'A row full of 8s makes the walk long',
      tone: 'purple',
      body: [
        'Now a row of seven lockers, all labelled 8. The binary search hits an 8 on its very first peek, at spot 3.',
        'But then left walks 3 steps and right walks 3 steps. With K eights the walk is about [[red|K looks]], while the main way’s two searches still need only 3 halvings each here.',
      ],
      note: 'A thousand 8s: one peek, then about a thousand steps of walking.',
      scene: {
        kind: 'array',
        headline: 'Seven lockers, all 8',
        rows: [{ label: 'lockers', values: eights }],
        frames: [
          {
            hint: 'First peek: middle = 3 is an 8, so match = 3 right away.',
            pointers: [{ at: 3, label: 'middle', tone: 'orange' }],
            marks: [{ from: 3, tone: 'green', style: 'ring' }],
            board: [{ label: 'match', value: '3', tone: 'green' }],
          },
          {
            hint: 'left steps back 3 times: spots 2, 1, 0 are all 8s. It stops at the wall.',
            pointers: [
              { at: 0, label: 'left', tone: 'green' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
            hops: [{ from: 3, to: 0, tone: 'green', label: '3 steps' }],
            board: [
              { label: 'left', value: '0', tone: 'green' },
              { label: 'steps', value: '3', tone: 'red' },
            ],
          },
          {
            hint: 'right steps forward 3 times, to spot 6. Answer [0, 6] after 1 peek + 6 steps.',
            pointers: [
              { at: 0, label: 'left', tone: 'green' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 6, tone: 'green', style: 'fill' }],
            hops: [{ from: 3, to: 6, tone: 'orange', label: '3 steps' }],
            board: [
              { label: 'answer', value: '[0, 6]', tone: 'pink' },
              { label: 'steps', value: '3 + 3 = 6', tone: 'red' },
            ],
            say: { text: 'the more 8s, the longer the walk', tone: 'red' },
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
        'The first loop is a plain binary search that stops at the first 8 it meets. The two little loops after it walk out to the edges of the run.',
      ],
      scene: {
        kind: 'code',
        code: 'func searchRange(nums []int, target int) []int {\n\tlow, high := 0, len(nums)-1\n\tmatch := -1\n\tfor low <= high {\n\t\tmiddle := low + (high-low)/2\n\t\tif nums[middle] == target {\n\t\t\tmatch = middle\n\t\t\tbreak\n\t\t}\n\t\tif nums[middle] < target {\n\t\t\tlow = middle + 1\n\t\t} else {\n\t\t\thigh = middle - 1\n\t\t}\n\t}\n\tif match == -1 {\n\t\treturn []int{-1, -1}\n\t}\n\tleft, right := match, match\n\tfor left > 0 && nums[left-1] == target {\n\t\tleft--\n\t}\n\tfor right+1 < len(nums) && nums[right+1] == target {\n\t\tright++\n\t}\n\treturn []int{left, right}\n}\n',
        notes: [
          {
            match: 'low, high := 0, len(nums)-1',
            note: 'the whole row of lockers',
            tone: 'blue',
            role: 'setup',
            why: 'This method does ONE binary search for any 8, then walks outward, instead of two searches for the edges.',
          },
          {
            match: 'match := -1',
            note: 'no 8 found yet',
            tone: 'orange',
            role: 'setup',
            why: '−1 means "not found", which the check after the loop looks for.',
          },
          {
            match: 'for low <= high',
            note: 'search until the window is empty',
            tone: 'purple',
            role: 'loop',
            why: 'A plain closed-window search: it stops on any 8, not the first one.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'peek at the middle locker',
            tone: 'blue',
            role: 'setup',
            why: 'The safe middle formula never overflows.',
          },
          {
            match: 'if nums[middle] == target',
            note: 'an 8! stop searching (spot 4)',
            tone: 'green',
            role: 'compare',
            why: 'Any 8 will do here, because the walk below finds both ends of the run.',
          },
          {
            match: 'match = middle',
            note: 'remember where the 8 is',
            tone: 'green',
            role: 'update',
            why: 'Spot 4 becomes the starting point for both walks.',
          },
          {
            match: 'break',
            note: 'stop the search',
            tone: 'green',
            role: 'guard',
            why: 'Once an 8 is found, halving has done its job.',
          },
          {
            match: 'if nums[middle] < target',
            note: 'middle too small?',
            tone: 'orange',
            role: 'compare',
            why: 'The row is sorted, so a too-small middle rules out everything left of it.',
          },
          {
            match: 'low = middle + 1',
            note: 'too small: look right',
            tone: 'orange',
            role: 'move',
            why: '7 < 8 at spot 2, so the search moves to spots 3..5.',
          },
          {
            match: 'high = middle - 1',
            note: 'too big: look left',
            tone: 'blue',
            role: 'move',
            why: 'The middle is too big, so it and everything after it are dropped.',
          },
          {
            match: 'if match == -1',
            note: 'no 8 at all (the target-6 case)',
            tone: 'red',
            role: 'guard',
            why: 'With no match there is no run to walk.',
          },
          {
            match: 'return []int{-1, -1}',
            note: 'no run: [−1, −1]',
            tone: 'red',
            role: 'result',
            why: 'Both ends are −1 when the target is missing, like 6.',
          },
          {
            match: 'left, right := match, match',
            note: 'both ends start on the found 8',
            tone: 'pink',
            role: 'setup',
            why: 'The run surely includes the match, so both edges grow out from it.',
          },
          {
            match: 'nums[left-1] == target',
            note: 'walk left while still 8 → 3',
            tone: 'pink',
            role: 'loop',
            why: 'Step by step: cheap for a short run, but a row of seven 8s takes 3 steps each way — O(n) worst case.',
          },
          {
            match: 'left--',
            note: 'one locker further left',
            tone: 'pink',
            role: 'move',
            why: 'nums[3] is 8, so the left end moves to 3; nums[2] is 7, so it stops.',
          },
          {
            match: 'nums[right+1] == target',
            note: 'walk right while still 8 → 4',
            tone: 'pink',
            role: 'loop',
            why: 'nums[5] is 10, so the right end stays at 4.',
          },
          {
            match: 'right++',
            note: 'one locker further right',
            tone: 'pink',
            role: 'move',
            why: 'Each step widens the run by one while the next locker is still 8.',
          },
          {
            match: 'return []int{left, right}',
            note: 'the run: [3, 4]',
            tone: 'green',
            role: 'result',
            why: 'Both walks stopped at the run’s edges, so [3, 4] covers every 8.',
          },
        ],
        cost: {
          time: 'a binary search, then K steps out → O(log n + K)',
          space: 'a few indexes → O(1)',
        },
      },
    },
  ],
};

export default spec;
