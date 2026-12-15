import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example, from the catalog solution: addContact 123 Ann, 129 Bo, 15 Cy, 23 Dee, then
 * lookup(129) → Bo, lookup(12) → nothing, suggest(12) → [Ann, Bo],
 * suggest(1) → [Ann, Bo, Cy], suggest(7) → [].
 * Node ids are the digits typed so far. Each circle's tag holds the first letters of
 * every name on its list (Ann, Bo, Cy, Dee start with A, B, C, D).
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'top', x: 58, y: 2 },
    { id: '1', x: 34, y: 34 },
    { id: '2', x: 84, y: 34 },
    { id: '12', x: 18, y: 66 },
    { id: '15', x: 54, y: 66 },
    { id: '23', x: 84, y: 66 },
    { id: '123', x: 6, y: 98 },
    { id: '129', x: 32, y: 98 },
  ],
  edges: [
    { from: 'top', to: '1' },
    { from: 'top', to: '2' },
    { from: '1', to: '12' },
    { from: '1', to: '15' },
    { from: '2', to: '23' },
    { from: '12', to: '123' },
    { from: '12', to: '129' },
  ],
};

/** Tags after all four contacts are saved. */
const FULL: Record<string, string> = {
  top: 'ABCD',
  '1': 'ABC',
  '2': 'D',
  '12': 'AB',
  '15': 'C',
  '23': 'D',
  '123': 'A',
  '129': 'B',
};

const path = (tone: 'green' | 'purple', ...ids: string[]): NonNullable<GraphFrame['edges']> =>
  ids.slice(1).map((id, i) => ({ from: ids[i]!, to: id, tone }));

const spec: ScribbleSpec = {
  itemId: 'prep-design-phone-directory',
  title: 'How the Phone Directory works',
  kicker: 'A class phone book, a map on the fridge, and a tree of digits with name lists',
  steps: [
    {
      id: 'story',
      label: 'The class phone book',
      title: 'Type a few digits, see who matches',
      tone: 'teal',
      body: [
        'Your class keeps a phone book. Each friend has a **number** made of digits, like 123, and a **name**, like Ann.',
        'You want to save friends and find the name for a whole number. And — like a real phone — you want to type the first few digits and see [[purple|everyone]] whose number starts that way.',
      ],
      note: 'The first digits are called a **prefix**. 12 is a prefix of 123 and of 129.',
      scene: {
        kind: 'story',
        headline: 'Who has a number starting with 12?',
        props: [
          { icon: 'book', label: 'Phone book', sub: '4 friends', tone: 'teal' },
          { icon: 'phone', label: 'Type 1, 2…', sub: 'a few digits', tone: 'blue' },
          { icon: 'person', label: 'Matches', sub: 'Ann 123, Bo 129', tone: 'purple' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'search', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Names come back in the order they were saved.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The phone book has three buttons',
      tone: 'blue',
      body: [
        '[[green|addContact(number, name)]] saves a friend. Every number is new. [[blue|lookup(number)]] gives the name for a **whole** number, or nothing.',
        '[[purple|suggest(prefix)]] gives the names of everyone whose number starts with prefix, first saved first.',
      ],
      note: 'lookup needs the whole number. suggest is happy with only the start.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the book answers',
        cards: [
          {
            title: 'addContact',
            lines: ['save a', 'new friend', '(number, name)'],
            tone: 'green',
            icon: 'phone',
          },
          {
            title: 'lookup',
            lines: ['who owns', 'the number?', '(number) → name'],
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'suggest',
            lines: ['who starts', 'like this?', '(prefix) → names'],
            tone: 'purple',
            icon: 'bulb',
          },
        ],
        footer: 'A real phone book has thousands of friends.',
      },
    },
    {
      id: 'slow-ways',
      label: 'Three ideas',
      title: 'Read every number every time?',
      tone: 'pink',
      body: [
        'Idea 1: for suggest, read **every** number in the book and keep the ones that start right. Fine for 4 friends, slow for 10,000.',
        'Idea 2: a tree of digits, then dig through every branch below the prefix. But names come out in digit order, so you must sort them back into saved order.',
      ],
      note: 'Idea 3 wins: every stop in the tree keeps its own ready-made list of names.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to answer suggest',
        cards: [
          {
            title: 'Check all',
            lines: ['read all', 'the numbers', 'keep the matches'],
            value: 'slow',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Dig below',
            lines: ['dig all', 'branches', 'then sort again'],
            value: 'better',
            tone: 'orange',
            icon: 'tree',
          },
          {
            title: 'List per stop',
            lines: ['each stop', 'keeps names', 'answer = a copy'],
            value: 'fast',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'A little extra writing when saving = instant answers.',
      },
    },
    {
      id: 'helpers',
      label: 'Two helpers',
      title: 'A map and a tree of digits',
      tone: 'green',
      body: [
        'Helper 1, the [[blue|map]]: like a list on the fridge, each whole number → its name. lookup reads it in one look.',
        'Helper 2, the [[purple|digit tree]]: a **trie** is a tree where each step down is one digit. Every circle keeps a list of everyone whose number passes through it.',
      ],
      note: 'Circle 12 is the stop for every number that starts with 12.',
      scene: {
        kind: 'cards',
        headline: 'One helper for each kind of question',
        cards: [
          {
            title: 'The map',
            lines: ['whole number → name', '129 → Bo', 'answers lookup'],
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'The digit tree',
            lines: ['one digit per step down', 'each circle: a name list', 'answers suggest'],
            tone: 'purple',
            icon: 'tree',
          },
        ],
        footer: 'addContact writes into both helpers.',
      },
    },
    {
      id: 'save',
      label: 'Save four friends',
      title: 'Write the name at every stop',
      tone: 'green',
      body: [
        'To save a friend, walk down one digit at a time, making any missing circle. Write the name on the list of **every** circle on the way — the top one too.',
        'Each tag shows the first letters of the names on that circle’s list: Ann, Bo, Cy and Dee start with A, B, C and D.',
      ],
      note: 'Names join the end of each list, so every list stays in saved order.',
      scene: {
        ...tree,
        headline: 'Saving 123, 129, 15 and 23',
        frames: [
          {
            hint: 'addContact("123", "Ann"): make circles 1, 12, 123. Write Ann on all of them.',
            hide: ['2', '15', '23', '129'],
            nodes: { '123': 'current' },
            tags: { top: 'A', '1': 'A', '12': 'A', '123': 'A' },
            edges: path('green', 'top', '1', '12', '123'),
            board: [
              { label: 'call', value: 'addContact(123, Ann)', tone: 'green' },
              { label: 'new', value: '3 circles', tone: 'green' },
            ],
          },
          {
            hint: 'addContact("129", "Bo"): 1 and 12 are there. Make 129. Bo joins every list.',
            hide: ['2', '15', '23'],
            nodes: { '129': 'current' },
            tags: { top: 'AB', '1': 'AB', '12': 'AB', '123': 'A', '129': 'B' },
            edges: path('green', 'top', '1', '12', '129'),
            board: [
              { label: 'call', value: 'addContact(129, Bo)', tone: 'green' },
              { label: 'new', value: '1 circle', tone: 'green' },
            ],
          },
          {
            hint: 'addContact("15", "Cy"): through 1, then make 15. Cy is on 3 lists.',
            hide: ['2', '23'],
            nodes: { '15': 'current' },
            tags: { top: 'ABC', '1': 'ABC', '12': 'AB', '15': 'C', '123': 'A', '129': 'B' },
            edges: path('green', 'top', '1', '15'),
            board: [
              { label: 'call', value: 'addContact(15, Cy)', tone: 'green' },
              { label: 'new', value: '1 circle', tone: 'green' },
            ],
          },
          {
            hint: 'addContact("23", "Dee"): no 2 door at the top. Make 2, then 23. Write Dee.',
            nodes: { '23': 'current' },
            tags: FULL,
            edges: path('green', 'top', '2', '23'),
            board: [
              { label: 'call', value: 'addContact(23, Dee)', tone: 'green' },
              { label: 'new', value: '2 circles', tone: 'green' },
            ],
            say: { text: 'the top circle lists everyone: A B C D', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lookup',
      label: 'Lookup in the map',
      title: 'lookup only takes whole numbers',
      tone: 'blue',
      body: [
        'lookup does not need the tree at all. It asks the [[blue|map]]: is this exact number written down? Yes → the name. No → nothing.',
        'Careful: 12 is the start of two numbers, but nobody’s number **is** 12.',
      ],
      note: 'In Go, lookup gives back two things: the name and ok (true or false).',
      scene: {
        kind: 'array',
        headline: 'The map: whole number → name',
        showIndex: false,
        rows: [
          { label: 'number', values: ['123', '129', '15', '23'] },
          { label: 'name', values: ['Ann', 'Bo', 'Cy', 'Dee'] },
        ],
        frames: [
          {
            hint: 'lookup("129"): the map has 129 → Bo. One look.',
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'ring' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue' }],
            board: [
              { label: 'call', value: 'lookup(129)', tone: 'blue' },
              { label: 'gives', value: 'Bo', tone: 'pink' },
            ],
          },
          {
            hint: 'lookup("12"): 123 and 129 start with 12, but no number is exactly 12.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'call', value: 'lookup(12)', tone: 'blue' },
              { label: 'gives', value: 'nothing', tone: 'red' },
            ],
            say: { text: 'lookup wants the whole number', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'suggest',
      label: 'Suggest from the tree',
      title: 'Walk the prefix, copy the list',
      tone: 'purple',
      body: [
        'suggest walks down the tree, one digit of the prefix per step. Then it hands back a copy of that circle’s list — the list was already written while saving.',
        'If a door is missing on the way, nobody’s number starts like that: the answer is an empty list.',
      ],
      note: 'No digging and no sorting: the answer is waiting at the stop.',
      scene: {
        ...tree,
        headline: 'All four friends saved',
        frames: [
          {
            hint: 'suggest("12"): walk 1 → 12. Circle 12’s list is Ann, Bo. Copy it.',
            nodes: { '12': 'current' },
            tags: FULL,
            edges: path('purple', 'top', '1', '12'),
            strip: { label: 'names', items: ['Ann', 'Bo'] },
            board: [
              { label: 'call', value: 'suggest(12)', tone: 'purple' },
              { label: 'gives', value: 'Ann, Bo', tone: 'pink' },
            ],
          },
          {
            hint: 'suggest("1"): one step to circle 1. Its list: Ann, Bo, Cy — saved order.',
            nodes: { '1': 'current' },
            tags: FULL,
            edges: path('purple', 'top', '1'),
            strip: { label: 'names', items: ['Ann', 'Bo', 'Cy'] },
            board: [
              { label: 'call', value: 'suggest(1)', tone: 'purple' },
              { label: 'gives', value: 'Ann, Bo, Cy', tone: 'pink' },
            ],
          },
          {
            hint: 'suggest("7"): the top has doors 1 and 2, but no 7. Empty list.',
            nodes: { top: 'current' },
            tones: { top: 'red' },
            tags: FULL,
            strip: { label: 'names', items: [] },
            board: [
              { label: 'call', value: 'suggest(7)', tone: 'purple' },
              { label: 'gives', value: '[ ] empty', tone: 'red' },
            ],
            say: { text: 'no 7 door → nobody starts with 7', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answers',
      label: 'The answers',
      title: 'What the phone book said',
      tone: 'pink',
      body: [
        'Two lookups and three suggests, in the order they were pressed. The map answered the lookups; the tree answered the suggests.',
      ],
      note: 'Answers: Bo, nothing, [Ann, Bo], [Ann, Bo, Cy], [ ].',
      scene: {
        kind: 'cards',
        headline: 'Every answer, in order',
        cards: [
          {
            title: 'lookup said',
            lines: ['129 → Bo', '12 → nothing'],
            tone: 'blue',
            icon: 'key',
          },
          {
            title: 'suggest said',
            lines: ['12 → Ann, Bo', '1 → Ann, Bo, Cy', '7 → nobody'],
            tone: 'purple',
            icon: 'tree',
          },
        ],
        footer: 'addContact answers nothing — it only saves.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Each circle is a phoneNode: doors to the next digits and a names list. The phoneDirectory holds the top circle and the contacts map.',
      ],
      note: 'addContact writes into both helpers; lookup and suggest each use one of them.',
      scene: {
        kind: 'code',
        code: 'type phoneNode struct {\n\tchildren map[byte]*phoneNode\n\tnames    []string\n}\n\ntype phoneDirectory struct {\n\troot     *phoneNode\n\tcontacts map[string]string\n}\n\nfunc newPhoneDirectory() *phoneDirectory {\n\treturn &phoneDirectory{\n\t\troot:     &phoneNode{children: map[byte]*phoneNode{}},\n\t\tcontacts: map[string]string{},\n\t}\n}\n\nfunc (pd *phoneDirectory) addContact(number string, name string) {\n\tpd.contacts[number] = name\n\tnode := pd.root\n\tnode.names = append(node.names, name)\n\tfor i := 0; i < len(number); i++ {\n\t\tch := number[i]\n\t\tif node.children[ch] == nil {\n\t\t\tnode.children[ch] = &phoneNode{children: map[byte]*phoneNode{}}\n\t\t}\n\t\tnode = node.children[ch]\n\t\tnode.names = append(node.names, name)\n\t}\n}\n\nfunc (pd *phoneDirectory) lookup(number string) (string, bool) {\n\tname, ok := pd.contacts[number]\n\treturn name, ok\n}\n\nfunc (pd *phoneDirectory) suggest(prefix string) []string {\n\tnode := pd.root\n\tfor i := 0; i < len(prefix); i++ {\n\t\tch := prefix[i]\n\t\tif node.children[ch] == nil {\n\t\t\treturn []string{}\n\t\t}\n\t\tnode = node.children[ch]\n\t}\n\treturn append([]string{}, node.names...)\n}\n',
        notes: [
          {
            match: 'children map[byte]*phoneNode',
            note: 'doors: next digit → circle below',
            tone: 'purple',
            role: 'setup',
            why: 'Numbers that start alike share circles: 123 and 129 both pass 1 and 12.',
          },
          {
            match: 'names    []string',
            note: 'everyone whose number passes here',
            tone: 'purple',
            role: 'setup',
            why: 'Each circle keeps its own answer ready, so suggest never has to dig below it.',
          },
          {
            match: 'contacts map[string]string',
            note: 'the map: whole number → name',
            tone: 'blue',
            role: 'setup',
            why: 'lookup needs an exact number, which a map answers in one look.',
          },
          {
            match: 'return &phoneDirectory{',
            note: 'a new, empty phone book',
            tone: 'purple',
            role: 'result',
            why: 'Both helpers start empty: no circles below the top, no numbers in the map.',
          },
          {
            match: 'root:     &phoneNode{',
            note: 'the top circle: no digits typed yet',
            tone: 'purple',
            role: 'setup',
            why: 'Every number’s walk starts here.',
          },
          {
            match: 'contacts: map[string]string{}',
            note: 'an empty number map',
            tone: 'blue',
            role: 'setup',
            why: 'The map must exist before addContact writes to it.',
          },
          {
            match: 'pd.contacts[number] = name',
            note: 'save in the map, for lookup',
            tone: 'blue',
            role: 'store',
            why: 'lookup("129") later finds Bo in one look.',
          },
          {
            match: 'node := pd.root',
            note: 'start at the top circle',
            tone: 'green',
            role: 'setup',
            why: 'The name is written at every stop from the top down.',
          },
          {
            match: 'node.names = append(node.names, name)',
            note: 'write the name at the top circle',
            tone: 'green',
            role: 'push',
            why: 'The top circle lists everyone, for an empty prefix.',
          },
          {
            match: 'for i := 0; i < len(number); i++ {',
            note: 'one digit at a time',
            tone: 'green',
            role: 'loop',
            why: 'Each digit is one step down the tree: 1, then 12, then 123.',
          },
          {
            match: 'ch := number[i]',
            note: 'the next digit',
            tone: 'green',
            role: 'setup',
            why: 'The digit picks which door to go through.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'no door for this digit?',
            tone: 'green',
            role: 'lookup',
            why: 'Dee’s 2 has no door at the top yet.',
          },
          {
            match: 'node.children[ch] = &phoneNode{',
            note: 'no door for this digit? make one',
            tone: 'green',
            role: 'store',
            why: 'Only missing circles are made; Bo reuses 1 and 12.',
          },
          {
            match: 'node = node.children[ch]',
            note: 'step through the door',
            tone: 'green',
            role: 'move',
            why: 'Go down to the circle for the digits typed so far.',
          },
          {
            match: 'node.names = append(node.names, name)',
            note: '…and at every circle on the way',
            tone: 'green',
            role: 'push',
            why: 'Ann lands on 1, 12 and 123, in the order contacts were added.',
          },
          {
            match: 'name, ok := pd.contacts[number]',
            note: 'one look in the map',
            tone: 'blue',
            role: 'lookup',
            why: 'Only whole numbers are in the map, so lookup("12") finds nothing.',
          },
          {
            match: 'return name, ok',
            note: 'the name, and whether it was found',
            tone: 'blue',
            role: 'result',
            why: 'ok is false for 12, even though 123 and 129 start with it.',
          },
          {
            match: 'node := pd.root',
            note: 'start at the top circle',
            tone: 'pink',
            role: 'setup',
            why: 'Walk down the prefix the way it was typed.',
          },
          {
            match: 'for i := 0; i < len(prefix); i++ {',
            note: 'follow the typed digits',
            tone: 'pink',
            role: 'loop',
            why: 'suggest("12") walks 1 → 12.',
          },
          {
            match: 'ch := prefix[i]',
            note: 'the next typed digit',
            tone: 'pink',
            role: 'setup',
            why: 'It picks the next door.',
          },
          {
            match: 'if node.children[ch] == nil {',
            note: 'is this door missing?',
            tone: 'red',
            role: 'lookup',
            why: 'The top has doors 1 and 2, but no 7.',
          },
          {
            match: 'return []string{}',
            note: 'missing door: nobody starts so',
            tone: 'red',
            role: 'result',
            why: 'suggest("7") gives an empty list.',
          },
          {
            match: 'node = node.children[ch]',
            note: 'step down',
            tone: 'pink',
            role: 'move',
            why: 'After the last digit we stand on the prefix’s circle.',
          },
          {
            match: 'return append([]string{}, node.names...)',
            note: 'hand back a copy of the list',
            tone: 'pink',
            role: 'result',
            why: 'A copy keeps the caller from changing the circle’s list: [Ann, Bo] for 12.',
          },
        ],
        cost: {
          time: 'add O(digits) · lookup O(1) · suggest O(prefix + names)',
          space: 'a name sits on every circle of its path: O(total digits)',
        },
      },
    },
  ],
};

export default spec;
