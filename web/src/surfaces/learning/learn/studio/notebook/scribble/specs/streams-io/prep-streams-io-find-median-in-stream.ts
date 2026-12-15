import type { GraphFrame, GraphScene, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example: tickets 5, 15, 1, 3, 8, 2 → medians 5, 10, 5, 4, 5, 4.
 * Go reference, instrumented (heap arrays, index 0 = top; low is max-on-top,
 * high is min-on-top):
 *   add 5:  pushLow low [5] · cross → low [] high [5] · back → low [5] high []        → 5
 *   add 15: pushLow low [15 5] · cross → low [5] high [15]                            → 10
 *   add 1:  pushLow low [5 1] · cross → low [1] high [5 15] · back → low [5 1] high [15] → 5
 *   add 3:  pushLow low [5 1 3] · cross → low [3 1] high [5 15]                       → 4
 *   add 8:  pushLow low [8 1 3] · cross → low [3 1] high [5 15 8]
 *           · back → low [5 1 3] high [8 15]                                          → 5
 *   add 2:  pushLow low [5 2 3 1] · cross → low [3 2 1] high [5 15 8]                 → 4
 * The catalog Python (heapq with negated values) gives the same medians.
 *
 * The two piles are one line of slots: each pile's heap array, its top (index 0)
 * next to the middle (L0 and R0), the rest in heap order outward. Only the tops
 * are sure to be in place; step 4's note says so.
 */

const LOW = ['L0', 'L1', 'L2', 'L3'];
const HIGH = ['R0', 'R1', 'R2', 'R3'];

const piles: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'new', x: 50, y: 12 },
    { id: 'L3', x: 4, y: 76 },
    { id: 'L2', x: 16, y: 76 },
    { id: 'L1', x: 28, y: 76 },
    { id: 'L0', x: 40, y: 76 },
    { id: 'R0', x: 60, y: 76 },
    { id: 'R1', x: 72, y: 76 },
    { id: 'R2', x: 84, y: 76 },
    { id: 'R3', x: 96, y: 76 },
  ],
  edges: [
    { from: 'new', to: 'L0', hidden: true, directed: true },
    { from: 'L0', to: 'R0', hidden: true, directed: true },
    { from: 'R0', to: 'L0', hidden: true, directed: true },
  ],
};

/**
 * Low and high heap arrays (top first) → labels, tones, "top" tags and hidden
 * empty slots. `ticket` shows the arriving ticket in the `new` slot.
 */
function show(
  low: number[],
  high: number[],
  ticket?: number,
): Pick<GraphFrame, 'labels' | 'tones' | 'tags' | 'hide'> {
  const labels: Record<string, string> = {};
  const tones: Record<string, 'blue' | 'orange' | 'green'> = {};
  const tags: Record<string, string> = {};
  const hide: string[] = [];
  const fill = (ids: string[], values: number[], tone: 'blue' | 'orange') =>
    ids.forEach((id, i) => {
      const value = values[i];
      if (value === undefined) hide.push(id);
      else {
        labels[id] = String(value);
        tones[id] = tone;
      }
    });
  fill(LOW, low, 'blue');
  fill(HIGH, high, 'orange');
  if (ticket === undefined) hide.push('new');
  else {
    labels.new = String(ticket);
    tones.new = 'green';
  }
  if (low.length) tags.L0 = 'top';
  if (high.length) tags.R0 = 'top';
  return { labels, tones, tags, hide };
}

const call = (v: number): SpecBoardChip => ({ label: 'call', value: `add(${v})`, tone: 'green' });
const gives = (m: string): SpecBoardChip => ({ label: 'gives', value: m, tone: 'pink' });
const sizes = (low: number, high: number): SpecBoardChip => ({
  label: 'piles',
  value: `${low} low | ${high} high`,
});

const dropIn = { from: 'new', to: 'L0', tone: 'green' as const };
const over = { from: 'L0', to: 'R0', tone: 'orange' as const };
const back = { from: 'R0', to: 'L0', tone: 'blue' as const };

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-median-in-stream',
  title: 'How Find Median in a Stream works',
  kicker: 'Tickets keep coming, two piles share them, and their tops meet in the middle',
  steps: [
    {
      id: 'story',
      label: 'The middle ticket',
      title: 'Call out the middle ticket',
      tone: 'teal',
      body: [
        'Numbered tickets roll out of a machine one at a time: [[teal|5, 15, 1, 3, 8, 2]]. After every ticket, call out the **middle** number of all tickets so far.',
        'Odd count: sort them and take the one in the middle. Even count: take the two middle ones and go halfway between them.',
      ],
      note: 'The middle number is called the **median**. For 1, 5, 15 it is 5. For 5, 15 it is halfway: 10.',
      scene: {
        kind: 'story',
        headline: 'A new ticket, then: what is the middle?',
        props: [
          { icon: 'ticket', label: 'Ticket stream', sub: '5 15 1 3 8 2', tone: 'teal', badge: '6' },
          { icon: 'scale', label: 'Two piles', sub: 'low and high half', tone: 'purple' },
          { icon: 'bulb', label: 'Median', sub: 'after every ticket', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'one at a time', tone: 'faint' },
          { from: 1, to: 2, label: 'read', tone: 'faint', dashed: true },
        ],
        footer: 'Even count → halfway between the two middle tickets.',
      },
    },
    {
      id: 'buttons',
      label: 'The machine',
      title: 'One button: add a ticket',
      tone: 'blue',
      body: [
        'findMedianInStream() builds the machine and hands back one button, [[green|add(v)]].',
        'Press it with a new ticket and it answers with the [[pink|median]] of every ticket so far, as a decimal number, because a halfway value can end in .5.',
      ],
      note: 'The button is pressed once per ticket, forever. It has to stay quick.',
      scene: {
        kind: 'cards',
        headline: 'Press the button, read the middle',
        cards: [
          {
            title: 'add(v)',
            lines: ['take the next ticket', 'keep it somewhere smart', 'answer the median'],
            tone: 'green',
            icon: 'ticket',
          },
          {
            title: 'The median',
            lines: ['odd: the middle ticket', 'even: halfway between', 'the two middle ones'],
            tone: 'pink',
            icon: 'bulb',
          },
        ],
        footer: 'Six tickets → six presses, six medians.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Keep one sorted line?',
      tone: 'red',
      body: [
        'Idea: keep all tickets in one line, smallest to biggest, and read the middle.',
        'Reading is easy. But a new small ticket must squeeze in near the front, and every ticket after it **shuffles over** one place. Every press, a big shuffle.',
      ],
      note: 'We only ever read the one or two tickets in the middle. Why keep the whole line in order?',
      scene: {
        kind: 'growth',
        headline: 'Tickets that may shuffle on one press',
        rows: [
          { left: '6 tickets', right: 'up to 6 shuffles' },
          { left: '1,000 tickets', right: 'up to 1,000' },
          { left: '1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'Keep only the middle handy instead.',
      },
    },
    {
      id: 'two-piles',
      label: 'Two piles',
      title: 'A low pile and a high pile',
      tone: 'green',
      body: [
        'Split the tickets in half. The [[blue|low pile]] keeps the smaller half with its **biggest** on top. The [[orange|high pile]] keeps the bigger half with its **smallest** on top.',
        'The two tops are then the two middle tickets, side by side. Keep the low pile equal to the high pile, or one bigger, and the median is read from the tops.',
      ],
      note: 'Each pile is a heap: only its top is sure to be in place. In a pile like 5 15 8, the 15 sits before the 8, and that is fine.',
      scene: {
        ...piles,
        edges: [],
        headline: 'After tickets 5, 15, 1, 3',
        frames: [
          {
            hint: 'The low pile holds 1 and 3, the smaller half. Its top is its biggest: 3.',
            ...show([3, 1], [5, 15]),
            nodes: { L0: 'current', R0: 'dim', R1: 'dim' },
          },
          {
            hint: 'The high pile holds 5 and 15, the bigger half. Its top is its smallest: 5.',
            ...show([3, 1], [5, 15]),
            nodes: { R0: 'current', L0: 'dim', L1: 'dim' },
          },
          {
            hint: 'Same size, so the median is halfway between the tops: (3 + 5) ÷ 2 = 4.',
            ...show([3, 1], [5, 15]),
            nodes: { L0: 'current', R0: 'current' },
            board: [sizes(2, 2), { label: 'median', value: '4', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'dance',
      label: 'One ticket up close',
      title: 'Ticket 8: drop, cross, come back',
      tone: 'purple',
      body: [
        'Every ticket does the same three moves. It [[green|drops]] on the low pile. The low pile’s top [[orange|crosses over]] to the high pile. If the high pile is now bigger, its top [[blue|comes back]].',
        'The crossing makes sure nothing in the low pile is bigger than anything in the high pile.',
      ],
      note: 'No asking where the ticket belongs: the three moves always sort it to the right side.',
      scene: {
        ...piles,
        headline: 'Piles 3 1 | 5 15, then add(8)',
        frames: [
          {
            hint: 'Ticket 8 arrives. Every ticket lands on the low pile first.',
            ...show([3, 1], [5, 15], 8),
            edges: [{ ...dropIn, style: 'dashed' }],
            board: [call(8), sizes(2, 2)],
          },
          {
            hint: '8 is the biggest in the low pile, so it climbs to the top.',
            ...show([8, 1, 3], [5, 15]),
            nodes: { L0: 'current' },
            board: [call(8), sizes(3, 2)],
          },
          {
            hint: 'The low pile’s top always crosses over. 8 joins the high pile.',
            ...show([3, 1], [5, 15, 8]),
            edges: [over],
            nodes: { R2: 'current' },
            board: [call(8), sizes(2, 3)],
          },
          {
            hint: 'High pile 3, low pile 2: too big! Its top, 5, comes back.',
            ...show([5, 1, 3], [8, 15]),
            edges: [back],
            nodes: { L0: 'current' },
            board: [call(8), sizes(3, 2)],
          },
          {
            hint: 'Odd count: the low pile has one extra, so its top is the median: 5.',
            ...show([5, 1, 3], [8, 15]),
            nodes: { L0: 'current' },
            board: [call(8), gives('5'), sizes(3, 2)],
            say: {
              text: '8 ended up in the high pile, and 5 moved to the low pile',
              tone: 'purple',
            },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'All six tickets',
      title: 'Six presses, six medians',
      tone: 'green',
      body: [
        'Start with two empty piles. Each frame is one press: [[green|drop]], [[orange|cross]], and maybe [[blue|come back]]. Then read the tops.',
        'After every press the low pile has the same count as the high pile, or one more.',
      ],
      note: 'Ticket 5 crosses over and comes right back: the low pile may never be smaller than the high one.',
      scene: {
        ...piles,
        headline: 'Tickets 5, 15, 1, 3, 8, 2',
        frames: [
          {
            hint: 'Start: two empty piles, nothing to read yet.',
            labels: { L0: '', R0: '' },
            hide: ['new', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3'],
            nodes: { L0: 'dim', R0: 'dim' },
          },
          {
            hint: '5 drops, crosses over, and comes straight back. One ticket: the median is 5.',
            ...show([5], [], 5),
            labels: { new: '5', L0: '5', R0: '' },
            hide: ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'],
            edges: [dropIn, over, back],
            nodes: { L0: 'current', R0: 'dim' },
            board: [call(5), gives('5'), sizes(1, 0)],
          },
          {
            hint: '15 drops on top and crosses over. Halfway between 5 and 15 is 10.',
            ...show([5], [15], 15),
            edges: [dropIn, over],
            board: [call(15), gives('10'), sizes(1, 1)],
          },
          {
            hint: '1 drops under the 5; 5 crosses over, then comes back. Median: 5.',
            ...show([5, 1], [15], 1),
            edges: [dropIn, over, back],
            board: [call(1), gives('5'), sizes(2, 1)],
          },
          {
            hint: '3 drops in; the top, 5, crosses over. Halfway between 3 and 5 is 4.',
            ...show([3, 1], [5, 15], 3),
            edges: [dropIn, over],
            board: [call(3), gives('4'), sizes(2, 2)],
          },
          {
            hint: '8 drops on top and crosses over; 5 comes back. The low top: 5.',
            ...show([5, 1, 3], [8, 15], 8),
            edges: [dropIn, over, back],
            board: [call(8), gives('5'), sizes(3, 2)],
          },
          {
            hint: '2 drops in; 5 crosses over. Halfway between 3 and 5 is 4.',
            ...show([3, 2, 1], [5, 15, 8], 2),
            edges: [dropIn, over],
            board: [call(2), gives('4'), sizes(3, 3)],
            say: { text: 'medians: 5, 10, 5, 4, 5, 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What add said each time',
      tone: 'pink',
      body: [
        'Six tickets, six medians: [[pink|5, 10, 5, 4, 5, 4]].',
        'Check the last one: 1 2 3 5 8 15 in order. The two middle tickets are 3 and 5, and halfway between is 4.',
      ],
      note: 'Go returns float64, so the answers are really 5.0, 10.0, 5.0, 4.0, 5.0, 4.0.',
      scene: {
        kind: 'array',
        headline: 'Each ticket and the median after it',
        showIndex: false,
        rows: [
          { label: 'ticket', values: [5, 15, 1, 3, 8, 2] },
          { label: 'median', values: [5, 10, 5, 4, 5, 4] },
        ],
        frames: [
          {
            hint: 'Green: odd count, the low top. Pink: even count, halfway between the tops.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'pink', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'odd count', value: 'low top', tone: 'green' },
              { label: 'even count', value: 'both tops ÷ 2', tone: 'pink' },
            ],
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
        'low and high are the two piles, each a heap written by hand: push climbs, pop sinks. The only difference is the compare: >= keeps the biggest on top, <= the smallest.',
      ],
      note: 'The returned function is the add button. It keeps the piles alive between presses.',
      scene: {
        kind: 'code',
        code: 'type medianHeaps struct {\n\tlow  []int\n\thigh []int\n}\n\nfunc (m *medianHeaps) pushLow(v int) {\n\tm.low = append(m.low, v)\n\ti := len(m.low) - 1\n\tfor i > 0 {\n\t\tp := (i - 1) / 2\n\t\tif m.low[p] >= m.low[i] {\n\t\t\tbreak\n\t\t}\n\t\tm.low[p], m.low[i] = m.low[i], m.low[p]\n\t\ti = p\n\t}\n}\n\nfunc (m *medianHeaps) popLow() int {\n\ttop := m.low[0]\n\tlast := m.low[len(m.low)-1]\n\tm.low = m.low[:len(m.low)-1]\n\tif len(m.low) == 0 {\n\t\treturn top\n\t}\n\tm.low[0] = last\n\ti := 0\n\tfor {\n\t\tl, r := 2*i+1, 2*i+2\n\t\tlargest := i\n\t\tif l < len(m.low) && m.low[l] > m.low[largest] {\n\t\t\tlargest = l\n\t\t}\n\t\tif r < len(m.low) && m.low[r] > m.low[largest] {\n\t\t\tlargest = r\n\t\t}\n\t\tif largest == i {\n\t\t\tbreak\n\t\t}\n\t\tm.low[i], m.low[largest] = m.low[largest], m.low[i]\n\t\ti = largest\n\t}\n\treturn top\n}\n\nfunc (m *medianHeaps) pushHigh(v int) {\n\tm.high = append(m.high, v)\n\ti := len(m.high) - 1\n\tfor i > 0 {\n\t\tp := (i - 1) / 2\n\t\tif m.high[p] <= m.high[i] {\n\t\t\tbreak\n\t\t}\n\t\tm.high[p], m.high[i] = m.high[i], m.high[p]\n\t\ti = p\n\t}\n}\n\nfunc (m *medianHeaps) popHigh() int {\n\ttop := m.high[0]\n\tlast := m.high[len(m.high)-1]\n\tm.high = m.high[:len(m.high)-1]\n\tif len(m.high) == 0 {\n\t\treturn top\n\t}\n\tm.high[0] = last\n\ti := 0\n\tfor {\n\t\tl, r := 2*i+1, 2*i+2\n\t\tsmallest := i\n\t\tif l < len(m.high) && m.high[l] < m.high[smallest] {\n\t\t\tsmallest = l\n\t\t}\n\t\tif r < len(m.high) && m.high[r] < m.high[smallest] {\n\t\t\tsmallest = r\n\t\t}\n\t\tif smallest == i {\n\t\t\tbreak\n\t\t}\n\t\tm.high[i], m.high[smallest] = m.high[smallest], m.high[i]\n\t\ti = smallest\n\t}\n\treturn top\n}\n\nfunc (m *medianHeaps) peekLow() int  { return m.low[0] }\nfunc (m *medianHeaps) peekHigh() int { return m.high[0] }\n\nfunc findMedianInStream() func(int) float64 {\n\tm := &medianHeaps{}\n\treturn func(v int) float64 {\n\t\tm.pushLow(v)\n\t\tm.pushHigh(m.popLow())\n\t\tif len(m.low) < len(m.high) {\n\t\t\tm.pushLow(m.popHigh())\n\t\t}\n\t\tif len(m.low) > len(m.high) {\n\t\t\treturn float64(m.peekLow())\n\t\t}\n\t\treturn float64(m.peekLow()+m.peekHigh()) / 2\n\t}\n}\n',
        notes: [
          {
            match: 'low  []int',
            note: 'the low pile: biggest on top',
            tone: 'blue',
            role: 'setup',
            why: 'The smaller half only needs its biggest ticket handy — that is one of the middle tickets.',
          },
          {
            match: 'high []int',
            note: 'the high pile: smallest on top',
            tone: 'orange',
            role: 'setup',
            why: 'The bigger half only needs its smallest ticket handy — the other middle ticket.',
          },
          {
            match: 'm.low = append(m.low, v)',
            note: 'ticket lands at the bottom of low',
            tone: 'blue',
            role: 'push',
            why: 'A heap fills row by row, so the next free spot is the end of the slice.',
          },
          {
            match: 'i := len(m.low) - 1',
            note: 'climb from that spot',
            tone: 'blue',
            role: 'setup',
            why: 'A big ticket must climb so the low pile keeps its biggest on top.',
          },
          {
            match: 'for i > 0 {',
            note: 'climb until the top',
            tone: 'blue',
            role: 'loop',
            why: 'Spot 0 has no parent, so the climb takes at most log n steps.',
          },
          {
            match: 'p := (i - 1) / 2',
            note: 'the parent spot',
            tone: 'blue',
            role: 'lookup',
            why: "In a slice heap, spot i's parent sits at (i − 1) ÷ 2.",
          },
          {
            match: 'if m.low[p] >= m.low[i]',
            note: 'low pile: parent bigger? stop climbing',
            tone: 'blue',
            role: 'compare',
            why: 'The low pile\'s rule is "parent ≥ child", which keeps the biggest low ticket on top.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'blue',
            role: 'guard',
            why: 'The rule holds all the way up, so the ticket stays here.',
          },
          {
            match: 'm.low[p], m.low[i] = m.low[i], m.low[p]',
            note: 'swap up past a smaller parent',
            tone: 'blue',
            role: 'move',
            why: 'When 8 lands on 3 1 it is bigger than 3, so it swaps up to the top.',
          },
          {
            match: 'i = p',
            note: 'up one row',
            tone: 'blue',
            role: 'move',
            why: 'Keep checking from the new spot.',
          },
          {
            match: 'top := m.low[0]',
            note: 'the biggest low ticket',
            tone: 'blue',
            role: 'lookup',
            why: 'popLow hands over the top so it can cross to the other pile.',
          },
          {
            match: 'last := m.low[len(m.low)-1]',
            note: 'grab the last spot',
            tone: 'blue',
            role: 'lookup',
            why: 'The last ticket fills the hole at the top so the tree stays packed.',
          },
          {
            match: 'm.low = m.low[:len(m.low)-1]',
            note: 'shrink the low pile',
            tone: 'blue',
            role: 'pop',
            why: 'The last ticket was saved, so the slice drops it.',
          },
          {
            match: 'if len(m.low) == 0',
            note: 'that was the only one?',
            tone: 'blue',
            role: 'guard',
            why: 'An empty pile has no hole to fill and nothing to sink.',
          },
          {
            match: 'm.low[0] = last',
            note: 'last ticket jumps to the top',
            tone: 'blue',
            role: 'store',
            why: 'It is probably too small for the top, so it sinks next.',
          },
          {
            match: 'i := 0',
            note: 'sink from the top',
            tone: 'blue',
            role: 'setup',
            why: 'Only the top can break the "parent ≥ child" rule now.',
          },
          {
            match: 'l, r := 2*i+1, 2*i+2',
            note: 'the two children',
            tone: 'blue',
            role: 'lookup',
            why: "Spot i's children sit at 2i + 1 and 2i + 2.",
          },
          {
            match: 'largest := i',
            note: 'assume it belongs here',
            tone: 'blue',
            role: 'setup',
            why: 'Then check whether a bigger child should move up instead.',
          },
          {
            match: 'if l < len(m.low) && m.low[l] > m.low[largest]',
            note: 'left child bigger?',
            tone: 'blue',
            role: 'compare',
            why: 'Bounds first: a child must exist before it is compared.',
          },
          {
            match: 'largest = l',
            note: 'left is bigger',
            tone: 'blue',
            role: 'update',
            why: 'Moving the bigger child up keeps the biggest on top.',
          },
          {
            match: 'if r < len(m.low) && m.low[r] > m.low[largest]',
            note: 'right child bigger still?',
            tone: 'blue',
            role: 'compare',
            why: 'Comparing with the current largest picks the bigger of both children.',
          },
          {
            match: 'largest = r',
            note: 'right wins',
            tone: 'blue',
            role: 'update',
            why: 'largest now points at the child to swap with.',
          },
          {
            match: 'if largest == i',
            note: 'no bigger child?',
            tone: 'blue',
            role: 'compare',
            why: 'The rule holds, so sinking stops.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'blue',
            role: 'guard',
            why: 'The low pile is a proper heap again.',
          },
          {
            match: 'm.low[i], m.low[largest] = m.low[largest], m.low[i]',
            note: 'swap down with the bigger child',
            tone: 'blue',
            role: 'move',
            why: 'The bigger child rises, the small ticket goes down one row.',
          },
          {
            match: 'i = largest',
            note: 'down one row',
            tone: 'blue',
            role: 'move',
            why: 'Keep sinking — at most log n rows.',
          },
          {
            match: 'm.high = append(m.high, v)',
            note: 'ticket lands at the bottom of high',
            tone: 'orange',
            role: 'push',
            why: 'Same packing rule as the low pile, mirrored.',
          },
          {
            match: 'i := len(m.high) - 1',
            note: 'climb from that spot',
            tone: 'orange',
            role: 'setup',
            why: 'A small ticket must climb so the high pile keeps its smallest on top.',
          },
          {
            match: 'for i > 0 {',
            note: 'climb until the top',
            tone: 'orange',
            role: 'loop',
            why: 'At most log n steps up.',
          },
          {
            match: 'p := (i - 1) / 2',
            note: 'the parent spot',
            tone: 'orange',
            role: 'lookup',
            why: 'Same parent formula as the low pile.',
          },
          {
            match: 'if m.high[p] <= m.high[i]',
            note: 'high pile: parent smaller? stop',
            tone: 'orange',
            role: 'compare',
            why: 'The high pile\'s rule is flipped: "parent ≤ child" keeps the smallest high ticket on top.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'orange',
            role: 'guard',
            why: 'The ticket has found its row.',
          },
          {
            match: 'm.high[p], m.high[i] = m.high[i], m.high[p]',
            note: 'swap up past a bigger parent',
            tone: 'orange',
            role: 'move',
            why: 'When 5 crosses onto [15] it is smaller than 15, so it swaps up and becomes the high top.',
          },
          {
            match: 'i = p',
            note: 'up one row',
            tone: 'orange',
            role: 'move',
            why: 'Keep checking from the new spot.',
          },
          {
            match: 'top := m.high[0]',
            note: 'the smallest high ticket',
            tone: 'orange',
            role: 'lookup',
            why: 'popHigh hands over the top so it can come back to the low pile.',
          },
          {
            match: 'last := m.high[len(m.high)-1]',
            note: 'grab the last spot',
            tone: 'orange',
            role: 'lookup',
            why: 'It fills the hole at the top.',
          },
          {
            match: 'm.high = m.high[:len(m.high)-1]',
            note: 'shrink the high pile',
            tone: 'orange',
            role: 'pop',
            why: 'The last ticket was saved, so the slice drops it.',
          },
          {
            match: 'if len(m.high) == 0',
            note: 'that was the only one?',
            tone: 'orange',
            role: 'guard',
            why: 'Nothing left to fix up.',
          },
          {
            match: 'm.high[0] = last',
            note: 'last ticket jumps to the top',
            tone: 'orange',
            role: 'store',
            why: 'It is probably too big for the top, so it sinks.',
          },
          {
            match: 'i := 0',
            note: 'sink from the top',
            tone: 'orange',
            role: 'setup',
            why: 'Only the top can break the rule now.',
          },
          {
            match: 'l, r := 2*i+1, 2*i+2',
            note: 'the two children',
            tone: 'orange',
            role: 'lookup',
            why: 'Children at 2i + 1 and 2i + 2.',
          },
          {
            match: 'smallest := i',
            note: 'assume it belongs here',
            tone: 'orange',
            role: 'setup',
            why: 'Then check whether a smaller child should rise.',
          },
          {
            match: 'if l < len(m.high) && m.high[l] < m.high[smallest]',
            note: 'left child smaller?',
            tone: 'orange',
            role: 'compare',
            why: 'Bounds first, then compare.',
          },
          {
            match: 'smallest = l',
            note: 'left is smaller',
            tone: 'orange',
            role: 'update',
            why: 'The smaller child should move up.',
          },
          {
            match: 'if r < len(m.high) && m.high[r] < m.high[smallest]',
            note: 'right child smaller still?',
            tone: 'orange',
            role: 'compare',
            why: 'Picks the smaller of the two children.',
          },
          {
            match: 'smallest = r',
            note: 'right wins',
            tone: 'orange',
            role: 'update',
            why: 'smallest now points at the child to swap with.',
          },
          {
            match: 'if smallest == i',
            note: 'no smaller child?',
            tone: 'orange',
            role: 'compare',
            why: 'The rule holds, so sinking stops.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'orange',
            role: 'guard',
            why: 'The high pile is a proper heap again.',
          },
          {
            match: 'm.high[i], m.high[smallest] = m.high[smallest], m.high[i]',
            note: 'swap down with the smaller child',
            tone: 'orange',
            role: 'move',
            why: 'The smaller child rises, the big ticket sinks one row.',
          },
          {
            match: 'i = smallest',
            note: 'down one row',
            tone: 'orange',
            role: 'move',
            why: 'Keep sinking — at most log n rows.',
          },
          {
            match: 'm := &medianHeaps{}',
            note: 'two empty piles',
            tone: 'purple',
            role: 'setup',
            why: 'Before any ticket, both halves are empty.',
          },
          {
            match: 'return func(v int) float64',
            note: 'the add button',
            tone: 'green',
            role: 'result',
            why: 'The returned function keeps both piles inside it, so each press sees every ticket so far.',
          },
          {
            match: 'm.pushLow(v)',
            note: 'drop: every ticket lands low',
            tone: 'green',
            role: 'push',
            why: 'Always starting low means we never have to decide where a ticket belongs up front.',
          },
          {
            match: 'm.pushHigh(m.popLow())',
            note: 'cross: the low top goes high',
            tone: 'orange',
            role: 'move',
            why: 'The biggest low ticket crosses over, so every low ticket stays ≤ every high ticket.',
          },
          {
            match: 'if len(m.low) < len(m.high)',
            note: 'high pile got bigger?',
            tone: 'blue',
            role: 'compare',
            why: 'We keep low the same size as high or one bigger, so its top is the odd-count median.',
          },
          {
            match: 'm.pushLow(m.popHigh())',
            note: 'come back if high got bigger',
            tone: 'blue',
            role: 'move',
            why: 'Moving the smallest high ticket back restores the sizes without breaking the order.',
          },
          {
            match: 'if len(m.low) > len(m.high)',
            note: 'odd count?',
            tone: 'green',
            role: 'compare',
            why: 'Only an odd count leaves low one ticket bigger — then one ticket sits exactly in the middle.',
          },
          {
            match: 'return float64(m.peekLow())',
            note: 'odd: the low top is the median',
            tone: 'green',
            role: 'result',
            why: 'After 5, 15, 1 the low top is 5, the middle ticket.',
          },
          {
            match: 'return float64(m.peekLow()+m.peekHigh()) / 2',
            note: 'even: halfway between the tops',
            tone: 'pink',
            role: 'result',
            why: 'The two middle tickets are the two tops; after 5, 15 that gives (5 + 15) ÷ 2 = 10.',
          },
          {
            match: 'for {',
            note: 'sink until the ticket settles',
            tone: 'blue',
            role: 'loop',
            why: 'How far the moved ticket sinks is not known up front, so the loop runs until a break — at most log n rows.',
          },
          {
            match: 'for {',
            note: 'sink until the ticket settles',
            tone: 'orange',
            role: 'loop',
            why: 'The same sink loop as the low pile, with the rule flipped.',
          },
          {
            match: 'return top',
            note: 'the only ticket: hand it over',
            tone: 'blue',
            role: 'result',
            why: 'The low pile is now empty, so there is nothing to sink.',
          },
          {
            match: 'return top',
            note: 'hand over the biggest low ticket',
            tone: 'blue',
            role: 'result',
            why: 'The pile is a heap again before the old top leaves to cross to the high pile.',
          },
          {
            match: 'return top',
            note: 'the only ticket: hand it over',
            tone: 'orange',
            role: 'result',
            why: 'The high pile is now empty, so there is nothing to sink.',
          },
          {
            match: 'return top',
            note: 'hand over the smallest high ticket',
            tone: 'orange',
            role: 'result',
            why: 'The pile is a heap again before the old top comes back to the low pile.',
          },
        ],
        cost: {
          time: 'O(log n) per add: a few climbs and sinks',
          space: 'O(n): every ticket sits in one of the two piles',
        },
      },
    },
  ],
};

export default spec;
