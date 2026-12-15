import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the main explainer): ls("/") → [], mkdir("/pets/cats"),
 * add("/pets/cats/tom", "mew"), add("/pets/ben", "woof"), ls("/pets") → [ben, cats],
 * add("/pets/cats/tom", "!"), read("/pets/cats/tom") → "mew!", ls("/pets/cats/tom") → [tom].
 * From the instrumented Go:
 *   start   directories {/}            files {}
 *   ls("/") prefix "/": "/" leaves "" → skip → []
 *   mkdir   writes /pets (new), /pets/cats (new)
 *   add tom ensures /pets, /pets/cats (already there); files[/pets/cats/tom] = mew
 *   add ben ensures /pets (already there);             files[/pets/ben] = woof
 *   ls("/pets") prefix "/pets/": / ✗, /pets ✗, /pets/cats → cats,
 *               /pets/cats/tom → cats, /pets/ben → ben → sorted [ben, cats]
 *   add "!" → mew!; read → mew!; ls(/pets/cats/tom) is a file → [tom]
 * Grid: each line is one stored address, cut at its slashes into pieces
 * (columns 1st–3rd) plus a file's words. Top part = the folder list
 * (directories), bottom part = the file list (files). Go maps keep no order,
 * so the lists are drawn in the order the addresses were written.
 */

const _ = '';
type Mark = NonNullable<GridFrame['marks']>[number];

const ROOT = ['/', _, _, _];
const PETS = ['pets', _, _, _];
const CATS = ['pets', 'cats', _, _];
const TOM = (words: string) => ['pets', 'cats', 'tom', words];
const BEN = ['pets', 'ben', _, 'woof'];
const EMPTY = [_, _, _, _];

const full = [ROOT, PETS, CATS, TOM('mew'), BEN];

const lists: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['dir', 'dir', 'dir', 'file', 'file'],
  colLabels: ['1st', '2nd', '3rd', 'text'],
  gaps: { rows: [2], cols: [2] },
};

const line = (r: number, tone: Mark['tone'], style: Mark['style'], c2 = 2): Mark =>
  style ? { r, c: 0, c2, tone, style } : { r, c: 0, c2, tone };
const cell = (r: number, c: number, tone: Mark['tone'], style: Mark['style'] = 'ring'): Mark =>
  style ? { r, c, tone, style } : { r, c, tone };

/** ls("/pets"): the "pets" piece matches the prefix (blue), the next piece is a name (green). */
const inside = (r: number): Mark[] => [cell(r, 0, 'blue', 'fill'), cell(r, 1, 'green')];

const add = { label: 'call', value: 'addContentToFile', tone: 'orange' } as const;
const tomPath = { label: 'path', value: '/pets/cats/tom' } as const;

const spec: ScribbleSpec = {
  itemId: 'prep-design-design-in-memory-file-system',
  solution: {
    approachId: 'flat-path-index',
    label: 'Flat path index',
    file: 'variants/flat-path-index.go',
  },
  title: 'File System as flat address lists',
  kicker: 'No tree at all: write every full address down, and read them all for ls',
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
      note: 'The buttons: ls lists a folder’s names in ABC order, mkdir makes folders, **add** writes words on a file, **read** gives them back.',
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
        footer: 'This time: write every full address down on flat lists.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A folder tree, or flat lists?',
      tone: 'pink',
      body: [
        'The main way builds a **folder tree**: each folder keeps a map of just its own names, so ls opens one folder and is done.',
        'This way builds no tree. It keeps two [[green|flat lists]]: every folder’s full address, and every file’s full address with its words. mkdir and add only write lines down.',
        'That is very simple, but ls has to read **every** address stored to find the ones inside its folder, then sort them. The more the cabinet holds, the slower ls gets.',
      ],
      note: 'Same cabinet, same answers — this is the “one long list” idea, done carefully.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the cabinet',
        cards: [
          {
            title: 'Folder tree',
            lines: ['each folder knows', 'only its own names', 'the main way'],
            value: 'fast ls',
            tone: 'blue',
            icon: 'folder',
          },
          {
            title: 'Flat lists',
            lines: ['every full address', 'mkdir and add: write lines', 'ls reads every line'],
            value: 'simple',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the flat lists.',
      },
    },
    {
      id: 'two-lists',
      label: 'Two flat lists',
      title: 'Addresses, written out in full',
      tone: 'green',
      body: [
        'Say the cabinet holds the folders pets and cats, and two files. The top part is the [[blue|folder list]]: one line per folder, its whole address. The bottom part is the [[orange|file list]]: an address and its words.',
        'Each line is cut at its slashes, one piece per box, so /pets/cats/tom reads pets, cats, tom.',
      ],
      note: 'There is no folder tree to walk. A folder is “inside” another only because its address starts with that folder’s address.',
      scene: {
        ...lists,
        headline: 'Folder list on top, file list below',
        cells: full,
        frames: [
          {
            hint: 'The folder list: /, /pets and /pets/cats. The top folder / is always on it.',
            marks: [
              line(0, 'blue', 'fill', 0),
              line(1, 'blue', 'fill', 0),
              line(2, 'blue', 'fill', 1),
            ],
            board: [{ label: 'folders', value: '3 addresses', tone: 'blue' }],
          },
          {
            hint: 'The file list: /pets/cats/tom holds “mew”, /pets/ben holds “woof”.',
            marks: [
              line(3, 'orange', 'fill'),
              line(4, 'orange', 'fill', 1),
              cell(3, 3, 'orange'),
              cell(4, 3, 'orange'),
            ],
            board: [{ label: 'files', value: '2 addresses', tone: 'orange' }],
          },
          {
            hint: 'One line, cut at the slashes: /pets/cats/tom is pets, cats, tom.',
            marks: [line(3, 'pink', 'ring')],
            board: [{ label: 'address', value: '/pets/cats/tom', tone: 'pink' }],
          },
          {
            hint: 'What is inside /pets? Every line that starts with /pets/ — on either list.',
            marks: [...inside(2), ...inside(3), ...inside(4), line(1, 'faint', 'fill', 0)],
            board: [{ label: 'inside', value: 'starts with /pets/', tone: 'green' }],
            say: { text: 'to know a folder, read every line', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Write it down',
      title: 'Four presses fill the lists',
      tone: 'purple',
      body: [
        'The cabinet starts with only / on the folder list. Press play: mkdir writes a line for **every** folder on the way, and add writes the file’s line.',
        'Writing a line that is already there changes nothing: each list keeps one copy of an address.',
      ],
      note: 'ls and read never write anything — they only look.',
      scene: {
        ...lists,
        headline: 'Four presses, from an empty cabinet',
        cells: [ROOT, EMPTY, EMPTY, EMPTY, EMPTY],
        frames: [
          {
            hint: 'Constructor: the folder list holds just /, the top folder. The file list is empty.',
            marks: [cell(0, 0, 'blue')],
            board: [{ label: 'call', value: 'Constructor()', tone: 'purple' }],
          },
          {
            hint: 'ls("/"): read every line. / itself leaves nothing after the “/”, so no names: [ ].',
            marks: [cell(0, 0, 'red', 'cross')],
            board: [
              { label: 'call', value: 'ls("/")', tone: 'blue' },
              { label: 'gives', value: '[ ] empty', tone: 'pink' },
            ],
          },
          {
            hint: 'mkdir("/pets/cats") walks the address piece by piece. First it writes /pets…',
            values: [ROOT, PETS, EMPTY, EMPTY, EMPTY],
            marks: [line(1, 'green', 'ring', 0)],
            board: [
              { label: 'call', value: 'mkdir("/pets/cats")', tone: 'blue' },
              { label: 'wrote', value: '/pets', tone: 'green' },
            ],
          },
          {
            hint: '…then /pets/cats. Two new lines on the folder list.',
            values: [ROOT, PETS, CATS, EMPTY, EMPTY],
            marks: [line(2, 'green', 'ring', 1)],
            board: [
              { label: 'call', value: 'mkdir("/pets/cats")', tone: 'blue' },
              { label: 'wrote', value: '/pets/cats', tone: 'green' },
            ],
          },
          {
            hint: 'add tom: /pets and /pets/cats are listed already. /pets/cats/tom gets “mew”.',
            values: [ROOT, PETS, CATS, TOM('mew'), EMPTY],
            marks: [line(3, 'orange', 'ring', 3)],
            board: [add, tomPath, { label: 'words', value: 'mew', tone: 'orange' }],
          },
          {
            hint: 'add ben: /pets is listed already. A new file line: /pets/ben holds “woof”.',
            values: full,
            marks: [line(4, 'orange', 'ring', 3)],
            board: [
              add,
              { label: 'path', value: '/pets/ben' },
              { label: 'words', value: 'woof', tone: 'orange' },
            ],
            say: { text: '3 folder lines and 2 file lines, no tree', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'ls-scan',
      label: 'Read every line',
      title: 'ls reads every single address',
      tone: 'blue',
      body: [
        'ls("/pets") looks for lines that start with **/pets/**, slash included. For each one, the [[green|next piece]] after it is a name inside /pets.',
        'Names are kept once, and the lists have no order, so at the end the names are sorted into ABC order.',
      ],
      note: '/pets itself is skipped: “/pets” does not start with “/pets/”.',
      scene: {
        ...lists,
        headline: 'ls("/pets")',
        cells: full,
        frames: [
          {
            hint: 'ls("/pets"): /pets is not on the file list. So look for lines starting with /pets/.',
            board: [
              { label: 'call', value: 'ls("/pets")', tone: 'blue' },
              { label: 'look for', value: '/pets/', tone: 'blue' },
            ],
            strip: { label: 'names', items: [] },
          },
          {
            hint: 'Folder list: / and /pets don’t start with /pets/. /pets/cats does: the name cats.',
            marks: [cell(0, 0, 'red', 'cross'), cell(1, 0, 'red', 'cross'), ...inside(2)],
            board: [
              { label: 'call', value: 'ls("/pets")', tone: 'blue' },
              { label: 'look for', value: '/pets/', tone: 'blue' },
            ],
            strip: { label: 'names', items: ['cats'] },
          },
          {
            hint: 'File list: /pets/cats/tom gives cats again (kept once). /pets/ben gives ben.',
            marks: [
              cell(0, 0, 'faint', 'cross'),
              cell(1, 0, 'faint', 'cross'),
              ...inside(3),
              ...inside(4),
            ],
            board: [
              { label: 'call', value: 'ls("/pets")', tone: 'blue' },
              { label: 'look for', value: '/pets/', tone: 'blue' },
            ],
            strip: { label: 'names', items: ['cats', 'ben'] },
          },
          {
            hint: 'All 5 lines read. Sort the names: ben, then cats. ls("/pets") gives [ben, cats].',
            marks: [...inside(2), ...inside(3), ...inside(4)],
            board: [
              { label: 'call', value: 'ls("/pets")', tone: 'blue' },
              { label: 'gives', value: '[ben, cats]', tone: 'pink' },
            ],
            strip: { label: 'names', items: ['ben', 'cats'] },
            say: { text: 'every line was read, even lines far from /pets', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'more',
      label: 'Add, read, list a file',
      title: 'Add more, read, list a file',
      tone: 'green',
      body: [
        'Three more presses. Adding to a file that is already on the list writes on the **end** of its words.',
        'read and ls on a file only need the [[orange|file list]]: look the address up, and the answer is right there.',
      ],
      note: 'ls checks the file list first: an address on it is a file, and a file lists just its own name.',
      scene: {
        ...lists,
        headline: 'The lists after four presses',
        cells: full,
        frames: [
          {
            hint: 'add("/pets/cats/tom", "!"): that file line is there, so “!” goes on the end: mew!',
            values: [ROOT, PETS, CATS, TOM('mew!'), BEN],
            marks: [cell(3, 3, 'orange')],
            board: [add, tomPath, { label: 'words now', value: 'mew!', tone: 'orange' }],
          },
          {
            hint: 'read("/pets/cats/tom"): look the address up on the file list. It holds “mew!”.',
            marks: [line(3, 'orange', 'fill'), cell(3, 3, 'pink')],
            board: [
              { label: 'call', value: 'readContentFromFile', tone: 'orange' },
              tomPath,
              { label: 'gives', value: 'mew!', tone: 'pink' },
            ],
          },
          {
            hint: 'ls("/pets/cats/tom"): the address is on the file list, so it is a file: [tom].',
            marks: [line(3, 'orange', 'fill'), cell(3, 2, 'pink')],
            board: [
              { label: 'call', value: 'ls("/pets/cats/tom")', tone: 'blue' },
              { label: 'gives', value: '[tom]', tone: 'pink' },
            ],
            say: { text: 'the last piece of a file’s address is its name', tone: 'orange' },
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
        'Only ls and read answer. Three ls presses and one read gave these four answers, in order — the same as the folder tree.',
        'The empty list came first, before anything was written. The ABC order of ben and cats came from sorting.',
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
        footer: 'mkdir and add answer nothing — they only write lines.',
      },
    },
    {
      id: 'cost',
      label: 'A full cabinet',
      title: 'Every ls reads the whole cabinet',
      tone: 'orange',
      body: [
        'mkdir and add are cheap: a few lines written, a few words stuck on the end.',
        'But ls reads **every** address in both lists, letter by letter, before it can sort the names. Our cabinet has 5 lines. A real computer has millions, and every ls would read them all.',
      ],
      note: 'The folder tree’s ls opens just the one folder it was asked about.',
      scene: {
        kind: 'growth',
        headline: 'Lines one ls has to read',
        rows: [
          { left: 'our cabinet', right: '5 lines' },
          { left: '1,000 files', right: '1,000+ lines' },
          { left: '1 million', right: '1 million+ lines' },
        ],
        mood: 'worried',
        footer: 'Even to list a folder that holds just one file.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'directories is the folder list and files is the file list: Go maps keyed by full addresses. ensureDirectories writes every folder on the way.',
        'Ls reads both lists with addChild, keeping the next piece after the prefix. P = addresses stored, L = longest address, C = letters of words.',
      ],
      note: 'cleanPath drops a slash at the end, so /pets/ and /pets mean the same folder.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport (\n\t"sort"\n\t"strings"\n)\n\ntype FileSystem struct {\n\tdirectories map[string]bool\n\tfiles       map[string]string\n}\n\nfunc Constructor() FileSystem {\n\treturn FileSystem{\n\t\tdirectories: map[string]bool{"/": true},\n\t\tfiles:       map[string]string{},\n\t}\n}\n\nfunc cleanPath(path string) string {\n\tif len(path) > 1 {\n\t\tpath = strings.TrimRight(path, "/")\n\t}\n\tif path == "" {\n\t\treturn "/"\n\t}\n\treturn path\n}\n\nfunc parentPath(path string) string {\n\tseparator := strings.LastIndex(path, "/")\n\tif separator <= 0 {\n\t\treturn "/"\n\t}\n\treturn path[:separator]\n}\n\nfunc (fs *FileSystem) ensureDirectories(path string) {\n\tpath = cleanPath(path)\n\tfs.directories["/"] = true\n\tif path == "/" {\n\t\treturn\n\t}\n\tcurrent := ""\n\tfor _, part := range strings.Split(strings.TrimPrefix(path, "/"), "/") {\n\t\tif part == "" {\n\t\t\tcontinue\n\t\t}\n\t\tcurrent += "/" + part\n\t\tfs.directories[current] = true\n\t}\n}\n\nfunc (fs *FileSystem) Ls(path string) []string {\n\tpath = cleanPath(path)\n\tif _, isFile := fs.files[path]; isFile {\n\t\treturn []string{path[strings.LastIndex(path, "/")+1:]}\n\t}\n\tprefix := path\n\tif prefix != "/" {\n\t\tprefix += "/"\n\t}\n\tnames := map[string]bool{}\n\taddChild := func(candidate string) {\n\t\tif !strings.HasPrefix(candidate, prefix) {\n\t\t\treturn\n\t\t}\n\t\tremainder := strings.TrimPrefix(candidate, prefix)\n\t\tif remainder == "" {\n\t\t\treturn\n\t\t}\n\t\tnames[strings.Split(remainder, "/")[0]] = true\n\t}\n\tfor directory := range fs.directories {\n\t\taddChild(directory)\n\t}\n\tfor file := range fs.files {\n\t\taddChild(file)\n\t}\n\tresult := make([]string, 0, len(names))\n\tfor name := range names {\n\t\tresult = append(result, name)\n\t}\n\tsort.Strings(result)\n\treturn result\n}\n\nfunc (fs *FileSystem) Mkdir(path string) {\n\tfs.ensureDirectories(path)\n}\n\nfunc (fs *FileSystem) AddContentToFile(filePath string, content string) {\n\tfilePath = cleanPath(filePath)\n\tfs.ensureDirectories(parentPath(filePath))\n\tfs.files[filePath] += content\n}\n\nfunc (fs *FileSystem) ReadContentFromFile(filePath string) string {\n\treturn fs.files[cleanPath(filePath)]\n}',
        notes: [
          {
            match: 'directories map[string]bool',
            note: 'the folder list: full addresses',
            tone: 'blue',
            role: 'setup',
            why: 'No tree: each folder is just one line holding its whole address, so mkdir only writes lines.',
          },
          {
            match: 'files       map[string]string',
            note: 'the file list: address → words',
            tone: 'orange',
            role: 'setup',
            why: "A file's words sit right next to its full address, so read is a single lookup.",
          },
          {
            match: 'return FileSystem{',
            note: 'a new cabinet: two lists',
            tone: 'teal',
            role: 'result',
            why: 'The whole cabinet is just two flat lists — no folder objects to link together.',
          },
          {
            match: 'directories: map[string]bool{"/": true},',
            note: 'the top folder / is always listed',
            tone: 'blue',
            role: 'store',
            why: 'The cabinet starts with only /, so ls("/") works before anything is written.',
          },
          {
            match: 'files:       map[string]string{},',
            note: 'no files yet',
            tone: 'orange',
            role: 'setup',
            why: 'An empty file list is why the very first ls answers an empty list.',
          },
          {
            match: 'if len(path) > 1 {',
            note: 'longer than just "/"?',
            tone: 'teal',
            role: 'guard',
            why: 'The root / must keep its slash, so only longer paths get trimmed.',
          },
          {
            match: 'path = strings.TrimRight(path, "/")',
            note: 'drop a slash at the end',
            tone: 'teal',
            role: 'update',
            why: '"/pets/" and "/pets" must be the same line, or the list would hold two copies of one folder.',
          },
          {
            match: 'if path == "" {',
            note: 'nothing left?',
            tone: 'teal',
            role: 'guard',
            why: 'An empty path can only mean the top folder.',
          },
          {
            match: 'return "/"',
            note: 'it means the top folder',
            tone: 'teal',
            role: 'result',
            why: 'Every address in the lists starts at /, so empty is turned into /.',
          },
          {
            match: 'return path',
            note: 'the tidy address',
            tone: 'teal',
            role: 'result',
            why: 'Every caller now uses one spelling per address, so map lookups always agree.',
          },
          {
            match: 'separator := strings.LastIndex(path, "/")',
            note: 'find the last slash',
            tone: 'teal',
            role: 'lookup',
            why: 'Everything before the last slash is the folder a file sits in.',
          },
          {
            match: 'if separator <= 0 {',
            note: 'slash only at the start?',
            tone: 'teal',
            role: 'guard',
            why: 'A file like /tom sits right in the top folder.',
          },
          {
            match: 'return "/"',
            note: 'then its folder is /',
            tone: 'teal',
            role: 'result',
            why: 'Cutting at index 0 would give an empty string, so / is returned instead.',
          },
          {
            match: 'return path[:separator]',
            note: 'the folder a file sits in',
            tone: 'teal',
            role: 'result',
            why: '/pets/cats/tom gives /pets/cats — the folders add must make sure exist.',
          },
          {
            match: 'path = cleanPath(path)',
            note: 'tidy the address',
            tone: 'teal',
            role: 'update',
            why: 'Trailing slashes are removed so the same folder is never written twice.',
          },
          {
            match: 'fs.directories["/"] = true',
            note: '/ is always there',
            tone: 'blue',
            role: 'store',
            why: 'Writing the top folder again changes nothing, and keeps the list complete.',
          },
          {
            match: 'if path == "/" {',
            note: 'only the top folder?',
            tone: 'blue',
            role: 'guard',
            why: '/ is already written, so there are no pieces to walk.',
          },
          {
            match: 'return',
            note: 'nothing more to write',
            tone: 'blue',
            role: 'guard',
            why: 'Splitting "/" would give no folder names anyway.',
          },
          {
            match: 'current := ""',
            note: 'the address built so far',
            tone: 'green',
            role: 'setup',
            why: 'The address grows one piece at a time, so every folder on the way gets its own line.',
          },
          {
            match: 'for _, part := range strings.Split(strings.TrimPrefix(path, "/"), "/") {',
            note: 'each piece: pets, then cats',
            tone: 'green',
            role: 'loop',
            why: 'Cutting at slashes visits every folder on the way, top to bottom.',
          },
          {
            match: 'if part == "" {',
            note: 'an empty piece (double slash)?',
            tone: 'red',
            role: 'guard',
            why: '"//" would make an empty name; skipping it keeps addresses clean.',
          },
          {
            match: 'continue',
            note: 'skip it',
            tone: 'red',
            role: 'move',
            why: 'No folder line is written for an empty piece.',
          },
          {
            match: 'current += "/" + part',
            note: 'one more piece: /pets, then /pets/cats',
            tone: 'green',
            role: 'update',
            why: 'Each step gives the full address of the next folder down.',
          },
          {
            match: 'fs.directories[current] = true',
            note: "write that folder's line",
            tone: 'green',
            role: 'store',
            why: 'A map keeps one copy of each address, so writing a line twice changes nothing.',
          },
          {
            match: 'path = cleanPath(path)',
            note: 'tidy the address',
            tone: 'teal',
            role: 'update',
            why: 'ls("/pets/") must find the same lines as ls("/pets").',
          },
          {
            match: 'if _, isFile := fs.files[path]; isFile {',
            note: 'on the file list? then it is a file',
            tone: 'orange',
            role: 'lookup',
            why: 'ls on a file needs only the file list — one look, no scanning.',
          },
          {
            match: 'return []string{path[strings.LastIndex(path, "/")+1:]}',
            note: 'a file lists only its own name',
            tone: 'orange',
            role: 'result',
            why: 'The rules say ls of a file gives just its name, the piece after the last slash.',
          },
          {
            match: 'prefix := path',
            note: 'what inside addresses start with',
            tone: 'blue',
            role: 'setup',
            why: 'Things inside /pets all have addresses starting with /pets/.',
          },
          {
            match: 'if prefix != "/" {',
            note: 'not the top folder?',
            tone: 'blue',
            role: 'guard',
            why: '/ already ends in a slash; adding another would match nothing.',
          },
          {
            match: 'prefix += "/"',
            note: 'look for "/pets/", slash included',
            tone: 'blue',
            role: 'update',
            why: 'The slash stops /petshop from counting as inside /pets.',
          },
          {
            match: 'names := map[string]bool{}',
            note: 'names found, each once',
            tone: 'green',
            role: 'setup',
            why: '/pets/cats and /pets/cats/tom both give "cats"; a set keeps it once.',
          },
          {
            match: 'addChild := func(candidate string) {',
            note: 'check one address',
            tone: 'blue',
            role: 'setup',
            why: 'The same test runs on folder lines and file lines, so it lives in one helper.',
          },
          {
            match: 'if !strings.HasPrefix(candidate, prefix) {',
            note: 'not inside this folder: skip',
            tone: 'red',
            role: 'compare',
            why: "Most lines belong elsewhere; this test is done for every single line, which is ls's big cost.",
          },
          {
            match: 'return',
            note: 'not ours',
            tone: 'red',
            role: 'guard',
            why: 'Lines outside the folder add no name.',
          },
          {
            match: 'remainder := strings.TrimPrefix(candidate, prefix)',
            note: 'the part after "/pets/"',
            tone: 'green',
            role: 'update',
            why: 'What follows the prefix starts with the name of a thing directly inside the folder.',
          },
          {
            match: 'if remainder == "" {',
            note: 'nothing after the prefix: skip',
            tone: 'red',
            role: 'guard',
            why: 'An empty remainder has no name to keep.',
          },
          {
            match: 'return',
            note: 'no name here',
            tone: 'red',
            role: 'guard',
            why: 'Skipping keeps an empty string out of the answer.',
          },
          {
            match: 'names[strings.Split(remainder, "/")[0]] = true',
            note: 'keep the next piece, once',
            tone: 'green',
            role: 'store',
            why: 'Only the first piece is a direct child; deeper pieces belong to sub-folders.',
          },
          {
            match: 'for directory := range fs.directories {',
            note: 'read every folder line…',
            tone: 'blue',
            role: 'loop',
            why: "With no tree, there is no way to jump to one folder's children — every line must be read.",
          },
          {
            match: 'addChild(directory)',
            note: 'test this folder line',
            tone: 'blue',
            role: 'recurse',
            why: 'Folders inside /pets show up as names, just like files.',
          },
          {
            match: 'for file := range fs.files {',
            note: '…and every file line',
            tone: 'orange',
            role: 'loop',
            why: 'Files inside the folder are names too, so the file list is read in full as well.',
          },
          {
            match: 'addChild(file)',
            note: 'test this file line',
            tone: 'orange',
            role: 'recurse',
            why: 'A file like /pets/ben adds the name ben.',
          },
          {
            match: 'result := make([]string, 0, len(names))',
            note: 'room for the names',
            tone: 'green',
            role: 'setup',
            why: 'The set has no order, so the names are copied out into a list that can be sorted.',
          },
          {
            match: 'for name := range names {',
            note: 'copy each name out',
            tone: 'green',
            role: 'loop',
            why: 'Each kept name goes into the answer once.',
          },
          {
            match: 'result = append(result, name)',
            note: 'add it to the answer',
            tone: 'green',
            role: 'push',
            why: 'The order here is random, which is why a sort follows.',
          },
          {
            match: 'sort.Strings(result)',
            note: 'names in ABC order',
            tone: 'blue',
            role: 'sort',
            why: 'Maps have no order, so ls must sort — ben before cats — the tree way pays this too.',
          },
          {
            match: 'return result',
            note: 'gives: the sorted names',
            tone: 'pink',
            role: 'result',
            why: 'Same answer as the folder tree, but found by reading every line.',
          },
          {
            match: 'fs.ensureDirectories(path)',
            note: 'mkdir: write every folder on the way',
            tone: 'green',
            role: 'recurse',
            why: 'mkdir only writes lines; no folder objects need linking together.',
          },
          {
            match: 'filePath = cleanPath(filePath)',
            note: 'tidy the address',
            tone: 'teal',
            role: 'update',
            why: 'The same file must always be stored under one address.',
          },
          {
            match: 'fs.ensureDirectories(parentPath(filePath))',
            note: 'add: make sure its folders are listed',
            tone: 'green',
            role: 'recurse',
            why: 'Adding /pets/cats/tom must also list /pets and /pets/cats, or ls would miss them.',
          },
          {
            match: 'fs.files[filePath] += content',
            note: 'add writes on the end',
            tone: 'orange',
            role: 'store',
            why: 'A missing file starts as "", so the same line both creates a file and adds more words to it.',
          },
          {
            match: 'return fs.files[cleanPath(filePath)]',
            note: 'read: look the address up',
            tone: 'pink',
            role: 'result',
            why: 'The words are stored right next to the address, so read is one lookup.',
          },
        ],
        cost: {
          time: 'ls: read all + sort, O(P·L log P) · mkdir O(L²) · add O(C)',
          space: 'every address in full, plus the words: O(P·L + C)',
        },
      },
    },
  ],
};

export default spec;
