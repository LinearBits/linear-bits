import type { GraphFrame, GraphScene, ScribbleSpec, SpecTone } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-sequentially-ordinal-rank-tracker/stepsPart2';

/*
 * Example: add(lake,4) add(cave,7) add(pier,2) get() add(bay,4) get() add(zoo,9) get() get()
 *   → gets answer cave, bay, bay, lake.
 * From the catalog solution (chosen = selected heap, waiting = candidates heap), after each press:
 *   lake in chosen · cave in, lake drops · pier waits · get cave, lake up ·
 *   bay in (ties lake on 4, b < l), lake drops · get bay, lake up · zoo in, lake drops ·
 *   get bay, lake up · get lake, pier up.
 * Final chosen pile: zoo 9, cave 7, bay 4, lake 4, pier 2; waiting pile empty.
 *
 * Both piles are drawn as one ranked line, best on the left: chosen slots S4…S0
 * (S0 = its top, the worst chosen) | waiting slots C0 C1 (C0 = its top, the best waiter).
 */

type Place = [name: string, stars: number];

const CHOSEN = ['S0', 'S1', 'S2', 'S3', 'S4'];
const WAITING = ['C0', 'C1'];

const NODES: GraphScene['nodes'] = [
  { id: 'new', x: 66, y: 12 },
  { id: 'S4', x: 4, y: 78 },
  { id: 'S3', x: 17, y: 78 },
  { id: 'S2', x: 30, y: 78 },
  { id: 'S1', x: 43, y: 78 },
  { id: 'S0', x: 56, y: 78 },
  { id: 'C0', x: 75, y: 78 },
  { id: 'C1', x: 88, y: 78 },
];

const MOVES = {
  in: { from: 'new', to: 'S0' },
  wait: { from: 'new', to: 'C0' },
  drop: { from: 'S0', to: 'C0' },
  up: { from: 'C0', to: 'S0' },
} as const;

/** A graph of the two piles that shows (as hidden arrows) only the moves it uses. */
const piles = (moves: (keyof typeof MOVES)[]): Omit<GraphScene, 'frames' | 'headline'> => ({
  kind: 'graph',
  nodes: NODES,
  edges: moves.map((move) => ({ ...MOVES[move], hidden: true, directed: true })),
});

const line: Omit<GraphScene, 'frames' | 'headline'> = { kind: 'graph', nodes: NODES, edges: [] };

/**
 * Chosen places best → worst (the last one is the chosen pile's top) and
 * waiting places best → worst (the first one is the waiting pile's top).
 */
function show(
  chosen: Place[],
  waiting: Place[],
  arriving?: Place,
): Pick<GraphFrame, 'labels' | 'tones' | 'tags' | 'hide'> {
  const labels: Record<string, string> = {};
  const tones: Record<string, SpecTone> = {};
  const tags: Record<string, string> = {};
  const hide: string[] = [];
  const put = (id: string, place: Place | undefined, tone: SpecTone) => {
    if (!place) {
      hide.push(id);
      return;
    }
    labels[id] = place[0];
    tags[id] = `${place[1]}★`;
    tones[id] = tone;
  };
  CHOSEN.forEach((id, i) => put(id, chosen[chosen.length - 1 - i], 'blue'));
  WAITING.forEach((id, i) => put(id, waiting[i], 'orange'));
  put('new', arriving, 'green');
  return { labels, tones, tags, hide };
}

const edge = (move: keyof typeof MOVES, tone: SpecTone) => ({ ...MOVES[move], tone });

const lake: Place = ['lake', 4];
const cave: Place = ['cave', 7];
const pier: Place = ['pier', 2];
const bay: Place = ['bay', 4];
const zoo: Place = ['zoo', 9];

/** After the last get: pier moved up and the waiting pile is empty (its top slot drawn empty). */
const lastGet = show([zoo, cave, bay, lake, pier], []);

const spec: ScribbleSpec = {
  itemId: 'prep-design-sequentially-ordinal-rank-tracker',
  title: 'How the Rank Tracker works',
  kicker: 'A travel guide, star scores, a chosen pile, a waiting pile, and a moving line',
  steps: [
    {
      id: 'story',
      label: 'The travel guide',
      title: 'Show me the next best place',
      tone: 'teal',
      body: [
        'A travel guide collects places, each with a star score: [[teal|lake 4★, cave 7★, pier 2★]]… New places keep arriving.',
        'A tourist keeps tapping **next**. The 1st tap shows the best place so far, the 2nd tap the 2nd best, the 3rd tap the 3rd best. It always counts every place added so far.',
      ],
      note: 'Same stars? The name that comes first in the alphabet ranks higher: bay beats lake.',
      scene: {
        kind: 'story',
        headline: 'Tap 1 → best, tap 2 → 2nd best, …',
        props: [
          { icon: 'map', label: 'Places', sub: 'name + stars', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Tourist', sub: 'keeps tapping next', tone: 'purple' },
          { icon: 'crown', label: 'The i-th best', sub: '1st, 2nd, 3rd…', tone: 'orange' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'tap', tone: 'faint' },
          { from: 0, to: 2, label: 'show', tone: 'faint', dashed: true },
        ],
        footer: 'More stars ranks higher. A tie goes to the earlier name.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The guide has two buttons',
      tone: 'blue',
      body: [
        '[[green|add(name, score)]] adds a place. [[pink|get()]] answers with the i-th best place, where i counts the gets so far, this one included.',
        'Places can arrive between gets. A great new place can push everyone down one rank — so the same place can be the answer twice!',
      ],
      note: 'Our presses: add lake 4, cave 7, pier 2, get, add bay 4, get, add zoo 9, get, get.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the guide answers',
        cards: [
          {
            title: 'add(name, score)',
            lines: ['a new place arrives', 'with its star score', 'says nothing back'],
            tone: 'green',
            icon: 'map',
          },
          {
            title: 'get()',
            lines: ['1st get: the best', '2nd get: the 2nd best', 'i-th get: the i-th best'],
            tone: 'pink',
            icon: 'crown',
          },
        ],
        footer: 'Both buttons must stay fast with thousands of places.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Sort everything on every tap?',
      tone: 'red',
      body: [
        'Tempting idea: keep every place in one ranked list. Each new place must squeeze into its spot, and every place below it shifts down by one.',
        'With a long list, one add can shift thousands of places.',
      ],
      note: 'A get only ever needs the place right at the i-th rank. We don’t need the rest in order.',
      scene: {
        kind: 'growth',
        headline: 'Places that may shift for one add',
        rows: [
          { left: '5 places', right: 'up to 5 shifts' },
          { left: '1,000 places', right: 'up to 1,000 shifts' },
          { left: '40,000', right: '40,000 shifts each' },
        ],
        mood: 'worried',
        footer: 'Thousands of adds × thousands of shifts. Too slow.',
      },
    },
    {
      id: 'piles',
      label: 'Two piles',
      title: 'A chosen pile and a waiting pile',
      tone: 'green',
      body: [
        'A **heap** is a pile where the best one is always on top — or the worst one, if you flip the rule. Adding to it, or taking its top, needs only a few swaps.',
        'The [[blue|chosen pile]] holds the best places: one more than the gets so far. Its **worst** is on top — that is the next answer. The [[orange|waiting pile]] holds the rest, with its **best** on top — the next to move up.',
      ],
      note: 'Like a balance: the chosen pile always holds exactly gets + 1 places (when there are enough).',
      scene: {
        kind: 'cards',
        headline: 'Two heaps that meet at the i-th rank',
        cards: [
          {
            title: 'Chosen pile',
            lines: ['best (gets + 1) places', 'its worst on top', 'top = the next answer'],
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Waiting pile',
            lines: ['everybody else', 'its best on top', 'top = next to move up'],
            tone: 'orange',
            icon: 'plates',
          },
        ],
        footer: 'The two tops sit side by side, right at the line.',
      },
    },
    {
      id: 'the-line',
      label: 'The line',
      title: 'Two tops meet at the line',
      tone: 'purple',
      body: [
        'Here are the piles after 2 gets and 5 adds, drawn as one ranked row, best on the left. Each tag is the place’s stars.',
        'The [[blue|chosen pile]] holds the best 3. Its top, bay, sits at the line. The [[orange|waiting pile]]’s top, lake, sits just after it.',
      ],
      note: 'We draw each pile in order so you can read it. A real pile only promises the right one on top; the rest stay loosely mixed. That is why it is fast.',
      scene: {
        ...line,
        headline: 'After 2 gets: the chosen pile holds 3',
        frames: [
          {
            hint: '2 gets so far, so the chosen pile holds the best 2 + 1 = 3. Its worst, bay, is on top.',
            ...show([zoo, cave, bay], [lake, pier]),
            nodes: { S0: 'current', C0: 'dim', C1: 'dim' },
            board: [{ label: 'chosen pile', value: '3 places', tone: 'blue' }],
          },
          {
            hint: 'Everyone else waits: lake and pier. The best of them, lake, is on top.',
            ...show([zoo, cave, bay], [lake, pier]),
            nodes: { C0: 'current', S0: 'dim', S1: 'dim', S2: 'dim' },
            board: [{ label: 'waiting pile', value: '2 places', tone: 'orange' }],
          },
          {
            hint: 'The next get() answers bay, the 3rd best. Then lake moves up to the chosen pile.',
            ...show([zoo, cave, bay], [lake, pier]),
            nodes: { S0: 'current', C0: 'frontier' },
            board: [
              { label: 'next get()', value: 'bay', tone: 'pink' },
              { label: 'moves up', value: 'lake', tone: 'orange' },
            ],
            say: { text: 'the line sits right after the 3rd best', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'button-rules',
      label: 'What each button does',
      title: 'Keep the line in the right place',
      tone: 'orange',
      body: [
        '[[green|add]]: if the chosen pile has room, the place goes in. If not, it must **beat the chosen pile’s top**: then it goes in and that top drops to the waiting pile. Otherwise it waits.',
        '[[pink|get]]: answer the chosen pile’s top. One more get means the pile may hold one more, so the waiting pile’s best moves up.',
      ],
      note: 'Every button press touches only the two tops — never the middle of a pile.',
      scene: {
        kind: 'cards',
        headline: 'Each button looks only at the two tops',
        cards: [
          {
            title: 'add(name, score)',
            lines: ['room? go in', 'beats the top? swap it out', 'else: join the waiting pile'],
            tone: 'green',
            icon: 'scale',
          },
          {
            title: 'get()',
            lines: ['answer the chosen top', 'gets goes up by 1', 'best waiter moves up'],
            tone: 'pink',
            icon: 'crown',
          },
        ],
        footer: 'Room = the chosen pile holds fewer than gets + 1.',
      },
    },
    {
      id: 'walk-1',
      label: 'Press 1 to 4',
      title: 'Three adds and the first get',
      tone: 'green',
      body: [
        'Start with no places and no gets, so the chosen pile has room for only **1**. Each frame is one button press.',
        'Arrows: [[green|goes in]], [[orange|drops or waits]], [[blue|moves up]].',
      ],
      note: 'lake went in, then dropped out when cave beat it. Being on top of the chosen pile means being first to drop.',
      scene: {
        ...piles(['in', 'wait', 'drop', 'up']),
        headline: 'Gets so far: 0, then 1',
        frames: [
          {
            hint: 'No gets yet, so the chosen pile holds 1 place. It is empty: lake goes in.',
            ...show([lake], [], lake),
            edges: [edge('in', 'green')],
            board: [
              { label: 'call', value: 'add(lake, 4)', tone: 'green' },
              { label: 'goes to', value: 'chosen pile', tone: 'blue' },
            ],
          },
          {
            hint: 'Full. cave (7★) beats the top, lake (4★): cave goes in, lake drops to waiting.',
            ...show([cave], [lake], cave),
            edges: [edge('in', 'green'), edge('drop', 'orange')],
            board: [
              { label: 'call', value: 'add(cave, 7)', tone: 'green' },
              { label: 'goes to', value: 'chosen pile', tone: 'blue' },
              { label: 'drops', value: 'lake', tone: 'orange' },
            ],
          },
          {
            hint: 'pier (2★) can’t beat cave (7★), so it goes straight to the waiting pile.',
            ...show([cave], [lake, pier], pier),
            edges: [edge('wait', 'orange')],
            board: [
              { label: 'call', value: 'add(pier, 2)', tone: 'green' },
              { label: 'goes to', value: 'waiting pile', tone: 'orange' },
            ],
          },
          {
            hint: 'get() answers the chosen top: cave. 1 get done, so the best waiter, lake, moves up.',
            ...show([cave, lake], [pier]),
            nodes: { S1: 'current' },
            edges: [edge('up', 'blue')],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'cave', tone: 'pink' },
              { label: 'moves up', value: 'lake', tone: 'blue' },
            ],
            say: { text: '1 get done → the chosen pile now holds 2', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Press 5 to 9',
      title: 'A tie, a star, and a repeat answer',
      tone: 'purple',
      body: [
        'bay ties lake on 4★, but b comes before l, so bay ranks higher. Then zoo (9★) arrives and pushes everyone down one rank.',
        'That is why [[pink|bay]] is the answer twice: it was 2nd best, then zoo made it 3rd best — and the 3rd get asks for the 3rd best.',
      ],
      note: 'Final ranking: zoo, cave, bay, lake, pier. The four gets read ranks 1, 2, 3 and 4 at the moment of asking.',
      scene: {
        ...piles(['in', 'drop', 'up']),
        headline: 'Gets so far: 1, then 2, 3, 4',
        frames: [
          {
            hint: 'Full (2). bay ties lake on 4★, but bay comes first in the alphabet: lake drops.',
            ...show([cave, bay], [lake, pier], bay),
            edges: [edge('in', 'green'), edge('drop', 'orange')],
            board: [
              { label: 'call', value: 'add(bay, 4)', tone: 'green' },
              { label: 'goes to', value: 'chosen pile', tone: 'blue' },
              { label: 'drops', value: 'lake', tone: 'orange' },
            ],
          },
          {
            hint: 'get() answers the chosen top: bay. 2 gets done, so lake moves up again.',
            ...show([cave, bay, lake], [pier]),
            nodes: { S1: 'current' },
            edges: [edge('up', 'blue')],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'bay', tone: 'pink' },
              { label: 'moves up', value: 'lake', tone: 'blue' },
            ],
          },
          {
            hint: 'Full (3). zoo (9★) beats the top, lake (4★): zoo goes in, lake drops once more.',
            ...show([zoo, cave, bay], [lake, pier], zoo),
            edges: [edge('in', 'green'), edge('drop', 'orange')],
            board: [
              { label: 'call', value: 'add(zoo, 9)', tone: 'green' },
              { label: 'goes to', value: 'chosen pile', tone: 'blue' },
              { label: 'drops', value: 'lake', tone: 'orange' },
            ],
          },
          {
            hint: 'get() answers the chosen top: bay again! It is 3rd best now. lake moves up.',
            ...show([zoo, cave, bay, lake], [pier]),
            nodes: { S1: 'current' },
            edges: [edge('up', 'blue')],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'bay', tone: 'pink' },
              { label: 'moves up', value: 'lake', tone: 'blue' },
            ],
          },
          {
            hint: 'get() answers the chosen top: lake, the 4th best. The last waiter, pier, moves up.',
            ...lastGet,
            labels: { ...lastGet.labels, C0: '' },
            hide: ['new', 'C1'],
            nodes: { S1: 'current', C0: 'dim' },
            edges: [edge('up', 'blue')],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'lake', tone: 'pink' },
              { label: 'moves up', value: 'pier', tone: 'blue' },
            ],
            say: { text: 'gets said: cave, bay, bay, lake', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
