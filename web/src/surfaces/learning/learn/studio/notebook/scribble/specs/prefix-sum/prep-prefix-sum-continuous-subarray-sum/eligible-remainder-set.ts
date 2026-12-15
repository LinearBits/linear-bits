import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [23, 2, 6, 4, 7], k = 6 → true (2 + 6 + 4 = 12 = 2 × 6).
 *
 * Instrumented trace of variants/eligible-remainder-set.go:
 *   first pass: sum 23, 25, 31, 35, 42 → prefix = [0, 5, 1, 1, 5, 0]
 *     (prefix[i] = leftover of the first i baskets, so prefix[0] = 0)
 *   scan:
 *     end 2: admit prefix[0] = 0 → set {0};       prefix[2] = 1 in set? no
 *     end 3: admit prefix[1] = 5 → set {0, 5};    prefix[3] = 1 in set? no
 *            (prefix[2] is also 1, but it is not admitted yet: basket 2 alone is too short)
 *     end 4: admit prefix[2] = 1 → set {0, 5, 1}; prefix[4] = 5 in set? yes → true
 *   The match is prefix[1] = prefix[4]: baskets 1..3. prefix[5] is built but never checked.
 * Drawing: prefix[i] sits under basket i (the leftover before it); prefix[5] sticks out past
 * the last basket.
 */

const eggs = [23, 2, 6, 4, 7];
const prefix = [0, 5, 1, 1, 5, 0];
const upTo = (i: number) => prefix.map((v, j) => (j <= i ? v : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-prefix-sum-continuous-subarray-sum',
  solution: {
    approachId: 'eligible-remainder-set',
    label: 'Eligible remainder set',
    file: 'variants/eligible-remainder-set.go',
  },
  title: 'Continuous Subarray Sum, eligible set',
  kicker: 'Write every leftover first, then let each one in two baskets late',
  steps: [
    {
      id: 'story',
      label: 'Egg baskets',
      title: 'Fill cartons with nothing left over',
      tone: 'teal',
      body: [
        'Five baskets of eggs sit in a row: 23, 2, 6, 4 and 7 eggs. Egg cartons hold exactly **6**.',
        'Is there a run of [[pink|two or more baskets side by side]] whose eggs fill whole cartons, with not a single egg left over?',
      ],
      note: 'Zero eggs left over is the goal: 12 eggs make 2 full cartons, 0 eggs would make 0 cartons and also count.',
      scene: {
        kind: 'story',
        headline: 'A run of baskets that packs exactly',
        props: [
          { icon: 'shelf', label: 'Five baskets', sub: '23 2 6 4 7', tone: 'orange', badge: '5' },
          { icon: 'box', label: 'Cartons of 6', sub: 'k = 6', tone: 'blue' },
          { icon: 'magnifier', label: '2+ in a row', sub: 'no egg left over?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pack', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'One basket alone never counts — this way builds that in.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check the length, or admit late?',
      tone: 'pink',
      body: [
        'The main way remembers the **first** spot of each leftover. When a leftover comes back, it checks that the run between is 2 or more baskets long.',
        'This way works out [[orange|every leftover first]]. Then it lets a leftover into the [[green|eligible set]] only two spots late, so any match it finds is already long enough. No length check needed.',
        'Both are O(n). This one makes two passes, keeps all n + 1 leftovers, and builds the whole list even when the answer comes early.',
      ],
      note: 'Leftover = eggs so far % 6, just as in the main way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep runs 2 baskets long',
        cards: [
          {
            title: 'First-spot map',
            lines: ['leftover → first spot', 'seen? check the length', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Eligible set',
            lines: ['every leftover first', 'admit one 2 spots back', 'in the set? true'],
            value: 'O(n)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Same answer, same speed: the length rule moves into the set.',
      },
    },
    {
      id: 'key-idea',
      label: 'Leftover before',
      title: 'The leftover before each basket',
      tone: 'orange',
      body: [
        'Write **prefix[i]** = the leftover of the eggs **before** basket i. prefix[0] = 0: no eggs yet. prefix[5] = 0: all 42 eggs make 7 full cartons.',
        'Two equal leftovers mean the baskets between them fill whole cartons. prefix[1] = prefix[4] = 5, so baskets 1 to 3 hold 2 + 6 + 4 = 12 eggs.',
      ],
      note: 'prefix[i] sits under basket i and counts the baskets to its left. The last box, prefix[5], counts all five.',
      scene: {
        kind: 'array',
        headline: 'Equal leftovers: full cartons between',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'prefix[i] = leftover before basket i: 0, 5, 1, 1, 5, 0.',
            marks: [{ row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'prefix[1] = prefix[4] = 5: baskets 1, 2 and 3 hold 12 eggs, two full cartons.',
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 1, to: 4, tone: 'green', label: 'same 5' }],
            say: { text: '2 + 6 + 4 = 12, two full cartons ✓', tone: 'green' },
          },
          {
            hint: 'prefix[2] = prefix[3] = 1 too, but only basket 2 lies between: too short.',
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
              { row: 0, from: 2, tone: 'red', style: 'bracket' },
            ],
            say: { text: 'one basket of 6 is not a run', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Every leftover',
      title: 'First, write down every leftover',
      tone: 'blue',
      body: [
        'Walk the baskets once, adding up the eggs in [[orange|sum]]. After basket i, write sum % 6 in box i + 1.',
        'This pass never stops early: it fills all six boxes before any checking starts.',
      ],
      note: 'Negative eggs can’t happen here, but the code turns a negative leftover into 0..k − 1 by adding k.',
      scene: {
        kind: 'array',
        headline: 'prefix[i + 1] = sum % 6',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'prefix', values: upTo(0) },
        ],
        frames: [
          {
            hint: 'prefix[0] = 0: before basket 0 there are no eggs at all.',
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            board: [{ label: 'sum', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Basket 0: sum = 23. 23 % 6 = 5, so prefix[1] = 5.',
            values: [eggs, upTo(1)],
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 1], tone: 'orange', label: '+23' }],
            board: [
              { label: 'sum', value: '23', tone: 'orange' },
              { label: 'sum % 6', value: '5' },
            ],
          },
          {
            hint: 'Basket 1: sum = 25. 25 % 6 = 1, so prefix[2] = 1.',
            values: [eggs, upTo(2)],
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 2], tone: 'orange', label: '+2' }],
            board: [
              { label: 'sum', value: '25', tone: 'orange' },
              { label: 'sum % 6', value: '1' },
            ],
          },
          {
            hint: 'Basket 2: sum = 31. 31 % 6 = 1, so prefix[3] = 1.',
            values: [eggs, upTo(3)],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 3], tone: 'orange', label: '+6' }],
            board: [
              { label: 'sum', value: '31', tone: 'orange' },
              { label: 'sum % 6', value: '1' },
            ],
          },
          {
            hint: 'Basket 3: sum = 35. 35 % 6 = 5, so prefix[4] = 5.',
            values: [eggs, upTo(4)],
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 4], tone: 'orange', label: '+4' }],
            board: [
              { label: 'sum', value: '35', tone: 'orange' },
              { label: 'sum % 6', value: '5' },
            ],
          },
          {
            hint: 'Basket 4: sum = 42. 42 % 6 = 0, so prefix[5] = 0. The list is complete.',
            values: [eggs, upTo(5)],
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 5], tone: 'orange', label: '+7' }],
            board: [
              { label: 'sum', value: '42', tone: 'orange' },
              { label: 'sum % 6', value: '0' },
            ],
            say: { text: 'six leftovers, written before any check', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Admit, then look',
      title: 'Let one in two spots back, then look',
      tone: 'green',
      body: [
        'Now scan end = 2, 3, 4, 5. At each end, **first** let in prefix[end − 2], the leftover from two spots back. **Then** ask: is prefix[end] in the [[green|eligible set]]?',
        'A leftover from just one spot back is never in the set yet, so a single basket can never match.',
      ],
      note: 'The set has no order. The strip lists leftovers in the order they were let in.',
      scene: {
        kind: 'array',
        headline: 'admit prefix[end − 2], look up prefix[end]',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'The set starts empty. A run needs 2 baskets, so the first end to try is 2.',
            strip: { label: 'eligible', items: [] },
            board: [{ label: 'first end', value: '2' }],
          },
          {
            hint: 'end 2: let in prefix[0] = 0. Is prefix[2] = 1 in the set? No.',
            pointers: [
              { row: 1, at: 0, label: 'admit', tone: 'green' },
              { row: 1, at: 2, label: 'end', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            strip: { label: 'eligible', items: ['0'] },
            board: [
              { label: 'admit', value: '0', tone: 'green' },
              { label: 'look up', value: '1: no', tone: 'red' },
            ],
          },
          {
            hint: 'end 3: let in prefix[1] = 5. prefix[3] = 1 is not in the set — prefix[2] is not in yet.',
            pointers: [
              { row: 1, at: 1, label: 'admit', tone: 'green' },
              { row: 1, at: 3, label: 'end', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'faint', style: 'ring' },
            ],
            strip: { label: 'eligible', items: ['0', '5'] },
            board: [
              { label: 'admit', value: '5', tone: 'green' },
              { label: 'look up', value: '1: no', tone: 'red' },
            ],
            say: { text: 'basket 2 alone is too short, so its 1 waits', tone: 'faint' },
          },
          {
            hint: 'end 4: let in prefix[2] = 1. prefix[4] = 5 is in the set: true!',
            pointers: [
              { row: 1, at: 2, label: 'admit', tone: 'green' },
              { row: 1, at: 4, label: 'end', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 4, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 1, to: 4, tone: 'green', label: 'same 5' }],
            strip: { label: 'eligible', items: ['0', '5', '1'] },
            board: [
              { label: 'admit', value: '1', tone: 'green' },
              { label: 'look up', value: '5: yes', tone: 'green' },
            ],
            say: { text: 'baskets 1 to 3: 12 eggs ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Yes: baskets 1 to 3 pack exactly',
      tone: 'pink',
      body: [
        'prefix[1] and prefix[4] are both 5, so baskets 1, 2 and 3 pack exactly: 2 + 6 + 4 = [[pink|12 eggs]], two full cartons. The answer is **true**.',
        'The scan stopped at end 4. prefix[5] was written down but never looked at.',
      ],
      note: 'Answer: true. If no lookup had ever hit, the loop would end and return false.',
      scene: {
        kind: 'array',
        headline: 'A run of 3 baskets, 12 eggs',
        rows: [{ label: 'eggs', values: eggs }],
        frames: [
          {
            hint: 'Baskets 1..3: 12 eggs = 2 cartons of 6.',
            marks: [
              { from: 1, to: 3, tone: 'green', style: 'bracket' },
              { from: 1, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'eggs', value: '12', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: '12 % 6 = 0 ✓', tone: 'green' },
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
        'The first loop writes every leftover into prefix. The second loop is the scan: eligible is the set, filled two spots behind end.',
      ],
      note: 'k = 0 is handled too: then prefix keeps the plain sums, and equal sums mean a run adding up to 0.',
      scene: {
        kind: 'code',
        code: 'func checkSubarraySum(nums []int, k int) bool {\n\tprefix := make([]int, len(nums)+1)\n\tsum := 0\n\tfor index, value := range nums {\n\t\tsum += value\n\t\tif k == 0 {\n\t\t\tprefix[index+1] = sum\n\t\t\tcontinue\n\t\t}\n\t\tremainder := sum % k\n\t\tif remainder < 0 {\n\t\t\tremainder += k\n\t\t}\n\t\tprefix[index+1] = remainder\n\t}\n\teligible := make(map[int]bool)\n\tfor end := 2; end <= len(nums); end++ {\n\t\teligible[prefix[end-2]] = true\n\t\tif eligible[prefix[end]] {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'prefix := make([]int, len(nums)+1)',
            note: 'prefix[0] = 0: before any basket',
            tone: 'purple',
            role: 'setup',
            why: 'All n + 1 leftovers are kept, so the scan can reach two spots back — the extra memory this way pays.',
          },
          {
            match: 'sum := 0',
            note: 'eggs so far',
            tone: 'orange',
            role: 'setup',
            why: 'The running total gives each leftover.',
          },
          {
            match: 'for index, value := range nums {',
            note: 'pass 1: every basket',
            tone: 'orange',
            role: 'loop',
            why: 'This pass never stops early: every leftover is written before any checking.',
          },
          {
            match: 'sum += value',
            note: 'eggs so far',
            tone: 'orange',
            role: 'update',
            why: '23, then 25, 31, 35, 42.',
          },
          {
            match: 'if k == 0 {',
            note: 'k = 0: keep the plain sum',
            tone: 'yellow',
            role: 'guard',
            why: '% 0 would crash, and with k = 0 two equal sums mean a run adding to 0.',
          },
          {
            match: 'prefix[index+1] = sum',
            note: 'store the plain sum',
            tone: 'yellow',
            role: 'store',
            why: 'Equal plain sums then work just like equal leftovers.',
          },
          {
            match: 'continue',
            note: 'next basket',
            tone: 'yellow',
            role: 'move',
            why: 'Skip the remainder maths.',
          },
          {
            match: 'remainder := sum % k',
            note: 'leftover after full cartons',
            tone: 'orange',
            role: 'setup',
            why: 'Only the leftover matters: equal leftovers mean the baskets between fill whole cartons.',
          },
          {
            match: 'if remainder < 0 {',
            note: 'a negative leftover?',
            tone: 'yellow',
            role: 'guard',
            why: "Go's % keeps the sign, so negative totals need fixing to match.",
          },
          {
            match: 'remainder += k',
            note: 'negative leftover → 0..k−1',
            tone: 'yellow',
            role: 'update',
            why: 'Every leftover now lands in 0 to k − 1, so equal ones really are equal.',
          },
          {
            match: 'prefix[index+1] = remainder',
            note: 'the leftover before basket index + 1',
            tone: 'orange',
            role: 'store',
            why: 'prefix[1] = 5 and prefix[4] = 5 are the matching pair.',
          },
          {
            match: 'eligible := make(map[int]bool)',
            note: 'the eligible set, empty',
            tone: 'green',
            role: 'setup',
            why: 'Leftovers enter only once they are 2 spots back, so any match is a run of 2+ baskets.',
          },
          {
            match: 'for end := 2; end <= len(nums); end++ {',
            note: 'each end, starting at 2',
            tone: 'blue',
            role: 'loop',
            why: 'A run needs 2 baskets, so the first end worth checking is 2.',
          },
          {
            match: 'eligible[prefix[end-2]] = true',
            note: 'let in the leftover from 2 spots back',
            tone: 'green',
            role: 'store',
            why: "Admitting late replaces the main way's length check: one spot back is never in the set yet.",
          },
          {
            match: 'if eligible[prefix[end]] {',
            note: 'same leftover let in? full cartons',
            tone: 'green',
            role: 'lookup',
            why: 'At end 4, prefix[4] = 5 finds prefix[1] = 5 already in the set.',
          },
          {
            match: 'return true',
            note: 'a run of 2+ baskets packs exactly',
            tone: 'pink',
            role: 'result',
            why: 'Baskets 1 to 3 hold 12 eggs: two full cartons.',
          },
          {
            match: 'return false',
            note: 'no leftover ever matched',
            tone: 'red',
            role: 'result',
            why: 'No run of 2+ baskets left zero eggs over.',
          },
        ],
        cost: {
          time: 'one pass to build, one pass to scan → O(n)',
          space: 'n + 1 leftovers plus the set → O(n)',
        },
      },
    },
  ],
};

export default spec;
