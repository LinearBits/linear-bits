import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: startAt = 0, moveCost = 1, pushCost = 2, targetSeconds = 76 → 6.
 * Instrumented trace of the full-sweep variant (10,000 codes checked):
 *   only two codes read as 76 seconds: 0076 (0:76) and 0116 (1:16).
 *   code 0076: digits [0,0,7,6], first = 2, type 7 6:
 *     slide 7 → 1, press → 3 · slide 6 → 4, press → 6.  cost 6 < best 2³⁰ → best = 6.
 *   code 0116: digits [0,1,1,6], first = 1, type 1 1 6:
 *     slide 1 → 1, press → 3 · press → 5 · slide 6 → 6, press → 8.  8 < 6? no.
 *   answer 6.  Sample codes: 0000 → 0 s, 0075 → 75 s, 0077 → 77 s, 0115 → 75 s, 0117 → 77 s.
 */

const keypad = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const spec: ScribbleSpec = {
  itemId: 'prep-math-minimum-cost-to-set-cooking-time',
  solution: {
    approachId: 'full-keypad-encoding-enumeration',
    label: 'Full keypad encoding enumeration',
    file: 'variants/full-keypad-encoding-enumeration.go',
  },
  title: 'Cooking Time by trying every code',
  kicker: 'Read all 10,000 four-key codes, keep the ones that say 76 seconds, price them',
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
        footer: 'This time: try every code the keypad can type.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two smart plans, or every code?',
      tone: 'pink',
      body: [
        'The main way thinks first: 76 seconds can only be written as 1:16 or 0:76, so it prices just those two.',
        'This way does no thinking at all. It reads [[orange|every code]] from 0000 to 9999 as mm:ss, keeps the ones that mean 76 seconds, and prices each. That is 10,000 checks instead of 2, but the keypad never grows, so it is still a fixed amount of work.',
      ],
      note: 'Same keypad, same answer. The sweep finds both plans by itself.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the cheap code',
        cards: [
          {
            title: 'Two plans',
            lines: ['m:ss and (m − 1):(s + 60)', 'price both of them', 'the main way'],
            value: '2 tries',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Every code',
            lines: ['all codes 0000 to 9999', 'keep the ones = 76 s', 'price each one kept'],
            value: '10,000',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the full sweep.',
      },
    },
    {
      id: 'read-code',
      label: 'Read a code',
      title: 'Four keys read as mm:ss',
      tone: 'purple',
      body: [
        'A four-key code splits in the middle: the left two digits are [[purple|minutes]], the right two are [[green|seconds]].',
        'Its cooking time is minutes × 60 + seconds. The code is kept only if that comes to exactly **76**.',
      ],
      note: 'In the code: minutes = code / 100 and seconds = code % 100.',
      scene: {
        kind: 'array',
        headline: 'What does a code cook for?',
        showIndex: false,
        rows: [{ label: 'code', values: [0, 1, 1, 6] }],
        frames: [
          {
            hint: 'Code 0116: minutes 01, seconds 16. 1 × 60 + 16 = 76. A match!',
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 2, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'mm:ss', value: '01:16', tone: 'purple' },
              { label: 'time', value: '1 × 60 + 16 = 76', tone: 'green' },
            ],
          },
          {
            hint: 'Code 0117: 1 × 60 + 17 = 77. Not 76, so it is skipped.',
            values: [[0, 1, 1, 7]],
            fresh: true,
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 2, to: 3, tone: 'red', style: 'bracket' },
            ],
            board: [
              { label: 'mm:ss', value: '01:17', tone: 'purple' },
              { label: 'time', value: '77 ≠ 76', tone: 'red' },
            ],
          },
          {
            hint: 'Code 0076: 0 × 60 + 76 = 76. Seconds can go up to 99, so this is a match too!',
            values: [[0, 0, 7, 6]],
            fresh: true,
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 2, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'mm:ss', value: '00:76', tone: 'purple' },
              { label: 'time', value: '0 × 60 + 76 = 76', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Sweep all codes',
      title: 'Check 0000 to 9999, one by one',
      tone: 'orange',
      body: [
        'Finger [[orange|code]] counts from 0000 all the way to 9999. Most codes mean some other time and are skipped at once.',
        'Only two codes mean 76 seconds. Each one gets priced, and [[green|best]] keeps the cheapest price so far.',
      ],
      note: 'best starts at 2³⁰, a number far bigger than any real price.',
      scene: {
        kind: 'array',
        headline: 'A few of the 10,000 codes',
        showIndex: false,
        rows: [{ label: 'codes', values: ['0000', '…', '0076', '…', '0116', '…', '9999'] }],
        frames: [
          {
            hint: 'code starts at 0000. Nothing priced yet, so best is huge.',
            pointers: [{ at: 0, label: 'code', tone: 'orange' }],
            board: [{ label: 'best', value: '2³⁰ (huge)', tone: 'green' }],
          },
          {
            hint: '0000 cooks for 0 seconds. Not 76: skip.',
            pointers: [{ at: 0, label: 'code', tone: 'orange' }],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'best', value: '2³⁰ (huge)', tone: 'green' }],
          },
          {
            hint: '0001 to 0075 cook for 1 to 75 seconds. All skipped.',
            pointers: [{ at: 1, label: 'code', tone: 'orange' }],
            marks: [{ from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [{ label: 'best', value: '2³⁰ (huge)', tone: 'green' }],
          },
          {
            hint: '0076 cooks for 76 seconds! Price it: 6. That beats huge, so best = 6.',
            pointers: [{ at: 2, label: 'code', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: '0076 costs', value: '6', tone: 'green' },
              { label: 'best', value: '6', tone: 'green' },
            ],
            say: { text: 'match 1: priced on the next page', tone: 'green' },
          },
          {
            hint: '0077 to 0115 cook for 77 to 99 or 60 to 75 seconds. All skipped.',
            pointers: [{ at: 3, label: 'code', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'best', value: '6', tone: 'green' }],
          },
          {
            hint: '0116 means 1:16 = 76 seconds! Price it: 8. Not below 6, so best stays 6.',
            pointers: [{ at: 4, label: 'code', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: '0116 costs', value: '8', tone: 'purple' },
              { label: 'best', value: '6', tone: 'green' },
            ],
            say: { text: 'match 2: dearer, so best stays 6', tone: 'purple' },
          },
          {
            hint: '0117 to 9999 all cook for 77 seconds or more. Skipped. The sweep ends.',
            pointers: [{ at: 6, label: 'code', tone: 'orange' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 5, to: 6, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'checked', value: '10,000 codes' },
              { label: 'matches', value: '2' },
              { label: 'best', value: '6', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'price-0076',
      label: 'Price 0076',
      title: 'Code 0076: type just 7, 6',
      tone: 'green',
      body: [
        'The microwave fills empty places with zeros, so the **front zeros** are never typed. Of 0076, only **7, 6** are pressed.',
        'Each new key costs a slide (1), every key costs a press (2).',
      ],
      note: 'A slide costs the same however far the finger goes: 0 to 7 is still just 1.',
      scene: {
        kind: 'array',
        headline: 'The keypad, code 0076',
        showIndex: false,
        rows: [{ label: 'keys', values: keypad }],
        frames: [
          {
            hint: 'Skip the two front zeros: type 7 then 6. The finger rests on 0. Cost 0.',
            pointers: [{ at: 0, label: 'finger', tone: 'orange' }],
            board: [{ label: 'cost', value: '0' }],
          },
          {
            hint: 'Slide to 7 (1) and press it (2). Cost 3.',
            pointers: [{ at: 7, label: 'finger', tone: 'orange' }],
            hops: [{ from: 0, to: 7, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 7, tone: 'green', style: 'fill' }],
            strip: { label: 'typed', items: ['7'] },
            board: [{ label: 'cost', value: '0 + 1 + 2 = 3' }],
          },
          {
            hint: 'Slide to 6 (1) and press it (2). Cost 6.',
            pointers: [{ at: 6, label: 'finger', tone: 'orange' }],
            hops: [{ from: 7, to: 6, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 6, tone: 'green', style: 'fill' }],
            strip: { label: 'typed', items: ['7', '6'] },
            board: [{ label: 'cost', value: '3 + 1 + 2 = 6', tone: 'green' }],
            say: { text: 'code 0076 costs 6', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'price-0116',
      label: 'Price 0116',
      title: 'Code 0116: type 1, 1, 6',
      tone: 'purple',
      body: [
        'Every code is priced from scratch: the finger goes back to key **0**. Of 0116, one front zero is skipped, so **1, 1, 6** are pressed.',
      ],
      note: 'Pressing the same key twice in a row costs no slide.',
      scene: {
        kind: 'array',
        headline: 'The keypad, code 0116',
        showIndex: false,
        rows: [{ label: 'keys', values: keypad }],
        frames: [
          {
            hint: 'Skip the one front zero: type 1, 1, 6. The finger rests on 0. Cost 0.',
            pointers: [{ at: 0, label: 'finger', tone: 'orange' }],
            board: [{ label: 'cost', value: '0' }],
          },
          {
            hint: 'Slide to 1 (1) and press it (2). Cost 3.',
            pointers: [{ at: 1, label: 'finger', tone: 'orange' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            strip: { label: 'typed', items: ['1'] },
            board: [{ label: 'cost', value: '0 + 1 + 2 = 3' }],
          },
          {
            hint: 'Already on 1: just press it again (2). Cost 5.',
            pointers: [{ at: 1, label: 'finger', tone: 'orange' }],
            marks: [{ from: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'typed', items: ['1', '1'] },
            board: [{ label: 'cost', value: '3 + 2 = 5' }],
          },
          {
            hint: 'Slide to 6 (1) and press it (2). Cost 8, which is not below best = 6.',
            pointers: [{ at: 6, label: 'finger', tone: 'orange' }],
            hops: [{ from: 1, to: 6, tone: 'orange', label: 'slide 1' }],
            marks: [{ from: 6, tone: 'purple', style: 'fill' }],
            strip: { label: 'typed', items: ['1', '1', '6'] },
            board: [
              { label: 'cost', value: '5 + 1 + 2 = 8', tone: 'purple' },
              { label: 'best', value: '6', tone: 'green' },
            ],
            say: { text: 'code 0116 costs 8: best stays 6', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Code 0076 wins: effort 6',
      tone: 'pink',
      body: [
        'Of all 10,000 codes, only **0076** and **0116** mean 76 seconds. They cost **6** and **8**, so best ends at **6**.',
        'Typing 0:76 looks odd, but the microwave still cooks for 76 seconds.',
      ],
      note: 'Answer: 6, the same as the main way, which also picks 0:76.',
      scene: {
        kind: 'cards',
        headline: 'The two codes the sweep kept',
        cards: [
          {
            title: 'Code 0076',
            lines: ['type 7, 6', '2 slides, 2 presses', '2·1 + 2·2'],
            value: '6',
            tone: 'green',
            wins: true,
          },
          {
            title: 'Code 0116',
            lines: ['type 1, 1, 6', '2 slides, 3 presses', '2·1 + 3·2'],
            value: '8',
            tone: 'purple',
          },
        ],
        footer: 'Answer: best = 6.',
      },
    },
    {
      id: 'cost',
      label: 'How much work',
      title: 'Always 10,000 codes, never more',
      tone: 'blue',
      body: [
        'The sweep reads all 10,000 codes whatever the target is, and at most **two** codes ever match (seconds only go up to 99).',
        'So the work is big but [[blue|fixed]]: it never grows. The main way does the same job with just two prices.',
      ],
      scene: {
        kind: 'growth',
        headline: 'Codes read for each target',
        rows: [
          { left: '5 seconds', right: '10,000 codes' },
          { left: '76 seconds', right: '10,000 codes' },
          { left: '6000 seconds', right: '10,000 codes' },
        ],
        mood: 'happy',
        footer: 'A fixed 10,000 checks, O(10⁴), that never grows.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first function is the sweep: read each code as mm:ss, skip the wrong times, keep the cheapest price. encodedTimeCost drops the front zeros and walks the finger over the rest.',
      ],
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc minCostSetTime(startAt int, moveCost int, pushCost int, targetSeconds int) int {\n\tbest := 1 << 30\n\tfor code := 0; code <= 9999; code++ {\n\t\tminutes, seconds := code/100, code%100\n\t\tif minutes*60+seconds != targetSeconds {\n\t\t\tcontinue\n\t\t}\n\t\tcost := encodedTimeCost(code, startAt, moveCost, pushCost)\n\t\tif cost < best {\n\t\t\tbest = cost\n\t\t}\n\t}\n\treturn best\n}\n\nfunc encodedTimeCost(code int, startAt int, moveCost int, pushCost int) int {\n\tdigits := [4]int{code / 1000, code / 100 % 10, code / 10 % 10, code % 10}\n\tfirst := 0\n\tfor first < len(digits)-1 && digits[first] == 0 {\n\t\tfirst++\n\t}\n\tcost, position := 0, startAt\n\tfor _, digit := range digits[first:] {\n\t\tif digit != position {\n\t\t\tcost += moveCost\n\t\t\tposition = digit\n\t\t}\n\t\tcost += pushCost\n\t}\n\treturn cost\n}',
        notes: [
          {
            match: 'best := 1 << 30',
            note: 'best starts huge',
            tone: 'green',
            role: 'setup',
            why: '2³⁰ is far bigger than any real price, so the first matching code always beats it.',
          },
          {
            match: 'for code := 0; code <= 9999; code++',
            note: 'every code from 0000 to 9999',
            tone: 'orange',
            role: 'loop',
            why: 'Trying all 10,000 codes means no plan can be missed; the work is fixed, never more.',
          },
          {
            match: 'minutes, seconds := code/100, code%100',
            note: 'read the code as mm:ss',
            tone: 'purple',
            role: 'setup',
            why: 'The first two keys are minutes and the last two are seconds: 0116 is 1:16.',
          },
          {
            match: 'if minutes*60+seconds != targetSeconds',
            note: 'not the target time? skip it',
            tone: 'red',
            role: 'compare',
            why: 'Seconds may go past 59, so both 0:76 and 1:16 read as 76 seconds and pass.',
          },
          {
            match: 'continue',
            note: 'try the next code',
            tone: 'red',
            role: 'guard',
            why: '9,998 codes are thrown away here without pricing them.',
          },
          {
            match: 'cost := encodedTimeCost(code, startAt, moveCost, pushCost)',
            note: 'a match: price it',
            tone: 'green',
            role: 'recurse',
            why: 'The helper adds up slides and presses for typing this code.',
          },
          {
            match: 'if cost < best',
            note: 'cheaper? keep it',
            tone: 'green',
            role: 'compare',
            why: '0076 costs 6; 0116 costs 8, so it does not win.',
          },
          {
            match: 'best = cost',
            note: 'the new cheapest',
            tone: 'green',
            role: 'update',
            why: 'Only the lowest price so far is kept.',
          },
          {
            match: 'return best',
            note: 'the least effort: 6',
            tone: 'green',
            role: 'result',
            why: 'The cheapest of every code that reads as 76 seconds.',
          },
          {
            match: 'digits := [4]int{code / 1000, code / 100 % 10, code / 10 % 10, code % 10}',
            note: 'the four keys of the code',
            tone: 'purple',
            role: 'setup',
            why: 'Splitting the code into its keys gives [0, 0, 7, 6] for 0076.',
          },
          {
            match: 'first := 0',
            note: 'start at the first key',
            tone: 'purple',
            role: 'setup',
            why: 'Front zeros need not be typed, so first will move past them.',
          },
          {
            match: 'for first < len(digits)-1 && digits[first] == 0',
            note: 'skip the front zeros',
            tone: 'purple',
            role: 'loop',
            why: 'The oven fills in leading zeros, so 0076 is typed as just 7, 6.',
          },
          {
            match: 'first++',
            note: 'one fewer key to type',
            tone: 'purple',
            role: 'move',
            why: 'Moves past a zero that the oven fills in by itself.',
          },
          {
            match: 'cost, position := 0, startAt',
            note: 'the finger starts on startAt',
            tone: 'orange',
            role: 'setup',
            why: 'The first slide depends on where the finger already rests: key 0 here.',
          },
          {
            match: 'for _, digit := range digits[first:]',
            note: 'type each key that is left',
            tone: 'orange',
            role: 'loop',
            why: 'Only the keys after the front zeros cost anything.',
          },
          {
            match: 'if digit != position',
            note: 'a different key: pay for a slide',
            tone: 'orange',
            role: 'compare',
            why: 'Pressing the key the finger is on needs no slide, which makes 1, 1 cheaper.',
          },
          {
            match: 'cost += moveCost',
            note: 'one slide, however far',
            tone: 'orange',
            role: 'update',
            why: 'A slide costs the same from 0 to 7 as from 6 to 7.',
          },
          {
            match: 'position = digit',
            note: 'the finger is now here',
            tone: 'orange',
            role: 'move',
            why: 'The next key is compared with where the finger landed.',
          },
          {
            match: 'cost += pushCost',
            note: 'every key: pay for a press',
            tone: 'blue',
            role: 'update',
            why: 'Every typed key is pressed once, slide or not.',
          },
          {
            match: 'return cost',
            note: '0076: 1 + 2 + 1 + 2 = 6',
            tone: 'blue',
            role: 'result',
            why: 'Two slides and two presses price code 0076.',
          },
        ],
        cost: {
          time: '10,000 codes read, at most 2 priced → O(10⁴)',
          space: 'four digits and a few counters → O(1)',
        },
      },
    },
  ],
};

export default spec;
