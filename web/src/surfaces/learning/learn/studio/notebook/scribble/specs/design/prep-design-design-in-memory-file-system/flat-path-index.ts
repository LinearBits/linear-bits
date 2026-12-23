import type { GridFrame, GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-design-design-in-memory-file-system/flat-path-indexPart2';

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
    ...stepsPart2,
  ],
};

export default spec;
