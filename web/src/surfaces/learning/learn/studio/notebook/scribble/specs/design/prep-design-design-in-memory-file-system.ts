import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Every circle is an fsNode. Its children map is the folder’s map from name to node; isFile and content turn it into a file with words.',
        'find only walks. ensureDir walks and makes missing pieces — mkdir and add both use it.',
      ],
      note: 'The top folder / is the root node, made once by Constructor.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n\t"strings"\n)\n\ntype fsNode struct {\n\tchildren map[string]*fsNode\n\tcontent  string\n\tisFile   bool\n}\n\ntype FileSystem struct{ root *fsNode }\n\nfunc Constructor() FileSystem {\n\treturn FileSystem{&fsNode{children: map[string]*fsNode{}}}\n}\n\nfunc (fs *FileSystem) find(path string) (*fsNode, bool) {\n\tcur := fs.root\n\tif path == "/" {\n\t\treturn cur, true\n\t}\n\tfor _, part := range strings.Split(path[1:], "/") {\n\t\tif part == "" {\n\t\t\tcontinue\n\t\t}\n\t\tchild, ok := cur.children[part]\n\t\tif !ok {\n\t\t\treturn nil, false\n\t\t}\n\t\tcur = child\n\t}\n\treturn cur, true\n}\n\nfunc (fs *FileSystem) ensureDir(path string) *fsNode {\n\tcur := fs.root\n\tif path == "/" {\n\t\treturn cur\n\t}\n\tfor _, part := range strings.Split(path[1:], "/") {\n\t\tif part == "" {\n\t\t\tcontinue\n\t\t}\n\t\tif _, ok := cur.children[part]; !ok {\n\t\t\tcur.children[part] = &fsNode{children: map[string]*fsNode{}}\n\t\t}\n\t\tcur = cur.children[part]\n\t}\n\treturn cur\n}\n\nfunc (fs *FileSystem) Ls(path string) []string {\n\tnode, ok := fs.find(path)\n\tif !ok {\n\t\treturn []string{}\n\t}\n\tif node.isFile {\n\t\tclean := strings.TrimSuffix(path, "/")\n\t\tparts := strings.Split(clean, "/")\n\t\treturn []string{parts[len(parts)-1]}\n\t}\n\tres := make([]string, 0, len(node.children))\n\tfor name := range node.children {\n\t\tres = append(res, name)\n\t}\n\tsort.Strings(res)\n\treturn res\n}\n\nfunc (fs *FileSystem) Mkdir(path string) { fs.ensureDir(path) }\n\nfunc (fs *FileSystem) AddContentToFile(filePath string, content string) {\n\tnode := fs.ensureDir(filePath)\n\tnode.isFile = true\n\tnode.content += content\n}\n\nfunc (fs *FileSystem) ReadContentFromFile(filePath string) string {\n\tnode, ok := fs.find(filePath)\n\tif !ok {\n\t\treturn ""\n\t}\n\treturn node.content\n}\n',
        notes: [
          {
            match: 'children map[string]*fsNode',
            note: 'a folder’s map: name → what is inside',
            tone: 'blue',
            role: 'setup',
            why: 'A map lets each step down the path be one quick look, like finding cats inside pets.',
          },
          {
            match: 'content  string',
            note: 'the words written in a file',
            tone: 'orange',
            role: 'setup',
            why: 'Only files carry words; tom ends up holding "mew!".',
          },
          {
            match: 'isFile   bool',
            note: 'file (orange) or folder (blue)?',
            tone: 'orange',
            role: 'setup',
            why: 'ls behaves differently on a file, so each circle must know which kind it is.',
          },
          {
            match: 'return FileSystem{&fsNode{',
            note: 'an empty root folder, "/"',
            tone: 'blue',
            role: 'result',
            why: 'Every path starts at the root, so the cabinet begins with just that one folder.',
          },
          {
            match: 'func (fs *FileSystem) find',
            note: 'walk down, never make',
            tone: 'green',
            role: 'lookup',
            why: 'ls and read must not create folders, so they use a walk that only looks.',
          },
          {
            match: 'cur := fs.root',
            note: 'start at the top folder',
            tone: 'green',
            role: 'setup',
            why: 'Every address begins at "/", so the walk always starts at the root.',
          },
          {
            match: 'if path == "/" {',
            note: 'the root itself?',
            tone: 'green',
            role: 'guard',
            why: 'Cutting "/" would leave no pieces, so the root is answered straight away.',
          },
          {
            match: 'return cur, true',
            note: 'found: the root',
            tone: 'green',
            role: 'result',
            why: 'ls("/") at the start lands here and lists the empty root: [].',
          },
          {
            match: 'for _, part := range strings.Split(path[1:], "/") {',
            note: 'cut the path at every slash',
            tone: 'green',
            role: 'loop',
            why: 'Dropping the first slash then splitting /pets/cats/tom gives pets, cats, tom — one step each.',
          },
          {
            match: 'if part == "" {',
            note: 'an empty piece? skip it',
            tone: 'green',
            role: 'guard',
            why: 'A trailing slash makes an empty piece, which is not a real name.',
          },
          {
            match: 'continue',
            note: 'go on to the next piece',
            tone: 'green',
            role: 'move',
            why: 'Skipping the empty piece keeps cur where it is.',
          },
          {
            match: 'child, ok := cur.children[part]',
            note: 'look up this name in the folder',
            tone: 'blue',
            role: 'lookup',
            why: 'One map look finds the next circle down, no searching.',
          },
          {
            match: 'if !ok {',
            note: 'that name is not here',
            tone: 'red',
            role: 'guard',
            why: 'If any piece is missing, the whole address does not exist.',
          },
          {
            match: 'return nil, false',
            note: 'a piece is missing: no such place',
            tone: 'red',
            role: 'result',
            why: 'Telling the caller "not found" lets ls give [] and read give "".',
          },
          {
            match: 'cur = child',
            note: 'step down one level',
            tone: 'green',
            role: 'move',
            why: 'The found circle becomes where the next piece is looked up.',
          },
          {
            match: 'return cur, true',
            note: 'every piece found: here it is',
            tone: 'green',
            role: 'result',
            why: 'The circle at the end of the path is handed back, folder or file.',
          },
          {
            match: 'func (fs *FileSystem) ensureDir',
            note: 'walk down, making what is missing',
            tone: 'purple',
            role: 'store',
            why: 'mkdir and add both need the path to exist, so one helper builds it.',
          },
          {
            match: 'cur := fs.root',
            note: 'start at the top folder',
            tone: 'purple',
            role: 'setup',
            why: 'Building also starts at "/" and goes down one piece at a time.',
          },
          {
            match: 'if path == "/" {',
            note: 'the root always exists',
            tone: 'purple',
            role: 'guard',
            why: 'Nothing needs making for "/", so the root is handed back at once.',
          },
          {
            match: 'return cur',
            note: 'hand back the root',
            tone: 'purple',
            role: 'result',
            why: 'mkdir("/") has nothing to build; the root is already there.',
          },
          {
            match: 'for _, part := range strings.Split(path[1:], "/") {',
            note: 'cut the path at every slash',
            tone: 'purple',
            role: 'loop',
            why: 'mkdir("/pets/cats") steps through pets then cats, making each if needed.',
          },
          {
            match: 'if part == "" {',
            note: 'an empty piece? skip it',
            tone: 'purple',
            role: 'guard',
            why: 'An empty piece from a stray slash is not a folder name.',
          },
          {
            match: 'continue',
            note: 'go on to the next piece',
            tone: 'purple',
            role: 'move',
            why: 'Skip it and keep building from the same folder.',
          },
          {
            match: 'if _, ok := cur.children[part]; !ok {',
            note: 'is this piece missing?',
            tone: 'purple',
            role: 'lookup',
            why: 'Only missing pieces are made, so existing folders keep everything inside them.',
          },
          {
            match: 'cur.children[part] = &fsNode{',
            note: 'missing? make a new folder',
            tone: 'purple',
            role: 'store',
            why: 'This is why mkdir("/pets/cats") also makes pets on the way.',
          },
          {
            match: 'cur = cur.children[part]',
            note: 'step down into it',
            tone: 'purple',
            role: 'move',
            why: 'Old or brand new, that folder is where the next piece goes.',
          },
          {
            match: 'return cur',
            note: 'the circle at the end of the path',
            tone: 'purple',
            role: 'result',
            why: 'add uses this circle to turn it into a file and write on it.',
          },
          {
            match: 'node, ok := fs.find(path)',
            note: 'walk to the place, making nothing',
            tone: 'green',
            role: 'recurse',
            why: 'Listing must never change the cabinet, so ls uses find.',
          },
          {
            match: 'if !ok {',
            note: 'no such place?',
            tone: 'red',
            role: 'guard',
            why: 'A missing path has nothing inside to list.',
          },
          {
            match: 'return []string{}',
            note: 'nothing to list',
            tone: 'red',
            role: 'result',
            why: 'An empty list, never nil, is the safe answer for a missing place.',
          },
          {
            match: 'if node.isFile {',
            note: 'a file lists only its own name',
            tone: 'orange',
            role: 'branch',
            why: 'The rules say ls on a file answers with just that file’s name, like [tom].',
          },
          {
            match: 'clean := strings.TrimSuffix(path, "/")',
            note: 'drop a slash on the end',
            tone: 'orange',
            role: 'setup',
            why: 'Without it, a path ending in "/" would make the last piece empty.',
          },
          {
            match: 'parts := strings.Split(clean, "/")',
            note: 'cut the path into pieces',
            tone: 'orange',
            role: 'setup',
            why: 'The file’s own name is the last piece of its address.',
          },
          {
            match: 'return []string{parts[len(parts)-1]}',
            note: 'answer: [tom]',
            tone: 'orange',
            role: 'result',
            why: 'Just the file’s name, in a list of one.',
          },
          {
            match: 'res := make([]string, 0, len(node.children))',
            note: 'a list with room for every name',
            tone: 'blue',
            role: 'setup',
            why: 'We know how many names the folder holds, so the list is sized once.',
          },
          {
            match: 'for name := range node.children {',
            note: 'every name in the folder',
            tone: 'blue',
            role: 'loop',
            why: 'ls("/pets") must show both ben and cats.',
          },
          {
            match: 'res = append(res, name)',
            note: 'add it to the list',
            tone: 'blue',
            role: 'push',
            why: 'Names are collected in whatever order the map gives them.',
          },
          {
            match: 'sort.Strings(res)',
            note: 'names in ABC order',
            tone: 'blue',
            role: 'sort',
            why: 'Go maps hand back keys in random order, so sorting makes it always [ben, cats].',
          },
          {
            match: 'return res',
            note: 'the folder’s names',
            tone: 'blue',
            role: 'result',
            why: 'The sorted list is ls’s answer.',
          },
          {
            match: 'func (fs *FileSystem) Mkdir',
            note: 'mkdir just builds the path',
            tone: 'purple',
            role: 'recurse',
            why: 'Making folders is exactly what ensureDir does, so mkdir hands off to it.',
          },
          {
            match: 'node := fs.ensureDir(filePath)',
            note: 'walk there, making missing pieces',
            tone: 'orange',
            role: 'recurse',
            why: 'add("/pets/ben") works even if ben does not exist yet — it gets made.',
          },
          {
            match: 'node.isFile = true',
            note: 'the last piece becomes a file',
            tone: 'orange',
            role: 'store',
            why: 'ensureDir made a folder-shaped circle; marking it turns it orange.',
          },
          {
            match: 'node.content += content',
            note: 'add writes on the end',
            tone: 'orange',
            role: 'update',
            why: 'Adding to tom again keeps "mew" and puts "!" after it.',
          },
          {
            match: 'node, ok := fs.find(filePath)',
            note: 'find the file, making nothing',
            tone: 'green',
            role: 'recurse',
            why: 'Reading must not create a file that is not there.',
          },
          {
            match: 'if !ok {',
            note: 'no such file?',
            tone: 'red',
            role: 'guard',
            why: 'A missing file has no words to give back.',
          },
          {
            match: 'return ""',
            note: 'no words',
            tone: 'red',
            role: 'result',
            why: 'An empty string is the safe answer for a missing file.',
          },
          {
            match: 'return node.content',
            note: 'read gives back all the words',
            tone: 'pink',
            role: 'result',
            why: 'Every add was kept in order, so read("/pets/cats/tom") gives "mew!".',
          },
        ],
        cost: {
          time: 'O(path) per walk; ls also sorts: +O(k log k); add +O(words)',
          space: 'one node per folder or file, plus the words: O(all data)',
        },
      },
    },
  ],
};

export default spec;
