import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (list order = node numbers): 0 base → [wall, pipe], 1 dig → [base],
 * 2 wall → [roof, door], 3 pipe → [wall], 4 roof, 5 door.
 * Post-order stack: roof door wall pipe base dig → flipped:
 * dig base pipe wall door roof  (= [1 0 3 2 5 4]).
 */

const site: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'dig', x: 4, y: 50 },
    { id: 'base', x: 26, y: 50 },
    { id: 'pipe', x: 48, y: 90 },
    { id: 'wall', x: 70, y: 50 },
    { id: 'roof', x: 94, y: 14 },
    { id: 'door', x: 94, y: 86 },
  ],
  edges: [
    { from: 'dig', to: 'base' },
    { from: 'base', to: 'wall' },
    { from: 'base', to: 'pipe' },
    { from: 'pipe', to: 'wall' },
    { from: 'wall', to: 'roof' },
    { from: 'wall', to: 'door' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'topological-sort',
  title: 'How Topological Sort works',
  kicker: 'Six building jobs, a few “this before that” rules, and a stack',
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
        footer: 'An arrow A → B means A must happen before B.',
      },
    },
    {
      id: 'map',
      label: 'The rules',
      title: 'Draw the rules as arrows',
      tone: 'blue',
      body: [
        'Each job is a node; each rule is an arrow. dig → base, base → wall, base → pipe, pipe → wall (pipes go in before the walls close), wall → roof, wall → door.',
        'The code numbers the jobs in list order: base #0, dig #1, wall #2, pipe #3, roof #4, door #5.',
      ],
      note: 'A graph like this, with arrows and no way to loop back, is a **DAG** (directed acyclic graph).',
      scene: {
        ...site,
        headline: 'Arrows point from first to later',
        frames: [
          {
            hint: 'The little tags are the job numbers — the order the code’s loop tries them in.',
            tags: { base: '#0', dig: '#1', wall: '#2', pipe: '#3', roof: '#4', door: '#5' },
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Try every order?',
      title: 'Try every order?',
      tone: 'pink',
      body: [
        'You could list every possible order and check each one against the rules.',
        'But 6 jobs can be shuffled 720 ways, and every extra job multiplies that again.',
      ],
      note: 'n jobs → n × (n − 1) × … × 1 orders. That’s called n factorial.',
      scene: {
        kind: 'growth',
        headline: 'Orders to check',
        rows: [
          { left: '6 jobs', right: '720 orders' },
          { left: '10 jobs', right: '3,628,800 orders' },
          { left: '20 jobs', right: '~2.4 billion billion' },
        ],
        mood: 'dizzy',
        footer: 'Let’s build the order instead of guessing it.',
      },
    },
    {
      id: 'idea',
      label: 'Finish, then push',
      title: 'Plan it from the end',
      tone: 'orange',
      body: [
        'Follow the arrows as deep as they go. A job is **finished** once every job its arrows point to is finished — then push it on a [[yellow|stack]] (a pile: the newest goes on top).',
        'So the stack fills up from the **end** of the plan backwards. Flip it at the end and you have the plan.',
      ],
      note: 'When a job is pushed, everything that must come after it is already below it on the stack.',
      scene: {
        ...site,
        headline: 'wall is pushed after roof and door',
        frames: [
          {
            hint: 'roof and door have no arrows out — nothing has to come after them. Push them first.',
            nodes: { wall: 'current', roof: 'done', door: 'done' },
            tones: { wall: 'orange', roof: 'green', door: 'green' },
            edges: [
              { from: 'wall', to: 'roof', tone: 'green' },
              { from: 'wall', to: 'door', tone: 'green' },
            ],
            strip: { label: 'stack', items: ['roof', 'door'] },
          },
          {
            hint: 'Now everything after wall is finished, so push wall. Flipped, wall comes before both.',
            nodes: { wall: 'done', roof: 'done', door: 'done' },
            tones: { wall: 'green', roof: 'green', door: 'green' },
            strip: { label: 'stack', items: ['roof', 'door', 'wall'] },
            say: { text: 'flip → wall, door, roof ✓', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk and push',
      title: 'Walk the arrows, push when done',
      tone: 'green',
      body: [
        'The outer loop tries the jobs in number order and starts a deep walk from any job not visited yet. Orange = still walking, green = finished and pushed.',
        'Our loop happens to start at **base**, in the middle. That’s fine — watch.',
      ],
      note: 'A visited job is never walked into twice.',
      scene: {
        ...site,
        headline: 'Push a job once all its arrows are done',
        frames: [
          {
            hint: 'The loop starts at job #0, base. Not visited yet: walk in.',
            nodes: { base: 'current' },
            tones: { base: 'orange' },
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'base’s first arrow → wall. Not visited: walk in.',
            nodes: { base: 'frontier', wall: 'current' },
            tones: { base: 'orange', wall: 'orange' },
            edges: [{ from: 'base', to: 'wall', tone: 'orange' }],
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'wall’s first arrow → roof. roof has no arrows out, so it’s finished: push roof.',
            nodes: { base: 'frontier', wall: 'frontier', roof: 'done' },
            tones: { base: 'orange', wall: 'orange', roof: 'green' },
            edges: [{ from: 'wall', to: 'roof', tone: 'green' }],
            strip: { label: 'stack', items: ['roof'] },
          },
          {
            hint: 'wall’s next arrow → door. No arrows out either: push door.',
            nodes: { base: 'frontier', wall: 'frontier', roof: 'done', door: 'done' },
            tones: { base: 'orange', wall: 'orange', roof: 'green', door: 'green' },
            edges: [{ from: 'wall', to: 'door', tone: 'green' }],
            strip: { label: 'stack', items: ['roof', 'door'] },
          },
          {
            hint: 'Both of wall’s arrows are finished: push wall.',
            nodes: { base: 'frontier', wall: 'done', roof: 'done', door: 'done' },
            tones: { base: 'orange', wall: 'green', roof: 'green', door: 'green' },
            strip: { label: 'stack', items: ['roof', 'door', 'wall'] },
          },
          {
            hint: 'Back in base, next arrow → pipe. pipe’s only arrow goes to wall — visited. Push pipe.',
            nodes: { base: 'frontier', pipe: 'done', wall: 'done', roof: 'done', door: 'done' },
            tones: { base: 'orange', pipe: 'green', wall: 'green', roof: 'green', door: 'green' },
            edges: [
              { from: 'base', to: 'pipe', tone: 'green' },
              { from: 'pipe', to: 'wall', tone: 'faint', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['roof', 'door', 'wall', 'pipe'] },
          },
          {
            hint: 'All of base’s arrows are finished: push base.',
            nodes: { base: 'done', pipe: 'done', wall: 'done', roof: 'done', door: 'done' },
            tones: { base: 'green', pipe: 'green', wall: 'green', roof: 'green', door: 'green' },
            strip: { label: 'stack', items: ['roof', 'door', 'wall', 'pipe', 'base'] },
          },
          {
            hint: 'Loop: job #1, dig, isn’t visited. Its arrow → base is visited already. Push dig.',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'done',
              roof: 'done',
              door: 'done',
            },
            tones: {
              dig: 'green',
              base: 'green',
              pipe: 'green',
              wall: 'green',
              roof: 'green',
              door: 'green',
            },
            edges: [{ from: 'dig', to: 'base', tone: 'faint', style: 'dashed' }],
            strip: { label: 'stack', items: ['roof', 'door', 'wall', 'pipe', 'base', 'dig'] },
          },
          {
            hint: 'Jobs #2 to #5 are all visited, so the loop ends. Flip the stack!',
            nodes: {
              dig: 'done',
              base: 'done',
              pipe: 'done',
              wall: 'done',
              roof: 'done',
              door: 'done',
            },
            tones: {
              dig: 'green',
              base: 'green',
              pipe: 'green',
              wall: 'green',
              roof: 'green',
              door: 'green',
            },
            strip: { label: 'flipped', items: ['dig', 'base', 'pipe', 'wall', 'door', 'roof'] },
            say: { text: 'dig was pushed last, so it goes first', tone: 'pink' },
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
        'The plan: [[pink|dig, base, pipe, wall, door, roof]]. As numbers that’s [1, 0, 3, 2, 5, 4].',
        'Check it: every arrow points from an earlier job to a later one.',
      ],
      note: 'Answer: dig → base → pipe → wall → door → roof.',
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
            tags: { dig: '1st', base: '2nd', pipe: '3rd', wall: '4th', door: '5th', roof: '6th' },
            edges: [
              { from: 'dig', to: 'base', tone: 'green' },
              { from: 'base', to: 'wall', tone: 'green' },
              { from: 'base', to: 'pipe', tone: 'green' },
              { from: 'pipe', to: 'wall', tone: 'green' },
              { from: 'wall', to: 'roof', tone: 'green' },
              { from: 'wall', to: 'door', tone: 'green' },
            ],
            strip: { label: 'plan', items: ['dig', 'base', 'pipe', 'wall', 'door', 'roof'] },
            say: { text: 'every rule is kept ✓', tone: 'green' },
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
        'The loop starts a deep walk from every unvisited job; the walk pushes a job only after all its arrows are done. One flip at the end turns the stack into the plan.',
      ],
      note: 'Each job is walked into once, and each arrow is followed once.',
      scene: {
        kind: 'code',
        code: 'func topologicalSortWithDfs(adj [][]int) []int {\n\tn := len(adj)\n\tvisited := make([]bool, n)\n\tvar stack []int\n\tfor i := 0; i < n; i++ {\n\t\tif !visited[i] {\n\t\t\tbtTopoSort(adj, visited, i, &stack)\n\t\t}\n\t}\n\tfor i, j := 0, len(stack)-1; i < j; i, j = i+1, j-1 {\n\t\tstack[i], stack[j] = stack[j], stack[i]\n\t}\n\treturn stack\n}\n\nfunc btTopoSort(adj [][]int, visited []bool, v int, stack *[]int) {\n\tvisited[v] = true\n\tfor _, nb := range adj[v] {\n\t\tif !visited[nb] {\n\t\t\tbtTopoSort(adj, visited, nb, stack)\n\t\t}\n\t}\n\t*stack = append(*stack, v)\n}\n',
        notes: [
          {
            match: 'n := len(adj)',
            note: 'six jobs',
            tone: 'blue',
            role: 'setup',
            why: 'One visited mark per job.',
          },
          {
            match: 'visited := make([]bool, n)',
            note: 'jobs we have already walked into',
            tone: 'orange',
            role: 'setup',
            why: 'Each job must be pushed exactly once, even if many arrows lead to it.',
          },
          {
            match: 'var stack []int',
            note: 'finished jobs, newest at the end',
            tone: 'yellow',
            role: 'setup',
            why: 'Jobs land here only when everything after them is done, so it fills from the plan’s end.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'try every job in number order',
            tone: 'purple',
            role: 'loop',
            why: 'A walk from base never reaches dig, so dig needs its own start.',
          },
          {
            match: 'if !visited[i] {',
            note: 'not visited? start a deep walk',
            tone: 'purple',
            role: 'compare',
            why: 'Visited jobs are already on the stack or on the way.',
          },
          {
            match: 'btTopoSort(adj, visited, i, &stack)',
            note: 'walk everything after this job',
            tone: 'green',
            role: 'recurse',
            why: 'Starting at base pushes roof, door, wall, pipe, base; dig comes later.',
          },
          {
            match: 'for i, j := 0, len(stack)-1; i < j; i, j = i+1, j-1 {',
            note: 'two ends walk to the middle',
            tone: 'pink',
            role: 'loop',
            why: 'Swapping from both ends flips the stack in place.',
          },
          {
            match: 'stack[i], stack[j] = stack[j], stack[i]',
            note: 'flip: last pushed goes first',
            tone: 'pink',
            role: 'move',
            why: 'dig was pushed last but nothing must come before it, so it goes first.',
          },
          {
            match: 'return stack',
            note: 'the plan',
            tone: 'pink',
            role: 'result',
            why: '[1, 0, 3, 2, 5, 4]: dig, base, pipe, wall, door, roof.',
          },
          {
            match: 'visited[v] = true',
            note: 'walk into this job',
            tone: 'orange',
            role: 'store',
            why: 'Marked on entry, so another arrow into it won’t walk it twice.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'each job that must wait for v',
            tone: 'orange',
            role: 'loop',
            why: 'All of them must be finished before v can be pushed.',
          },
          {
            match: 'if !visited[nb] {',
            note: 'follow each arrow to a new job',
            tone: 'orange',
            role: 'compare',
            why: 'wall is reached from base and again from pipe; the second time it’s skipped.',
          },
          {
            match: 'btTopoSort(adj, visited, nb, stack)',
            note: 'finish that job first',
            tone: 'orange',
            role: 'recurse',
            why: 'When it returns, that job and everything after it is on the stack.',
          },
          {
            match: '*stack = append(*stack, v)',
            note: 'all arrows done: push me',
            tone: 'green',
            role: 'push',
            why: 'Pushed after everything that depends on it, so the flip puts it before them.',
          },
        ],
        cost: {
          time: 'every job and every arrow once → O(V + E)',
          space: 'visited marks, the stack, and the walk → O(V)',
        },
      },
    },
  ],
};

export default spec;
