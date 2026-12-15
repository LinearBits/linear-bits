import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (run through the catalog solution): book(2,5) Ann → true,
 * book(6,9) Ben → true, book(4,7) Cat → false (clashes with Ann first),
 * book(5,6) Dan → true, book(1,10) Eve → false (Ann first), book(0,2) Fay → true
 * after checking Ann, Ben and Dan. Events list at the end:
 *   [2 5] [6 9] [5 6] [0 2].
 * A box is one hour: box 4 is the hour from 4 to 5, so book(2, 5) is boxes 2–4.
 */

const _ = '';
const HOURS = 10;

/** One row of hour boxes with `who` written in boxes from..to-1. */
const hours = (...spans: [string, number, number][]) => {
  const row: string[] = Array.from({ length: HOURS }, () => _);
  for (const [who, from, to] of spans) for (let h = from; h < to; h += 1) row[h] = who;
  return row;
};

const blank = hours();
const ann: [string, number, number] = ['Ann', 2, 5];
const ben: [string, number, number] = ['Ben', 6, 9];
const dan: [string, number, number] = ['Dan', 5, 6];
const fay: [string, number, number] = ['Fay', 0, 2];

const walkRows: ArrayScene['rows'] = [
  { label: 'asks', values: blank },
  { label: 'calendar', values: blank },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-my-calendar-i',
  title: 'How My Calendar I works',
  kicker: 'One treehouse, a calendar of hours, and six friends who want it',
  steps: [
    {
      id: 'story',
      label: 'The treehouse',
      title: 'One treehouse, many friends',
      tone: 'teal',
      body: [
        'The treehouse fits [[teal|one group at a time]]. Friends book it on a calendar of hours numbered 0 to 9.',
        'Ann asks for **2 to 5**: she arrives at 2 and leaves at 5, so she gets the hours 2, 3 and 4. If nobody else is there then, say yes and write it down. If it clashes, say no.',
      ],
      note: 'Leaving at 5 while the next friend arrives at 5 is fine. Touching is not a clash.',
      scene: {
        kind: 'story',
        headline: 'Can I have the treehouse from 2 to 5?',
        props: [
          { icon: 'person', label: 'A friend asks', sub: 'from 2 to 5?', tone: 'pink' },
          {
            icon: 'calendar',
            label: 'The calendar',
            sub: 'hours 0 to 9',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'house', label: 'Treehouse', sub: 'one group only', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'asks', tone: 'faint' },
          { from: 1, to: 2, label: 'yes or no', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true (booked) or false (clash) for every ask.',
      },
    },
    {
      id: 'buttons',
      label: 'One button',
      title: 'The calendar has one button',
      tone: 'blue',
      body: [
        '[[blue|book(start, end)]] asks for the hours from start up to end. Free → write it down and say **true**. Clash → say **false** and write nothing.',
        '[[purple|Constructor()]] makes a fresh calendar with nothing booked yet.',
      ],
      note: 'book(2, 5) means from 2 up to, but not including, 5. That is called a **half-open** range.',
      scene: {
        kind: 'cards',
        headline: 'Press book, get true or false',
        cards: [
          {
            title: 'Constructor()',
            lines: ['a brand-new calendar', 'nothing booked yet'],
            tone: 'purple',
            icon: 'calendar',
          },
          {
            title: 'book(start, end)',
            lines: [
              'free? write it down, true',
              'clash? false, no change',
              'touching ends are fine',
            ],
            tone: 'blue',
            icon: 'clock',
          },
        ],
        footer: 'Our six friends: Ann, Ben, Cat, Dan, Eve and Fay.',
      },
    },
    {
      id: 'tempting',
      label: 'A tempting check',
      title: 'Are my ends inside a booking?',
      tone: 'pink',
      body: [
        'A tempting test: “Does my start or my end land inside someone’s booking?” It catches lots of clashes.',
        'But Eve asks for 1 to 10 while Ann has 2 to 5. Eve’s start (1) and end (10) are both outside Ann’s hours — yet Eve [[red|swallows Ann whole]]!',
      ],
      note: 'A booking can sit inside another, or swallow it. The check has to catch both.',
      scene: {
        kind: 'cards',
        headline: 'Eve wants 1 to 10. Ann has 2 to 5.',
        cards: [
          {
            title: 'Ends inside?',
            lines: ['is 1 inside 2–5? no', 'is 10 inside 2–5? no', 'says “free” — wrong!'],
            value: 'oops',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Two questions',
            lines: ['start before Ann ends?', 'end after Ann starts?', 'both yes → clash'],
            value: 'right',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Two questions catch every kind of clash.',
      },
    },
    {
      id: 'two-questions',
      label: 'Two questions',
      title: 'Two questions catch every clash',
      tone: 'green',
      body: [
        'Put a new ask under an old booking. Does the new one **start before the old one ends**? Does it **end after the old one starts**?',
        '[[red|Both yes]] → they share at least one hour: clash. [[green|Any no]] → one is all done before the other begins: no clash.',
        'Each box is one hour: box 4 is the hour from 4 to 5. So Ann’s 2 to 5 fills boxes 2, 3 and 4 — not box 5.',
      ],
      note: 'The red boxes are the hours both want. No red box means no clash.',
      scene: {
        kind: 'array',
        headline: 'Ann has 2 to 5. Three asks.',
        rows: [
          { label: 'Ann', values: hours(ann) },
          { label: 'asks', values: blank },
        ],
        frames: [
          {
            hint: 'Cat wants 4 to 7. 4 < 5 and 7 > 2: both yes. They both want hour 4 — clash!',
            values: [hours(ann), hours(['Cat', 4, 7])],
            fresh: true,
            marks: [
              { row: 0, from: 4, tone: 'red', style: 'fill' },
              { row: 1, from: 4, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: '4 < 5?', value: 'yes', tone: 'red' },
              { label: '7 > 2?', value: 'yes', tone: 'red' },
              { label: 'so', value: 'clash', tone: 'red' },
            ],
          },
          {
            hint: 'Eve wants 1 to 10. 1 < 5 and 10 > 2: both yes. Eve swallows Ann — clash!',
            values: [hours(ann), hours(['Eve', 1, 10])],
            fresh: true,
            marks: [
              { row: 0, from: 2, to: 4, tone: 'red', style: 'fill' },
              { row: 1, from: 2, to: 4, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: '1 < 5?', value: 'yes', tone: 'red' },
              { label: '10 > 2?', value: 'yes', tone: 'red' },
              { label: 'so', value: 'clash', tone: 'red' },
            ],
          },
          {
            hint: 'Dan wants 5 to 6. Is 5 < 5? No! Dan arrives right as Ann leaves — no clash.',
            values: [hours(ann), hours(dan)],
            fresh: true,
            marks: [{ row: 1, from: 5, tone: 'green', style: 'fill' }],
            board: [
              { label: '5 < 5?', value: 'no', tone: 'green' },
              { label: '6 > 2?', value: 'yes' },
              { label: 'so', value: 'no clash', tone: 'green' },
            ],
            say: { text: 'one “no” is enough: they do not share an hour', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press book',
      title: 'Four friends ask',
      tone: 'green',
      body: [
        'Top row: the hours being asked for, under an [[orange|orange bracket]]. Bottom row: the calendar so far. Each frame is one press of book.',
        'A new booking is shaded [[green|green]]. A clash gets a [[red|red ring]].',
      ],
      note: 'The strip at the bottom is all the code keeps: one start–end pair per booking, in the order they came.',
      scene: {
        kind: 'array',
        headline: 'Hours 0 to 9',
        rows: walkRows,
        frames: [
          {
            hint: 'Ann asks 2 to 5. The calendar is empty — nothing to clash with. Write it: true.',
            values: [hours(ann), hours(ann)],
            fresh: true,
            marks: [
              { row: 0, from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 4, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5'] },
            board: [
              { label: 'call', value: 'book(2, 5)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Ben asks 6 to 9. Check Ann: 6 < 5? No — Ben comes after Ann. Write it: true.',
            values: [hours(ben), hours(ann, ben)],
            fresh: true,
            marks: [
              { row: 0, from: 6, to: 8, tone: 'orange', style: 'bracket' },
              { row: 1, from: 6, to: 8, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9'] },
            board: [
              { label: 'call', value: 'book(6, 9)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Cat asks 4 to 7. Check Ann: 4 < 5 and 7 > 2 — clash at hour 4! Nothing written.',
            values: [hours(['Cat', 4, 7]), hours(ann, ben)],
            fresh: true,
            marks: [
              { row: 0, from: 4, to: 6, tone: 'orange', style: 'bracket' },
              { row: 0, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9'] },
            board: [
              { label: 'call', value: 'book(4, 7)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'one clash is enough — Ben is not even checked', tone: 'red' },
          },
          {
            hint: 'Dan asks 5 to 6. Ann: 5 < 5? No. Ben: 6 > 6? No. Dan fits the gap: true.',
            values: [hours(dan), hours(ann, dan, ben)],
            fresh: true,
            marks: [
              { row: 0, from: 5, tone: 'orange', style: 'bracket' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6'] },
            board: [
              { label: 'call', value: 'book(5, 6)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'checks',
      label: 'Check by check',
      title: 'Eve and Fay, one check at a time',
      tone: 'purple',
      body: [
        'The code walks down the list and asks the two questions about **each** booking. The one being checked is shaded [[purple|purple]].',
        'One clash is enough to stop and say false. Reach the end of the list with no clash, and the new booking is written in.',
      ],
      note: 'Fay leaves at 2 right as Ann arrives at 2 — touching, so no clash.',
      scene: {
        kind: 'array',
        headline: 'The last two asks',
        rows: [
          { label: 'asks', values: blank },
          { label: 'calendar', values: hours(ann, dan, ben) },
        ],
        frames: [
          {
            hint: 'Eve asks 1 to 10. First on the list: Ann (2–5). 1 < 5 yes, 10 > 2 yes. Clash!',
            values: [hours(['Eve', 1, 10]), hours(ann, dan, ben)],
            fresh: true,
            marks: [
              { row: 0, from: 1, to: 9, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 4, tone: 'red', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6'] },
            board: [
              { label: 'call', value: 'book(1, 10)', tone: 'blue' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'Fay asks 0 to 2. Check Ann (2–5): 0 < 5 yes, but 2 > 2? No. No clash.',
            values: [hours(fay), hours(ann, dan, ben)],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 4, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6'] },
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'Ann', value: 'no clash', tone: 'purple' },
            ],
          },
          {
            hint: 'Check Ben (6–9): 0 < 9 yes, but 2 > 6? No. No clash.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 6, to: 8, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6'] },
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'Ben', value: 'no clash', tone: 'purple' },
            ],
          },
          {
            hint: 'Check Dan (5–6): 0 < 6 yes, but 2 > 5? No. No clash.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 5, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6'] },
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'Dan', value: 'no clash', tone: 'purple' },
            ],
          },
          {
            hint: 'End of the list and no clash anywhere. Write Fay in: true.',
            values: [hours(fay), hours(fay, ann, dan, ben)],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'list', items: ['2–5', '6–9', '5–6', '0–2'] },
            board: [
              { label: 'call', value: 'book(0, 2)', tone: 'blue' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What book said',
      tone: 'pink',
      body: [
        'Six asks, six answers. Four friends got the treehouse. Cat and Eve each clashed with someone already booked.',
        'Dan and Fay show the touching rule: arriving as someone leaves, or leaving as someone arrives, is fine.',
      ],
      note: 'Answers: true, true, false, true, false, true.',
      scene: {
        kind: 'array',
        headline: 'Each ask and its answer',
        showIndex: false,
        rows: [
          { label: 'asked', values: ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'] },
          { label: 'gives', values: ['yes', 'yes', 'no', 'yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: 'Green: booked (true). Red: clashed, nothing written (false).',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'true', value: '4 times', tone: 'green' },
              { label: 'false', value: '2 times', tone: 'red' },
            ],
            say: { text: 'Cat and Eve both bumped into Ann’s 2 to 5', tone: 'red' },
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
        'The calendar is a list of start–end pairs. book checks every pair with the two questions, then writes the new pair at the end of the list.',
      ],
      note: 'Strict < and > mean touching ends never count as a clash.',
      scene: {
        kind: 'code',
        code: 'type MyCalendar struct{ events [][2]int }\n\nfunc Constructor() MyCalendar { return MyCalendar{} }\n\nfunc (c *MyCalendar) Book(start, end int) bool {\n\tfor _, e := range c.events {\n\t\tif start < e[1] && end > e[0] {\n\t\t\treturn false\n\t\t}\n\t}\n\tc.events = append(c.events, [2]int{start, end})\n\treturn true\n}\n',
        notes: [
          {
            match: 'type MyCalendar struct{ events [][2]int }',
            note: 'the list: one start–end pair per booking',
            tone: 'teal',
            role: 'setup',
            why: 'Each booking only needs its start and end to test clashes.',
          },
          {
            match: 'func Constructor()',
            note: 'a brand-new, empty calendar',
            tone: 'purple',
            role: 'setup',
            why: 'No bookings yet, so Ann’s first ask always fits.',
          },
          {
            match: 'for _, e := range c.events {',
            note: 'check every booking already made',
            tone: 'purple',
            role: 'loop',
            why: 'A clash with any one booking means no — Fay is checked against Ann, Ben and Dan.',
          },
          {
            match: 'if start < e[1] && end > e[0] {',
            note: 'starts before it ends AND ends after it starts',
            tone: 'red',
            role: 'compare',
            why: 'Both questions catch every clash, even Eve swallowing Ann; Dan at 5 to 6 passes since 5 < 5 is no.',
          },
          {
            match: 'return false',
            note: 'clash: say no and write nothing',
            tone: 'red',
            role: 'result',
            why: 'A refused booking must not block later friends.',
          },
          {
            match: 'c.events = append(c.events, [2]int{start, end})',
            note: 'no clash with anyone: write it in',
            tone: 'green',
            role: 'push',
            why: 'Only fitting bookings join the list, so future checks compare with real bookings.',
          },
          {
            match: 'return true',
            note: 'the treehouse is yours',
            tone: 'green',
            role: 'result',
            why: 'Ann, Ben, Dan and Fay all get true.',
          },
        ],
        cost: {
          time: 'each book checks every saved booking → O(n)',
          space: 'one pair per booking → O(n)',
        },
      },
    },
  ],
};

export default spec;
