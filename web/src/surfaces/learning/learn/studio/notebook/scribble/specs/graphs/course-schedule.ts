import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: numCourses = 6, prerequisites [course, pre] =
 *   [1,0] [2,0] [3,1] [3,2] [4,3] [4,5]  → order [0 5 1 2 3 4].
 * Add [1,4] (a loop 1 → 3 → 4 → 1) → nil after learning only 0, 5, 2.
 */

const nodes: GraphScene['nodes'] = [
  { id: '0', x: 6, y: 50 },
  { id: '1', x: 32, y: 14 },
  { id: '2', x: 32, y: 86 },
  { id: '3', x: 60, y: 50 },
  { id: '4', x: 90, y: 14 },
  { id: '5', x: 90, y: 86 },
];

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes,
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
    { from: '5', to: '4' },
  ],
};

const loopTree: Omit<GraphScene, 'frames' | 'headline'> = {
  ...tree,
  edges: [...tree.edges, { from: '4', to: '1' }],
};

const spec: ScribbleSpec = {
  itemId: 'course-schedule',
  title: 'How Course Schedule works',
  kicker: 'A game skill tree, padlocks on skills, and a queue of ready ones',
  steps: [
    {
      id: 'story',
      label: 'The skill tree',
      title: 'Unlock every skill',
      tone: 'teal',
      body: [
        'In a game, six skills (0–5) are on a skill tree. Some are [[orange|locked]] until you learn others first — like courses with prerequisites.',
        'Find an order that learns all six, each one only after everything it needs. If that’s impossible, say so.',
      ],
      note: 'Any valid order is accepted. Impossible → the code returns nil (no order).',
      scene: {
        kind: 'story',
        headline: 'Unlock every skill in the game',
        props: [
          { icon: 'gem', label: 'Six skills', sub: 'numbered 0–5', tone: 'teal', badge: '6' },
          { icon: 'lock', label: 'Locked skills', sub: 'need others first', tone: 'orange' },
          { icon: 'trophy', label: 'Learn them all', sub: 'in a legal order', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'If the locks go round in a circle, it’s impossible.',
      },
    },
    {
      id: 'map',
      label: 'The tree',
      title: 'Arrows and padlocks',
      tone: 'blue',
      body: [
        'Each rule comes as a pair [course, pre]: learn pre first. Draw it as an arrow **pre → course**. Our rules: [1,0] [2,0] [3,1] [3,2] [4,3] [4,5].',
        'Count the arrows pointing **into** each skill: that’s how many [[orange|padlocks]] it has.',
      ],
      note: 'Padlocks = arrows coming in. Programmers call it the **in-degree**.',
      scene: {
        ...tree,
        headline: 'Tags count each skill’s padlocks',
        frames: [
          {
            hint: '0 and 5 have no padlocks. 3 and 4 have two each.',
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2', '5': '0' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Shuffle or count',
      title: 'Shuffle until it works?',
      tone: 'pink',
      body: [
        'You could try orders one by one and check every rule. Six skills can be ordered 720 ways; ten skills, over 3 million.',
        'Smarter: keep a count of padlocks per skill and only ever pick a skill with **zero** left.',
      ],
      note: 'A skill with no padlocks can always be learned right now.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan',
        cards: [
          {
            title: 'Shuffle + check',
            lines: ['try an order of all 6', 'check every rule', '6 skills → 720 orders'],
            value: 'slow',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Count padlocks',
            lines: ['each skill: locks left', '0 locks → learn it now', 'learning drops locks'],
            value: '1 pass',
            tone: 'green',
            icon: 'lock',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Locks fall off',
      title: 'Learning a skill drops locks',
      tone: 'orange',
      body: [
        'Learn a skill with zero padlocks. Every arrow out of it knocks **one** padlock off the skill it points to.',
        'Any skill that drops to zero is ready, so it joins a [[yellow|queue]] of skills waiting to be learned.',
      ],
      note: '“1→0” on a tag means the padlocks just went from 1 to 0.',
      scene: {
        ...tree,
        headline: 'Learn 0: skills 1 and 2 lose a lock',
        frames: [
          {
            hint: 'Learning 0 knocks a padlock off 1 and off 2. Both drop to 0: ready!',
            nodes: { '0': 'current', '1': 'frontier', '2': 'frontier' },
            tags: { '0': '0', '1': '1→0', '2': '1→0', '3': '2', '4': '2', '5': '0' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '2', tone: 'green' },
            ],
            say: { text: 'zero padlocks → join the queue', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'learn',
      label: 'Peel off the locks',
      title: 'Learn, drop locks, repeat',
      tone: 'green',
      body: [
        'Start the queue with every skill that has no padlocks. Then: take the front skill, add it to the order, and drop a lock on each skill it points to.',
        'A green arrow freed a skill; an orange one only loosened it.',
      ],
      note: 'This is **Kahn’s algorithm**: peel the tree layer by layer.',
      scene: {
        ...tree,
        headline: 'Front of the queue is learned next',
        frames: [
          {
            hint: '0 and 5 have no padlocks, so they start in the queue.',
            nodes: { '0': 'frontier', '5': 'frontier' },
            tags: { '0': '0', '1': '1', '2': '1', '3': '2', '4': '2', '5': '0' },
            strip: { label: 'queue', items: ['0', '5'] },
          },
          {
            hint: 'Take 0 and learn it. 1 and 2 each lose their only lock: queue them.',
            nodes: { '0': 'current', '5': 'frontier', '1': 'frontier', '2': 'frontier' },
            tags: { '0': '0', '1': '1→0', '2': '1→0', '3': '2', '4': '2', '5': '0' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['5', '1', '2'] },
            board: [{ label: 'order', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Take 5. It knocks a lock off 4: 2 → 1. Still locked.',
            nodes: { '0': 'done', '5': 'current', '1': 'frontier', '2': 'frontier' },
            tags: { '0': '0', '1': '0', '2': '0', '3': '2', '4': '2→1', '5': '0' },
            edges: [{ from: '5', to: '4', tone: 'orange' }],
            strip: { label: 'queue', items: ['1', '2'] },
            board: [{ label: 'order', value: '0 5', tone: 'pink' }],
          },
          {
            hint: 'Take 1. It knocks a lock off 3: 2 → 1. Still locked.',
            nodes: { '0': 'done', '5': 'done', '1': 'current', '2': 'frontier' },
            tags: { '0': '0', '1': '0', '2': '0', '3': '2→1', '4': '1', '5': '0' },
            edges: [{ from: '1', to: '3', tone: 'orange' }],
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'order', value: '0 5 1', tone: 'pink' }],
          },
          {
            hint: 'Take 2. 3 loses its last lock (1 → 0): queue it.',
            nodes: { '0': 'done', '5': 'done', '1': 'done', '2': 'current', '3': 'frontier' },
            tags: { '0': '0', '1': '0', '2': '0', '3': '1→0', '4': '1', '5': '0' },
            edges: [{ from: '2', to: '3', tone: 'green' }],
            strip: { label: 'queue', items: ['3'] },
            board: [{ label: 'order', value: '0 5 1 2', tone: 'pink' }],
          },
          {
            hint: 'Take 3. 4 loses its last lock (1 → 0): queue it.',
            nodes: {
              '0': 'done',
              '5': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'current',
              '4': 'frontier',
            },
            tags: { '0': '0', '1': '0', '2': '0', '3': '0', '4': '1→0', '5': '0' },
            edges: [{ from: '3', to: '4', tone: 'green' }],
            strip: { label: 'queue', items: ['4'] },
            board: [{ label: 'order', value: '0 5 1 2 3', tone: 'pink' }],
          },
          {
            hint: 'Take 4. No arrows out. The queue is empty, and all 6 skills are learned.',
            nodes: {
              '0': 'done',
              '5': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'current',
            },
            tags: { '0': '0', '1': '0', '2': '0', '3': '0', '4': '0', '5': '0' },
            strip: { label: 'queue', items: [] },
            board: [{ label: 'order', value: '0 5 1 2 3 4', tone: 'pink' }],
            say: { text: '6 of 6 learned → return the order', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'loop',
      label: 'A loop of locks',
      title: 'When the locks go in a circle',
      tone: 'red',
      body: [
        'Now add one more rule, [1,4]: learn 4 before 1. But 4 needs 3, and 3 needs 1!',
        'Run the same steps. The queue runs dry with only three skills learned — the other three are each waiting for one another, forever.',
      ],
      note: 'The code spots it by counting: fewer skills learned than there are skills → nil.',
      scene: {
        ...loopTree,
        headline: 'New rule: 4 before 1',
        frames: [
          {
            hint: 'Now 1 has two padlocks (from 0 and 4). The queue starts with 0 and 5.',
            nodes: { '0': 'frontier', '5': 'frontier' },
            tags: { '0': '0', '1': '2', '2': '1', '3': '2', '4': '2', '5': '0' },
            edges: [{ from: '4', to: '1', tone: 'purple', style: 'dashed' }],
            strip: { label: 'queue', items: ['0', '5'] },
          },
          {
            hint: 'Take 0. 1 drops to one lock — still locked! 2 drops to zero: queue it.',
            nodes: { '0': 'current', '5': 'frontier', '2': 'frontier' },
            tags: { '0': '0', '1': '2→1', '2': '1→0', '3': '2', '4': '2', '5': '0' },
            edges: [
              { from: '0', to: '1', tone: 'orange' },
              { from: '0', to: '2', tone: 'green' },
            ],
            strip: { label: 'queue', items: ['5', '2'] },
            board: [{ label: 'order', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Take 5. 4 drops to one lock.',
            nodes: { '0': 'done', '5': 'current', '2': 'frontier' },
            tags: { '0': '0', '1': '1', '2': '0', '3': '2', '4': '2→1', '5': '0' },
            edges: [{ from: '5', to: '4', tone: 'orange' }],
            strip: { label: 'queue', items: ['2'] },
            board: [{ label: 'order', value: '0 5', tone: 'pink' }],
          },
          {
            hint: 'Take 2. 3 drops to one lock. And now the queue is empty…',
            nodes: { '0': 'done', '5': 'done', '2': 'current' },
            tags: { '0': '0', '1': '1', '2': '0', '3': '2→1', '4': '1', '5': '0' },
            edges: [{ from: '2', to: '3', tone: 'orange' }],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'order', value: '0 5 2', tone: 'pink' }],
          },
          {
            hint: '1 waits for 4, 4 waits for 3, 3 waits for 1. Only 3 of 6 learned → nil.',
            nodes: { '0': 'done', '5': 'done', '2': 'done' },
            tones: { '1': 'red', '3': 'red', '4': 'red' },
            tags: { '0': '0', '1': '1', '2': '0', '3': '1', '4': '1', '5': '0' },
            edges: [
              { from: '1', to: '3', tone: 'red' },
              { from: '3', to: '4', tone: 'red' },
              { from: '4', to: '1', tone: 'red' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'learned', value: '3 of 6', tone: 'red' }],
            say: { text: 'a circle of locks: return nil', tone: 'red' },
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
        'For the first tree the order is [[pink|0, 5, 1, 2, 3, 4]]. Every arrow goes from an earlier skill to a later one.',
        'With the extra rule [1,4] there is no order at all, so the answer is nil.',
      ],
      note: 'Answer: [0, 5, 1, 2, 3, 4]. (Other orders, like 0 1 2 3 5 4, would also be fine.)',
      scene: {
        ...tree,
        headline: 'Learn them in this order',
        frames: [
          {
            hint: 'The tags give each skill its place in the order.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tags: { '0': '1st', '5': '2nd', '1': '3rd', '2': '4th', '3': '5th', '4': '6th' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              { from: '5', to: '4', tone: 'green' },
            ],
            board: [{ label: 'order', value: '0 5 1 2 3 4', tone: 'pink' }],
            say: { text: 'every arrow points forward ✓', tone: 'green' },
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
        'First the code draws the arrows and counts the padlocks. Then the queue peels off ready skills. A short order at the end means a loop.',
      ],
      note: 'Each skill joins the queue at most once; each arrow drops one lock once.',
      scene: {
        kind: 'code',
        code: 'func coursesOrder(numCourses int, prerequisites [][]int) []int {\n\tadj := make([][]int, numCourses)\n\tindeg := make([]int, numCourses)\n\tfor _, p := range prerequisites {\n\t\tcourse, pre := p[0], p[1]\n\t\tadj[pre] = append(adj[pre], course)\n\t\tindeg[course]++\n\t}\n\tq := []int{}\n\tfor i, d := range indeg {\n\t\tif d == 0 {\n\t\t\tq = append(q, i)\n\t\t}\n\t}\n\tvar order []int\n\tfor len(q) > 0 {\n\t\tv := q[0]\n\t\tq = q[1:]\n\t\torder = append(order, v)\n\t\tfor _, nb := range adj[v] {\n\t\t\tindeg[nb]--\n\t\t\tif indeg[nb] == 0 {\n\t\t\t\tq = append(q, nb)\n\t\t\t}\n\t\t}\n\t}\n\tif len(order) != numCourses {\n\t\treturn nil\n\t}\n\treturn order\n}\n',
        notes: [
          {
            match: 'adj := make([][]int, numCourses)',
            note: 'arrows out of each skill',
            tone: 'blue',
            role: 'setup',
            why: 'Learning a skill must find every skill it unlocks fast, so each skill keeps its own list of outgoing arrows.',
          },
          {
            match: 'indeg := make([]int, numCourses)',
            note: 'padlocks on each skill',
            tone: 'orange',
            role: 'setup',
            why: 'A skill is ready exactly when its padlock count hits zero, so the count is all we need to track.',
          },
          {
            match: 'for _, p := range prerequisites {',
            note: 'read every rule once',
            tone: 'blue',
            role: 'loop',
            why: 'Each rule becomes one arrow and one padlock; six rules, six arrows.',
          },
          {
            match: 'course, pre := p[0], p[1]',
            note: 'a rule: [course, pre]',
            tone: 'blue',
            role: 'setup',
            why: 'The pair lists the course first, but the arrow runs the other way: pre → course.',
          },
          {
            match: 'adj[pre] = append(adj[pre], course)',
            note: 'arrow pre → course',
            tone: 'blue',
            role: 'push',
            why: 'Stored on pre, so learning 0 later can find both 1 and 2 to unlock.',
          },
          {
            match: 'indeg[course]++',
            note: 'one more padlock on the course',
            tone: 'orange',
            role: 'update',
            why: 'Skill 3 needs both 1 and 2, so it ends up with 2 padlocks.',
          },
          {
            match: 'q := []int{}',
            note: 'the queue of ready skills',
            tone: 'yellow',
            role: 'setup',
            why: 'Ready skills wait in line here; their order in the queue becomes the learning order.',
          },
          {
            match: 'for i, d := range indeg {',
            note: 'check every skill’s padlocks',
            tone: 'yellow',
            role: 'loop',
            why: 'Some skills, like 0 and 5, need nothing at all and can start right away.',
          },
          {
            match: 'if d == 0 {',
            note: 'no padlocks? ready from the start',
            tone: 'yellow',
            role: 'compare',
            why: 'Zero padlocks means nothing must come first, so the skill is safe to learn now.',
          },
          {
            match: 'q = append(q, i)',
            note: 'join the queue',
            tone: 'yellow',
            role: 'push',
            why: '0 and 5 enter in number order, which is why the order starts 0, 5.',
          },
          {
            match: 'var order []int',
            note: 'the learning order so far',
            tone: 'pink',
            role: 'setup',
            why: 'The answer grows one learned skill at a time.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while a skill is ready',
            tone: 'yellow',
            role: 'loop',
            why: 'When the queue runs dry, nothing more can be unlocked: either all are learned or a loop blocks the rest.',
          },
          {
            match: 'v := q[0]',
            note: 'take the front of the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Front first keeps the queue fair: skills are learned in the order they became ready.',
          },
          {
            match: 'q = q[1:]',
            note: 'and remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Dropping the front means each skill is learned once and never taken again.',
          },
          {
            match: 'order = append(order, v)',
            note: 'learn it',
            tone: 'pink',
            role: 'push',
            why: 'All its padlocks are gone, so placing it now keeps every rule happy.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'follow each arrow out',
            tone: 'orange',
            role: 'loop',
            why: 'Only skills this one points to can lose a padlock now.',
          },
          {
            match: 'indeg[nb]--',
            note: 'one padlock falls off',
            tone: 'orange',
            role: 'update',
            why: 'Learning 1 knocks one lock off 3, but 3 still waits for 2.',
          },
          {
            match: 'if indeg[nb] == 0 {',
            note: 'last lock gone: join the queue',
            tone: 'green',
            role: 'compare',
            why: 'Only the arrow that removes the last lock frees a skill: the green arrows.',
          },
          {
            match: 'q = append(q, nb)',
            note: 'freed: into the queue',
            tone: 'green',
            role: 'push',
            why: 'Every skill joins the queue exactly once, at the moment its last lock drops.',
          },
          {
            match: 'if len(order) != numCourses {',
            note: 'someone never unlocked: a loop → nil',
            tone: 'red',
            role: 'guard',
            why: 'With rule [1,4] only 0, 5, 2 get learned: 1, 3, 4 wait on each other, so no order exists.',
          },
          {
            match: 'return nil',
            note: 'no order is possible',
            tone: 'red',
            role: 'result',
            why: 'A partial order would break a rule, so the honest answer is nil.',
          },
          {
            match: 'return order',
            note: 'every skill, locks respected',
            tone: 'pink',
            role: 'result',
            why: 'Each skill was learned after all its arrows’ sources: 0, 5, 1, 2, 3, 4.',
          },
        ],
        cost: {
          time: 'every skill and every arrow once → O(V + E)',
          space: 'arrow lists, padlock counts and queue → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
