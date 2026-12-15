import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (list order = node numbers): 0 base → [wall, pipe], 1 dig → [base],
 * 2 wall → [roof, door], 3 pipe → [wall], 4 roof, 5 door.
 * Traced: indegree base 1, dig 0, wall 2, pipe 1, roof 1, door 1; queue [dig].
 *   take dig → base 0 (queue); take base → wall 1, pipe 0 (queue);
 *   take pipe → wall 0 (queue); take wall → roof 0, door 0 (queue both);
 *   take roof; take door → order dig base pipe wall roof door = [1 0 3 2 4 5].
 * Loop check (extra arrow roof → wall): wall waits for 3; dig, base, pipe come
 * out, then the queue is empty with 3 of 6 planned → nil.
 */

const nodes: GraphScene['nodes'] = [
  { id: 'dig', x: 4, y: 50 },
  { id: 'base', x: 26, y: 50 },
  { id: 'pipe', x: 48, y: 90 },
  { id: 'wall', x: 70, y: 50 },
  { id: 'roof', x: 94, y: 14 },
  { id: 'door', x: 94, y: 86 },
];

const site: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes,
  edges: [
    { from: 'dig', to: 'base' },
    { from: 'base', to: 'wall' },
    { from: 'base', to: 'pipe' },
    { from: 'pipe', to: 'wall' },
    { from: 'wall', to: 'roof' },
    { from: 'wall', to: 'door' },
  ],
};

const loopSite: Omit<GraphScene, 'frames' | 'headline'> = {
  ...site,
  edges: [...site.edges, { from: 'roof', to: 'wall' }],
};

const counts = { dig: '0', base: '1', pipe: '1', wall: '2', roof: '1', door: '1' };

const used = (from: string, to: string) => ({ from, to, tone: 'faint', style: 'dashed' }) as const;

const goCode =
  'func topologicalSortWithDfs(adj [][]int) []int {\n\tindegree := make([]int, len(adj))\n\tfor _, neighbors := range adj {\n\t\tfor _, neighbor := range neighbors {\n\t\t\tindegree[neighbor]++\n\t\t}\n\t}\n\tqueue := make([]int, 0)\n\tfor vertex, degree := range indegree {\n\t\tif degree == 0 {\n\t\t\tqueue = append(queue, vertex)\n\t\t}\n\t}\n\torder := make([]int, 0, len(adj))\n\tfor len(queue) > 0 {\n\t\tvertex := queue[0]\n\t\tqueue = queue[1:]\n\t\torder = append(order, vertex)\n\t\tfor _, neighbor := range adj[vertex] {\n\t\t\tindegree[neighbor]--\n\t\t\tif indegree[neighbor] == 0 {\n\t\t\t\tqueue = append(queue, neighbor)\n\t\t\t}\n\t\t}\n\t}\n\tif len(order) != len(adj) {\n\t\treturn nil\n\t}\n\treturn order\n}\n';

const spec: ScribbleSpec = {
  itemId: 'topological-sort',
  solution: {
    approachId: 'indegree-queue-topological-sort',
    label: 'Indegree-queue topological sort',
    file: 'variants/indegree-queue.go',
  },
  title: 'Topological Sort with a ready queue',
  kicker: 'Six building jobs: count what each one waits for, start the free ones',
  steps: [
    {
      id: 'story',
      label: 'The building site',
      title: 'Build in the right order',
      tone: 'teal',
      body: [
        'You’re planning a little house: [[teal|dig]] the hole, pour the **base**, lay **pipes**, build the **walls**, then the **roof** and the **door**.',
        'Some jobs must wait for others — no roof before the walls! Find one order of all six jobs that breaks no rule.',
      ],
      note: 'Any order that keeps every rule is accepted. There can be several.',
      scene: {
        kind: 'story',
        headline: 'In what order can the builders work?',
        props: [
          { icon: 'map', label: 'Six jobs', sub: 'dig, base, pipe…', tone: 'teal', badge: '6' },
          { icon: 'building', label: 'Some must wait', sub: 'walls before roof', tone: 'orange' },
          { icon: 'flag', label: 'One order', sub: 'keeping every rule', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A → B: A first. This time: plan from the start, not the end.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Plan from the end, or the start?',
      tone: 'pink',
      body: [
        'The main way plans from the **end**: dive along the arrows, push a job once everything after it is finished, and flip the stack at the end.',
        'This way plans from the **start**: a job can begin once nothing it waits for is left. Keep a [[yellow|queue]] of ready jobs and take them one at a time.',
      ],
      note: 'This is often called Kahn’s algorithm. The Go function kept the name topologicalSortWithDfs, but there is no dive inside.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to build the plan',
        cards: [
          {
            title: 'Finish + push',
            lines: [
              'dive along the arrows',
              'push a job once it is done',
              'flip the stack: the main way',
            ],
            value: 'O(V + E)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Ready queue',
            lines: [
              'count arrows into each job',
              'queue jobs waiting for 0',
              'spots a loop for free',
            ],
            value: 'O(V + E)',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Same speed. Here we follow the ready queue.',
      },
    },
    {
      id: 'count',
      label: 'Count the waits',
      title: 'Count what each job waits for',
      tone: 'orange',
      body: [
        'For each job, count the arrows coming **in**: that is how many jobs it still waits for. A job waiting for [[green|0]] can start right now.',
        'When a job is done, its arrows out are used up: every job it pointed to waits for one fewer. Whoever reaches 0 is ready and joins the [[yellow|queue]].',
      ],
      note: 'This count is called the **in-degree**: the number of arrows pointing in.',
      scene: {
        ...site,
        headline: 'Tags: how many jobs each one waits for',
        frames: [
          {
            hint: 'Count the arrows coming in. wall waits for 2 jobs: base and pipe.',
            tags: counts,
            edges: [
              { from: 'base', to: 'wall', tone: 'orange', style: 'bold' },
              { from: 'pipe', to: 'wall', tone: 'orange', style: 'bold' },
            ],
          },
          {
            hint: 'Only dig waits for 0 jobs. It is the only job that can go first.',
            nodes: { dig: 'frontier' },
            tones: { dig: 'green' },
            tags: counts,
            say: { text: 'in-degree 0 → ready', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Take the ready jobs',
      title: 'Take a ready job, free its followers',
      tone: 'green',
      body: [
        'Take the front job from the queue and put it next in the plan. Then use up its arrows: each job it points to waits for one fewer, and any that reach [[green|0]] join the back of the queue.',
        'A planned job’s tag shows its place in the plan.',
      ],
      note: 'Each job joins the queue exactly once — the moment its count hits 0.',
      scene: {
        ...site,
        headline: 'Tag = jobs still waited for, or plan place',
        frames: [
          {
            hint: 'Start: dig waits for 0 jobs, so it is the only one in the queue.',
            nodes: { dig: 'frontier' },
            tags: counts,
            strip: { label: 'queue', items: ['dig'] },
            board: [{ label: 'planned', value: '0 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take dig: 1st in the plan. base now waits for 0 → it joins the queue.',
            nodes: { dig: 'current', base: 'frontier' },
            tones: { dig: 'green' },
            tags: { ...counts, dig: '1st', base: '0' },
            edges: [{ from: 'dig', to: 'base', tone: 'orange', style: 'bold' }],
            strip: { label: 'queue', items: ['base'] },
            board: [{ label: 'planned', value: '1 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take base: 2nd. wall drops to 1; pipe drops to 0 → pipe joins the queue.',
            nodes: { dig: 'done', base: 'current', pipe: 'frontier' },
            tones: { dig: 'green', base: 'green' },
            tags: { ...counts, dig: '1st', base: '2nd', wall: '1', pipe: '0' },
            edges: [
              used('dig', 'base'),
              { from: 'base', to: 'wall', tone: 'orange', style: 'bold' },
              { from: 'base', to: 'pipe', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['pipe'] },
            board: [{ label: 'planned', value: '2 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take pipe: 3rd. wall drops to 0 → wall joins the queue.',
            nodes: { dig: 'done', base: 'done', pipe: 'current', wall: 'frontier' },
            tones: { dig: 'green', base: 'green', pipe: 'green' },
            tags: { ...counts, dig: '1st', base: '2nd', pipe: '3rd', wall: '0' },
            edges: [
              used('dig', 'base'),
              used('base', 'wall'),
              used('base', 'pipe'),
              { from: 'pipe', to: 'wall', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['wall'] },
            board: [{ label: 'planned', value: '3 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take wall: 4th. roof and door both drop to 0 → both join the queue.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'current',
              roof: 'frontier',
              door: 'frontier',
            },
            tones: { dig: 'green', base: 'green', pipe: 'green', wall: 'green' },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '4th', roof: '0', door: '0' },
            edges: [
              used('dig', 'base'),
              used('base', 'wall'),
              used('base', 'pipe'),
              used('pipe', 'wall'),
              { from: 'wall', to: 'roof', tone: 'orange', style: 'bold' },
              { from: 'wall', to: 'door', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['roof', 'door'] },
            board: [{ label: 'planned', value: '4 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take roof: 5th. It has no arrows out, so nobody else is freed.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'done',
              roof: 'current',
              door: 'frontier',
            },
            tones: { dig: 'green', base: 'green', pipe: 'green', wall: 'green', roof: 'green' },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '4th', roof: '5th', door: '0' },
            edges: [
              used('dig', 'base'),
              used('base', 'wall'),
              used('base', 'pipe'),
              used('pipe', 'wall'),
              used('wall', 'roof'),
              used('wall', 'door'),
            ],
            strip: { label: 'queue', items: ['door'] },
            board: [{ label: 'planned', value: '5 of 6', tone: 'pink' }],
          },
          {
            hint: 'Take door: 6th. The queue is empty, and all 6 jobs are in the plan.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'done',
              roof: 'done',
              door: 'current',
            },
            tones: {
              dig: 'green',
              base: 'green',
              pipe: 'green',
              wall: 'green',
              roof: 'green',
              door: 'green',
            },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '4th', roof: '5th', door: '6th' },
            strip: { label: 'queue', items: [] },
            board: [{ label: 'planned', value: '6 of 6', tone: 'pink' }],
            say: { text: '6 of 6 planned → no loop ✓', tone: 'green' },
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
        'The plan: [[pink|dig, base, pipe, wall, roof, door]]. As numbers that’s [1, 0, 3, 2, 4, 5].',
        'The main way ended door, roof; this way ends roof, door. Both keep every rule, and any such order is accepted.',
      ],
      note: 'Answer: dig → base → pipe → wall → roof → door.',
      scene: {
        ...site,
        headline: 'Every arrow points forward in the plan',
        frames: [
          {
            hint: 'The tags give each job its place in the plan.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'done',
              roof: 'done',
              door: 'done',
            },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '4th', roof: '5th', door: '6th' },
            edges: [
              { from: 'dig', to: 'base', tone: 'green' },
              { from: 'base', to: 'wall', tone: 'green' },
              { from: 'base', to: 'pipe', tone: 'green' },
              { from: 'pipe', to: 'wall', tone: 'green' },
              { from: 'wall', to: 'roof', tone: 'green' },
              { from: 'wall', to: 'door', tone: 'green' },
            ],
            strip: { label: 'plan', items: ['dig', 'base', 'pipe', 'wall', 'roof', 'door'] },
            say: { text: 'every rule is kept ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'loop',
      label: 'A loop',
      title: 'What if two jobs wait for each other?',
      tone: 'red',
      body: [
        'Suppose a mix-up adds a rule [[red|roof → wall]]: the roof before the walls, but also the walls before the roof. No order can keep both.',
        'The queue notices for free: wall and roof never reach 0, so they never join the queue, and the plan comes out short.',
      ],
      note: 'Fewer jobs planned than there are jobs → there is a loop, and the code returns nil.',
      scene: {
        ...loopSite,
        headline: 'Same site, plus roof → wall',
        frames: [
          {
            hint: 'Now wall waits for 3 jobs (base, pipe, roof), and roof still waits for wall.',
            tags: { ...counts, wall: '3' },
            edges: [
              { from: 'roof', to: 'wall', tone: 'red', style: 'bold' },
              { from: 'wall', to: 'roof', tone: 'red', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['dig'] },
            board: [{ label: 'planned', value: '0 of 6', tone: 'pink' }],
          },
          {
            hint: 'dig, base and pipe come out just as before. wall drops to 1: it still waits for roof.',
            nodes: { dig: 'done', base: 'done', pipe: 'done' },
            tones: { dig: 'green', base: 'green', pipe: 'green' },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '1', roof: '1', door: '1' },
            edges: [
              used('dig', 'base'),
              used('base', 'wall'),
              used('base', 'pipe'),
              used('pipe', 'wall'),
              { from: 'roof', to: 'wall', tone: 'red', style: 'bold' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'planned', value: '3 of 6', tone: 'pink' }],
          },
          {
            hint: 'The queue is empty with only 3 of 6 planned. wall and roof wait for each other.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'dim',
              roof: 'dim',
              door: 'dim',
            },
            tones: { dig: 'green', base: 'green', pipe: 'green', wall: 'red', roof: 'red' },
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '1', roof: '1', door: '1' },
            edges: [
              { from: 'roof', to: 'wall', tone: 'red', style: 'cross' },
              { from: 'wall', to: 'roof', tone: 'red', style: 'cross' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'planned', value: '3 of 6', tone: 'pink' },
              { label: 'returns', value: 'nil', tone: 'red' },
            ],
            say: { text: 'a loop: no order exists', tone: 'red' },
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
        'indegree holds the tags. The first loops count arrows and fill the queue with the jobs waiting for nobody; the main loop takes a job, plans it, and frees its followers.',
      ],
      note: 'Each job is queued once and each arrow is used up once.',
      scene: {
        kind: 'code',
        code: goCode,
        notes: [
          {
            match: 'indegree := make([]int, len(adj))',
            note: 'how many jobs each one waits for',
            tone: 'orange',
            role: 'setup',
            why: 'Counts replace the main way’s dive and flip: a job is ready when its count is 0.',
          },
          {
            match: 'for _, neighbors := range adj {',
            note: 'every job’s arrows',
            tone: 'orange',
            role: 'loop',
            why: 'Read the whole plan once.',
          },
          {
            match: 'for _, neighbor := range neighbors {',
            note: 'each arrow out',
            tone: 'orange',
            role: 'loop',
            why: 'Each arrow lands on one job.',
          },
          {
            match: 'indegree[neighbor]++',
            note: 'count every arrow coming in',
            tone: 'orange',
            role: 'update',
            why: 'wall waits for 2 (base, pipe); dig waits for none.',
          },
          {
            match: 'queue := make([]int, 0)',
            note: 'ready jobs',
            tone: 'yellow',
            role: 'setup',
            why: 'Jobs with nothing left to wait for.',
          },
          {
            match: 'for vertex, degree := range indegree {',
            note: 'check every job’s count',
            tone: 'yellow',
            role: 'loop',
            why: 'Find the jobs that can start now.',
          },
          {
            match: 'if degree == 0 {',
            note: 'waits for nobody: ready now',
            tone: 'green',
            role: 'compare',
            why: 'Only dig here.',
          },
          {
            match: 'queue = append(queue, vertex)',
            note: 'into the queue',
            tone: 'yellow',
            role: 'push',
            why: 'The queue starts as [dig].',
          },
          {
            match: 'order := make([]int, 0, len(adj))',
            note: 'the plan, filled from the front',
            tone: 'pink',
            role: 'setup',
            why: 'Planned from the start, so no flipping is needed at the end.',
          },
          {
            match: 'for len(queue) > 0 {',
            note: 'while a job is ready',
            tone: 'yellow',
            role: 'loop',
            why: 'When the queue runs dry, nothing else can start.',
          },
          {
            match: 'vertex := queue[0]',
            note: 'take the front ready job',
            tone: 'yellow',
            role: 'pop',
            why: 'dig, base, pipe, wall, roof, door.',
          },
          {
            match: 'queue = queue[1:]',
            note: 'off the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each job is planned once.',
          },
          {
            match: 'order = append(order, vertex)',
            note: 'it goes next in the plan',
            tone: 'pink',
            role: 'push',
            why: 'Everything it waited for is already in the plan.',
          },
          {
            match: 'for _, neighbor := range adj[vertex] {',
            note: 'each job it unlocks',
            tone: 'orange',
            role: 'loop',
            why: 'Its arrows out are used up.',
          },
          {
            match: 'indegree[neighbor]--',
            note: 'its followers wait for one fewer',
            tone: 'orange',
            role: 'update',
            why: 'Planning base drops wall to 1 and pipe to 0.',
          },
          {
            match: 'if indegree[neighbor] == 0 {',
            note: 'down to 0? ready: join the queue',
            tone: 'green',
            role: 'compare',
            why: 'Only the last arrow in frees a job.',
          },
          {
            match: 'queue = append(queue, neighbor)',
            note: 'ready to plan',
            tone: 'yellow',
            role: 'push',
            why: 'wall joins once pipe is planned.',
          },
          {
            match: 'if len(order) != len(adj) {',
            note: 'jobs left over: there is a loop',
            tone: 'red',
            role: 'guard',
            why: 'With roof → wall, wall and roof never reach 0: only 3 of 6 get planned.',
          },
          {
            match: 'return nil',
            note: 'no order works',
            tone: 'red',
            role: 'result',
            why: 'A short plan would break a rule.',
          },
          {
            match: 'return order',
            note: 'every job planned',
            tone: 'pink',
            role: 'result',
            why: '[1 0 3 2 4 5]: ends roof, door, where the main way ended door, roof.',
          },
        ],
        cost: {
          time: 'every job and every arrow once → O(V + E)',
          space: 'the counts, the queue and the plan → O(V)',
        },
      },
    },
  ],
};

export default spec;
