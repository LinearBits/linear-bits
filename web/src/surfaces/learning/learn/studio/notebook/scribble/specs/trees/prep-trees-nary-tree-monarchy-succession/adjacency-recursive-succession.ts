import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference):
 *   lines = ["King Andy Bob Cara", "Andy Matt Alex", "Bob Asha", "Cara Gwen"]
 *   → [King Andy Matt Alex Bob Asha Cara Gwen].
 * Instrumented variant:
 *   children: King → [Andy Bob Cara] (king = King) · Andy → [Matt Alex] · Bob → [Asha] · Cara → [Gwen]
 *   visit King (calls King) · visit Andy (King Andy) · visit Matt (King Andy Matt), return
 *   · visit Alex (King Andy Alex), return · Andy returns · visit Bob (King Bob)
 *   · visit Asha (King Bob Asha), return · Bob returns · visit Cara (King Cara)
 *   · visit Gwen (King Cara Gwen), return · Cara returns · King returns
 */

const family: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'King', x: 50, y: 6 },
    { id: 'Andy', x: 20, y: 42 },
    { id: 'Bob', x: 54, y: 42 },
    { id: 'Cara', x: 86, y: 42 },
    { id: 'Matt', x: 8, y: 84 },
    { id: 'Alex', x: 32, y: 84 },
    { id: 'Asha', x: 54, y: 84 },
    { id: 'Gwen', x: 86, y: 84 },
  ],
  edges: [
    { from: 'King', to: 'Andy' },
    { from: 'King', to: 'Bob' },
    { from: 'King', to: 'Cara' },
    { from: 'Andy', to: 'Matt' },
    { from: 'Andy', to: 'Alex' },
    { from: 'Bob', to: 'Asha' },
    { from: 'Cara', to: 'Gwen' },
  ],
};

const ORDER: Record<string, string> = {
  King: '1st',
  Andy: '2nd',
  Matt: '3rd',
  Alex: '4th',
  Bob: '5th',
  Asha: '6th',
  Cara: '7th',
  Gwen: '8th',
};

const PARENT: Record<string, string> = {
  Andy: 'King',
  Bob: 'King',
  Cara: 'King',
  Matt: 'Andy',
  Alex: 'Andy',
  Asha: 'Bob',
  Gwen: 'Cara',
};

/**
 * One moment of the walk: names written in the line pink with their place, calls still
 * open as visited (the running one orange), the open calls' ladders bold.
 */
function walk(
  written: string[],
  calls: string[],
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'edges'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  const edges: NonNullable<GraphFrame['edges']> = [];
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'pink';
    const tag = ORDER[id];
    if (tag) tags[id] = tag;
  }
  calls.forEach((id, i) => {
    const tag = ORDER[id];
    if (tag) tags[id] = tag;
    const running = i === calls.length - 1;
    nodes[id] = running ? 'current' : 'visited';
    tones[id] = running ? 'orange' : 'yellow';
    const parent = PARENT[id];
    if (i > 0 && parent) edges.push({ from: parent, to: id, tone: 'orange', style: 'bold' });
  });
  return { nodes, tones, tags, edges };
}

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-monarchy-succession',
  solution: {
    approachId: 'adjacency-recursive-succession',
    label: 'Adjacency recursive succession',
    file: 'variants/adjacency-recursive-succession.go',
  },
  title: 'Monarchy Succession by calling each heir',
  kicker: 'A kid list for every name, and a visit that writes you, then visits your kids',
  steps: [
    {
      id: 'story',
      label: 'The royal scroll',
      title: 'Who is next in line for the crown?',
      tone: 'teal',
      body: [
        'A royal scroll has one line per parent: the parent’s name, then their children, oldest first. The very first name on the scroll is the [[teal|King]].',
        'The line of succession is: the King, then his oldest child and **all** of that child’s family, then the next child and their family, and so on.',
      ],
      note: 'Every person except the King appears as somebody’s child exactly once.',
      scene: {
        kind: 'story',
        headline: '“King Andy Bob Cara” · “Andy Matt Alex” · …',
        props: [
          { icon: 'scroll', label: 'Royal scroll', sub: '4 lines', tone: 'teal', badge: '4' },
          { icon: 'crown', label: 'The King', sub: 'first name read', tone: 'orange' },
          { icon: 'book', label: 'Line of heirs', sub: 'who comes next', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'names', tone: 'faint' },
          { from: 1, to: 2, label: 'orders', tone: 'faint', dashed: true },
        ],
        footer: 'This time: kid lists by name, and a walk that calls itself.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stack of people, or a visit?',
      tone: 'pink',
      body: [
        'The main way builds a person object for every name, then walks the tree with a stack, pushing each person’s kids [[orange|youngest first]] so the eldest pops next.',
        'This way keeps just [[green|a list of kid names for each name]], and walks it with a **visit** that calls itself: write me down, then visit each kid in birth order.',
      ],
      note: 'Both read every letter of the scroll once and visit each person once. No reversing here, but one call stays open per generation on the current line.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to walk the family',
        cards: [
          {
            title: 'Stack of people',
            lines: ['build a person per name', 'push kids youngest first', 'the main way'],
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Visit each heir',
            lines: ['name → kid names', 'write me, visit my kids', 'kids in birth order'],
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
        footer: 'Here we follow the visit.',
      },
    },
    {
      id: 'kid-lists',
      label: 'Kid lists',
      title: 'One list of kid names per parent',
      tone: 'blue',
      body: [
        'Read the scroll line by line and cut each line into names. The first name is the parent; the rest are [[blue|added to that parent’s kid list]], in order.',
        'No person objects are needed: a kid list is just names. The first parent read is the [[orange|King]].',
      ],
      note: 'A name with no line of its own, like Matt, simply has no list: an empty list of kids.',
      scene: {
        kind: 'grid',
        headline: 'children: each parent’s kid names',
        rowLabels: ['King', 'Andy', 'Bob', 'Cara'],
        colLabels: ['1st', '2nd', '3rd'],
        cells: [
          [_, _, _],
          [_, _, _],
          [_, _, _],
          [_, _, _],
        ],
        frames: [
          {
            hint: 'Line 1 “King Andy Bob Cara”: King is the first parent read, so he is the King.',
            values: [
              ['Andy', 'Bob', 'Cara'],
              [_, _, _],
              [_, _, _],
              [_, _, _],
            ],
            marks: [{ r: 0, c: 0, c2: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'line', value: '1 of 4' },
              { label: 'king', value: 'King', tone: 'orange' },
            ],
          },
          {
            hint: 'Line 2 “Andy Matt Alex”: Andy’s kid list gets Matt, then Alex.',
            values: [
              ['Andy', 'Bob', 'Cara'],
              ['Matt', 'Alex', _],
              [_, _, _],
              [_, _, _],
            ],
            marks: [{ r: 1, c: 0, c2: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'line', value: '2 of 4' },
              { label: 'Andy', value: 'Matt, Alex', tone: 'blue' },
            ],
          },
          {
            hint: 'Line 3 “Bob Asha”: Bob’s kid list gets Asha.',
            values: [
              ['Andy', 'Bob', 'Cara'],
              ['Matt', 'Alex', _],
              ['Asha', _, _],
              [_, _, _],
            ],
            marks: [{ r: 2, c: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'line', value: '3 of 4' },
              { label: 'Bob', value: 'Asha', tone: 'green' },
            ],
          },
          {
            hint: 'Line 4 “Cara Gwen”: Cara’s kid list gets Gwen. The scroll is read.',
            values: [
              ['Andy', 'Bob', 'Cara'],
              ['Matt', 'Alex', _],
              ['Asha', _, _],
              ['Gwen', _, _],
            ],
            marks: [{ r: 3, c: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'line', value: '4 of 4' },
              { label: 'lists', value: '4 parents' },
            ],
            say: { text: 'King’s list: Andy, Bob, Cara, oldest first', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'visit-rule',
      label: 'The visit rule',
      title: 'Write me, then visit my kids',
      tone: 'orange',
      body: [
        'visit(name) does two things: [[pink|write the name]] into the line, then call visit on each kid in the list, oldest first.',
        'A kid’s visit does the same for **their** kids, so a whole branch is written before the next sibling’s visit even starts.',
      ],
      note: 'This is a preorder walk: each person comes before all of their family below.',
      scene: {
        ...family,
        headline: 'Each colour = one kid’s whole visit',
        frames: [
          {
            hint: 'visit(King) writes King, then runs visit(Andy), visit(Bob), visit(Cara) in turn.',
            nodes: {
              King: 'done',
              Andy: 'done',
              Matt: 'done',
              Alex: 'done',
              Bob: 'done',
              Asha: 'done',
              Cara: 'done',
              Gwen: 'done',
            },
            tones: {
              King: 'orange',
              Andy: 'blue',
              Matt: 'blue',
              Alex: 'blue',
              Bob: 'green',
              Asha: 'green',
              Cara: 'purple',
              Gwen: 'purple',
            },
            say: { text: 'visit(Andy) covers all of blue before Bob starts', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The visits',
      title: 'Each visit writes, then calls',
      tone: 'green',
      body: [
        'Follow the calls. The strip shows the visits still open, oldest call first: the last one is running now.',
        'A visit with an empty kid list ends at once and hands control back to the visit that called it.',
      ],
      note: 'Tag = place in the line. Orange = the visit running now. Yellow = written, its visit waiting for its kids. Pink = written, its visit over.',
      scene: {
        ...family,
        headline: 'Tags = place in the line of succession',
        frames: [
          {
            hint: 'visit(King): write King, 1st. His kid list starts with Andy.',
            ...walk([], ['King']),
            strip: { label: 'calls', items: ['King'] },
            board: [{ label: 'written', value: '1' }],
          },
          {
            hint: 'visit(Andy): write Andy, 2nd. His list starts with Matt.',
            ...walk(['King'], ['King', 'Andy']),
            strip: { label: 'calls', items: ['King', 'Andy'] },
            board: [{ label: 'written', value: '2' }],
          },
          {
            hint: 'visit(Matt): write Matt, 3rd. Matt has no kid list, so this visit ends.',
            ...walk(['King', 'Andy'], ['King', 'Andy', 'Matt']),
            strip: { label: 'calls', items: ['King', 'Andy', 'Matt'] },
            board: [{ label: 'written', value: '3' }],
          },
          {
            hint: 'Back in Andy’s visit: next kid, visit(Alex). Write Alex, 4th. No kids: ends.',
            ...walk(['King', 'Andy', 'Matt'], ['King', 'Andy', 'Alex']),
            strip: { label: 'calls', items: ['King', 'Andy', 'Alex'] },
            board: [{ label: 'written', value: '4' }],
          },
          {
            hint: 'Andy’s list is finished, so his visit ends too. Back to the King’s visit.',
            ...walk(['King', 'Andy', 'Matt', 'Alex'], ['King']),
            strip: { label: 'calls', items: ['King'] },
            board: [
              { label: 'written', value: '4' },
              { label: 'ended', value: 'Andy', tone: 'blue' },
            ],
          },
          {
            hint: 'King’s next kid: visit(Bob). Write Bob, 5th. His list holds Asha.',
            ...walk(['King', 'Andy', 'Matt', 'Alex'], ['King', 'Bob']),
            strip: { label: 'calls', items: ['King', 'Bob'] },
            board: [{ label: 'written', value: '5' }],
          },
          {
            hint: 'visit(Asha): write Asha, 6th. No kids, so this visit ends.',
            ...walk(['King', 'Andy', 'Matt', 'Alex', 'Bob'], ['King', 'Bob', 'Asha']),
            strip: { label: 'calls', items: ['King', 'Bob', 'Asha'] },
            board: [{ label: 'written', value: '6' }],
          },
          {
            hint: 'Bob’s list is done, so his visit ends. King’s last kid: visit(Cara). Write Cara, 7th.',
            ...walk(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha'], ['King', 'Cara']),
            strip: { label: 'calls', items: ['King', 'Cara'] },
            board: [{ label: 'written', value: '7' }],
          },
          {
            hint: 'visit(Gwen): write Gwen, 8th. No kids: ends.',
            ...walk(
              ['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara'],
              ['King', 'Cara', 'Gwen'],
            ),
            strip: { label: 'calls', items: ['King', 'Cara', 'Gwen'] },
            board: [{ label: 'written', value: '8' }],
          },
          {
            hint: 'Cara’s list is done, then the King’s list is done. Every visit has ended.',
            ...walk(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara', 'Gwen'], []),
            strip: { label: 'calls', items: [] },
            board: [{ label: 'written', value: '8 names', tone: 'pink' }],
            say: { text: 'no visits left open → the line is complete', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line of succession',
      tone: 'pink',
      body: [
        'In order: [[orange|King]], then Andy’s family [[blue|Andy, Matt, Alex]], then Bob’s [[green|Bob, Asha]], then Cara’s [[purple|Cara, Gwen]].',
        'Each bracket is exactly what one of the King’s kids wrote during their visit.',
      ],
      note: 'monarchySuccessionOrder(lines) → King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen, the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'order, first in line on the left',
        rows: [
          {
            label: 'order',
            values: ['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara', 'Gwen'],
          },
        ],
        frames: [
          {
            hint: 'visit(Andy) wrote 3 names, visit(Bob) 2, visit(Cara) 2.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 5, tone: 'green', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'people', value: '8' },
              { label: 'first heir', value: 'Andy' },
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
        'The first loop turns the scroll into kid lists. visit is a little function that calls itself: append me, then visit every kid in the list.',
      ],
      note: 'Looking up a name with no line gives an empty list, so the loop inside visit just does not run.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc monarchySuccessionOrder(lines []string) []string {\n\tchildren := make(map[string][]string)\n\tking := ""\n\tfor _, line := range lines {\n\t\tparts := strings.Fields(line)\n\t\tif len(parts) < 2 {\n\t\t\tcontinue\n\t\t}\n\t\tparent := parts[0]\n\t\tif king == "" {\n\t\t\tking = parent\n\t\t}\n\t\tchildren[parent] = append(children[parent], parts[1:]...)\n\t}\n\tif king == "" {\n\t\treturn nil\n\t}\n\torder := make([]string, 0)\n\tvar visit func(string)\n\tvisit = func(member string) {\n\t\torder = append(order, member)\n\t\tfor _, successor := range children[member] {\n\t\t\tvisit(successor)\n\t\t}\n\t}\n\tvisit(king)\n\treturn order\n}',
        notes: [
          {
            match: 'children := make(map[string][]string)',
            note: 'name → list of kid names',
            tone: 'blue',
            role: 'setup',
            why: 'Plain name lists replace the main way’s person objects: no tree nodes are built at all.',
          },
          {
            match: 'king := ""',
            note: 'no King found yet',
            tone: 'orange',
            role: 'setup',
            why: 'The King is simply the first parent on the scroll, so it is remembered while reading.',
          },
          {
            match: 'for _, line := range lines {',
            note: 'read the scroll line by line',
            tone: 'teal',
            role: 'loop',
            why: 'Each line names one parent and their kids, oldest first.',
          },
          {
            match: 'parts := strings.Fields(line)',
            note: 'cut a scroll line into names',
            tone: 'teal',
            role: 'setup',
            why: 'Splitting on spaces gives the parent first, then the kids.',
          },
          {
            match: 'if len(parts) < 2 {',
            note: 'a line with no kids?',
            tone: 'yellow',
            role: 'guard',
            why: 'A lone name adds nobody to the line, so it is skipped.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to add to any kid list.',
          },
          {
            match: 'parent := parts[0]',
            note: 'the first name is the parent',
            tone: 'teal',
            role: 'lookup',
            why: '“King Andy Bob Cara” makes King the parent.',
          },
          {
            match: 'if king == "" {',
            note: 'first parent we have read?',
            tone: 'orange',
            role: 'compare',
            why: 'Only the very first parent becomes the King.',
          },
          {
            match: 'king = parent',
            note: 'the first parent read is the King',
            tone: 'orange',
            role: 'store',
            why: 'The walk will start from this name.',
          },
          {
            match: 'children[parent] = append(children[parent], parts[1:]...)',
            note: 'add the kids, oldest first',
            tone: 'blue',
            role: 'store',
            why: 'Keeping birth order here means the visit needs no reversing, unlike the main way’s stack.',
          },
          {
            match: 'if king == "" {',
            note: 'an empty scroll?',
            tone: 'yellow',
            role: 'guard',
            why: 'No parent line means no King and no line of succession.',
          },
          {
            match: 'return nil',
            note: 'nobody to crown',
            tone: 'yellow',
            role: 'result',
            why: 'The answer is empty.',
          },
          {
            match: 'order := make([]string, 0)',
            note: 'the line of succession, empty',
            tone: 'pink',
            role: 'setup',
            why: 'Names are appended in the order the visits write them.',
          },
          {
            match: 'var visit func(string)',
            note: 'name the visit',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring visit first lets the closure call itself.',
          },
          {
            match: 'visit = func(member string) {',
            note: 'visit: me, then my kids',
            tone: 'purple',
            role: 'recurse',
            why: 'Recursion replaces the main way’s stack; one call stays open per generation on the line.',
          },
          {
            match: 'order = append(order, member)',
            note: 'visit: write me into the line…',
            tone: 'pink',
            role: 'push',
            why: 'Writing before the kids makes each person come before their whole family: preorder.',
          },
          {
            match: 'for _, successor := range children[member] {',
            note: '…then each kid, oldest first',
            tone: 'green',
            role: 'loop',
            why: 'A name with no line, like Matt, has an empty list, so this loop just does not run.',
          },
          {
            match: 'visit(successor)',
            note: 'a kid’s whole family before the next kid',
            tone: 'purple',
            role: 'recurse',
            why: 'Andy’s visit writes Matt and Alex before Bob’s visit even starts.',
          },
          {
            match: 'visit(king)',
            note: 'start the walk at the King',
            tone: 'orange',
            role: 'recurse',
            why: 'One visit from the top writes all 8 names.',
          },
          {
            match: 'return order',
            note: 'the line of succession',
            tone: 'pink',
            role: 'result',
            why: 'King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen.',
          },
        ],
        cost: {
          time: 'read each letter once, visit each person once → O(B + n)',
          space: 'kid lists + the line + open visits → O(B + n)',
        },
      },
    },
  ],
};

export default spec;
