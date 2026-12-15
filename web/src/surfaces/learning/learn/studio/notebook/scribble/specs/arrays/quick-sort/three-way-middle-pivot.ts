import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: bags [5, 4, 7, 4, 1, 4, 6] kg → [1, 4, 4, 4, 5, 6, 7].
 * Not the main explainer's bags (3 7 1 6 2 5 4): they have no equal weights, and this method's
 * point is grouping equal values. (On those bags the middle flags are 6, 1, 2, 3, 4: five
 * splits that each peel off one or two bags — used in the "unlucky" step, also from an
 * instrumented run; the main way's last-bag flags 4, 2, 6 need 3 splits there.)
 * Instrumented Go trace (less / scan / greater after each move; "more" in the doodles = greater):
 *   sortRange(0,6): pivot nums[3] = 4; less 0, scan 0, greater 6
 *     5 > 4: swap 0↔6 → [6 4 7 4 1 4 5], greater 5
 *     6 > 4: swap 0↔5 → [4 4 7 4 1 6 5], greater 4
 *     4 = 4: scan 1;  4 = 4: scan 2
 *     7 > 4: swap 2↔4 → [4 4 1 4 7 6 5], greater 3
 *     1 < 4: swap 0↔2 → [1 4 4 4 7 6 5], less 1, scan 3
 *     4 = 4: scan 4 > greater 3 → stop. Equal part: slots 1–3.
 *   sortRange(0,0): one bag, return.
 *   sortRange(4,6): pivot nums[5] = 6; less 4, scan 4, greater 6
 *     7 > 6: swap 4↔6 → [1 4 4 4 5 6 7], greater 5
 *     5 < 6: swap 4↔4, less 5, scan 5
 *     6 = 6: scan 6 > greater 5 → stop. sortRange(4,4), sortRange(6,6): one bag each.
 */

const bags = [5, 4, 7, 4, 1, 4, 6];
const afterSplit = [1, 4, 4, 4, 7, 6, 5];
const sorted = [1, 4, 4, 4, 5, 6, 7];

const spec: ScribbleSpec = {
  itemId: 'quick-sort',
  solution: {
    approachId: 'three-way-middle-pivot',
    label: 'Three-way middle-pivot partition',
    file: 'variants/three-way-middle-pivot.go',
  },
  title: 'Quick Sort with three piles',
  kicker: 'Seven bags, a flag on the middle one, and equal bags landing together',
  steps: [
    {
      id: 'story',
      label: 'The bags',
      title: 'Lightest bag first',
      tone: 'teal',
      body: [
        'Seven bags wait at the airport check-in, weighing [[teal|5, 4, 7, 4, 1, 4, 6]] kg. Three of them are a family’s matching 4 kg bags. Sort them lightest first.',
        'The trick: stick a [[orange|flag]] on the **middle** bag. Lighter bags go left, heavier bags go right, and every bag as heavy as the flag gathers in the middle.',
      ],
      note: 'The code flags the middle bag. Its proper name is the pivot.',
      scene: {
        kind: 'story',
        headline: 'Sort the bags around a middle flag',
        props: [
          { icon: 'backpack', label: 'Seven bags', sub: '5 4 7 4 1 4 6 kg', tone: 'teal' },
          { icon: 'flag', label: 'Middle = flag', sub: 'the pivot', tone: 'orange' },
          { icon: 'trophy', label: 'Equal bags home', sub: 'all at once!', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: three piles, so all the 4s land in one go.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or three?',
      tone: 'pink',
      body: [
        'The main way flags the **last** bag and splits the rest into two piles, lighter and heavier. Each split seats just the flag bag.',
        'This way flags the **middle** bag and splits into three piles: [[blue|lighter]], [[orange|same as the flag]], [[purple|heavier]]. Every bag equal to the flag is seated in one go, so lots of equal bags are no trouble.',
      ],
      note: 'Same idea of splitting around a flag; a middle pile for the ties.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to split the bags',
        cards: [
          {
            title: 'Two piles',
            lines: ['flag = the last bag', 'lighter | heavier', 'the main way'],
            value: '2 piles',
            tone: 'blue',
            icon: 'flag',
          },
          {
            title: 'Three piles',
            lines: ['flag = the middle bag', 'lighter | equal | heavier', 'all equal bags land'],
            value: '3 piles',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Both average O(n log n); bad flags can still mean O(n²).',
      },
    },
    {
      id: 'three-piles',
      label: 'Three piles',
      title: 'After one split, the 4s are home',
      tone: 'orange',
      body: [
        'Look at the row after the first split: [[blue|lighter]] than the flag on the left, [[orange|equal]] to it in the middle, [[purple|heavier]] on the right.',
        'The equal part is finished and **never touched again**. Only the two outer parts still need sorting.',
      ],
      note: 'Here the middle part holds three bags, so three bags land home in one split.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Lighter | equal | heavier',
        rows: [{ values: afterSplit }],
        frames: [
          {
            hint: '1 is lighter than 4, the three 4s match the flag, and 7 6 5 are heavier.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'fill' },
              { from: 4, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'The 4s are home. Next: sort only slot 0 and slots 4–6.',
            marks: [
              { from: 1, to: 3, tone: 'green', style: 'done' },
              { from: 0, tone: 'yellow', style: 'bracket' },
              { from: 4, to: 6, tone: 'yellow', style: 'bracket' },
            ],
            say: { text: 'sort only the two outer parts', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'first-split',
      label: 'The first split',
      title: 'The first split, bag by bag',
      tone: 'blue',
      body: [
        'Three fingers: [[blue|less]] is the next spot for a light bag, [[green|scan]] checks bags one by one, and [[purple|more]] is the next spot for a heavy bag, coming in from the right.',
        'Lighter: swap it to less, move both on. Heavier: swap it to more, move more in. Equal: just move scan on.',
      ],
      note: 'After a swap with more, scan stays put: the bag it got back is still unchecked. In the code, more is called greater.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Flag = 4 kg (the middle bag)',
        rows: [{ values: bags }],
        frames: [
          {
            hint: 'Flag = the middle bag, slot 3: 4 kg. less and scan start at slot 0, more at slot 6.',
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 0, label: 'scan', tone: 'green' },
              { at: 6, label: 'more', tone: 'purple' },
            ],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees 5: heavier. Swap it to slot 6, more → 5. The 6 that arrived is unchecked.',
            values: [[6, 4, 7, 4, 1, 4, 5]],
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 0, label: 'scan', tone: 'green' },
              { at: 5, label: 'more', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 6, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 6, tone: 'purple', style: 'fill' }],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees 6: heavier too. Swap it to slot 5, more → 4. Now a 4 sits in slot 0.',
            values: [[4, 4, 7, 4, 1, 6, 5]],
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 0, label: 'scan', tone: 'green' },
              { at: 4, label: 'more', tone: 'purple' },
            ],
            hops: [{ from: 0, to: 5, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 5, to: 6, tone: 'purple', style: 'fill' }],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees 4: same as the flag. Leave it there, scan → 1.',
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 1, label: 'scan', tone: 'green' },
              { at: 4, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees another 4: equal again. scan → 2.',
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 2, label: 'scan', tone: 'green' },
              { at: 4, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees 7: heavier. Swap it to slot 4, more → 3. The 1 that arrived is unchecked.',
            values: [[4, 4, 1, 4, 7, 6, 5]],
            pointers: [
              { at: 0, label: 'less', tone: 'blue' },
              { at: 2, label: 'scan', tone: 'green' },
              { at: 3, label: 'more', tone: 'purple' },
            ],
            hops: [{ from: 2, to: 4, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 4, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees 1: lighter. Swap it with slot less = 0. less → 1, scan → 3.',
            values: [afterSplit],
            pointers: [
              { at: 1, label: 'less', tone: 'blue' },
              { at: 3, label: 'scan', tone: 'green' },
              { at: 3, label: 'more', tone: 'purple' },
            ],
            hops: [{ from: 2, to: 0, tone: 'blue', label: 'swap', both: true }],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, to: 2, tone: 'orange', style: 'fill' },
              { from: 4, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'flag', value: '4 kg', tone: 'orange' }],
          },
          {
            hint: 'scan sees the last 4: equal, scan → 4. scan has passed more, so the split is over.',
            pointers: [
              { at: 1, label: 'less', tone: 'blue' },
              { at: 4, label: 'scan', tone: 'green' },
              { at: 3, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'lighter', value: 'slot 0', tone: 'blue' },
              { label: 'equal', value: 'slots 1–3', tone: 'orange' },
              { label: 'heavier', value: 'slots 4–6', tone: 'purple' },
            ],
            say: { text: 'three 4 kg bags home in one split', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'the-rest',
      label: 'The outer parts',
      title: 'Same split on the outer parts',
      tone: 'green',
      body: [
        'The left part is just slot 0: one bag is already sorted, so that call returns at once.',
        'The right part, slots 4–6, gets the same three-finger split. Its middle bag, [[orange|6 kg]], is the new flag.',
      ],
      note: 'The code sorts the lighter part first, then the heavier part.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Right part: slots 4–6, flag = 6 kg',
        rows: [{ values: afterSplit }],
        frames: [
          {
            hint: 'Slot 0 alone needs nothing. Slots 4–6: the middle is slot 5, so the flag is 6 kg.',
            pointers: [
              { at: 4, label: 'less', tone: 'blue' },
              { at: 4, label: 'scan', tone: 'green' },
              { at: 6, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'yellow', style: 'bracket' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'scan sees 7: heavier. Swap it to slot 6, more → 5. The 5 that arrived is unchecked.',
            values: [sorted],
            pointers: [
              { at: 4, label: 'less', tone: 'blue' },
              { at: 4, label: 'scan', tone: 'green' },
              { at: 5, label: 'more', tone: 'purple' },
            ],
            hops: [{ from: 4, to: 6, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'scan sees 5: lighter. It already sits in slot less = 4. less → 5, scan → 5.',
            pointers: [
              { at: 5, label: 'less', tone: 'blue' },
              { at: 5, label: 'scan', tone: 'green' },
              { at: 5, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'scan sees 6: equal, scan → 6. It passed more: split over. Slots 4 and 6 are one bag each.',
            pointers: [
              { at: 5, label: 'less', tone: 'blue' },
              { at: 6, label: 'scan', tone: 'green' },
              { at: 5, label: 'more', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'job', value: 'slots 4–6', tone: 'yellow' },
              { label: 'flag', value: '6 kg', tone: 'orange' },
            ],
          },
          {
            hint: 'One-bag parts need no sorting. Every bag is home!',
            marks: [{ from: 0, to: 6, tone: 'green', style: 'done' }],
            say: { text: 'two splits did all the work', tone: 'green' },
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
        'The bags are [[pink|1, 4, 4, 4, 5, 6, 7]] kg. Two splits did all the work: the first seated all three 4s at once, the second seated the 6.',
        'The 1, the 5 and the 7 each ended up alone in a one-bag part, already home.',
      ],
      note: 'Seven bags, only two real splits.',
      scene: {
        kind: 'array',
        display: 'bars',
        headline: 'Lightest first',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: 'The flag weights 4 and 6 were seated by the two splits and never moved again.',
            marks: [
              { from: 0, to: 6, tone: 'pink', style: 'fill' },
              { from: 1, to: 3, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'splits', value: '2', tone: 'orange' }],
            say: { text: 'sorted in place ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'unlucky',
      label: 'Unlucky flags',
      title: 'A middle flag can be unlucky too',
      tone: 'red',
      body: [
        'A split is lucky when the flag is a middling bag. Run this code on the main explainer’s bags, 3 7 1 6 2 5 4, and the middle flags come out as 6, 1, 2, 3 and 4: nearly the heaviest or lightest every time.',
        'Each of those splits peels off only a bag or two. If that keeps happening, the work grows like [[red|n × n]]; on average it is n log n. (On those bags the main way’s last-bag flags, 4, 2 and 6, needed just 3 splits.)',
      ],
      note: 'Three piles fix the trouble with equal bags, not the trouble with unlucky flags.',
      scene: {
        kind: 'cards',
        headline: 'Where the flag lands matters',
        cards: [
          {
            title: 'These bags',
            lines: ['5 4 7 4 1 4 6', 'flag 4: three bags home', 'then flag 6: done'],
            value: '2 splits',
            tone: 'green',
            icon: 'flag',
          },
          {
            title: 'Main-way bags',
            lines: ['3 7 1 6 2 5 4', 'flags 6, 1, 2, 3, 4', '1 or 2 bags off each time'],
            value: '5 splits',
            tone: 'red',
            icon: 'bomb',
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
        'sortRange sorts one part of the row. Its loop is the three-finger split you played; then it calls itself on the lighter part and the heavier part.',
      ],
      note: 'The equal part, from less to greater, is left out of both calls: it is already home.',
      scene: {
        kind: 'code',
        code: 'func quickSort(nums []int) {\n\tvar sortRange func(int, int)\n\tsortRange = func(left int, right int) {\n\t\tif left >= right {\n\t\t\treturn\n\t\t}\n\t\tpivot := nums[left+(right-left)/2]\n\t\tless, scan, greater := left, left, right\n\t\tfor scan <= greater {\n\t\t\tif nums[scan] < pivot {\n\t\t\t\tnums[less], nums[scan] = nums[scan], nums[less]\n\t\t\t\tless++\n\t\t\t\tscan++\n\t\t\t} else if nums[scan] > pivot {\n\t\t\t\tnums[scan], nums[greater] = nums[greater], nums[scan]\n\t\t\t\tgreater--\n\t\t\t} else {\n\t\t\t\tscan++\n\t\t\t}\n\t\t}\n\t\tsortRange(left, less-1)\n\t\tsortRange(greater+1, right)\n\t}\n\tsortRange(0, len(nums)-1)\n}\n',
        notes: [
          {
            match: 'var sortRange func(int, int)',
            note: 'one job: sort the slots left..right',
            tone: 'yellow',
            role: 'setup',
            why: 'Declaring the name first lets the job call itself on the lighter and heavier parts.',
          },
          {
            match: 'sortRange = func(left int, right int)',
            note: 'the job, given its two ends',
            tone: 'yellow',
            role: 'setup',
            why: 'Each job sorts one part of the same row in place, so it only needs the part’s two ends.',
          },
          {
            match: 'if left >= right',
            note: 'one bag or none: nothing to do',
            tone: 'green',
            role: 'guard',
            why: 'A part with one bag is already sorted — this is where the splitting stops.',
          },
          {
            match: 'return',
            note: 'this part is already home',
            tone: 'green',
            role: 'guard',
            why: 'The 1, the 5 and the 7 each end up alone in a part and return here.',
          },
          {
            match: 'pivot := nums[left+(right-left)/2]',
            note: 'the middle bag is the flag',
            tone: 'orange',
            role: 'lookup',
            why: 'The middle bag avoids the worst case on an already sorted row, though a middle flag can still be unlucky.',
          },
          {
            match: 'less, scan, greater := left, left, right',
            note: 'three fingers: less, scan, more',
            tone: 'purple',
            role: 'setup',
            why: 'Three fingers keep three piles: lighter before less, equal from less to scan, heavier after more.',
          },
          {
            match: 'for scan <= greater',
            note: 'until scan passes more',
            tone: 'green',
            role: 'loop',
            why: 'Bags after more are already known heavier, so once scan passes it every bag is sorted into a pile.',
          },
          {
            match: 'if nums[scan] < pivot',
            note: 'lighter: swap it to less',
            tone: 'blue',
            role: 'compare',
            why: 'A lighter bag belongs in the left pile, before all the equal bags.',
          },
          {
            match: 'nums[less], nums[scan] = ',
            note: 'swap the light bag into place',
            tone: 'blue',
            role: 'move',
            why: 'The bag at less is an equal one (or this same bag), so swapping keeps the equal pile together.',
          },
          {
            match: 'less++',
            note: 'the light pile grows',
            tone: 'blue',
            role: 'move',
            why: 'One more bag is in the lighter pile, so the next light bag goes one slot further.',
          },
          {
            match: 'scan++',
            note: 'scan moves on',
            tone: 'green',
            role: 'move',
            why: 'The bag swapped in from less was already checked, so scan can step past it safely.',
          },
          {
            match: '} else if nums[scan] > pivot',
            note: 'heavier: swap it to more',
            tone: 'purple',
            role: 'compare',
            why: 'A heavier bag belongs in the right pile, after all the equal bags.',
          },
          {
            match: 'nums[scan], nums[greater] = ',
            note: 'swap the heavy bag to the right',
            tone: 'purple',
            role: 'move',
            why: 'The heavy bag goes to the right end of the unchecked bags, in the right pile.',
          },
          {
            match: 'greater--',
            note: 'more steps in; scan stays',
            tone: 'purple',
            role: 'move',
            why: 'The bag swapped in from the right is unchecked, so scan stays put to look at it next.',
          },
          {
            match: 'scan++',
            note: 'equal: leave it, scan moves on',
            tone: 'orange',
            role: 'move',
            why: 'Equal bags stay in the middle pile — this is how all three 4s are seated in one split.',
          },
          {
            match: 'sortRange(left, less-1)',
            note: 'sort the lighter part',
            tone: 'blue',
            role: 'recurse',
            why: 'The equal pile is finished for good, so only the lighter part still needs a job.',
          },
          {
            match: 'sortRange(greater+1, right)',
            note: 'sort the heavier part',
            tone: 'purple',
            role: 'recurse',
            why: 'The heavier part, slots 4–6, gets the same split with 6 kg as its flag.',
          },
          {
            match: 'sortRange(0, len(nums)-1)',
            note: 'start: the whole row',
            tone: 'yellow',
            role: 'recurse',
            why: 'One job on the whole row starts the chain of splits.',
          },
        ],
        cost: {
          time: 'O(n log n) on average; unlucky flags: O(n²)',
          space: 'call stack: O(log n) on average, O(n) worst',
        },
      },
    },
  ],
};

export default spec;
