import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): newLoadBalancer([Ana, Ben, Cal]), then
 * nextServer ×4, addServer(Dev), nextServer, removeServer(Ana), nextServer,
 * removeServer(Dev). Rotating server queue, from the Go run (queue · served):
 *   new [Ana Ben Cal]·0 · Ana [Ben Cal Ana]·1 · Ben [Cal Ana Ben]·2 ·
 *   Cal [Ana Ben Cal]·0 · Ana [Ben Cal Ana]·1 · add Dev at 3−1 = 2 [Ben Cal Dev Ana]·1 ·
 *   Ben [Cal Dev Ana Ben]·2 · remove Ana (index 2 ≥ 4−2 → served 1) [Cal Dev Ben]·1 ·
 *   Cal [Dev Ben Cal]·2 · remove Dev (index 0 < 3−2) [Ben Cal]·2 → 2 ≥ 2 → served 0.
 * Handed out: Ana, Ben, Cal, Ana, Ben, Cal. Next up at the end: Ben.
 * The trap: add Dev at the very back → [Ben Cal Ana Dev], Ana works again before Dev.
 */

const _ = '';

type Marks = NonNullable<ArrayFrame['marks']>;

/** The queue padded to 4 boxes, with the served group at the back ticked. */
function queue(names: string[], served: number): Pick<ArrayFrame, 'values' | 'marks' | 'pointers'> {
  const values = [...names, _, _, _, _].slice(0, 4);
  const marks: Marks =
    served > 0
      ? [{ from: names.length - served, to: names.length - 1, tone: 'green', style: 'done' }]
      : [];
  const pointers: ArrayFrame['pointers'] = names.length
    ? [{ at: 0, label: 'next', tone: 'pink' }]
    : [];
  return { values: [values], marks, pointers };
}

const gaveTo = (...names: string[]) => ({ label: 'gave to', items: names });

const next = (name: string, served: string) => [
  { label: 'call', value: 'nextServer()', tone: 'pink' as const },
  { label: 'gives', value: name, tone: 'green' as const },
  { label: 'served', value: served, tone: 'green' as const },
];

const toBack = (last: number) => [{ from: 0, to: last, tone: 'pink' as const, label: 'to back' }];

const spec: ScribbleSpec = {
  itemId: 'prep-design-load-balancer',
  solution: {
    approachId: 'rotating-server-queue',
    label: 'Rotating server queue',
    file: 'variants/rotating-server-queue.go',
  },
  title: 'Load Balancer as a rotating queue',
  kicker: 'Whoever is at the front does the job, then walks to the back of the queue',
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
        footer: 'This time: the helper who just worked walks to the back.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The teacher has three buttons',
      tone: 'blue',
      body: [
        '[[pink|nextServer()]] says whose turn it is, then moves on. [[green|addServer(name)]] puts a new helper at the end of the list. [[orange|removeServer(name)]] sends a helper home.',
        'One promise: when someone goes home, **nobody else skips a turn**.',
      ],
      note: 'The turns must come out exactly as if the teacher walked along the list, round and round.',
      scene: {
        kind: 'cards',
        headline: 'One button hands out, two change the line',
        cards: [
          {
            title: 'nextServer',
            lines: ['whose turn?', 'name them,', 'then move on'],
            tone: 'pink',
            icon: 'server',
          },
          {
            title: 'addServer',
            lines: ['new helper?', 'end of the list', 'already in? skip'],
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
      id: 'another-way',
      label: 'Another way',
      title: 'A finger, or a moving queue?',
      tone: 'pink',
      body: [
        'The main way keeps the list still and moves a [[pink|finger]] along it, wrapping from the last seat back to seat 0.',
        'This way has no finger. The helper at the [[green|front of the queue]] gets the job and walks to the back. To place newcomers right, it counts how many at the back have [[green|served]] this lap.',
      ],
      note: 'Both hand out jobs in O(1). Both scan the line to add or remove a helper: O(n).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to take turns',
        cards: [
          {
            title: 'Finger on a list',
            lines: ['the list stays still', 'a finger points at next', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'server',
          },
          {
            title: 'Rotating queue',
            lines: ['front helper does the job', 'then walks to the back', 'served: who had a go'],
            value: 'O(1)',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Here we follow the rotating queue.',
      },
    },
    {
      id: 'key-idea',
      label: 'Front to back',
      title: 'Serve the front, walk to the back',
      tone: 'orange',
      body: [
        'The queue is in serving order: box 0 is whose turn it is. After a job, that helper walks to the back, so everyone else moves up one.',
        'The [[green|served]] count says how many at the back already had a go this lap (ticked). When all of them have, the lap is over and it drops back to 0.',
      ],
      note: 'served = (served + 1) % helpers. The % turns 3 back into 0 at the end of a lap.',
      scene: {
        kind: 'array',
        headline: 'newLoadBalancer([Ana, Ben, Cal])',
        rows: [{ label: 'queue', values: ['Ana', 'Ben', 'Cal', _] }],
        frames: [
          {
            hint: 'The queue starts as the list: Ana is at the front, so the next job is hers.',
            ...queue(['Ana', 'Ben', 'Cal'], 0),
            board: [{ label: 'served', value: '0', tone: 'green' }],
          },
          {
            hint: 'Ana does a job and walks to the back. Ben and Cal move up. Ana is ticked: served.',
            ...queue(['Ben', 'Cal', 'Ana'], 1),
            fresh: true,
            hops: toBack(2),
            board: [{ label: 'served', value: '0 + 1 = 1', tone: 'green' }],
          },
          {
            hint: 'Ben next: he walks to the back too. Two at the back have served this lap.',
            ...queue(['Cal', 'Ana', 'Ben'], 2),
            fresh: true,
            hops: toBack(2),
            board: [{ label: 'served', value: '1 + 1 = 2', tone: 'green' }],
          },
          {
            hint: 'Cal next. Now all three have served: (2 + 1) % 3 = 0. A new lap, Ana at the front.',
            ...queue(['Ana', 'Ben', 'Cal'], 0),
            fresh: true,
            hops: toBack(2),
            board: [{ label: 'served', value: '(2 + 1) % 3 = 0', tone: 'green' }],
            say: { text: 'back to the start: Ana, Ben, Cal', tone: 'pink' },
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
        'Press play. Each frame is one button. The [[pink|next]] arrow is always on box 0, and the [[green|ticked]] helpers at the back have served this lap.',
        'The “gave to” list at the bottom keeps track of who got each job.',
      ],
      note: 'Dev joins after the helpers still due this lap and before Ana, who has served.',
      scene: {
        kind: 'array',
        headline: 'newLoadBalancer([Ana, Ben, Cal])',
        rows: [{ label: 'queue', values: ['Ana', 'Ben', 'Cal', _] }],
        frames: [
          {
            hint: 'nextServer(): Ana is at the front, so Ana gets the job and walks to the back.',
            ...queue(['Ben', 'Cal', 'Ana'], 1),
            fresh: true,
            hops: toBack(2),
            strip: gaveTo('Ana'),
            board: next('Ana', '1'),
          },
          {
            hint: 'nextServer(): Ben gets the job and walks to the back.',
            ...queue(['Cal', 'Ana', 'Ben'], 2),
            fresh: true,
            hops: toBack(2),
            strip: gaveTo('Ana', 'Ben'),
            board: next('Ben', '2'),
          },
          {
            hint: 'nextServer(): Cal gets the job. All three have served: (2 + 1) % 3 = 0, a new lap.',
            ...queue(['Ana', 'Ben', 'Cal'], 0),
            fresh: true,
            hops: toBack(2),
            strip: gaveTo('Ana', 'Ben', 'Cal'),
            board: next('Cal', '(2 + 1) % 3 = 0'),
          },
          {
            hint: 'nextServer(): Ana again. Round two has begun.',
            ...queue(['Ben', 'Cal', 'Ana'], 1),
            fresh: true,
            hops: toBack(2),
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana'),
            board: next('Ana', '1'),
          },
          {
            hint: 'addServer(Dev): 3 helpers, 1 has served, so Dev steps in at box 3 − 1 = 2, before Ana.',
            ...queue(['Ben', 'Cal', 'Dev', 'Ana'], 1),
            fresh: true,
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana'),
            board: [
              { label: 'call', value: 'addServer(Dev)', tone: 'green' },
              { label: 'at', value: '3 − 1 = 2', tone: 'green' },
              { label: 'served', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'nextServer(): Ben gets the job and walks to the back. Cal is next, then Dev.',
            ...queue(['Cal', 'Dev', 'Ana', 'Ben'], 2),
            fresh: true,
            hops: toBack(3),
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben'),
            board: next('Ben', '2'),
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'Where Dev stands',
      title: 'Why not just join at the back?',
      tone: 'red',
      body: [
        'When Dev joins, the list is Ana, Ben, Cal, Dev and Ben is due. Walking the list, the turns go Ben, Cal, **Dev**, then Ana.',
        'If Dev simply joined the back of the queue, [[red|Ana would work again before Dev’s first turn]]. The served count tells us where the list really ends: just before the ticked helpers.',
      ],
      note: 'Ticked helpers at the back are really the start of the list, ready for the next lap.',
      scene: {
        kind: 'array',
        headline: 'Dev arrives while Ben is next',
        rows: [{ label: 'queue', values: ['Ben', 'Cal', 'Ana', _] }],
        frames: [
          {
            hint: 'Ben and Cal are still due this lap. Ana, at the back, has served.',
            ...queue(['Ben', 'Cal', 'Ana'], 1),
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'green', style: 'done' },
            ],
            say: { text: 'Dev wants to join', tone: 'orange' },
          },
          {
            hint: 'Wrong: Dev at the very back. The turns would go Ben, Cal, Ana, Dev.',
            ...queue(['Ben', 'Cal', 'Ana', 'Dev'], 0),
            fresh: true,
            marks: [
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            say: { text: 'Ana gets a second job before Dev gets one!', tone: 'red' },
          },
          {
            hint: 'Right: Dev steps in after the 2 helpers still due, at box 3 − 1 = 2.',
            ...queue(['Ben', 'Cal', 'Dev', 'Ana'], 1),
            fresh: true,
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            say: { text: 'Ben, Cal, Dev, Ana — just like the list', tone: 'green' },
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
        'We carry on from round one: the queue is Cal, Dev, Ana, Ben, and Ana and Ben have served.',
        'When a [[green|ticked]] helper leaves, served goes down by one. When a helper still due leaves, served stays. If everyone left has served, the lap is over: served goes back to 0.',
      ],
      note: 'Dev joined late and left before his turn came round, so he never got a job.',
      scene: {
        kind: 'array',
        headline: 'Carrying on: Cal is at the front',
        rows: [{ label: 'queue', values: ['Cal', 'Dev', 'Ana', 'Ben'] }],
        frames: [
          {
            hint: 'Where we left off: Cal is next. Ana and Ben, at the back, have served this lap.',
            ...queue(['Cal', 'Dev', 'Ana', 'Ben'], 2),
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben'),
            board: [{ label: 'served', value: '2', tone: 'green' }],
          },
          {
            hint: 'removeServer(Ana): she is in the ticked group, so served = 2 − 1 = 1. Ben slides up.',
            ...queue(['Cal', 'Dev', 'Ben'], 1),
            hops: [{ from: 3, to: 2, tone: 'orange', label: 'slide' }],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben'),
            board: [
              { label: 'call', value: 'removeServer(Ana)', tone: 'orange' },
              { label: 'served', value: '2 − 1 = 1', tone: 'green' },
            ],
          },
          {
            hint: 'nextServer(): Cal gets his job and walks to the back. Dev is at the front now.',
            ...queue(['Dev', 'Ben', 'Cal'], 2),
            fresh: true,
            hops: toBack(2),
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben', 'Cal'),
            board: next('Cal', '2'),
          },
          {
            hint: 'removeServer(Dev): he was still due, so served stays 2. But only 2 are left: back to 0.',
            ...queue(['Ben', 'Cal'], 0),
            hops: [
              { from: 1, to: 0, tone: 'orange', label: 'slide' },
              { from: 2, to: 1, tone: 'orange', label: 'slide' },
            ],
            strip: gaveTo('Ana', 'Ben', 'Cal', 'Ana', 'Ben', 'Cal'),
            board: [
              { label: 'call', value: 'removeServer(Dev)', tone: 'orange' },
              { label: 'served', value: '2 of 2 → 0', tone: 'green' },
            ],
            say: { text: 'Ben is next: a new lap', tone: 'green' },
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
        'nextServer was pressed six times and named Ana, Ben, Cal, Ana, Ben, Cal — exactly what the finger on the list gives.',
        'Ana, Ben and Cal got two jobs each. When Ana left, Cal still got his turn. Ben is at the front: next in line.',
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
        'queue is the line in serving order and served is the ticked group at its back. nextServer moves the front helper to the back; add and remove walk along the queue.',
      ],
      note: 'append(queue[1:], server) sometimes copies the whole queue to a new home, so nextServer is O(1) on average, not every single time.',
      scene: {
        kind: 'code',
        code: 'type loadBalancer struct {\n\t// queue lists the servers in serving order, starting with the one due next.\n\tqueue []string\n\t// served counts the servers at the back of the queue already handed out\n\t// this lap; they sit at the start of the server list.\n\tserved int\n}\n\nfunc newLoadBalancer(servers []string) *loadBalancer {\n\treturn &loadBalancer{queue: append([]string(nil), servers...)}\n}\n\nfunc (lb *loadBalancer) nextServer() (string, bool) {\n\tif len(lb.queue) == 0 {\n\t\treturn "", false\n\t}\n\tserver := lb.queue[0]\n\tlb.queue = append(lb.queue[1:], server)\n\tlb.served = (lb.served + 1) % len(lb.queue)\n\treturn server, true\n}\n\nfunc (lb *loadBalancer) addServer(server string) {\n\tfor _, existing := range lb.queue {\n\t\tif existing == server {\n\t\t\treturn\n\t\t}\n\t}\n\t// A new server joins the end of the list: after the servers still due\n\t// this lap and before the ones already served.\n\tat := len(lb.queue) - lb.served\n\tlb.queue = append(lb.queue, "")\n\tcopy(lb.queue[at+1:], lb.queue[at:])\n\tlb.queue[at] = server\n}\n\nfunc (lb *loadBalancer) removeServer(server string) {\n\tfor index, existing := range lb.queue {\n\t\tif existing != server {\n\t\t\tcontinue\n\t\t}\n\t\tif index >= len(lb.queue)-lb.served {\n\t\t\tlb.served--\n\t\t}\n\t\tcopy(lb.queue[index:], lb.queue[index+1:])\n\t\tlb.queue = lb.queue[:len(lb.queue)-1]\n\t\tif lb.served >= len(lb.queue) {\n\t\t\tlb.served = 0\n\t\t}\n\t\treturn\n\t}\n}\n',
        notes: [
          {
            match: 'queue []string',
            note: 'the queue: box 0 is whose turn it is',
            tone: 'pink',
            role: 'setup',
            why: 'With the list itself in serving order, no finger is needed — whoever is in front is next.',
          },
          {
            match: 'served int',
            note: 'the ticked helpers at the back',
            tone: 'green',
            role: 'setup',
            why: 'Counting who already served this lap tells where the real list ends, so newcomers join in the right place.',
          },
          {
            match: 'return &loadBalancer{queue: append([]string(nil), servers...)}',
            note: 'copy the list; served starts at 0',
            tone: 'blue',
            role: 'result',
            why: 'At the start nobody has served, so the queue is just the list in its own order.',
          },
          {
            match: 'if len(lb.queue) == 0 {',
            note: 'nobody in the queue at all?',
            tone: 'red',
            role: 'guard',
            why: 'With no helpers there is no front to read: queue[0] on an empty queue would crash.',
          },
          {
            match: 'return "", false',
            note: 'gives: nobody',
            tone: 'red',
            role: 'result',
            why: 'false tells the teacher no helper is available.',
          },
          {
            match: 'server := lb.queue[0]',
            note: 'the front helper gets the job',
            tone: 'green',
            role: 'lookup',
            why: 'Box 0 is always whose turn it is, so finding the helper is one look.',
          },
          {
            match: 'lb.queue = append(lb.queue[1:], server)',
            note: '…and walks to the back',
            tone: 'pink',
            role: 'move',
            why: 'Walking to the back moves everyone else up one — the queue turns instead of a finger moving.',
          },
          {
            match: 'lb.served = (lb.served + 1) % len(lb.queue)',
            note: 'one more ticked; full lap → 0',
            tone: 'green',
            role: 'update',
            why: 'When everyone has served, the lap is over and the count drops back to 0.',
          },
          {
            match: 'return server, true',
            note: 'gives: whose turn it was',
            tone: 'green',
            role: 'result',
            why: 'Ana, Ben, Cal, Ana… — the same turns the finger on the list gives.',
          },
          {
            match: 'for _, existing := range lb.queue {',
            note: 'look through the queue',
            tone: 'green',
            role: 'loop',
            why: 'The queue has no map, so checking for a repeat means reading every name.',
          },
          {
            match: 'if existing == server {',
            note: "already in? don't add twice",
            tone: 'green',
            role: 'compare',
            why: 'A helper in the queue twice would get two turns per lap.',
          },
          {
            match: 'return',
            note: 'nothing to add',
            tone: 'green',
            role: 'guard',
            why: 'The queue stays as it is.',
          },
          {
            match: 'at := len(lb.queue) - lb.served',
            note: 'after the helpers still due',
            tone: 'green',
            role: 'setup',
            why: 'The list really ends just before the ticked helpers, so Dev steps in there, not at the very back.',
          },
          {
            match: 'lb.queue = append(lb.queue, "")',
            note: 'one more box at the end',
            tone: 'orange',
            role: 'push',
            why: 'The queue grows so the ticked helpers have room to step back.',
          },
          {
            match: 'copy(lb.queue[at+1:], lb.queue[at:])',
            note: 'ticked helpers step back one box',
            tone: 'orange',
            role: 'move',
            why: "Joining the plain back would let Ana work again before Dev's first turn; this keeps turns fair.",
          },
          {
            match: 'lb.queue[at] = server',
            note: 'the newcomer steps in',
            tone: 'green',
            role: 'store',
            why: 'Dev is now due after Cal and before Ana — exactly where the list puts him.',
          },
          {
            match: 'for index, existing := range lb.queue {',
            note: 'find the helper going home',
            tone: 'orange',
            role: 'loop',
            why: 'Without a map, finding a name means walking the queue.',
          },
          {
            match: 'if existing != server {',
            note: 'not this one?',
            tone: 'orange',
            role: 'compare',
            why: 'Only the named helper leaves.',
          },
          {
            match: 'continue',
            note: 'keep looking',
            tone: 'orange',
            role: 'move',
            why: 'Move on to the next box.',
          },
          {
            match: 'if index >= len(lb.queue)-lb.served {',
            note: 'leaving from the ticked group?',
            tone: 'orange',
            role: 'compare',
            why: 'The ticked helpers sit in the last served boxes of the queue.',
          },
          {
            match: 'lb.served--',
            note: 'then one fewer has served',
            tone: 'green',
            role: 'update',
            why: 'The count must match the ticked boxes left, or newcomers would be placed wrong.',
          },
          {
            match: 'copy(lb.queue[index:], lb.queue[index+1:])',
            note: 'everyone behind slides up one box',
            tone: 'orange',
            role: 'move',
            why: 'Order is kept, so nobody else skips a turn — the promise the rules make.',
          },
          {
            match: 'lb.queue = lb.queue[:len(lb.queue)-1]',
            note: 'the queue gets one shorter',
            tone: 'orange',
            role: 'update',
            why: 'After the slide the last box is a leftover copy, so it is cut off.',
          },
          {
            match: 'if lb.served >= len(lb.queue) {',
            note: 'all who are left have served: new lap',
            tone: 'pink',
            role: 'compare',
            why: 'If only ticked helpers remain, the lap is over, so the count resets.',
          },
          {
            match: 'lb.served = 0',
            note: 'a fresh lap',
            tone: 'pink',
            role: 'update',
            why: 'Everyone left is due again.',
          },
          {
            match: 'return',
            note: 'done: one helper left',
            tone: 'orange',
            role: 'guard',
            why: 'Names are unique, so there is nothing else to remove.',
          },
        ],
        cost: {
          time: 'nextServer O(1) on average; add and remove scan → O(n)',
          space: 'one name per helper in the queue → O(n)',
        },
      },
    },
  ],
};

export default spec;
