import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: r/ holds a/ (which holds only an empty b/), c/ (which holds note.txt)
 * and an empty d/. Built on disk in a temp folder and cleaned with the Go
 * reference (os.ReadDir lists names sorted):
 *   enter r/ [a c d] → enter a/ [b] → enter b/ [] → re-read b/ [] → remove b/
 *   → re-read a/ [] → remove a/ → enter c/ [note.txt] → re-read c/ [note.txt] keep
 *   → enter d/ [] → re-read d/ [] → remove d/ → re-read r/ [c] keep.
 * Left on disk: r/, r/c/, r/c/note.txt. (Python's scandir order may differ; same result.)
 * Naive "check before cleaning children" (Python, same tree) removes b/ and d/ but keeps a/.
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

const fileTone: Pick<GraphFrame, 'tones'> = { tones: { note: 'yellow' } };

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-clean-directories-recursively',
  title: 'How Clean Directories works',
  kicker: 'Boxes inside boxes: throw out every empty one, starting at the bottom',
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
        footer: 'All three live inside the cupboard r/.',
      },
    },
    {
      id: 'naive',
      label: 'Top down?',
      title: 'Check a box before its insides?',
      tone: 'red',
      body: [
        'Try it top down: look at a box, and throw it out if it is empty. Box a/ is not empty (b/ is inside), so it stays. Then b/ is thrown out… and a/ is left [[red|empty but kept]].',
        'Repeating the sweep until nothing changes would fix it, but every round walks the whole tree again.',
      ],
      note: 'A box can only be judged after everything inside it has been cleaned.',
      scene: {
        kind: 'cards',
        headline: 'When do you look inside a box?',
        cards: [
          {
            title: 'Top down',
            lines: ['judge a/ first: b/ inside', 'b/ goes, a/ stays', 'an empty box is left'],
            value: 'wrong',
            tone: 'red',
            icon: 'folder',
          },
          {
            title: 'Bottom up',
            lines: ['clean the insides first', 'then judge the box', 'one walk is enough'],
            value: 'right',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Clean the children, then decide about the parent.',
      },
    },
    {
      id: 'idea',
      label: 'Children first',
      title: 'Clean inside, then judge the box',
      tone: 'orange',
      body: [
        'For a box: first clean every box **inside** it, the same way. Only then look again: if nothing is left inside, [[red|remove]] it.',
        'The same job is done on each smaller box, so the function simply calls itself on every folder it finds.',
      ],
      note: 'Calling yourself on a smaller piece of the problem is called recursion.',
      scene: {
        ...tree,
        headline: 'a/ only looks full because of b/',
        frames: [
          {
            hint: 'a/ holds b/, so it is not empty yet. Do not judge it now.',
            nodes: { 'a/': 'current', 'b/': 'frontier' },
            tones: { 'a/': 'orange', 'b/': 'orange', note: 'yellow' },
          },
          {
            hint: 'Clean b/ first: it is empty, so it goes. Now a/ really is empty, so it goes too.',
            nodes: { 'a/': 'current' },
            tones: { 'a/': 'red', note: 'yellow' },
            tags: { 'a/': 'empty' },
            hide: ['b/'],
            edges: [{ from: 'r/', to: 'a/', tone: 'red', style: 'cross' }],
            say: { text: 'children first, then the parent', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'reread',
      label: 'Look again',
      title: 'Why the folder is read twice',
      tone: 'purple',
      body: [
        'The first read of a/ says "b/ is inside". That list is [[purple|old news]] once b/ has been cleaned away.',
        'So after cleaning the children, the code reads the folder **again**. The fresh list is the truth: empty means remove.',
      ],
      note: 'Files are never cleaned, so a folder with a file always has something left on the second read.',
      scene: {
        kind: 'cards',
        headline: 'Two reads of a/',
        cards: [
          {
            title: 'First read',
            lines: ['entries: b/', 'tells us what to clean'],
            value: '1 entry',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Second read',
            lines: ['after b/ was removed', 'entries: none'],
            value: '0 → remove',
            tone: 'purple',
            icon: 'folder',
            wins: true,
          },
        ],
        footer: 'Judge the box by the second read, never the first.',
      },
    },
    {
      id: 'walk',
      label: 'Clean the cupboard',
      title: 'One walk from r/',
      tone: 'green',
      body: [
        'The [[yellow|stack]] strip shows the folders being cleaned right now, the newest call on top. Orange = being cleaned, red = removed, green = kept, yellow node = a file.',
      ],
      note: 'Go’s ReadDir lists names in sorted order, so a/ is cleaned before c/ and d/.',
      scene: {
        ...tree,
        headline: 'clean(r/)',
        frames: [
          {
            hint: 'The cupboard before cleaning: 5 folders and 1 file.',
            ...fileTone,
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'folders', value: '5' },
              { label: 'files', value: '1', tone: 'yellow' },
            ],
          },
          {
            hint: 'clean(r/): the first read lists a/, c/ and d/. Clean each folder in turn.',
            nodes: { 'r/': 'current', 'a/': 'frontier', 'c/': 'frontier', 'd/': 'frontier' },
            tones: { 'r/': 'orange', note: 'yellow' },
            strip: { label: 'stack', items: ['r/'] },
            board: [{ label: 'read r/', value: 'a/ c/ d/' }],
          },
          {
            hint: 'clean(a/): its first read lists b/. Clean b/ before judging a/.',
            nodes: { 'r/': 'visited', 'a/': 'current', 'b/': 'frontier' },
            tones: { 'a/': 'orange', note: 'yellow' },
            strip: { label: 'stack', items: ['r/', 'a/'] },
            board: [{ label: 'read a/', value: 'b/' }],
          },
          {
            hint: 'clean(b/): nothing inside, and the second read is empty too. Remove b/.',
            nodes: { 'r/': 'visited', 'a/': 'visited', 'b/': 'current' },
            tones: { 'b/': 'red', note: 'yellow' },
            tags: { 'b/': 'empty' },
            edges: [{ from: 'a/', to: 'b/', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['r/', 'a/', 'b/'] },
            board: [
              { label: 'read b/', value: 'nothing' },
              { label: 'removed', value: 'b/', tone: 'red' },
            ],
          },
          {
            hint: 'Back in a/: the second read finds nothing now. Remove a/.',
            nodes: { 'r/': 'visited', 'a/': 'current' },
            tones: { 'a/': 'red', note: 'yellow' },
            tags: { 'a/': 'empty' },
            hide: ['b/'],
            edges: [{ from: 'r/', to: 'a/', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['r/', 'a/'] },
            board: [
              { label: 'reread a/', value: 'nothing' },
              { label: 'removed', value: 'b/ a/', tone: 'red' },
            ],
          },
          {
            hint: 'clean(c/): only a file inside, no folders to clean. Second read: 1 entry → keep.',
            nodes: { 'r/': 'visited', 'c/': 'current' },
            tones: { 'c/': 'green', note: 'yellow' },
            tags: { 'c/': 'keep' },
            hide: ['a/', 'b/'],
            strip: { label: 'stack', items: ['r/', 'c/'] },
            board: [
              { label: 'reread c/', value: 'note.txt' },
              { label: 'removed', value: 'b/ a/', tone: 'red' },
            ],
          },
          {
            hint: 'clean(d/): nothing inside, second read empty. Remove d/.',
            nodes: { 'r/': 'visited', 'c/': 'done', 'd/': 'current' },
            tones: { 'c/': 'green', 'd/': 'red', note: 'yellow' },
            tags: { 'd/': 'empty' },
            hide: ['a/', 'b/'],
            edges: [{ from: 'r/', to: 'd/', tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['r/', 'd/'] },
            board: [
              { label: 'reread d/', value: 'nothing' },
              { label: 'removed', value: 'b/ a/ d/', tone: 'red' },
            ],
          },
          {
            hint: 'Back in r/: the second read still finds c/. Not empty, so r/ stays.',
            nodes: { 'r/': 'current', 'c/': 'done' },
            tones: { 'r/': 'green', 'c/': 'green', note: 'yellow' },
            tags: { 'r/': 'keep' },
            hide: ['a/', 'b/', 'd/'],
            strip: { label: 'stack', items: ['r/'] },
            board: [
              { label: 'reread r/', value: 'c/' },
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
        'Three folders were removed: [[red|b/, a/ and d/]]. a/ only went because b/ went first.',
        'Left on disk: the cupboard [[green|r/]], box **c/**, and the note inside it. The note kept c/ alive, and c/ kept r/ alive.',
      ],
      note: 'If c/ had been empty too, r/ would have been removed as well: the root is not special.',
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
        'One function, called on every folder. The first ReadDir finds the folders to clean; after the recursive calls, a second ReadDir decides: no entries left means os.Remove.',
      ],
      note: 'os.Remove only removes an empty folder, and files are skipped by IsDir, so a note can never be lost.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n\t"path/filepath"\n)\n\nfunc cleanDirectoriesRecursively(root string) error {\n\tentries, err := os.ReadDir(root)\n\tif err != nil {\n\t\treturn err\n\t}\n\tfor _, e := range entries {\n\t\tif e.IsDir() {\n\t\t\tsub := filepath.Join(root, e.Name())\n\t\t\tif err := cleanDirectoriesRecursively(sub); err != nil {\n\t\t\t\treturn err\n\t\t\t}\n\t\t}\n\t}\n\tremaining, err := os.ReadDir(root)\n\tif err != nil {\n\t\treturn err\n\t}\n\tif len(remaining) == 0 {\n\t\treturn os.Remove(root)\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'entries, err := os.ReadDir(root)',
            note: 'first read: what is inside?',
            tone: 'blue',
            role: 'lookup',
            why: 'The first read only tells us which boxes to clean — r/ lists a/, c/ and d/.',
          },
          {
            match: 'if err != nil {',
            note: 'could not open this box?',
            tone: 'red',
            role: 'guard',
            why: 'If a folder cannot be read, cleaning it blindly could delete the wrong thing, so stop.',
          },
          {
            match: 'return err',
            note: 'stop and report the problem',
            tone: 'red',
            role: 'result',
            why: 'The error climbs back up through every call, so the caller learns which folder failed.',
          },
          {
            match: 'for _, e := range entries',
            note: 'look at each thing in the box',
            tone: 'blue',
            role: 'loop',
            why: 'Every child folder must be cleaned before this box can be judged.',
          },
          {
            match: 'if e.IsDir()',
            note: 'only folders get cleaned, never files',
            tone: 'yellow',
            role: 'branch',
            why: 'Files like note.txt are kept as they are; only boxes can turn out empty.',
          },
          {
            match: 'sub := filepath.Join(root, e.Name())',
            note: 'the path of the box inside',
            tone: 'orange',
            role: 'setup',
            why: 'ReadDir gives bare names like b, so the full path r/a/b is built before going in.',
          },
          {
            match: 'if err := cleanDirectoriesRecursively(sub)',
            note: 'clean the box inside first',
            tone: 'orange',
            role: 'recurse',
            why: 'Bottom up: a/ only looks full because of b/, so b/ is cleaned (and removed) first.',
          },
          {
            match: 'return err',
            note: 'a deeper failure stops the walk',
            tone: 'red',
            role: 'result',
            why: 'Once one folder fails, carrying on would leave a half-cleaned cupboard with no warning.',
          },
          {
            match: 'remaining, err := os.ReadDir(root)',
            note: 'second read: the fresh list',
            tone: 'purple',
            role: 'lookup',
            why: 'The first list is stale — a/ listed b/, but b/ is gone now — so the box is read again.',
          },
          {
            match: 'if err != nil {',
            note: 'second read failed?',
            tone: 'red',
            role: 'guard',
            why: 'Deciding to delete needs a trustworthy list, so a failed read stops here.',
          },
          {
            match: 'return err',
            note: 'report it',
            tone: 'red',
            role: 'result',
            why: 'Same rule as the first read: never guess about a folder we could not see.',
          },
          {
            match: 'if len(remaining) == 0',
            note: 'nothing left inside?',
            tone: 'red',
            role: 'compare',
            why: 'Judged by the second read: a/ is now empty, c/ still holds note.txt.',
          },
          {
            match: 'return os.Remove(root)',
            note: 'then throw this box out',
            tone: 'red',
            role: 'result',
            why: 'Remove only deletes empty folders, so a/, b/ and d/ go while r/ and c/ stay.',
          },
          {
            match: 'return nil',
            note: 'something left: keep this box',
            tone: 'green',
            role: 'result',
            why: 'c/ still holds note.txt and r/ holds c/, so both stay and the walk reports no error.',
          },
        ],
        cost: {
          time: 'every entry is read about twice → O(entries)',
          space: 'one call per level, each with its list → O(depth × width)',
        },
      },
    },
  ],
};

export default spec;
