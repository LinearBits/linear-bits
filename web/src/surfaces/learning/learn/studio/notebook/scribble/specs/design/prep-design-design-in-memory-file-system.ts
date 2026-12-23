import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-design-in-memory-file-system/stepsPart2';

/*
 * Example, from the catalog solution: ls("/") → [], mkdir("/pets/cats"),
 * add("/pets/cats/tom", "mew"), add("/pets/ben", "woof"), ls("/pets") → [ben, cats],
 * add("/pets/cats/tom", "!"), read("/pets/cats/tom") → "mew!", ls("/pets/cats/tom") → [tom].
 * The tree is drawn at its final shape; `hide` keeps the parts not made yet off the page.
 * Folders are blue circles, files orange circles tagged with the words inside them.
 */

const FOLDERS = ['/', 'pets', 'cats'];
const FILES = ['ben', 'tom'];

const cabinet: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '/', x: 50, y: 2 },
    { id: 'pets', x: 50, y: 34 },
    { id: 'ben', x: 18, y: 66 },
    { id: 'cats', x: 82, y: 66 },
    { id: 'tom', x: 82, y: 98 },
  ],
  edges: [
    { from: '/', to: 'pets' },
    { from: 'pets', to: 'ben' },
    { from: 'pets', to: 'cats' },
    { from: 'cats', to: 'tom' },
  ],
};

/** Blue folders, orange files tagged with their words; hidden nodes left out. */
function paint(
  hide: string[],
  words: Record<string, string>,
  extra: Record<string, string> = {},
): Pick<GraphFrame, 'tones' | 'tags' | 'hide'> {
  const shown = (id: string) => !hide.includes(id);
  return {
    ...(hide.length ? { hide } : {}),
    tones: Object.fromEntries([
      ...FOLDERS.filter(shown).map((id) => [id, 'blue' as const]),
      ...FILES.filter(shown).map((id) => [id, 'orange' as const]),
    ]),
    tags: { ...words, ...extra },
  };
}

const toTom: GraphFrame['edges'] = [
  { from: '/', to: 'pets', tone: 'green' },
  { from: 'pets', to: 'cats', tone: 'green' },
  { from: 'cats', to: 'tom', tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-in-memory-file-system',
  title: 'How the File System works',
  kicker: 'A cabinet of folders inside folders, files full of words, and addresses',
  steps: [
    {
      id: 'story',
      label: 'The folder cabinet',
      title: 'Folders inside folders',
      tone: 'teal',
      body: [
        'Mia’s computer is a cabinet of [[blue|folders]]. A folder can hold [[orange|files]] (pages with words on them) and more folders inside it.',
        'Every place has an **address**, called a path, like /pets/cats/tom: start at the top folder /, open pets, open cats, and there is the file tom.',
      ],
      note: 'Your job: build the cabinet’s buttons — make folders, write files, read them, and list what is inside.',
      scene: {
        kind: 'story',
        headline: 'Find /pets/cats/tom in the cabinet',
        props: [
          { icon: 'folder', label: 'Folders', sub: 'hold more things', tone: 'blue' },
          { icon: 'scroll', label: 'Files', sub: 'hold words', tone: 'orange' },
          { icon: 'map', label: 'A path', sub: '/pets/cats/tom', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'inside', tone: 'faint' },
          { from: 2, to: 0, label: 'leads to', tone: 'faint', dashed: true },
        ],
        footer: 'Each slash in a path means: open the next folder.',
      },
    },
    {
      id: 'buttons',
      label: 'Four buttons',
      title: 'The cabinet has four buttons',
      tone: 'blue',
      body: [
        '[[blue|ls(path)]] lists the names inside a folder, in ABC order. [[blue|mkdir(path)]] makes a folder, plus any missing folders on the way there.',
        '[[orange|addContentToFile(filePath, content)]] writes words on the end of a file, making the file if needed. [[orange|readContentFromFile(filePath)]] gives back all of its words.',
      ],
      note: 'In the hints, the two long names are shortened to **add** and **read**.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the cabinet answers',
        cards: [
          {
            title: 'Folder buttons',
            lines: ['ls(path) → names inside', 'mkdir(path) → new folders'],
            tone: 'blue',
            icon: 'folder',
          },
          {
            title: 'File buttons',
            lines: [
              'addContentToFile → add',
              'readContentFromFile → read',
              'add writes, read reads',
            ],
            tone: 'orange',
            icon: 'scroll',
          },
        ],
        footer: 'Every button starts with a path like /pets/cats.',
      },
    },
    {
      id: 'long-list',
      label: 'One long list?',
      title: 'Write every address on one list?',
      tone: 'pink',
      body: [
        'Tempting idea: keep one long list of full addresses, like “/pets/cats/tom = mew” and “/pets/ben = woof”.',
        'But to answer ls("/pets"), you must read **every** line in the whole computer to find the ones starting with /pets/. A real computer has millions of lines.',
      ],
      note: 'Folders fix it: each folder only knows its own names, so ls looks in one folder.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the cabinet',
        cards: [
          {
            title: 'One long list',
            lines: ['/pets/cats/tom = mew', '/pets/ben = woof', 'ls reads every line'],
            value: 'slow',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Folder tree',
            lines: ['each folder knows', 'only its own names', 'ls opens one folder'],
            value: 'fast',
            tone: 'green',
            icon: 'folder',
            wins: true,
          },
        ],
        footer: 'Folders inside folders make a tree.',
      },
    },
    {
      id: 'cut-the-path',
      label: 'Cut at the slashes',
      title: 'One step down per piece',
      tone: 'green',
      body: [
        'A **trie** is a tree where every step down is one name. Cut the path at each slash, then step down one folder per piece.',
        'Each folder keeps a little **map**: name → the thing inside. So each step down is one quick look, not a search.',
      ],
      note: 'Blue circles are folders. Orange circles are files; their tags show the words inside.',
      scene: {
        ...cabinet,
        headline: 'Follow /pets/cats/tom',
        frames: [
          {
            hint: 'Say the cabinet looks like this. Cut “/pets/cats/tom” at the slashes: pets, cats, tom.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { '/': 'current' },
            board: [{ label: 'pieces', value: 'pets cats tom', tone: 'green' }],
          },
          {
            hint: 'Start at the top folder /. Piece 1 is pets: the / map has pets in it, so step down.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { pets: 'current' },
            edges: [{ from: '/', to: 'pets', tone: 'green' }],
            board: [{ label: 'piece', value: 'pets', tone: 'green' }],
          },
          {
            hint: 'Piece 2 is cats. The pets map has cats in it: step down again.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { cats: 'current' },
            edges: [
              { from: '/', to: 'pets', tone: 'green' },
              { from: 'pets', to: 'cats', tone: 'green' },
            ],
            board: [{ label: 'piece', value: 'cats', tone: 'green' }],
          },
          {
            hint: 'Piece 3 is tom: found the file! Three pieces, three steps down.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { tom: 'current' },
            edges: toTom,
            board: [
              { label: 'piece', value: 'tom', tone: 'green' },
              { label: 'steps', value: '3', tone: 'green' },
            ],
            say: { text: 'one step down per piece of the path', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the cabinet',
      title: 'Four presses build the cabinet',
      tone: 'purple',
      body: [
        'The cabinet starts empty. Press play: each button cuts its path at the slashes and steps down one piece at a time.',
        '[[blue|mkdir]] and [[orange|add]] **make** any piece that is missing. A tag “new” marks a folder this press made.',
      ],
      note: 'ls and read never make anything — they only look.',
      scene: {
        ...cabinet,
        headline: 'Four presses, starting from empty',
        frames: [
          {
            hint: 'ls("/"): the top folder has nothing inside yet, so the answer is an empty list.',
            ...paint(['pets', 'ben', 'cats', 'tom'], {}),
            nodes: { '/': 'current' },
            board: [
              { label: 'call', value: 'ls("/")', tone: 'blue' },
              { label: 'gives', value: '[ ] empty', tone: 'pink' },
            ],
          },
          {
            hint: 'mkdir("/pets/cats"): no pets in /, so make it. No cats in pets, so make that too.',
            ...paint(['ben', 'tom'], {}, { pets: 'new', cats: 'new' }),
            nodes: { cats: 'current' },
            edges: [
              { from: '/', to: 'pets', tone: 'green' },
              { from: 'pets', to: 'cats', tone: 'green' },
            ],
            board: [
              { label: 'call', value: 'mkdir("/pets/cats")', tone: 'blue' },
              { label: 'made', value: '2 folders', tone: 'green' },
            ],
          },
          {
            hint: 'add("/pets/cats/tom", "mew"): pets and cats are there. No tom: make the file, write mew.',
            ...paint(['ben'], { tom: 'mew' }),
            nodes: { tom: 'current' },
            edges: toTom,
            board: [
              { label: 'call', value: 'addContentToFile', tone: 'orange' },
              { label: 'path', value: '/pets/cats/tom' },
              { label: 'words', value: 'mew', tone: 'orange' },
            ],
          },
          {
            hint: 'add("/pets/ben", "woof"): step into pets. No ben, so make a file and write woof.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { ben: 'current' },
            edges: [
              { from: '/', to: 'pets', tone: 'green' },
              { from: 'pets', to: 'ben', tone: 'green' },
            ],
            board: [
              { label: 'call', value: 'addContentToFile', tone: 'orange' },
              { label: 'path', value: '/pets/ben' },
              { label: 'words', value: 'woof', tone: 'orange' },
            ],
            say: { text: 'mkdir made 2 folders; the two adds made 2 files', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Ask the cabinet',
      title: 'List, add more, read, list a file',
      tone: 'green',
      body: [
        'Now four more presses. Watch two surprises: ls lists names in **ABC order**, not the order they were made — and ls on a [[orange|file]] answers with only the file’s own name.',
        'Adding to a file that already exists writes on the **end** of it.',
      ],
      note: 'The map in a folder keeps no order, so ls sorts the names before answering.',
      scene: {
        ...cabinet,
        headline: 'The cabinet after four presses',
        frames: [
          {
            hint: 'ls("/pets"): pets is a folder. Its names in ABC order: ben, then cats.',
            ...paint([], { tom: 'mew', ben: 'woof' }),
            nodes: { pets: 'current', ben: 'frontier', cats: 'frontier' },
            edges: [{ from: '/', to: 'pets', tone: 'green' }],
            board: [
              { label: 'call', value: 'ls("/pets")', tone: 'blue' },
              { label: 'gives', value: '[ben, cats]', tone: 'pink' },
            ],
            say: { text: 'ben was made last, but b comes before c', tone: 'blue' },
          },
          {
            hint: 'add("/pets/cats/tom", "!"): tom is already a file, so “!” goes on the end.',
            ...paint([], { tom: 'mew!', ben: 'woof' }),
            nodes: { tom: 'current' },
            edges: toTom,
            board: [
              { label: 'call', value: 'addContentToFile', tone: 'orange' },
              { label: 'path', value: '/pets/cats/tom' },
              { label: 'file now', value: 'mew!', tone: 'orange' },
            ],
          },
          {
            hint: 'read("/pets/cats/tom"): walk pets → cats → tom and give back all its words.',
            ...paint([], { tom: 'mew!', ben: 'woof' }),
            nodes: { tom: 'current' },
            edges: toTom,
            board: [
              { label: 'call', value: 'readContentFromFile', tone: 'orange' },
              { label: 'path', value: '/pets/cats/tom' },
              { label: 'gives', value: 'mew!', tone: 'pink' },
            ],
          },
          {
            hint: 'ls("/pets/cats/tom"): tom is a file, not a folder. It answers with its own name.',
            ...paint([], { tom: 'mew!', ben: 'woof' }),
            nodes: { tom: 'current' },
            edges: toTom,
            board: [
              { label: 'call', value: 'ls("/pets/cats/tom")', tone: 'blue' },
              { label: 'gives', value: '[tom]', tone: 'pink' },
            ],
            say: { text: 'a file has nothing inside to list', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answers',
      label: 'The answers',
      title: 'What the cabinet said',
      tone: 'pink',
      body: [
        'Only ls and read answer. Three ls presses and one read gave these four answers, in order.',
        'The empty list came first, before anything was made. The ABC order of ben and cats came from sorting.',
      ],
      note: 'Answers: [ ], [ben, cats], “mew!”, [tom].',
      scene: {
        kind: 'story',
        headline: 'Four answers, in order',
        props: [
          { icon: 'folder', label: 'ls /', sub: '[ ] empty', tone: 'blue' },
          { icon: 'folder', label: 'ls /pets', sub: '[ben, cats]', tone: 'blue' },
          { icon: 'scroll', label: 'read tom', sub: '“mew!”', tone: 'orange' },
          { icon: 'scroll', label: 'ls tom', sub: '[tom]', tone: 'orange' },
        ],
        footer: 'mkdir and add answer nothing — they only change things.',
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
