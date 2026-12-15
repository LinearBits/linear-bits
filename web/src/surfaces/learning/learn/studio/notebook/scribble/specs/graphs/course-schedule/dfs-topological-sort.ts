import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: numCourses = 6, prerequisites [course, pre] =
 *   [1,0] [2,0] [3,1] [3,2] [4,3] [4,5]  → arrows 0: 1 2 · 1: 3 · 2: 3 · 3: 4 · 5: 4.
 * Dive (traced): 0 → 1 → 3 → 4; finish 4, 3, 1; 0 → 2 (3 already finished); finish 2, 0;
 * outer loop skips 1–4, dives 5 (4 already finished); finish 5.
 * Finish list [4 3 1 2 0 5] → swaps 0↔5, 1↔4, 2↔3 → order [5 0 2 1 3 4].
 * Add [1,4]: dive 0 → 1 → 3 → 4 → 1 meets 1 still on the trail → nil.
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

type Edges = NonNullable<GraphFrame['edges']>;
/** An arrow on the current trail of open dives. */
const trail = (from: string, to: string): Edges[number] => ({ from, to, tone: 'orange' });

const spec: ScribbleSpec = {
  itemId: 'course-schedule',
  solution: {
    approachId: 'dfs-topological-sort',
    label: 'DFS topological sort',
    file: 'variants/topo-dfs.go',
  },
  title: 'Course Schedule with a deep dive',
  kicker: 'Follow each skill’s arrows to the end, then read the finish list backwards',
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
        footer: 'This time: chase arrows to the end, then come back.',
      },
    },
    {
      id: 'map',
      label: 'The tree',
      title: 'Arrows from each skill',
      tone: 'blue',
      body: [
        'Each rule comes as a pair [course, pre]: learn pre first. Draw it as an arrow **pre → course**. Our rules: [1,0] [2,0] [3,1] [3,2] [4,3] [4,5].',
        'This way only needs the arrows going **out** of each skill: the skills it helps unlock.',
      ],
      note: 'Skill 4 has no arrows out: nothing waits for it.',
      scene: {
        ...tree,
        headline: 'An arrow pre → course for every rule',
        frames: [
          {
            hint: 'Arrows out — 0: 1, 2 · 1: 3 · 2: 3 · 3: 4 · 5: 4 · 4: none.',
            edges: [
              { from: '0', to: '1', tone: 'blue' },
              { from: '0', to: '2', tone: 'blue' },
              { from: '1', to: '3', tone: 'blue' },
              { from: '2', to: '3', tone: 'blue' },
              { from: '3', to: '4', tone: 'blue' },
              { from: '5', to: '4', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Peel the locks, or dive deep?',
      tone: 'pink',
      body: [
        'The main way counts [[orange|padlocks]] on each skill and keeps a queue of skills with none left, peeling the tree layer by layer.',
        'This way **dives** instead: start at a skill and follow its arrows as deep as they go. A skill is [[green|finished]] once every skill after it is finished. Flip the finish list and you have an order.',
      ],
      note: 'Same speed, different order of work: the dive goes deep before it goes wide.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan the skills',
        cards: [
          {
            title: 'Count padlocks',
            lines: ['0 locks → learn it now', 'a queue of ready skills', 'the main way'],
            value: 'queue',
            tone: 'blue',
            icon: 'lock',
          },
          {
            title: 'Dive and finish',
            lines: [
              'follow arrows to the end',
              'finished = all after done',
              'flip the finish list',
            ],
            value: 'recursion',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Both look at every skill and every arrow once: O(V + E).',
      },
    },
    {
      id: 'states',
      label: 'Three states',
      title: 'Every skill is in one of 3 states',
      tone: 'purple',
      body: [
        'The code keeps a **state** for each skill. [[blue|0]]: not met yet. [[orange|1]]: on the trail — we are still exploring what comes after it. [[green|2]]: finished.',
        'Bumping into a state-1 skill means the trail has looped back on itself: a [[red|circle of locks]].',
      ],
      note: 'A state-2 skill is safe to bump into: everything after it is already on the finish list.',
      scene: {
        kind: 'cards',
        headline: 'state[v] tells the dive what to do',
        cards: [
          {
            title: 'Not met',
            lines: ['state 0', 'dive into it'],
            value: '0',
            tone: 'blue',
          },
          {
            title: 'On the trail',
            lines: ['state 1', 'still exploring', 'met again: loop!'],
            value: '1',
            tone: 'orange',
          },
          {
            title: 'Finished',
            lines: ['state 2', 'all after it done', 'nothing to redo'],
            value: '2',
            tone: 'green',
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Dive and finish',
      title: 'Dive, finish, back up',
      tone: 'green',
      body: [
        'The [[orange|stack]] is the trail of skills still being explored, newest on the right. A skill finishes when all its arrows are done, and joins the [[green|finish list]].',
        'Tags show the finishing places: 1st finished, 2nd finished…',
      ],
      note: 'This is **depth-first search** (DFS): the code calls itself for every arrow it follows.',
      scene: {
        ...tree,
        headline: 'Orange arrows: the trail of open dives',
        frames: [
          {
            hint: 'Start at 0: put it on the trail (state 1). Its first arrow goes to 1.',
            nodes: { '0': 'current' },
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'Dive into 1: on the trail too. Its only arrow goes to 3.',
            nodes: { '0': 'visited', '1': 'current' },
            edges: [trail('0', '1')],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'Dive into 3. Its only arrow goes to 4.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current' },
            edges: [trail('0', '1'), trail('1', '3')],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'Dive into 4. It has no arrows out — nothing comes after it.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '4': 'current' },
            edges: [trail('0', '1'), trail('1', '3'), trail('3', '4')],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: '4 is finished (state 2): first on the finish list. Back up to 3.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'current', '4': 'done' },
            tags: { '4': '1st' },
            edges: [trail('0', '1'), trail('1', '3')],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            board: [{ label: 'finished', value: '4', tone: 'green' }],
          },
          {
            hint: '3 has no more arrows: finished. Back up to 1.',
            nodes: { '0': 'visited', '1': 'current', '3': 'done', '4': 'done' },
            tags: { '4': '1st', '3': '2nd' },
            edges: [trail('0', '1')],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'finished', value: '4 3', tone: 'green' }],
          },
          {
            hint: '1 is finished too. Back at 0, its next arrow goes to 2.',
            nodes: { '0': 'current', '1': 'done', '3': 'done', '4': 'done' },
            tags: { '4': '1st', '3': '2nd', '1': '3rd' },
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'finished', value: '4 3 1', tone: 'green' }],
          },
          {
            hint: 'Dive into 2. Its arrow goes to 3 — but 3 is already finished. Nothing to redo.',
            nodes: { '0': 'visited', '2': 'current', '1': 'done', '3': 'done', '4': 'done' },
            tags: { '4': '1st', '3': '2nd', '1': '3rd' },
            edges: [trail('0', '2'), { from: '2', to: '3', tone: 'green', style: 'dashed' }],
            strip: { label: 'stack', items: ['0', '2'] },
            board: [{ label: 'finished', value: '4 3 1', tone: 'green' }],
            say: { text: '3 is in state 2 → skip it', tone: 'green' },
          },
          {
            hint: '2 is finished. Back up to 0.',
            nodes: { '0': 'current', '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '4': '1st', '3': '2nd', '1': '3rd', '2': '4th' },
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'finished', value: '4 3 1 2', tone: 'green' }],
          },
          {
            hint: '0 has no arrows left: finished. The trail is empty.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '4': '1st', '3': '2nd', '1': '3rd', '2': '4th', '0': '5th' },
            strip: { label: 'stack', items: [] },
            board: [{ label: 'finished', value: '4 3 1 2 0', tone: 'green' }],
          },
          {
            hint: 'The outer loop tries 1, 2, 3, 4: all finished, skip. 5 is not met yet: dive into it.',
            nodes: {
              '0': 'done',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'current',
            },
            tags: { '4': '1st', '3': '2nd', '1': '3rd', '2': '4th', '0': '5th' },
            strip: { label: 'stack', items: ['5'] },
            board: [{ label: 'finished', value: '4 3 1 2 0', tone: 'green' }],
          },
          {
            hint: '5’s arrow goes to 4, already finished. So 5 finishes — last of all.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tags: { '4': '1st', '3': '2nd', '1': '3rd', '2': '4th', '0': '5th', '5': '6th' },
            edges: [{ from: '5', to: '4', tone: 'green', style: 'dashed' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'finished', value: '4 3 1 2 0 5', tone: 'green' }],
            say: { text: 'all six finished', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip the list',
      title: 'Read the finish list backwards',
      tone: 'orange',
      body: [
        'A skill only finishes **after** every skill it unlocks. So in the finish list, each skill sits after all the skills that need it — 0 sits after 1, 2, 3 and 4.',
        'Flip the list and every skill comes [[green|before]] the skills that need it. The code flips it by swapping the two ends and walking inwards.',
      ],
      note: 'i and j start at the two ends and swap until they meet in the middle.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, walk inwards',
        rows: [{ label: 'order', values: [4, 3, 1, 2, 0, 5] }],
        frames: [
          {
            hint: 'The finish list: 4 3 1 2 0 5. i starts at the front, j at the back.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the two ends: 4 and 5 trade places.',
            values: [[5, 3, 1, 2, 0, 4]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 5, tone: 'purple', both: true }],
          },
          {
            hint: 'Step inwards and swap again: 3 and 0 trade places.',
            values: [[5, 0, 1, 2, 3, 4]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 4, tone: 'purple', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Once more: 1 and 2 trade places.',
            values: [[5, 0, 2, 1, 3, 4]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 3, tone: 'purple', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 5, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'i and j have crossed: the flip is done. The order is 5 0 2 1 3 4.',
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            say: { text: 'return [5 0 2 1 3 4]', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'loop',
      label: 'A loop of locks',
      title: 'When the dive meets its own trail',
      tone: 'red',
      body: [
        'Now add one more rule, [1,4]: an arrow 4 → 1. But 4 needs 3, and 3 needs 1!',
        'The dive goes 0 → 1 → 3 → 4, and 4’s new arrow points back at 1 — a skill [[red|still on the trail]]. That is a circle, so the code gives up at once and returns nil.',
      ],
      note: 'The main way spots the loop by counting at the end; the dive spots it the moment it bumps into its own trail.',
      scene: {
        ...loopTree,
        headline: 'New rule: 4 before 1',
        frames: [
          {
            hint: 'The new rule adds an arrow 4 → 1. Start the dive at 0 again.',
            nodes: { '0': 'current' },
            edges: [{ from: '4', to: '1', tone: 'purple', style: 'dashed' }],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: 'Dive 0 → 1 → 3 → 4: all four are on the trail, none finished yet.',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '4': 'current' },
            edges: [
              trail('0', '1'),
              trail('1', '3'),
              trail('3', '4'),
              { from: '4', to: '1', tone: 'purple', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
          },
          {
            hint: '4’s arrow leads to 1 — and 1 is still on the trail (state 1). A loop!',
            nodes: { '0': 'visited', '1': 'visited', '3': 'visited', '4': 'current' },
            tones: { '1': 'red', '3': 'red', '4': 'red' },
            edges: [
              trail('0', '1'),
              { from: '1', to: '3', tone: 'red' },
              { from: '3', to: '4', tone: 'red' },
              { from: '4', to: '1', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
            board: [{ label: 'finished', value: '—', tone: 'green' }],
            say: { text: 'back onto the trail → return nil', tone: 'red' },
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
        'For the first tree the order is [[pink|5, 0, 2, 1, 3, 4]]. Every arrow goes from an earlier skill to a later one.',
        'The main way found 0, 5, 1, 2, 3, 4. Different order, both legal. With the extra rule [1,4] there is no order at all: nil.',
      ],
      note: 'Answer: [5, 0, 2, 1, 3, 4].',
      scene: {
        ...tree,
        headline: 'Learn them in this order',
        frames: [
          {
            hint: 'The tags give each skill its place in the flipped list.',
            nodes: { '0': 'done', '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done' },
            tags: { '5': '1st', '0': '2nd', '2': '3rd', '1': '4th', '3': '5th', '4': '6th' },
            edges: [
              { from: '0', to: '1', tone: 'green' },
              { from: '0', to: '2', tone: 'green' },
              { from: '1', to: '3', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
              { from: '5', to: '4', tone: 'green' },
            ],
            board: [{ label: 'order', value: '5 0 2 1 3 4', tone: 'pink' }],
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
        'coursesOrderTopoDFS draws the arrows, dives from every skill not met yet, and flips the finish list. btCoursesTopo is one dive: the three states, then the arrows.',
      ],
      note: 'Each skill is dived into once; each arrow is followed once.',
      scene: {
        kind: 'code',
        code: 'func coursesOrderTopoDFS(numCourses int, prerequisites [][]int) []int {\n\tadj := make([][]int, numCourses)\n\tfor _, p := range prerequisites {\n\t\tadj[p[1]] = append(adj[p[1]], p[0])\n\t}\n\tstate := make([]int, numCourses)\n\tvar order []int\n\tfor i := 0; i < numCourses; i++ {\n\t\tif state[i] == 0 && !btCoursesTopo(adj, i, state, &order) {\n\t\t\treturn nil\n\t\t}\n\t}\n\tfor i, j := 0, len(order)-1; i < j; i, j = i+1, j-1 {\n\t\torder[i], order[j] = order[j], order[i]\n\t}\n\treturn order\n}\n\nfunc btCoursesTopo(adj [][]int, v int, state []int, order *[]int) bool {\n\tif state[v] == 1 {\n\t\treturn false\n\t}\n\tif state[v] == 2 {\n\t\treturn true\n\t}\n\tstate[v] = 1\n\tfor _, nb := range adj[v] {\n\t\tif !btCoursesTopo(adj, nb, state, order) {\n\t\t\treturn false\n\t\t}\n\t}\n\tstate[v] = 2\n\t*order = append(*order, v)\n\treturn true\n}\n',
        notes: [
          {
            match: 'adj := make([][]int, numCourses)',
            note: 'arrows out of each skill',
            tone: 'blue',
            role: 'setup',
            why: 'A dive only ever asks “what does this skill unlock?”, so each skill keeps its outgoing arrows. No padlock counts needed.',
          },
          {
            match: 'for _, p := range prerequisites {',
            note: 'read every rule once',
            tone: 'blue',
            role: 'loop',
            why: 'Six rules become six arrows, the same map the main way draws.',
          },
          {
            match: 'adj[p[1]] = append(adj[p[1]], p[0])',
            note: 'arrow pre → course',
            tone: 'blue',
            role: 'push',
            why: 'The rule is [course, pre], so the arrow is stored on pre: 0 gets 1 and 2.',
          },
          {
            match: 'state := make([]int, numCourses)',
            note: '0 not met · 1 on the trail · 2 finished',
            tone: 'purple',
            role: 'setup',
            why: 'Three states, not two: “on the trail” is what lets a dive spot a [[red|loop]] the moment it walks back into itself.',
          },
          {
            match: 'var order []int',
            note: 'the finish list',
            tone: 'green',
            role: 'setup',
            why: 'Skills land here as they finish: 4 first, then 3, 1, 2, 0, 5. It is the order backwards.',
          },
          {
            match: 'for i := 0; i < numCourses; i++ {',
            note: 'try every skill as a start',
            tone: 'orange',
            role: 'loop',
            why: 'One dive may not reach everything: 5 has no arrow in from 0, so the outer loop must start a dive there too.',
          },
          {
            match: 'if state[i] == 0 && !btCoursesTopo(adj, i, state, &order) {',
            note: 'dive from every skill not met yet',
            tone: 'orange',
            role: 'recurse',
            why: 'Skills 1–4 are already finished when the loop gets there, so only 0 and 5 start a dive.',
          },
          {
            match: 'return nil',
            note: 'a dive found a loop → no order',
            tone: 'red',
            role: 'result',
            why: 'With rule [1,4] the dive from 0 walks back into 1, so no legal order exists at all.',
          },
          {
            match: 'for i, j := 0, len(order)-1; i < j; i, j = i+1, j-1 {',
            note: 'two ends walk to the middle',
            tone: 'pink',
            role: 'loop',
            why: 'A skill finishes after everything it unlocks, so the list is backwards; swapping ends flips it in place.',
          },
          {
            match: 'order[i], order[j] = order[j], order[i]',
            note: 'flip the finish list',
            tone: 'pink',
            role: 'move',
            why: 'Swaps 0↔5, 1↔4, 2↔3 turn [4 3 1 2 0 5] into [5 0 2 1 3 4].',
          },
          {
            match: 'return order',
            note: 'every arrow points forward now',
            tone: 'pink',
            role: 'result',
            why: 'A different order from the main way’s 0, 5, 1, 2, 3, 4, but just as legal.',
          },
          {
            match: 'if state[v] == 1 {',
            note: 'back on the trail: a loop!',
            tone: 'red',
            role: 'guard',
            why: 'A skill still on the trail is waiting on us, and we need it: a circle of locks, like 1 → 3 → 4 → 1.',
          },
          {
            match: 'return false',
            note: 'report the loop up',
            tone: 'red',
            role: 'result',
            why: 'Every open dive gives up at once, all the way back to the outer loop.',
          },
          {
            match: 'if state[v] == 2 {',
            note: 'finished already: nothing to redo',
            tone: 'green',
            role: 'guard',
            why: 'When 0 → 2 reaches 3, 3 is already finished, so its whole tail is skipped. That keeps it O(V + E).',
          },
          {
            match: 'return true',
            note: 'safe: its tail is done',
            tone: 'green',
            role: 'result',
            why: 'A finished skill already sits in the finish list, so there is nothing to add.',
          },
          {
            match: 'state[v] = 1',
            note: 'join the trail',
            tone: 'orange',
            role: 'update',
            why: 'Marked before its arrows are followed, so a loop back to it is caught as state 1.',
          },
          {
            match: 'for _, nb := range adj[v] {',
            note: 'follow every arrow out',
            tone: 'orange',
            role: 'loop',
            why: 'Everything this skill unlocks must finish before it does.',
          },
          {
            match: 'if !btCoursesTopo(adj, nb, state, order) {',
            note: 'dive into the next skill',
            tone: 'orange',
            role: 'recurse',
            why: 'The call stack is the trail: 0 → 1 → 3 → 4 are all open at once.',
          },
          {
            match: 'return false',
            note: 'a loop below: give up too',
            tone: 'red',
            role: 'result',
            why: 'One loop anywhere means no order, so the failure travels straight up.',
          },
          {
            match: 'state[v] = 2',
            note: 'all after it done: finished',
            tone: 'green',
            role: 'update',
            why: 'Leaving the trail: a later dive that meets this skill knows it is safe, not a loop.',
          },
          {
            match: '*order = append(*order, v)',
            note: 'add it to the finish list',
            tone: 'green',
            role: 'push',
            why: 'It goes in only after every skill it unlocks, which is why the list must be flipped.',
          },
          {
            match: 'return true',
            note: 'this dive came back clean',
            tone: 'green',
            role: 'result',
            why: 'No loop below this skill, so the caller can keep going.',
          },
        ],
        cost: {
          time: 'every skill and every arrow once → O(V + E)',
          space: 'arrow lists, states and the trail → O(V + E)',
        },
      },
    },
  ],
};

export default spec;
