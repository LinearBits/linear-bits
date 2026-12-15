import type { ArrayScene, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: newLoadBalancer([Ana, Ben, Cal]), then nextServer ×4, addServer(Dev),
 * nextServer, removeServer(Ana), nextServer, removeServer(Dev).
 * From the catalog solution — (line, index) after each call:
 *   Ana [ABC,1] · Ben [ABC,2] · Cal [ABC,0] · Ana [ABC,1] · add [ABCD,1] ·
 *   Ben [ABCD,2] · remove Ana [BCD,1] · Cal [BCD,2] · remove Dev [BC,0].
 * Handed out: Ana, Ben, Cal, Ana, Ben, Cal. Next up at the end: Ben.
 * The trap: remove Ana but leave index at 2 → [B C D] points at Dev, Cal skipped.
 */

const _ = '';

type Frame = ArrayScene['frames'][number];

const finger = (at: number, tone: 'pink' | 'green' | 'red' = 'pink', label = 'next') =>
  [{ at, label, tone }] satisfies Frame['pointers'];

const gaveTo = (...names: string[]) => ({ label: 'gave to', items: names });

const circle: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'Ana', x: 50, y: 6 },
    { id: 'Ben', x: 84, y: 88 },
    { id: 'Cal', x: 16, y: 88 },
  ],
  edges: [
    { from: 'Ana', to: 'Ben' },
    { from: 'Ben', to: 'Cal' },
    { from: 'Cal', to: 'Ana' },
  ],
};

const seats = { Ana: '0', Ben: '1', Cal: '2' };

const spec: ScribbleSpec = {
  itemId: 'prep-design-load-balancer',
  title: 'How the Load Balancer works',
  kicker: 'A teacher, a line of class helpers, and a finger that goes round and round',
  steps: [
    {
      id: 'story',
      label: 'The class helpers',
      title: 'Sharing out the jobs fairly',
      tone: 'teal',
      body: [
        'A teacher keeps getting little jobs: water the plants, feed the fish, wipe the board… Three helpers stand in a line: Ana, Ben and Cal.',
        'Each new job goes to the [[pink|next helper in turn]], round and round, so nobody gets all the work. Helpers can join the line, or go home.',
      ],
      note: 'In computers the helpers are **servers** (computers that do jobs) and the teacher is the **load balancer**.',
      scene: {
        kind: 'story',
        headline: 'Whose turn is the next job?',
        props: [
          { icon: 'box', label: 'Jobs', sub: 'one at a time', tone: 'orange' },
          { icon: 'person', label: 'Teacher', sub: 'hands them out', tone: 'pink' },
          { icon: 'person', label: 'Helpers', sub: 'Ana, Ben, Cal', tone: 'blue', badge: '3' },
          { icon: 'server', label: 'In a computer', sub: 'helper = server', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'new job', tone: 'faint' },
          { from: 1, to: 2, label: 'next in turn', tone: 'faint' },
          { from: 2, to: 3, label: 'same idea', tone: 'faint', dashed: true },
        ],
        footer: 'Ana, Ben, Cal, Ana, Ben, Cal… round and round.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The teacher has three buttons',
      tone: 'blue',
      body: [
        '[[pink|nextServer()]] says whose turn it is, then moves on. [[green|addServer(name)]] puts a new helper at the back of the line. [[orange|removeServer(name)]] sends a helper home.',
        'One promise: when someone goes home, **nobody else skips a turn**.',
      ],
      note: 'The teacher keeps a finger on whoever is next. In the code that finger is called index.',
      scene: {
        kind: 'cards',
        headline: 'One button hands out, two change the line',
        cards: [
          {
            title: 'nextServer',
            lines: ['whose turn?', 'name them,', 'finger moves on'],
            tone: 'pink',
            icon: 'server',
          },
          {
            title: 'addServer',
            lines: ['new helper?', 'add at back', 'already in? skip'],
            tone: 'green',
            icon: 'person',
          },
          {
            title: 'removeServer',
            lines: ['one leaves,', 'gap closes', 'nobody skips a go'],
            tone: 'orange',
            icon: 'door',
          },
        ],
        footer: 'An empty line? nextServer has nobody to name.',
      },
    },
    {
      id: 'tempting',
      label: 'Who gets the job?',
      title: 'Three ways to pick a helper',
      tone: 'pink',
      body: [
        'Giving every job to the first helper is easy, but then Ana does all the work. Picking at random can give Ben three jobs in a row.',
        'Taking turns is fair: each helper gets one job, then the turn moves on. It’s called **round robin**.',
      ],
      note: 'Round robin: go round the circle, one each, again and again.',
      scene: {
        kind: 'cards',
        headline: 'Fair, or not fair?',
        cards: [
          {
            title: 'Always Ana',
            lines: ['Ana, Ana…', 'others rest', 'Ana is worn out'],
            value: 'unfair',
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Pick randomly',
            lines: ['Ben, Ben,', 'Ben again?', 'luck isn’t fair'],
            value: 'lumpy',
            tone: 'orange',
            icon: 'dice',
          },
          {
            title: 'Take turns',
            lines: ['Ana, Ben,', 'Cal, Ana…', 'one job each'],
            value: 'fair',
            tone: 'green',
            icon: 'server',
            wins: true,
          },
        ],
        footer: 'Taking turns in a circle is called round robin.',
      },
    },
    {
      id: 'circle',
      label: 'Round and round',
      title: 'The line is really a circle',
      tone: 'purple',
      body: [
        'Number the seats: Ana 0, Ben 1, Cal 2. After each job the finger moves one seat on: index + 1.',
        'After Cal (seat 2) there is no seat 3, so the finger goes back to 0. With 3 helpers the code writes [[pink|(index + 1) % 3]]. % means “the leftover after dividing”, and 3 % 3 = 0.',
      ],
      note: '% (modulo) turns a line into a circle: 0, 1, 2, 0, 1, 2…',
      scene: {
        ...circle,
        headline: 'The tags are seat numbers',
        frames: [
          {
            hint: 'The finger is on seat 0: Ana gets the next job.',
            nodes: { Ana: 'current' },
            tones: { Ana: 'pink' },
            tags: seats,
            board: [{ label: 'index', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Job handed out. 0 + 1 = 1: the finger moves to Ben.',
            nodes: { Ben: 'current' },
            tones: { Ben: 'pink' },
            tags: seats,
            edges: [{ from: 'Ana', to: 'Ben', tone: 'pink', style: 'bold' }],
            board: [{ label: 'index', value: '0 + 1 = 1', tone: 'pink' }],
          },
          {
            hint: '1 + 1 = 2: the finger moves to Cal.',
            nodes: { Cal: 'current' },
            tones: { Cal: 'pink' },
            tags: seats,
            edges: [{ from: 'Ben', to: 'Cal', tone: 'pink', style: 'bold' }],
            board: [{ label: 'index', value: '1 + 1 = 2', tone: 'pink' }],
          },
          {
            hint: 'After Cal: (2 + 1) % 3 = 0. The finger is back on Ana!',
            nodes: { Ana: 'current' },
            tones: { Ana: 'pink' },
            tags: seats,
            edges: [{ from: 'Cal', to: 'Ana', tone: 'pink', style: 'bold' }],
            board: [{ label: 'index', value: '(2+1) % 3 = 0', tone: 'pink' }],
            say: { text: '% 3 turns 3 back into 0', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'walk-round',
      label: 'Round one',
      title: 'Five jobs and a new helper',
      tone: 'green',
      body: [
        'Press play. Each frame is one button. The [[pink|next]] arrow is the teacher’s finger, and the number under each box is the seat.',
        'The “gave to” list at the bottom keeps track of who got each job.',
      ],
      note: 'When Dev joins, the finger does not move: he waits at the back for his turn.',
      scene: {
        kind: 'array',
        headline: 'newLoadBalancer([Ana, Ben, Cal])',
        rows: [{ label: 'line', values: ['Ana', 'Ben', 'Cal', _] }],
        frames: [
          {
            hint: 'nextServer(): the finger is on Ana, so Ana gets the job. The finger moves to seat 1.',
            pointers: finger(1),
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'pink' }],
            strip: gaveTo('Ana'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Ana', tone: 'green' },
              { label: 'index', value: '0 → 1' },
            ],
          },
          {
            hint: 'nextServer(): Ben gets the job. The finger moves to seat 2.',
            pointers: finger(2),
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            hops: [{ from: 1, to: 2, tone: 'pink' }],
            strip: gaveTo('Ana', 'Ben'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Ben', tone: 'green' },
              { label: 'index', value: '1 → 2' },
            ],
          },
          {
            hint: 'nextServer(): Cal gets the job. (2 + 1) % 3 = 0: the finger wraps back to Ana.',
            pointers: finger(0),
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            hops: [{ from: 2, to: 0, tone: 'pink', label: 'wrap' }],
            strip: gaveTo('Ana', 'Ben', 'Cal'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Cal', tone: 'green' },
              { label: 'index', value: '2 → 0' },
            ],
          },
          {
            hint: 'nextServer(): Ana again. Round two has begun. The finger moves to seat 1.',
            pointers: finger(1),
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'pink' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Ana', tone: 'green' },
              { label: 'index', value: '0 → 1' },
            ],
          },
          {
            hint: 'addServer(Dev): Dev joins at the back, in seat 3. The finger stays: Ben is next.',
            values: [['Ana', 'Ben', 'Cal', 'Dev']],
            pointers: finger(1),
            marks: [{ from: 3, tone: 'green', style: 'fill' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana'),
            board: [
              { label: 'call', value: 'addServer(Dev)', tone: 'green' },
              { label: 'index', value: '1, unchanged' },
            ],
          },
          {
            hint: 'nextServer(): Ben gets the job. The finger moves to seat 2: Cal is next.',
            pointers: finger(2),
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            hops: [{ from: 1, to: 2, tone: 'pink' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Ben', tone: 'green' },
              { label: 'index', value: '1 → 2' },
            ],
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'The skipped turn',
      title: 'The skipped-turn trap',
      tone: 'red',
      body: [
        'Now Ana goes home. Everyone behind her slides one seat left to close the gap.',
        'The classic mistake: leave the finger where it was. It now points at Dev, and [[red|Cal is skipped]]! The fix: Ana sat **before** the finger, so the finger slides back one seat too.',
      ],
      note: 'Leaves before the finger → finger back one. Leaves under it → finger stays; the next helper slides in. Past the end → seat 0.',
      scene: {
        kind: 'array',
        headline: 'Ana goes home while Cal is next',
        rows: [{ label: 'line', values: ['Ana', 'Ben', 'Cal', 'Dev'] }],
        frames: [
          {
            hint: 'Ana sits in seat 0, before the finger. Cal, in seat 2, is next.',
            pointers: finger(2),
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            say: { text: 'Ana is going home', tone: 'orange' },
          },
          {
            hint: 'Everyone slides left. A finger left on seat 2 now points at Dev!',
            fresh: true,
            values: [['Ben', 'Cal', 'Dev', _]],
            pointers: finger(2, 'red', 'oops'),
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            say: { text: 'Cal never gets his turn!', tone: 'red' },
          },
          {
            hint: 'The fix: Ana was before the finger, so the finger slides back one. Cal is next.',
            pointers: finger(1, 'green'),
            hops: [{ from: 2, to: 1, tone: 'green', label: 'back 1' }],
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            say: { text: 'nobody skips a turn', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-leave',
      label: 'Going home',
      title: 'Two helpers go home',
      tone: 'orange',
      body: [
        'We carry on from round one: Ana, Ben, Cal, Dev in the line, and Cal is next.',
        'Watch the [[pink|next]] finger each time someone leaves. Dev leaves while the finger is **on** him: it stays on seat 2, but there is no seat 2 any more, so it goes back to seat 0.',
      ],
      note: 'Dev joined late and left before his turn came round, so he never got a job.',
      scene: {
        kind: 'array',
        headline: 'Carrying on: Cal is next',
        rows: [{ label: 'line', values: ['Ana', 'Ben', 'Cal', 'Dev'] }],
        frames: [
          {
            hint: 'removeServer(Ana): everyone slides left, and so does the finger. Cal is still next.',
            fresh: true,
            values: [['Ben', 'Cal', 'Dev', _]],
            pointers: finger(1),
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben'),
            board: [
              { label: 'call', value: 'removeServer(Ana)', tone: 'orange' },
              { label: 'index', value: '2 → 1' },
            ],
          },
          {
            hint: 'nextServer(): Cal gets his job. The finger moves to seat 2: Dev.',
            pointers: finger(2),
            marks: [{ from: 1, tone: 'green', style: 'ring' }],
            hops: [{ from: 1, to: 2, tone: 'pink' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben', 'Cal'),
            board: [
              { label: 'call', value: 'nextServer()', tone: 'pink' },
              { label: 'gives', value: 'Cal', tone: 'green' },
              { label: 'index', value: '1 → 2' },
            ],
          },
          {
            hint: 'removeServer(Dev): the finger was on Dev, so it stays on 2. No seat 2 now: back to 0.',
            fresh: true,
            values: [['Ben', 'Cal', _, _]],
            pointers: finger(0),
            hops: [{ from: 2, to: 0, tone: 'pink', label: 'wrap' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben', 'Cal'),
            board: [
              { label: 'call', value: 'removeServer(Dev)', tone: 'orange' },
              { label: 'index', value: '2 → 0' },
            ],
            say: { text: 'Ben is next: round and round', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Who got the jobs',
      title: 'Six jobs, shared fairly',
      tone: 'pink',
      body: [
        'nextServer was pressed six times and named Ana, Ben, Cal, Ana, Ben, Cal.',
        'Ana, Ben and Cal got two jobs each. When Ana left, Cal still got his turn. Ben is next in line.',
      ],
      note: 'Handed out: Ana, Ben, Cal, Ana, Ben, Cal.',
      scene: {
        kind: 'array',
        headline: 'Who got each job, in order',
        showIndex: false,
        rows: [{ label: 'gave to', values: ['Ana', 'Ben', 'Cal', 'Ana', 'Ben', 'Cal'] }],
        frames: [
          {
            hint: 'Ana, Ben, Cal, then Ana, Ben, Cal again: nobody was skipped.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'bracket' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'Ana', value: '2 jobs', tone: 'blue' },
              { label: 'Ben', value: '2 jobs', tone: 'blue' },
              { label: 'Cal', value: '2 jobs', tone: 'blue' },
              { label: 'next up', value: 'Ben', tone: 'pink' },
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
        'The line is a Go slice of names, and the finger is index. nextServer is instant; adding and removing walk along the line to look for a name.',
      ],
      note: 'nextServer also says false when the line is empty: nobody to give the job to.',
      scene: {
        kind: 'code',
        code: 'type loadBalancer struct {\n\tservers []string\n\tindex   int\n}\n\nfunc newLoadBalancer(servers []string) *loadBalancer {\n\treturn &loadBalancer{servers: append([]string(nil), servers...)}\n}\n\nfunc (lb *loadBalancer) nextServer() (string, bool) {\n\tif len(lb.servers) == 0 {\n\t\treturn "", false\n\t}\n\tserver := lb.servers[lb.index]\n\tlb.index = (lb.index + 1) % len(lb.servers)\n\treturn server, true\n}\n\nfunc (lb *loadBalancer) addServer(server string) {\n\tfor _, s := range lb.servers {\n\t\tif s == server {\n\t\t\treturn\n\t\t}\n\t}\n\tlb.servers = append(lb.servers, server)\n}\n\nfunc (lb *loadBalancer) removeServer(server string) {\n\tfor i, s := range lb.servers {\n\t\tif s == server {\n\t\t\tlb.servers = append(lb.servers[:i], lb.servers[i+1:]...)\n\t\t\tif i < lb.index {\n\t\t\t\tlb.index--\n\t\t\t}\n\t\t\tif lb.index >= len(lb.servers) {\n\t\t\t\tlb.index = 0\n\t\t\t}\n\t\t\treturn\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'servers []string',
            note: 'the line of helpers, seat 0 first',
            tone: 'blue',
            role: 'setup',
            why: 'Helpers take turns in seat order, so the line order is the turn order.',
          },
          {
            match: 'index   int',
            note: 'the finger: whose turn is next',
            tone: 'pink',
            role: 'setup',
            why: 'Remembering the next seat is what makes the sharing fair.',
          },
          {
            match: 'return &loadBalancer{',
            note: 'copy the line; the finger starts at seat 0',
            tone: 'blue',
            role: 'result',
            why: 'A copy means later adds and removes never change the caller’s list.',
          },
          {
            match: 'if len(lb.servers) == 0 {',
            note: 'nobody in the line at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no helpers, there is no one to give the job to.',
          },
          {
            match: 'return "", false',
            note: 'no helper to hand out',
            tone: 'red',
            role: 'result',
            why: 'false tells the caller the job could not be given.',
          },
          {
            match: 'server := lb.servers[lb.index]',
            note: 'the helper under the finger gets the job',
            tone: 'green',
            role: 'lookup',
            why: 'The first call finds Ana in seat 0.',
          },
          {
            match: 'lb.index = (lb.index + 1) % len(lb.servers)',
            note: 'one seat on; after the last, back to 0',
            tone: 'pink',
            role: 'move',
            why: 'After Cal, (2 + 1) % 3 = 0, so the finger wraps back to Ana.',
          },
          {
            match: 'return server, true',
            note: 'hand out that helper',
            tone: 'green',
            role: 'result',
            why: 'Six calls give Ana, Ben, Cal, Ana, Ben, Cal.',
          },
          {
            match: 'for _, s := range lb.servers {',
            note: 'look along the line',
            tone: 'green',
            role: 'loop',
            why: 'Each helper must appear only once, or they would get extra turns.',
          },
          {
            match: 'if s == server {',
            note: 'already in the line? don’t add twice',
            tone: 'green',
            role: 'compare',
            why: 'A duplicate seat would give that helper two turns per round.',
          },
          {
            match: 'return',
            note: 'already here: change nothing',
            tone: 'green',
            role: 'guard',
            why: 'The line stays as it is.',
          },
          {
            match: 'lb.servers = append(lb.servers, server)',
            note: 'a new helper joins at the back',
            tone: 'green',
            role: 'push',
            why: 'Dev joins in seat 3; the finger stays on Ben, so nobody loses a turn.',
          },
          {
            match: 'for i, s := range lb.servers {',
            note: 'find the helper going home',
            tone: 'orange',
            role: 'loop',
            why: 'We need their seat number to fix the finger.',
          },
          {
            match: 'if s == server {',
            note: 'is this the one?',
            tone: 'orange',
            role: 'compare',
            why: 'Only the named helper leaves.',
          },
          {
            match: 'lb.servers = append(lb.servers[:i], lb.servers[i+1:]...)',
            note: 'everyone behind slides one seat left',
            tone: 'orange',
            role: 'store',
            why: 'The line closes the gap so turns keep going in order.',
          },
          {
            match: 'if i < lb.index {',
            note: 'did they sit before the finger?',
            tone: 'orange',
            role: 'compare',
            why: 'Ana sat before the finger, so everyone the finger points at slid left one.',
          },
          {
            match: 'lb.index--',
            note: 'finger slides back one: nobody skips',
            tone: 'green',
            role: 'move',
            why: 'Without this the finger would land on Dev and Cal would lose his turn.',
          },
          {
            match: 'if lb.index >= len(lb.servers) {',
            note: 'finger past the end? back to seat 0',
            tone: 'pink',
            role: 'guard',
            why: 'Removing Dev from seat 2 leaves no seat 2, so the finger wraps to Ben.',
          },
          {
            match: 'lb.index = 0',
            note: 'start again at the front',
            tone: 'pink',
            role: 'update',
            why: 'Ben is next at the end of the story.',
          },
          {
            match: 'return',
            note: 'done: only one can leave',
            tone: 'orange',
            role: 'guard',
            why: 'Each helper is in the line once, so we stop after removing them.',
          },
        ],
        cost: {
          time: 'nextServer O(1); add and remove search the line → O(n)',
          space: 'one name per helper in the line → O(n)',
        },
      },
    },
  ],
};

export default spec;
