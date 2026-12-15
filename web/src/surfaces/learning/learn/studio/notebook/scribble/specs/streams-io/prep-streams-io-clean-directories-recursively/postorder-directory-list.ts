import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the main explainer's): r/ holds a/ (which holds only an empty b/),
 * c/ (which holds note.txt) and an empty d/. Built on disk in a temp folder and
 * cleaned with this Go variant, root path "r":
 *   WalkDir: r (dir) · r/a (dir) · r/a/b (dir) · r/c (dir) · r/c/note.txt (file) · r/d (dir)
 *   list:        r(1) r/a(3) r/a/b(5) r/c(3) r/d(3)        (path lengths)
 *   sorted:      r/a/b(5) r/a(3) r/c(3) r/d(3) r(1)        (Go kept the ties in walk order)
 *   read r/a/b [] → remove · read r/a [] → remove · read r/c [note.txt] keep
 *   read r/d [] → remove · read r [c] keep.
 * Left on disk: r/, r/c/, r/c/note.txt — the same as the main way.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'r/', x: 50, y: 8 },
    { id: 'a/', x: 20, y: 46 },
    { id: 'c/', x: 50, y: 46 },
    { id: 'd/', x: 80, y: 46 },
    { id: 'b/', x: 20, y: 86 },
    { id: 'note', x: 50, y: 86 },
  ],
  edges: [
    { from: 'r/', to: 'a/' },
    { from: 'r/', to: 'c/' },
    { from: 'r/', to: 'd/' },
    { from: 'a/', to: 'b/' },
    { from: 'c/', to: 'note' },
  ],
};

const WALK = ['r/', 'a/', 'b/', 'c/', 'note', 'd/'];

/** Walk 1 after visiting WALK[0..step]: listed folders blue, the file yellow, the list strip. */
function listed(step: number): Pick<GraphFrame, 'nodes' | 'tones' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = { note: 'yellow' };
  const items: string[] = [];
  WALK.forEach((id, i) => {
    if (i > step) return;
    nodes[id] = i === step ? 'current' : 'visited';
    if (id !== 'note') {
      tones[id] = 'blue';
      items.push(id);
    }
  });
  return { nodes, tones, strip: { label: 'list', items } };
}

const SORTED = ['b/', 'a/', 'c/', 'd/', 'r/'];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-clean-directories-recursively',
  solution: {
    approachId: 'postorder-directory-list',
    label: 'Postorder directory list',
    file: 'variants/postorder-directory-list.go',
  },
  title: 'Clean Directories from a sorted list',
  kicker: 'List every box first, longest path first, then throw out the empty ones in order',
  steps: [
    {
      id: 'story',
      label: 'Boxes in boxes',
      title: 'Throw out the empty boxes',
      tone: 'teal',
      body: [
        'A cupboard [[teal|r/]] holds three boxes. Box **a/** holds only box **b/**, which is empty. Box **c/** holds a note. Box **d/** is empty.',
        'Throw out every box that is empty, or becomes empty once its empty boxes are gone. Never throw out a note, and keep any box that still holds something.',
      ],
      note: 'Folders are the boxes and files are the notes. The cupboard r/ itself may go too, if it ends up empty.',
      scene: {
        kind: 'story',
        headline: 'Which boxes are really empty?',
        props: [
          { icon: 'folder', label: 'a/ → b/', sub: 'box in a box', tone: 'orange' },
          { icon: 'folder', label: 'c/', sub: 'holds note.txt', tone: 'green', badge: '1' },
          { icon: 'folder', label: 'd/', sub: 'nothing inside', tone: 'red', badge: '0' },
        ],
        footer: 'All three live inside r/. This time: list every box first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Call yourself, or make a list?',
      tone: 'pink',
      body: [
        'The main way is a function that calls itself: clean every box inside, then read the box again and remove it if it is empty.',
        'This way makes no calls of its own. It [[blue|lists every folder]] in one walk, [[purple|sorts the list]] so that every box comes before the box it sits in, then goes down the list once: empty → remove.',
      ],
      note: 'Children before their parents is called postorder. Here a sort makes that order, instead of the calls.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to clean children first',
        cards: [
          {
            title: 'Recursive walk',
            lines: ['clean each box inside', 'then read the box again', 'the main way'],
            value: 'O(E)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Sorted list',
            lines: ['list every folder', 'longest path first', 'remove the empty ones'],
            value: 'O(E+D log D)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'E = entries, D = folders. The sort costs a little extra.',
      },
    },
    {
      id: 'idea',
      label: 'Longer paths',
      title: 'A box’s path is longer than its parent’s',
      tone: 'orange',
      body: [
        'Write each folder as its path: [[teal|r]], r/a, r/a/b, r/c, r/d. Going one box deeper adds a slash and a name, so a path is **always longer** than its parent’s path.',
        'So if we handle the [[orange|longest paths first]], every box is handled before the box that holds it.',
      ],
      note: 'Paths of the same length can never be inside one another, so ties can go in any order.',
      scene: {
        ...tree,
        headline: 'Each folder’s path length',
        frames: [
          {
            hint: 'r is 1 letter long, r/a is 3, r/a/b is 5, r/c and r/d are 3. note.txt is a file.',
            tags: {
              'r/': 'len 1',
              'a/': 'len 3',
              'b/': 'len 5',
              'c/': 'len 3',
              'd/': 'len 3',
              note: 'file',
            },
            tones: { note: 'yellow' },
          },
          {
            hint: 'Down the chain r → r/a → r/a/b the paths grow 1, 3, 5. Deeper is always longer.',
            tags: {
              'r/': 'len 1',
              'a/': 'len 3',
              'b/': 'len 5',
              'c/': 'len 3',
              'd/': 'len 3',
              note: 'file',
            },
            nodes: { 'r/': 'visited', 'a/': 'visited', 'b/': 'current' },
            tones: { 'r/': 'orange', 'a/': 'orange', 'b/': 'orange', note: 'yellow' },
            edges: [
              { from: 'r/', to: 'a/', tone: 'orange', style: 'bold' },
              { from: 'a/', to: 'b/', tone: 'orange', style: 'bold' },
            ],
            say: { text: 'longest path first → children before parents', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'list',
      label: 'List the folders',
      title: 'Walk 1: write down every folder',
      tone: 'blue',
      body: [
        'filepath.WalkDir visits every entry once, a to z inside each folder. A [[blue|folder]] goes on the list. A file is passed by. Nothing is removed during this walk.',
      ],
      note: 'b/ is empty already, but it is only written down for now.',
      scene: {
        ...tree,
        headline: 'filepath.WalkDir(r)',
        frames: [
          {
            hint: 'Start: the list is empty. The walk begins at the cupboard.',
            tones: { note: 'yellow' },
            strip: { label: 'list', items: [] },
          },
          {
            hint: 'Visit r: a folder, so its path goes on the list.',
            ...listed(0),
            board: [
              { label: 'visit', value: 'r' },
              { label: 'is', value: 'folder: list it', tone: 'blue' },
            ],
          },
          {
            hint: 'Visit r/a: a folder. Listed. The walk goes inside it next.',
            ...listed(1),
            board: [
              { label: 'visit', value: 'r/a' },
              { label: 'is', value: 'folder: list it', tone: 'blue' },
            ],
          },
          {
            hint: 'Visit r/a/b: a folder, and empty, but it is only listed.',
            ...listed(2),
            board: [
              { label: 'visit', value: 'r/a/b' },
              { label: 'is', value: 'folder: list it', tone: 'blue' },
            ],
          },
          {
            hint: 'Back up to r/c: a folder. Listed.',
            ...listed(3),
            board: [
              { label: 'visit', value: 'r/c' },
              { label: 'is', value: 'folder: list it', tone: 'blue' },
            ],
          },
          {
            hint: 'Visit r/c/note.txt: a file. Files never go on the list.',
            ...listed(4),
            board: [
              { label: 'visit', value: 'r/c/note.txt' },
              { label: 'is', value: 'file: pass by', tone: 'yellow' },
            ],
          },
          {
            hint: 'Visit r/d: a folder. Listed. The list holds all 5 folders, in walk order.',
            ...listed(5),
            board: [
              { label: 'visit', value: 'r/d' },
              { label: 'is', value: 'folder: list it', tone: 'blue' },
            ],
            say: { text: '5 folders listed, nothing removed yet', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort the list',
      title: 'Longest path first',
      tone: 'purple',
      body: [
        'Now sort the list by **path length**, longest first. The deepest box, [[orange|r/a/b]], jumps to the front, and the cupboard [[teal|r]] goes to the very end.',
      ],
      note: 'Go’s sort does not promise to keep ties in order. Here it kept a/, c/, d/ — and any order of them would be safe.',
      scene: {
        kind: 'array',
        headline: 'sort by len(path), longest first',
        rows: [
          { label: 'folder', values: ['r/', 'a/', 'b/', 'c/', 'd/'] },
          { label: 'length', values: [1, 3, 5, 3, 3] },
        ],
        frames: [
          {
            hint: 'Walk order: r, r/a, r/a/b, r/c, r/d, with each path’s length under it.',
            marks: [{ row: 1, from: 0, to: 4, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Sorted: r/a/b (5), then the three 3-letter paths, then r (1) last.',
            fresh: true,
            values: [
              ['b/', 'a/', 'c/', 'd/', 'r/'],
              [5, 3, 3, 3, 1],
            ],
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'teal', style: 'ring' },
            ],
            pointers: [
              { at: 0, label: 'first', tone: 'orange' },
              { at: 4, label: 'last', tone: 'teal' },
            ],
          },
          {
            hint: 'b/ comes before a/, which holds it. a/, c/, d/ come before r/, which holds them.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'purple', style: 'bracket' },
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
              { row: 0, from: 4, tone: 'teal', style: 'ring' },
            ],
            say: { text: 'every box comes before the box it sits in', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'clean',
      label: 'Down the list',
      title: 'Walk 2: read each folder, remove if empty',
      tone: 'green',
      body: [
        'Go down the sorted list. For each folder, read what is inside it **right now**. Nothing? [[red|Remove it]]. Something? Keep it.',
        'Because children come first, a box is read only after every box inside it has had its turn.',
      ],
      note: 'Red = removed, green = kept, yellow = the file. The to-do strip shades the folder next in line.',
      scene: {
        ...tree,
        headline: 'for each folder in the sorted list',
        frames: [
          {
            hint: 'Sorted list ready: b/, a/, c/, d/, r/. Nothing removed yet.',
            tones: { note: 'yellow' },
            strip: { label: 'to do', items: SORTED },
          },
          {
            hint: 'Read r/a/b: nothing inside. Remove b/.',
            nodes: { 'b/': 'current' },
            tones: { 'b/': 'red', note: 'yellow' },
            tags: { 'b/': 'empty' },
            edges: [{ from: 'a/', to: 'b/', tone: 'red', style: 'cross' }],
            strip: { label: 'to do', items: SORTED.slice(1) },
            board: [
              { label: 'read', value: 'r/a/b' },
              { label: 'removed', value: 'b/', tone: 'red' },
            ],
          },
          {
            hint: 'Read r/a: b/ is gone, so nothing is inside now. Remove a/.',
            nodes: { 'a/': 'current' },
            tones: { 'a/': 'red', note: 'yellow' },
            tags: { 'a/': 'empty' },
            hide: ['b/'],
            edges: [{ from: 'r/', to: 'a/', tone: 'red', style: 'cross' }],
            strip: { label: 'to do', items: SORTED.slice(2) },
            board: [
              { label: 'read', value: 'r/a' },
              { label: 'removed', value: 'b/ a/', tone: 'red' },
            ],
          },
          {
            hint: 'Read r/c: note.txt is inside. Not empty, so c/ stays.',
            nodes: { 'c/': 'current' },
            tones: { 'c/': 'green', note: 'yellow' },
            tags: { 'c/': 'keep' },
            hide: ['a/', 'b/'],
            strip: { label: 'to do', items: SORTED.slice(3) },
            board: [
              { label: 'read', value: 'r/c: note.txt' },
              { label: 'removed', value: 'b/ a/', tone: 'red' },
            ],
          },
          {
            hint: 'Read r/d: nothing inside. Remove d/.',
            nodes: { 'c/': 'done', 'd/': 'current' },
            tones: { 'c/': 'green', 'd/': 'red', note: 'yellow' },
            tags: { 'd/': 'empty' },
            hide: ['a/', 'b/'],
            edges: [{ from: 'r/', to: 'd/', tone: 'red', style: 'cross' }],
            strip: { label: 'to do', items: SORTED.slice(4) },
            board: [
              { label: 'read', value: 'r/d' },
              { label: 'removed', value: 'b/ a/ d/', tone: 'red' },
            ],
          },
          {
            hint: 'Last, read r: c/ is still inside. Not empty, so the cupboard stays.',
            nodes: { 'r/': 'current', 'c/': 'done' },
            tones: { 'r/': 'green', 'c/': 'green', note: 'yellow' },
            tags: { 'r/': 'keep' },
            hide: ['a/', 'b/', 'd/'],
            strip: { label: 'to do', items: [] },
            board: [
              { label: 'read', value: 'r: c/' },
              { label: 'removed', value: 'b/ a/ d/', tone: 'red' },
            ],
            say: { text: '3 folders removed, the note is safe', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'What is left',
      title: 'r/ → c/ → note.txt',
      tone: 'pink',
      body: [
        'Three folders were removed: [[red|b/, a/ and d/]]. a/ only went because b/ was earlier in the sorted list.',
        'Left on disk: the cupboard [[green|r/]], box **c/**, and the note inside it. The same tree the main way leaves.',
      ],
      note: 'If c/ had been empty too, r/ would have been removed as well: it is last in the list, so it is read after all its boxes.',
      scene: {
        ...tree,
        headline: 'The tree left on disk',
        frames: [
          {
            hint: 'Two folders and one file remain. Nothing empty is left anywhere.',
            nodes: { 'r/': 'done', 'c/': 'done', note: 'done' },
            tones: { 'r/': 'green', 'c/': 'green', note: 'yellow' },
            hide: ['a/', 'b/', 'd/'],
            edges: [
              { from: 'r/', to: 'c/', tone: 'green', style: 'bold' },
              { from: 'c/', to: 'note', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'removed', value: '3 folders', tone: 'red' },
              { label: 'kept', value: 'r/ c/ note.txt', tone: 'green' },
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
        'WalkDir fills the directories slice with every folder path. sort.Slice puts longer paths first. The last loop reads each folder once and removes it when it has no entries.',
      ],
      note: 'os.Remove only removes an empty folder, and files never reach the list, so a note can never be lost.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n\t"path/filepath"\n\t"sort"\n)\n\nfunc cleanDirectoriesRecursively(root string) error {\n\tdirectories := []string{}\n\terr := filepath.WalkDir(root, func(path string, entry os.DirEntry, walkErr error) error {\n\t\tif walkErr != nil {\n\t\t\treturn walkErr\n\t\t}\n\t\tif entry.IsDir() {\n\t\t\tdirectories = append(directories, path)\n\t\t}\n\t\treturn nil\n\t})\n\tif err != nil {\n\t\treturn err\n\t}\n\tsort.Slice(directories, func(left, right int) bool {\n\t\treturn len(directories[left]) > len(directories[right])\n\t})\n\tfor _, directory := range directories {\n\t\tentries, readErr := os.ReadDir(directory)\n\t\tif readErr != nil {\n\t\t\treturn readErr\n\t\t}\n\t\tif len(entries) == 0 {\n\t\t\tif removeErr := os.Remove(directory); removeErr != nil {\n\t\t\t\treturn removeErr\n\t\t\t}\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'directories := []string{}',
            note: 'the folder list',
            tone: 'blue',
            role: 'setup',
            why: 'This method first writes every folder down, then cleans from the list instead of recursing.',
          },
          {
            match: 'err := filepath.WalkDir(root',
            note: 'walk 1: visit every entry once',
            tone: 'blue',
            role: 'loop',
            why: 'WalkDir visits r, r/a, r/a/b, r/c, note.txt, r/d — parents before children, the wrong order to delete.',
          },
          {
            match: 'if walkErr != nil',
            note: 'could not open an entry?',
            tone: 'red',
            role: 'guard',
            why: 'A folder that cannot be read stops the walk, so the list is never half-made.',
          },
          {
            match: 'return walkErr',
            note: 'stop the walk with that error',
            tone: 'red',
            role: 'result',
            why: 'Returning the error from the callback makes WalkDir stop and pass it up.',
          },
          {
            match: 'if entry.IsDir() {',
            note: 'folders only: files are passed by',
            tone: 'yellow',
            role: 'branch',
            why: 'Only folders can be removed as empty boxes; note.txt is never touched.',
          },
          {
            match: 'directories = append(directories, path)',
            note: 'write the folder’s path down',
            tone: 'blue',
            role: 'push',
            why: 'The list ends as r, r/a, r/a/b, r/c, r/d — five folders to look at later.',
          },
          {
            match: 'if err != nil {',
            note: 'the walk failed?',
            tone: 'red',
            role: 'guard',
            why: 'Cleaning from a broken list could miss folders, so the error goes straight back.',
          },
          {
            match: 'sort.Slice(directories',
            note: 'reorder the list',
            tone: 'purple',
            role: 'sort',
            why: 'A child folder must be checked before its parent; sorting does that without recursion, at O(d log d).',
          },
          {
            match: 'return len(directories[left]) > len(directories[right])',
            note: 'longer path first: children first',
            tone: 'purple',
            role: 'compare',
            why: 'A child path is always longer than its parent’s, so r/a/b (5) comes before r/a (3) and r (1) is last.',
          },
          {
            match: 'for _, directory := range directories {',
            note: 'walk 2: down the sorted list',
            tone: 'green',
            role: 'loop',
            why: 'By the time a parent is read, its empty children are already gone — r/a is empty once r/a/b is removed.',
          },
          {
            match: 'entries, readErr := os.ReadDir(directory)',
            note: 'what is inside right now?',
            tone: 'teal',
            role: 'lookup',
            why: 'Reading the folder now (not in walk 1) sees the removals that already happened.',
          },
          {
            match: 'if readErr != nil',
            note: 'could not read it?',
            tone: 'red',
            role: 'guard',
            why: 'A folder that cannot be read cannot be judged empty, so cleaning stops.',
          },
          {
            match: 'return readErr',
            note: 'stop with the read error',
            tone: 'red',
            role: 'guard',
            why: 'Every folder reads fine on the example; an unreadable one ends the cleaning with its error instead of guessing.',
          },
          {
            match: 'if len(entries) == 0 {',
            note: 'nothing inside?',
            tone: 'green',
            role: 'branch',
            why: 'Only truly empty folders go; r/c keeps note.txt, so it stays.',
          },
          {
            match: 'if removeErr := os.Remove(directory)',
            note: 'then throw this box out',
            tone: 'green',
            role: 'store',
            why: 'os.Remove deletes one empty folder; a failure is passed straight back.',
          },
          {
            match: 'return removeErr',
            note: 'could not remove: report it',
            tone: 'red',
            role: 'guard',
            why: 'All three removals (r/a/b, r/a, r/d) succeed here; a refused remove stops the cleaning and tells the caller.',
          },
          {
            match: 'return nil',
            note: 'keep walking',
            tone: 'blue',
            role: 'result',
            why: 'nil tells WalkDir to go on; files fall through here without being listed.',
          },
          {
            match: 'return err',
            note: 'hand the walk error back',
            tone: 'red',
            role: 'result',
            why: 'Nothing is removed while the folder list may be incomplete.',
          },
          {
            match: 'return nil',
            note: 'every empty folder is gone',
            tone: 'green',
            role: 'result',
            why: 'r/a/b, r/a and r/d were removed; r and r/c stay because note.txt is inside.',
          },
        ],
        cost: {
          time: 'walk E entries, sort D folders → O(E + D log D)',
          space: 'the walk plus D folder paths → O(E + D)',
        },
      },
    },
  ],
};

export default spec;
