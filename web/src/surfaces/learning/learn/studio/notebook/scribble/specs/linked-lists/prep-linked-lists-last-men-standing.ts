import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (the classic Josephus case): n = 7, k = 3 → survivor 4.
 * Instrumented catalog solution (cur starts on the tail, 7):
 *   walk 7 → 1 → 2, cur 2, remove 3 (2.next = 4)
 *   walk 2 → 4 → 5, cur 5, remove 6 (5.next = 7)
 *   walk 5 → 7 → 1, cur 1, remove 2 (1.next = 4)
 *   walk 1 → 4 → 5, cur 5, remove 7 (5.next = 1)
 *   walk 5 → 1 → 4, cur 4, remove 5 (4.next = 1)
 *   walk 4 → 1 → 4, cur 4, remove 1 (4.next = 4 itself) → return 4
 * Out order: 3, 6, 2, 7, 5, 1.
 */

const circle: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 50, y: 8 },
    { id: '2', x: 81, y: 24 },
    { id: '3', x: 89, y: 59 },
    { id: '4', x: 67, y: 88 },
    { id: '5', x: 33, y: 88 },
    { id: '6', x: 11, y: 59 },
    { id: '7', x: 19, y: 24 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '4', to: '5' },
    { from: '5', to: '6' },
    { from: '6', to: '7' },
    { from: '7', to: '1' },
    { from: '2', to: '4', hidden: true },
    { from: '5', to: '7', hidden: true },
    { from: '1', to: '4', hidden: true },
    { from: '5', to: '1', hidden: true },
    { from: '4', to: '1', hidden: true },
  ],
};

/** Keep the always-drawn links, and only the hidden ones this scene's frames draw. */
function fit(scene: GraphScene): GraphScene {
  const drawn = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  return {
    ...scene,
    edges: scene.edges.filter((e) => !e.hidden || drawn.has(`${e.from}>${e.to}`)),
  };
}

type Edge = NonNullable<GraphFrame['edges']>[number];
const step = (from: string, to: string): Edge => ({ from, to, tone: 'orange' });
const skip = (from: string, to: string): Edge => ({ from, to, tone: 'green' });
const link = (from: string, to: string): Edge => ({ from, to, tone: 'faint' });
const cut = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

/** cur ringed, the person leaving in red, earlier leavers off the page. */
function round(
  cur: string,
  out: string | null,
  gone: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'hide'> {
  const nodes: NonNullable<GraphFrame['nodes']> = { [cur]: 'current' };
  const tones: NonNullable<GraphFrame['tones']> = { [cur]: 'orange' };
  const tags: Record<string, string> = { [cur]: 'cur' };
  if (out) {
    tones[out] = 'red';
    tags[out] = 'out';
  }
  return { nodes, tones, tags, hide: gone };
}

const outStrip = (items: string[]) => ({ label: 'out', items });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-last-men-standing',
  title: 'How Last Men Standing works',
  kicker: 'Seven kids in a circle, a counting game, and one kid left holding the cookie',
  steps: [
    {
      id: 'story',
      label: 'The counting game',
      title: 'Count to 3, the 3rd sits down',
      tone: 'teal',
      body: [
        'Seven kids, numbered [[teal|1 to 7]], stand in a circle. Start at kid 1 and count “1, 2, 3”. Kid 3 sits down.',
        'Keep counting from the next kid still standing: “1, 2, 3” — that kid sits down too. The **last kid standing** wins the cookie. Who is it?',
      ],
      note: 'Here k = 3: every third kid sits down. With n kids and any k the game works the same way.',
      scene: {
        kind: 'story',
        headline: 'Who is the last kid standing?',
        props: [
          { icon: 'person', label: '7 kids', sub: 'in a circle', tone: 'teal', badge: '7' },
          { icon: 'dice', label: 'Count to 3', sub: '3rd one sits down', tone: 'orange' },
          { icon: 'gift', label: 'Last one wins', sub: 'the cookie', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat', tone: 'faint', dashed: true },
        ],
        footer: 'After kid 7 the counting carries on at kid 1.',
      },
    },
    {
      id: 'map',
      label: 'A circle of links',
      title: 'Build the circle',
      tone: 'blue',
      body: [
        'Make one node per kid and link them 1 → 2 → … → 7. Then link kid 7 back to kid 1: a **circular** list, so counting never falls off the end.',
        'The finger [[orange|cur]] starts on kid 7 — the kid **before** kid 1 — because it always stops just before the kid who sits down.',
      ],
      scene: fit({
        ...circle,
        headline: '7 → 1 closes the circle',
        frames: [
          {
            hint: 'Seven linked kids. The last link, 7 → 1, closes the circle. cur is on 7.',
            ...round('7', null, []),
            edges: [step('7', '1')],
          },
        ],
      }),
    },
    {
      id: 'two-ways',
      label: 'Line or circle?',
      title: 'Shuffle everyone, or let go of hands?',
      tone: 'pink',
      body: [
        'With kids in a line (an array), taking one out means sliding everyone behind them over one place. Six removals, lots of sliding.',
        'In a circle of linked hands, a kid sits down when their neighbour simply [[green|grabs the next hand]]. Nobody else moves.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Removing a kid',
        cards: [
          {
            title: 'A line of boxes',
            lines: ['take one out', 'slide all the rest over', 'and wrap round by hand'],
            value: 'shuffle',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Circle of hands',
            lines: ['neighbour lets go', 'grabs the next hand', 'one link changes'],
            value: '1 link',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Skip a hand',
      title: 'Count k − 1, then skip one',
      tone: 'orange',
      body: [
        'cur moves k − 1 = 2 steps: from 7 to 1, then to 2. Now the kid after cur, kid 3, is the one counted “3”.',
        'To send kid 3 away, kid 2 lets go and grabs kid 3’s next, kid 4: [[green|cur.Next = cur.Next.Next]].',
      ],
      note: 'cur stops one kid early on purpose: you need the kid before the leaver to relink the circle.',
      scene: fit({
        ...circle,
        headline: 'Count 1, 2 with cur — 3 sits down',
        frames: [
          {
            hint: 'cur walks 7 → 1 → 2. The next kid, 3, is the third one counted.',
            ...round('2', '3', []),
            edges: [step('7', '1'), step('1', '2')],
            board: [{ label: 'counted', value: '1, 2, 3', tone: 'orange' }],
          },
          {
            hint: 'Kid 2 now links straight to kid 4. Kid 3 is out of the circle.',
            ...round('2', '3', []),
            edges: [cut('2', '3'), skip('2', '4')],
            board: [{ label: 'cur.Next', value: '3 → 4', tone: 'green' }],
            strip: outStrip(['3']),
          },
        ],
      }),
    },
    {
      id: 'walk',
      label: 'Play it out',
      title: 'Round after round',
      tone: 'green',
      body: [
        'Each round: cur takes two steps (orange), then links over the next kid (green), who leaves the circle.',
        'We stop when cur’s next is cur itself — only one kid is left.',
      ],
      note: 'The “out” list shows who sat down, in order.',
      scene: {
        ...circle,
        headline: 'Orange = cur counts, green = new link',
        frames: [
          {
            hint: 'Start: all seven kids in the circle. cur is on 7.',
            ...round('7', null, []),
            board: [{ label: 'standing', value: '7 kids', tone: 'teal' }],
          },
          {
            hint: 'cur 7 → 1 → 2. Kid 3 is counted third: 2 now links to 4.',
            ...round('2', '3', []),
            edges: [step('7', '1'), step('1', '2'), cut('2', '3'), skip('2', '4')],
            strip: outStrip(['3']),
            board: [{ label: 'standing', value: '6 kids', tone: 'teal' }],
          },
          {
            hint: 'Counting goes on from 4. cur 2 → 4 → 5. Kid 6 out: 5 links to 7.',
            ...round('5', '6', ['3']),
            edges: [step('2', '4'), step('4', '5'), cut('5', '6'), skip('5', '7')],
            strip: outStrip(['3', '6']),
            board: [{ label: 'standing', value: '5 kids', tone: 'teal' }],
          },
          {
            hint: 'cur 5 → 7 → 1. Kid 2 out: 1 links to 4.',
            ...round('1', '2', ['3', '6']),
            edges: [link('2', '4'), step('5', '7'), step('7', '1'), cut('1', '2'), skip('1', '4')],
            strip: outStrip(['3', '6', '2']),
            board: [{ label: 'standing', value: '4 kids', tone: 'teal' }],
          },
          {
            hint: 'cur 1 → 4 → 5. Kid 7 out: 5 links to 1.',
            ...round('5', '7', ['3', '6', '2']),
            edges: [step('1', '4'), step('4', '5'), cut('5', '7'), skip('5', '1')],
            strip: outStrip(['3', '6', '2', '7']),
            board: [{ label: 'standing', value: '3 kids', tone: 'teal' }],
          },
          {
            hint: 'cur 5 → 1 → 4. Kid 5 out: 4 links to 1.',
            ...round('4', '5', ['3', '6', '2', '7']),
            edges: [step('5', '1'), step('1', '4'), cut('4', '5'), skip('4', '1')],
            strip: outStrip(['3', '6', '2', '7', '5']),
            board: [{ label: 'standing', value: '2 kids', tone: 'teal' }],
          },
          {
            hint: 'cur 4 → 1 → 4. Kid 1 out: 4’s next is now 4 itself. Stop!',
            ...round('4', '1', ['3', '6', '2', '7', '5']),
            edges: [step('4', '1'), step('1', '4')],
            strip: outStrip(['3', '6', '2', '7', '5', '1']),
            board: [{ label: 'standing', value: 'only 4', tone: 'pink' }],
            say: { text: 'cur.Next == cur → one kid left', tone: 'pink' },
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
        'Kid [[pink|4]] is the last one standing and wins the cookie. The function returns cur.Val = 4.',
        'The kids sat down in the order 3, 6, 2, 7, 5, 1.',
      ],
      note: 'Answer: lastMenStanding(7, 3) = 4.',
      scene: fit({
        ...circle,
        headline: 'Kid 4 wins the cookie',
        frames: [
          {
            hint: 'Six kids sat down; kid 4 is alone in the circle.',
            nodes: { '4': 'done' },
            tones: { '4': 'pink' },
            tags: { '4': 'wins' },
            hide: ['1', '2', '3', '5', '6', '7'],
            strip: outStrip(['3', '6', '2', '7', '5', '1']),
            board: [{ label: 'return', value: '4', tone: 'pink' }],
          },
        ],
      }),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop builds the line of kids and ends with cur on kid n; cur.Next = head closes the circle. The second loop plays the rounds.',
      ],
      note: 'One round costs k − 1 steps, and there are n − 1 rounds.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc lastMenStanding(n, k int) int {\n\tif n == 1 {\n\t\treturn 1\n\t}\n\thead := &ListNode{Val: 1}\n\tcur := head\n\tfor i := 2; i <= n; i++ {\n\t\tcur.Next = &ListNode{Val: i}\n\t\tcur = cur.Next\n\t}\n\tcur.Next = head\n\tfor cur.Next != cur {\n\t\tfor i := 1; i < k; i++ {\n\t\t\tcur = cur.Next\n\t\t}\n\t\tcur.Next = cur.Next.Next\n\t}\n\treturn cur.Val\n}\n',
        notes: [
          {
            match: 'if n == 1 {',
            note: 'one kid: they win straight away',
            tone: 'yellow',
            role: 'guard',
            why: 'A circle of one has nobody to count out.',
          },
          {
            match: 'return 1',
            note: 'kid 1 wins',
            tone: 'yellow',
            role: 'result',
            why: 'The only kid is the last one standing.',
          },
          {
            match: 'head := &ListNode{Val: 1}',
            note: 'kid 1 starts the line',
            tone: 'blue',
            role: 'setup',
            why: 'The counting starts at kid 1, so the circle is built from here.',
          },
          {
            match: 'cur := head',
            note: 'cur: the newest kid',
            tone: 'blue',
            role: 'setup',
            why: 'New kids are linked after cur.',
          },
          {
            match: 'for i := 2; i <= n; i++ {',
            note: 'add kids 2 to n',
            tone: 'blue',
            role: 'loop',
            why: 'One node per kid, in number order.',
          },
          {
            match: 'cur.Next = &ListNode{Val: i}',
            note: 'link kids 1 → 2 → … → n',
            tone: 'blue',
            role: 'push',
            why: "Each kid holds the next kid's hand.",
          },
          {
            match: 'cur = cur.Next',
            note: 'cur moves to the newest kid',
            tone: 'blue',
            role: 'move',
            why: 'After the loop, cur is on kid 7: the kid just before kid 1.',
          },
          {
            match: 'cur.Next = head',
            note: 'n → 1 closes the circle; cur is on n',
            tone: 'blue',
            role: 'move',
            why: 'Counting never falls off the end, and cur on 7 means the first count lands on kid 1.',
          },
          {
            match: 'for cur.Next != cur {',
            note: 'more than one kid standing',
            tone: 'purple',
            role: 'loop',
            why: "When cur's next is cur itself, only one kid is left holding hands with themselves.",
          },
          {
            match: 'for i := 1; i < k; i++ {',
            note: 'count k − 1 steps…',
            tone: 'orange',
            role: 'loop',
            why: 'Stopping one kid early leaves cur on the kid before the one counted 3, who can let go.',
          },
          {
            match: 'cur = cur.Next',
            note: '…one kid at a time',
            tone: 'orange',
            role: 'move',
            why: 'From 7 to 1, then to 2.',
          },
          {
            match: 'cur.Next = cur.Next.Next',
            note: 'grab the next hand: the k-th is out',
            tone: 'green',
            role: 'move',
            why: 'Kid 2 grabs kid 4, so kid 3 is out with no sliding. Next round counts from kid 4.',
          },
          {
            match: 'return cur.Val',
            note: 'the last kid standing',
            tone: 'pink',
            role: 'result',
            why: 'Kids sat down 3, 6, 2, 7, 5, 1, so kid 4 wins the cookie.',
          },
        ],
        cost: {
          time: 'n − 1 rounds of k − 1 steps → O(n · k)',
          space: 'one node per kid → O(n)',
        },
      },
    },
  ],
};

export default spec;
