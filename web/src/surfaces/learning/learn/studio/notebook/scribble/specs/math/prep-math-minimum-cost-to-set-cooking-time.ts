import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: startAt = 0, moveCost = 1, pushCost = 2, targetSeconds = 76 → 6.
 * Trace from the catalog solution:
 *   m = 1, s = 16 → costOf(1, 16): digits [1, 1, 6]
 *     press 1 (move) cost 3 · press 1 (no move) cost 5 · press 6 (move) cost 8 → 8.
 *   costOf(0, 76): digits [7, 6]
 *     press 7 (move) cost 3 · press 6 (move) cost 6 → 6.
 *   min(8, 6) = 6.
 */

const keypad = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const spec: ScribbleSpec = {
  itemId: 'prep-math-minimum-cost-to-set-cooking-time',
  title: 'How Cooking Time Cost works',
  kicker: 'A microwave keypad, a lazy finger, and 76 seconds to type the cheap way',
  steps: [
    {
      id: 'story',
      label: 'The microwave',
      title: 'Set 76 seconds for the least effort',
      tone: 'teal',
      body: [
        'You want to heat soup for **76 seconds**. The microwave has keys 0 to 9 and reads what you type as minutes and seconds.',
        'Your finger rests on key **0**. Sliding to another key costs [[orange|1]]. Pressing a key costs [[blue|2]]. What is the cheapest way to set the time?',
      ],
      note: 'Pressing the key your finger is already on costs only the press: no slide.',
      scene: {
        kind: 'story',
        headline: 'Type 76 seconds as cheaply as possible',
        props: [
          { icon: 'clock', label: 'Microwave', sub: '76 seconds', tone: 'teal', badge: '76 s' },
          { icon: 'person', label: 'Finger', sub: 'starts on key 0', tone: 'orange' },
          { icon: 'coin', label: 'Effort', sub: 'slide 1, press 2', tone: 'blue' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'type', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pay', tone: 'faint', dashed: true },
        ],
        footer: 'Fewer keys and fewer slides mean less effort.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to write it',
      title: '76 seconds can be written two ways',
      tone: 'pink',
      body: [
        'The display is **mm:ss**, and each part can go up to 99. So 76 seconds is [[purple|1:16]] (one minute, 16 seconds), but it is also [[green|0:76]]!',
        'Borrowing one minute adds 60 seconds. Any other way breaks the 0 to 99 rule, so these are the only two to try.',
      ],
      note: 'A way that needs minutes or seconds outside 0 to 99 gets a huge cost, so it never wins.',
      scene: {
        kind: 'cards',
        headline: 'Same 76 seconds, two displays',
        cards: [
          {
            title: 'Plan A: m:ss',
            lines: ['76 ÷ 60 = 1 rest 16', '1 minute, 16 seconds'],
            value: '1:16',
            tone: 'purple',
            icon: 'clock',
          },
          {
            title: 'Plan B: borrow',
            lines: ['one minute less', '16 + 60 = 76 seconds'],
            value: '0:76',
            tone: 'green',
            icon: 'clock',
          },
        ],
        footer: 'Which plan is cheaper to type? Count the effort for both.',
      },
    },
    {
      id: 'digits',
      label: 'Skip leading zeros',
      title: 'Only type the digits that matter',
      tone: 'purple',
      body: [
        'The microwave fills empty places on the left with zeros. So zeros at the **front** never need typing.',
        'Plan A types 1, 1, 6. Plan B types just 7, 6.',
      ],
      note: 'Typing a front zero would only add a press, and maybe a slide too.',
      scene: {
        kind: 'array',
        headline: 'Four display digits, minus the front zeros',
        showIndex: false,
        rows: [
          { label: 'plan A', values: [0, 1, 1, 6] },
          { label: 'plan B', values: [0, 0, 7, 6] },
        ],
        frames: [
          {
            hint: 'Plan A shows 01:16. Plan B shows 00:76.',
          },
          {
            hint: 'Skip the front zeros. Plan A types 1 1 6. Plan B types 7 6.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'plan A', value: '3 keys', tone: 'purple' },
              { label: 'plan B', value: '2 keys', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'plan-a',
      label: 'Type plan A',
      title: 'Plan A: type 1, 1, 6',
      tone: 'orange',
      body: [
        'Move the finger along the keypad. Each new key costs a slide (1), every key costs a press (2).',
      ],
      scene: {
        kind: 'array',
        headline: 'The keypad, plan A',
        showIndex: false,
        rows: [{ label: 'keys', values: keypad }],
        frames: [
          {
            hint: 'The finger rests on 0. Effort so far: 0.',
            pointers: [{ at: 0, label: 'finger', tone: 'orange' }],
            board: [{ label: 'effort', value: '0' }],
          },
          {
            hint: 'Slide to 1 (1) and press it (2). Effort 3.',
            pointers: [{ at: 1, label: 'finger', tone: 'orange' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'typed', items: ['1'] },
            board: [{ label: 'effort', value: '0 + 1 + 2 = 3' }],
          },
          {
            hint: 'Already on 1: just press it again (2). Effort 5.',
            pointers: [{ at: 1, label: 'finger', tone: 'orange' }],
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'typed', items: ['1', '1'] },
            board: [{ label: 'effort', value: '3 + 2 = 5' }],
          },
          {
            hint: 'Slide to 6 (1) and press it (2). Effort 8.',
            pointers: [{ at: 6, label: 'finger', tone: 'orange' }],
            hops: [{ from: 1, to: 6, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 6, tone: 'purple', style: 'fill' }],
            strip: { label: 'typed', items: ['1', '1', '6'] },
            board: [{ label: 'effort', value: '5 + 1 + 2 = 8', tone: 'purple' }],
            say: { text: 'plan A costs 8', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'plan-b',
      label: 'Type plan B',
      title: 'Plan B: type 7, 6',
      tone: 'green',
      body: [
        'Start again with the finger on 0. Plan B has one key fewer, though every key needs a slide.',
      ],
      note: 'A slide costs the same however far the finger goes: 0 to 7 is still just 1.',
      scene: {
        kind: 'array',
        headline: 'The keypad, plan B',
        showIndex: false,
        rows: [{ label: 'keys', values: keypad }],
        frames: [
          {
            hint: 'Back to the start: the finger rests on 0. Effort 0.',
            pointers: [{ at: 0, label: 'finger', tone: 'orange' }],
            board: [{ label: 'effort', value: '0' }],
          },
          {
            hint: 'Slide to 7 (1) and press it (2). Effort 3.',
            pointers: [{ at: 7, label: 'finger', tone: 'orange' }],
            hops: [{ from: 0, to: 7, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 7, tone: 'green', style: 'fill' }],
            strip: { label: 'typed', items: ['7'] },
            board: [{ label: 'effort', value: '0 + 1 + 2 = 3' }],
          },
          {
            hint: 'Slide to 6 (1) and press it (2). Effort 6.',
            pointers: [{ at: 6, label: 'finger', tone: 'orange' }],
            hops: [{ from: 7, to: 6, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 6, tone: 'green', style: 'fill' }],
            strip: { label: 'typed', items: ['7', '6'] },
            board: [{ label: 'effort', value: '3 + 1 + 2 = 6', tone: 'green' }],
            say: { text: 'plan B costs 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Plan B wins: effort 6',
      tone: 'pink',
      body: [
        'Plan A costs **8**, plan B costs **6**. The cheaper one wins, so the answer is **6**.',
        'Typing 0:76 looks odd, but the microwave still cooks for 76 seconds.',
      ],
      note: 'Answer: 6.',
      scene: {
        kind: 'cards',
        headline: 'Pick the cheaper plan',
        cards: [
          {
            title: 'Plan A: 1:16',
            lines: ['type 1, 1, 6', '2 slides, 3 presses', '2·1 + 3·2'],
            value: '8',
            tone: 'purple',
          },
          {
            title: 'Plan B: 0:76',
            lines: ['type 7, 6', '2 slides, 2 presses', '2·1 + 2·2'],
            value: '6',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Answer: min(8, 6) = 6.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'costOf turns one display into the digits to type, skipping front zeros, then walks the finger along them. The last lines try plan A and plan B and keep the cheaper.',
      ],
      scene: {
        kind: 'code',
        code: 'func minCostSetTime(startAt int, moveCost int, pushCost int, targetSeconds int) int {\n\tcostOf := func(m, s int) int {\n\t\tif m < 0 || m > 99 || s < 0 || s > 99 {\n\t\t\treturn 1 << 30\n\t\t}\n\t\tvar digits []int\n\t\tif m >= 10 {\n\t\t\tdigits = append(digits, m/10)\n\t\t}\n\t\tif m > 0 {\n\t\t\tdigits = append(digits, m%10)\n\t\t}\n\t\tif len(digits) > 0 || s >= 10 {\n\t\t\tdigits = append(digits, s/10)\n\t\t}\n\t\tdigits = append(digits, s%10)\n\t\tcost, pos := 0, startAt\n\t\tfor _, d := range digits {\n\t\t\tif d != pos {\n\t\t\t\tcost += moveCost\n\t\t\t\tpos = d\n\t\t\t}\n\t\t\tcost += pushCost\n\t\t}\n\t\treturn cost\n\t}\n\tm, s := targetSeconds/60, targetSeconds%60\n\tc1 := costOf(m, s)\n\tc2 := costOf(m-1, s+60)\n\tif c1 < c2 {\n\t\treturn c1\n\t}\n\treturn c2\n}\n',
        notes: [
          {
            match: 'costOf := func(m, s int) int',
            note: 'effort to type one display',
            tone: 'purple',
            role: 'setup',
            why: 'Both plans are priced the same way, so one helper prices any minutes:seconds pair.',
          },
          {
            match: 'if m < 0 || m > 99 || s < 0 || s > 99',
            note: 'outside 0 to 99: this plan is out',
            tone: 'red',
            role: 'guard',
            why: 'The display only holds 0 to 99 in each part; 2:136 or −1:… cannot be typed.',
          },
          {
            match: 'return 1 << 30',
            note: 'a huge cost: never chosen',
            tone: 'red',
            role: 'result',
            why: 'A giant cost makes an impossible plan lose any comparison without a special case.',
          },
          {
            match: 'var digits []int',
            note: 'the keys to type',
            tone: 'purple',
            role: 'setup',
            why: 'The keys are collected first, then the finger walks over them.',
          },
          {
            match: 'if m >= 10',
            note: 'two-digit minutes: type the tens',
            tone: 'purple',
            role: 'branch',
            why: 'Zeros at the front fill in by themselves, so the minutes tens digit is typed only when it is not 0.',
          },
          {
            match: 'digits = append(digits, m/10)',
            note: 'the minutes tens key',
            tone: 'purple',
            role: 'push',
            why: 'm / 10 is the tens digit of the minutes.',
          },
          {
            match: 'if m > 0',
            note: 'any minutes at all?',
            tone: 'purple',
            role: 'branch',
            why: 'For 1:16 the minutes ones digit 1 is needed; for 0:76 nothing is typed for minutes.',
          },
          {
            match: 'digits = append(digits, m%10)',
            note: 'the minutes ones key',
            tone: 'purple',
            role: 'push',
            why: 'Plan A types 1 here.',
          },
          {
            match: 'if len(digits) > 0 || s >= 10',
            note: 'is the seconds tens key needed?',
            tone: 'green',
            role: 'branch',
            why: 'After minutes it is always needed (1:16 → 1); with no minutes only when seconds have two digits (76 → 7).',
          },
          {
            match: 'digits = append(digits, s/10)',
            note: 'the seconds tens key',
            tone: 'green',
            role: 'push',
            why: 'Plan A adds 1, plan B adds 7.',
          },
          {
            match: 'digits = append(digits, s%10)',
            note: 'the last key, always typed',
            tone: 'green',
            role: 'push',
            why: 'Every display ends with the seconds ones digit: 6 in both plans.',
          },
          {
            match: 'cost, pos := 0, startAt',
            note: 'the finger starts on startAt',
            tone: 'orange',
            role: 'setup',
            why: 'The finger rests on key 0 before typing, so the first key may need a slide.',
          },
          {
            match: 'for _, d := range digits',
            note: 'type each key in order',
            tone: 'orange',
            role: 'loop',
            why: 'Keys are pressed one after another, so the finger moves from each key to the next.',
          },
          {
            match: 'if d != pos',
            note: 'a different key: pay for a slide',
            tone: 'orange',
            role: 'compare',
            why: 'Pressing the same key twice, like the two 1s in 1 1 6, costs no slide.',
          },
          {
            match: 'cost += moveCost',
            note: 'slide costs 1',
            tone: 'orange',
            role: 'update',
            why: 'Every change of key adds one slide.',
          },
          {
            match: 'pos = d',
            note: 'the finger is now on d',
            tone: 'orange',
            role: 'move',
            why: 'The next key is measured from where the finger now rests.',
          },
          {
            match: 'cost += pushCost',
            note: 'every key: pay for a press',
            tone: 'blue',
            role: 'update',
            why: 'Each key is pressed exactly once, whether or not the finger slid.',
          },
          {
            match: 'return cost',
            note: 'plan A 8, plan B 6',
            tone: 'blue',
            role: 'result',
            why: '1 1 6 costs 3 + 2 + 3 = 8; 7 6 costs 3 + 3 = 6.',
          },
          {
            match: 'm, s := targetSeconds/60, targetSeconds%60',
            note: '76 s = 1 min 16 s',
            tone: 'purple',
            role: 'setup',
            why: 'The natural display is whole minutes and the seconds left over.',
          },
          {
            match: 'c1 := costOf(m, s)',
            note: 'plan A: m:ss',
            tone: 'purple',
            role: 'recurse',
            why: 'Plan A prices 1:16, the plain way to write 76 seconds.',
          },
          {
            match: 'c2 := costOf(m-1, s+60)',
            note: 'plan B: borrow a minute',
            tone: 'green',
            role: 'recurse',
            why: 'Moving one minute into the seconds gives 0:76, the only other legal display.',
          },
          {
            match: 'if c1 < c2',
            note: 'keep the cheaper plan',
            tone: 'pink',
            role: 'compare',
            why: 'Only two displays can show 76 seconds, so the cheaper one is the answer.',
          },
          {
            match: 'return c1',
            note: 'plan A was cheaper',
            tone: 'pink',
            role: 'result',
            why: 'Not for 76 seconds: plan A costs 8.',
          },
          {
            match: 'return c2',
            note: 'plan B: effort 6',
            tone: 'pink',
            role: 'result',
            why: 'Typing 7, 6 costs [[pink|6]], less than plan A’s 8.',
          },
        ],
        cost: {
          time: 'two plans of at most 4 digits → O(1)',
          space: 'a 4-digit list → O(1)',
        },
      },
    },
  ],
};

export default spec;
