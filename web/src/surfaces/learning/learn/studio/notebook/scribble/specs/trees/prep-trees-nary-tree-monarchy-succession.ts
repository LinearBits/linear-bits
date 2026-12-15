import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: lines = ["King Andy Bob Cara", "Andy Matt Alex", "Bob Asha", "Cara Gwen"]
 *   → [King Andy Matt Alex Bob Asha Cara Gwen].
 * buildMonarchyMap: King → (Andy, Bob, Cara), Andy → (Matt, Alex), Bob → (Asha), Cara → (Gwen);
 * king = King (first name of the first line).
 * Instrumented catalog solution, preorder with a stack (successors pushed in reverse):
 *   stack [King]
 *   pop King  push Cara Bob Andy → [Cara Bob Andy]        res King
 *   pop Andy  push Alex Matt     → [Cara Bob Alex Matt]   res + Andy
 *   pop Matt                     → [Cara Bob Alex]        res + Matt
 *   pop Alex                     → [Cara Bob]             res + Alex
 *   pop Bob   push Asha          → [Cara Asha]            res + Bob
 *   pop Asha                     → [Cara]                 res + Asha
 *   pop Cara  push Gwen          → [Gwen]                 res + Cara
 *   pop Gwen                     → []                     res + Gwen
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

/** Crowned-in-line names done (tag = place in line), names on the stack frontier, the popped one orange. */
function line(
  placed: string[],
  stacked: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of placed) {
    nodes[id] = 'done';
    tones[id] = 'pink';
    const tag = ORDER[id];
    if (tag) tags[id] = tag;
  }
  for (const id of stacked) nodes[id] = 'frontier';
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
    const tag = ORDER[now];
    if (tag) tags[now] = tag;
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-nary-tree-monarchy-succession',
  title: 'How Monarchy Succession works',
  kicker: 'Who wears the crown next? The eldest child’s whole family line comes first',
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
        footer: 'Lines: Bob Asha · Cara Gwen complete the scroll.',
      },
    },
    {
      id: 'build',
      label: 'Build the tree',
      title: 'Turn the scroll into a family tree',
      tone: 'blue',
      body: [
        'Read the scroll line by line. Split each line into names. The first name is the parent; every name after it is added to that parent’s list of children, in order.',
        'A map from name to person makes sure each name becomes **one** person, even when it shows up on two lines.',
      ],
      note: 'The first parent ever read becomes the King.',
      scene: {
        ...family,
        headline: 'The tree grows one scroll line at a time',
        frames: [
          {
            hint: 'Line 1 “King Andy Bob Cara”: the first parent read is the King. His kids: Andy, Bob, Cara.',
            hide: ['Matt', 'Alex', 'Asha', 'Gwen'],
            nodes: { King: 'current', Andy: 'frontier', Bob: 'frontier', Cara: 'frontier' },
            tones: { King: 'orange' },
            board: [
              { label: 'line', value: '1 of 4' },
              { label: 'king', value: 'King', tone: 'orange' },
            ],
          },
          {
            hint: 'Line 2 “Andy Matt Alex”: Andy is already in the map. Add Matt, then Alex, as his kids.',
            hide: ['Asha', 'Gwen'],
            nodes: { Andy: 'current', Matt: 'frontier', Alex: 'frontier' },
            tones: { Andy: 'orange' },
            board: [
              { label: 'line', value: '2 of 4' },
              { label: 'Andy kids', value: 'Matt, Alex' },
            ],
          },
          {
            hint: 'Line 3 “Bob Asha”: Bob gets one child, Asha.',
            hide: ['Gwen'],
            nodes: { Bob: 'current', Asha: 'frontier' },
            tones: { Bob: 'orange' },
            board: [
              { label: 'line', value: '3 of 4' },
              { label: 'Bob kids', value: 'Asha' },
            ],
          },
          {
            hint: 'Line 4 “Cara Gwen”: Cara gets Gwen. The family tree is complete: 8 people.',
            nodes: { Cara: 'current', Gwen: 'frontier' },
            tones: { Cara: 'orange' },
            board: [
              { label: 'line', value: '4 of 4' },
              { label: 'people', value: '8' },
            ],
          },
        ],
      },
    },
    {
      id: 'by-generation',
      label: 'By generation?',
      title: 'All the children before any grandchild?',
      tone: 'pink',
      body: [
        'Tempting: list the family generation by generation: King, Andy, Bob, Cara, then Matt, Alex, Asha, Gwen.',
        'But the crown passes **down** Andy’s family first. If Andy is gone, his son [[green|Matt]] is next, before his uncle Bob.',
      ],
      note: 'An oldest child’s family always outranks a younger sibling.',
      scene: {
        kind: 'cards',
        headline: 'Who comes right after Andy?',
        cards: [
          {
            title: 'By generation',
            lines: ['King, Andy, Bob, Cara…', 'then Matt, Alex…', 'Bob before Matt: wrong'],
            value: 'Bob',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'Families first',
            lines: ['King, Andy, then', 'Andy’s kids Matt, Alex', 'only then Bob'],
            value: 'Matt',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
        footer: 'The second order is a preorder walk of the tree.',
      },
    },
    {
      id: 'preorder',
      label: 'Preorder',
      title: 'Me, then each child’s whole family',
      tone: 'orange',
      body: [
        'The rule is a **preorder** walk: write yourself, then walk your oldest child’s whole family, then the next child’s, and so on.',
        'The tags show the place each person gets in the line of succession.',
      ],
      note: 'Andy’s branch (2nd–4th) is finished before Bob (5th) even starts.',
      scene: {
        ...family,
        headline: 'Tags = place in the line of succession',
        frames: [
          {
            hint: 'King 1st; Andy’s branch 2nd–4th; Bob’s branch 5th–6th; Cara’s branch 7th–8th.',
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
            tags: ORDER,
          },
        ],
      },
    },
    {
      id: 'stack',
      label: 'Stack walk',
      title: 'A stack keeps the eldest on top',
      tone: 'green',
      body: [
        'Use a stack. Pop the top person and write them down. Then push their children **youngest first**, so the oldest child lands on top and is popped next.',
      ],
      note: 'Dashed = waiting on the stack. Pink = already in the line. The stack’s top is its last item.',
      scene: {
        ...family,
        headline: 'Tags = place in the line of succession',
        frames: [
          {
            hint: 'Start: the stack holds only the King.',
            ...line([], ['King'], null),
            strip: { label: 'stack', items: ['King'] },
            board: [{ label: 'res', value: '(empty)' }],
          },
          {
            hint: 'Pop King, write him 1st. Push Cara, Bob, Andy: youngest first, so Andy is on top.',
            ...line([], ['Andy', 'Bob', 'Cara'], 'King'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Andy'] },
            board: [
              { label: 'pop', value: 'King' },
              { label: 'push', value: 'Cara, Bob, Andy' },
            ],
          },
          {
            hint: 'Pop Andy, 2nd. Push Alex, then Matt: Matt goes on top, above his uncle Bob.',
            ...line(['King'], ['Bob', 'Cara', 'Matt', 'Alex'], 'Andy'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Alex', 'Matt'] },
            board: [
              { label: 'pop', value: 'Andy' },
              { label: 'push', value: 'Alex, Matt' },
            ],
          },
          {
            hint: 'Pop Matt, 3rd. He has no kids, nothing to push.',
            ...line(['King', 'Andy'], ['Bob', 'Cara', 'Alex'], 'Matt'),
            strip: { label: 'stack', items: ['Cara', 'Bob', 'Alex'] },
            board: [
              { label: 'pop', value: 'Matt' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Alex, 4th. No kids. Andy’s whole family is now in line.',
            ...line(['King', 'Andy', 'Matt'], ['Bob', 'Cara'], 'Alex'),
            strip: { label: 'stack', items: ['Cara', 'Bob'] },
            board: [
              { label: 'pop', value: 'Alex' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Bob, 5th. Push his one child, Asha.',
            ...line(['King', 'Andy', 'Matt', 'Alex'], ['Cara', 'Asha'], 'Bob'),
            strip: { label: 'stack', items: ['Cara', 'Asha'] },
            board: [
              { label: 'pop', value: 'Bob' },
              { label: 'push', value: 'Asha' },
            ],
          },
          {
            hint: 'Pop Asha, 6th. No kids.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob'], ['Cara'], 'Asha'),
            strip: { label: 'stack', items: ['Cara'] },
            board: [
              { label: 'pop', value: 'Asha' },
              { label: 'push', value: '(none)' },
            ],
          },
          {
            hint: 'Pop Cara, 7th. Push her child, Gwen.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha'], ['Gwen'], 'Cara'),
            strip: { label: 'stack', items: ['Gwen'] },
            board: [
              { label: 'pop', value: 'Cara' },
              { label: 'push', value: 'Gwen' },
            ],
          },
          {
            hint: 'Pop Gwen, 8th. The stack is empty: everyone is in line.',
            ...line(['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara'], [], 'Gwen'),
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'pop', value: 'Gwen' },
              { label: 'res', value: '8 names', tone: 'pink' },
            ],
            say: { text: 'stack empty → the line is complete', tone: 'pink' },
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
        'Each family branch sits together in one unbroken run.',
      ],
      note: 'monarchySuccessionOrder(lines) → King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen.',
      scene: {
        kind: 'array',
        headline: 'res, first in line on the left',
        rows: [
          { label: 'res', values: ['King', 'Andy', 'Matt', 'Alex', 'Bob', 'Asha', 'Cara', 'Gwen'] },
        ],
        frames: [
          {
            hint: 'Brackets mark each child’s whole family: 3 people, 2 people, 2 people.',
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
        'buildMonarchyMap turns the scroll into a tree, splitFields cuts a line into names, and preorderSuccessors walks the tree with a stack, pushing children in reverse.',
      ],
      note: 'Pushing in reverse is what puts the oldest child on top of the stack.',
      scene: {
        kind: 'code',
        code: 'type Member struct {\n\tName       string\n\tSuccessors []*Member\n}\n\ntype Monarchy struct {\n\tmembers map[string]*Member\n\tking    *Member\n}\n\nfunc buildMonarchyMap(lines []string) *Monarchy {\n\tm := &Monarchy{members: make(map[string]*Member)}\n\tfor _, line := range lines {\n\t\tparts := splitFields(line)\n\t\tif len(parts) < 2 {\n\t\t\tcontinue\n\t\t}\n\t\tparentName := parts[0]\n\t\tif m.members[parentName] == nil {\n\t\t\tm.members[parentName] = &Member{Name: parentName}\n\t\t}\n\t\tif m.king == nil {\n\t\t\tm.king = m.members[parentName]\n\t\t}\n\t\tfor i := 1; i < len(parts); i++ {\n\t\t\tchildName := parts[i]\n\t\t\tif m.members[childName] == nil {\n\t\t\t\tm.members[childName] = &Member{Name: childName}\n\t\t\t}\n\t\t\tm.members[parentName].Successors = append(m.members[parentName].Successors, m.members[childName])\n\t\t}\n\t}\n\treturn m\n}\n\nfunc splitFields(s string) []string {\n\tout := make([]string, 0)\n\tcur := ""\n\tfor _, ch := range s {\n\t\tif ch == \' \' || ch == \'\\t\' {\n\t\t\tif cur != "" {\n\t\t\t\tout = append(out, cur)\n\t\t\t\tcur = ""\n\t\t\t}\n\t\t} else {\n\t\t\tcur += string(ch)\n\t\t}\n\t}\n\tif cur != "" {\n\t\tout = append(out, cur)\n\t}\n\treturn out\n}\n\nfunc monarchySuccessionOrder(lines []string) []string {\n\tm := buildMonarchyMap(lines)\n\tif m.king == nil {\n\t\treturn nil\n\t}\n\treturn preorderSuccessors(m.king)\n}\n\nfunc preorderSuccessors(root *Member) []string {\n\tif root == nil {\n\t\treturn nil\n\t}\n\tres := make([]string, 0)\n\tstack := []*Member{root}\n\tfor len(stack) > 0 {\n\t\tcurr := stack[len(stack)-1]\n\t\tstack = stack[:len(stack)-1]\n\t\tres = append(res, curr.Name)\n\t\tfor i := len(curr.Successors) - 1; i >= 0; i-- {\n\t\t\tstack = append(stack, curr.Successors[i])\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'm := &Monarchy{members: make(map[string]*Member)}',
            note: 'an empty family book',
            tone: 'blue',
            role: 'setup',
            why: 'Names are looked up again and again, so a map from name to person is built first.',
          },
          {
            match: 'for _, line := range lines {',
            note: 'read the scroll line by line',
            tone: 'teal',
            role: 'loop',
            why: 'Each line names one parent and their children.',
          },
          {
            match: 'parts := splitFields(line)',
            note: 'one scroll line → names',
            tone: 'teal',
            role: 'recurse',
            why: 'Splitting on spaces gives the parent first, then the children oldest first.',
          },
          {
            match: 'if len(parts) < 2 {',
            note: 'a parent with no children?',
            tone: 'teal',
            role: 'guard',
            why: 'A line with fewer than two names adds no child, so it is skipped.',
          },
          {
            match: 'continue',
            note: 'skip this line',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing to link on a line without children.',
          },
          {
            match: 'parentName := parts[0]',
            note: 'the first name is the parent',
            tone: 'teal',
            role: 'setup',
            why: "The scroll's format puts the parent before the children.",
          },
          {
            match: 'if m.members[parentName] == nil {',
            note: 'new name?',
            tone: 'blue',
            role: 'lookup',
            why: 'Andy appears as a child and as a parent, but must be one person.',
          },
          {
            match: 'm.members[parentName] = &Member{Name: parentName}',
            note: 'the map keeps one person per name',
            tone: 'blue',
            role: 'store',
            why: 'The person is made once, the first time the name is seen.',
          },
          {
            match: 'if m.king == nil {',
            note: 'no King yet?',
            tone: 'orange',
            role: 'guard',
            why: 'Only the very first parent read should become the King.',
          },
          {
            match: 'm.king = m.members[parentName]',
            note: 'first parent read is the King',
            tone: 'orange',
            role: 'store',
            why: "The scroll starts with the King's line.",
          },
          {
            match: 'for i := 1; i < len(parts); i++ {',
            note: 'every child, oldest first',
            tone: 'blue',
            role: 'loop',
            why: "Names after the first are the parent's children, already in age order.",
          },
          {
            match: 'childName := parts[i]',
            note: "this child's name",
            tone: 'blue',
            role: 'setup',
            why: 'Each child is looked up or made like the parent.',
          },
          {
            match: 'if m.members[childName] == nil {',
            note: 'new name?',
            tone: 'blue',
            role: 'lookup',
            why: 'The child may have appeared before; reuse that person if so.',
          },
          {
            match: 'm.members[childName] = &Member{Name: childName}',
            note: 'make the child',
            tone: 'blue',
            role: 'store',
            why: 'Matt is made here, the first time his name shows up.',
          },
          {
            match:
              'm.members[parentName].Successors = append(m.members[parentName].Successors, m.members[childName])',
            note: 'add the child, oldest first',
            tone: 'blue',
            role: 'push',
            why: 'Appending keeps birth order, which the succession rule depends on.',
          },
          {
            match: 'return m',
            note: 'the family tree is built',
            tone: 'blue',
            role: 'result',
            why: 'The book holds every person and the King at the top.',
          },
          {
            match: 'out := make([]string, 0)',
            note: 'the names found so far',
            tone: 'teal',
            role: 'setup',
            why: 'The helper collects words one by one.',
          },
          {
            match: 'cur := ""',
            note: 'the word being spelled',
            tone: 'teal',
            role: 'setup',
            why: 'Letters build up here until a space ends the word.',
          },
          {
            match: 'for _, ch := range s {',
            note: 'read each letter',
            tone: 'teal',
            role: 'loop',
            why: 'A space or tab marks where one name ends.',
          },
          {
            match: "if ch == ' ' ||",
            note: 'a space or tab?',
            tone: 'teal',
            role: 'branch',
            why: 'Gaps separate names; letters belong to the current name.',
          },
          {
            match: 'if cur != "" {',
            note: 'a word was building?',
            tone: 'teal',
            role: 'guard',
            why: 'Two spaces in a row must not make an empty name.',
          },
          {
            match: 'out = append(out, cur)',
            note: 'save the finished name',
            tone: 'teal',
            role: 'push',
            why: '"King" is saved when the space after it is reached.',
          },
          {
            match: 'cur = ""',
            note: 'start a new word',
            tone: 'teal',
            role: 'update',
            why: 'The next letters belong to the next name.',
          },
          {
            match: 'cur += string(ch)',
            note: 'add the letter to the word',
            tone: 'teal',
            role: 'update',
            why: 'Letters join the name being spelled.',
          },
          {
            match: 'if cur != "" {',
            note: 'a last word left?',
            tone: 'teal',
            role: 'guard',
            why: 'The last name has no space after it, so it is saved here.',
          },
          {
            match: 'out = append(out, cur)',
            note: 'save the last name',
            tone: 'teal',
            role: 'push',
            why: '"Cara" ends the first line with no space after it.',
          },
          {
            match: 'return out',
            note: 'the names on the line',
            tone: 'teal',
            role: 'result',
            why: 'King, Andy, Bob, Cara for the first line.',
          },
          {
            match: 'm := buildMonarchyMap(lines)',
            note: 'scroll → family tree',
            tone: 'blue',
            role: 'recurse',
            why: 'The walk needs the tree, not the scroll.',
          },
          {
            match: 'if m.king == nil {',
            note: 'empty scroll?',
            tone: 'yellow',
            role: 'guard',
            why: 'No lines means no King and no line of succession.',
          },
          {
            match: 'return nil',
            note: 'nobody to crown',
            tone: 'yellow',
            role: 'result',
            why: 'An empty answer for an empty scroll.',
          },
          {
            match: 'return preorderSuccessors(m.king)',
            note: 'walk from the King',
            tone: 'orange',
            role: 'result',
            why: 'Succession is a preorder walk starting at the King.',
          },
          {
            match: 'if root == nil {',
            note: 'no root?',
            tone: 'yellow',
            role: 'guard',
            why: 'The walk must survive being handed nothing.',
          },
          {
            match: 'return nil',
            note: 'nothing to list',
            tone: 'yellow',
            role: 'result',
            why: 'No person, no line.',
          },
          {
            match: 'res := make([]string, 0)',
            note: 'the line of succession',
            tone: 'pink',
            role: 'setup',
            why: 'Names are written here in the order they are popped.',
          },
          {
            match: 'stack := []*Member{root}',
            note: 'start: just the King on the stack',
            tone: 'green',
            role: 'setup',
            why: 'A stack makes the walk go deep into one family before the next.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'until everyone is written',
            tone: 'green',
            role: 'loop',
            why: 'Each person is pushed once and popped once.',
          },
          {
            match: 'curr := stack[len(stack)-1]',
            note: 'the top person…',
            tone: 'orange',
            role: 'lookup',
            why: 'The top is always the next person in line: Andy right after the King.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'off the stack',
            tone: 'orange',
            role: 'pop',
            why: 'Each person is written only once.',
          },
          {
            match: 'res = append(res, curr.Name)',
            note: '…and write them into the line',
            tone: 'pink',
            role: 'push',
            why: "Write yourself before any of your family: that's preorder.",
          },
          {
            match: 'for i := len(curr.Successors) - 1; i >= 0; i-- {',
            note: 'push youngest first: eldest on top',
            tone: 'purple',
            role: 'loop',
            why: 'Pushing Cara, Bob, Andy leaves Andy on top, so the oldest child goes next.',
          },
          {
            match: 'stack = append(stack, curr.Successors[i])',
            note: 'push this child',
            tone: 'purple',
            role: 'push',
            why: "Each child waits until the older siblings' whole families are done.",
          },
          {
            match: 'return res',
            note: 'King, Andy, Matt, Alex, Bob…',
            tone: 'pink',
            role: 'result',
            why: 'Each family branch comes out as one unbroken run.',
          },
        ],
        cost: {
          time: 'read every name once, pop every person once → O(n)',
          space: 'the map + the stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
