import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): path = "/../home/./pics/../docs/" (24 characters) → "/home/docs".
 * Instrumented Go trace of variants/manual-segment-scanner.go — the scan stops at each slash
 * (and once more at index 24 = len(path)) and cuts path[start:index]:
 *   index 0:  ""     skip       []            start → 1
 *   index 3:  ".."   at root    []            start → 4
 *   index 8:  "home" push       [home]        start → 9
 *   index 10: "."    skip       [home]        start → 11
 *   index 15: "pics" push       [home pics]   start → 16
 *   index 18: ".."   pop        [home]        start → 19
 *   index 23: "docs" push       [home docs]   start → 24
 *   index 24: ""     skip       [home docs]   (the end counts as a slash)
 *   builder: "/" → "/home" → "/home/docs".
 * The walk draws the path in 13 boxes (each slash, and each run of letters between slashes);
 * the board gives the real character index. Warm-up "/pics/": cuts "" at 0, "pics" at 5,
 * "" at 6 → "/pics". "/a/b" (no slash at the end): the cut at index 4 = len(path) gives "b".
 */

const chunks = ['/', '..', '/', 'home', '/', '.', '/', 'pics', '/', '..', '/', 'docs', '/'];

const cut = (start: number, index: number): NonNullable<ArrayFrame['pointers']> => [
  { at: start, label: 'start', tone: 'purple' },
  { at: index, label: 'index', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-simplify-path',
  solution: {
    approachId: 'manual-segment-scanner',
    label: 'Manual segment scanner',
    file: 'variants/manual-segment-scanner.go',
  },
  title: 'Simplify Path by hand-cut segments',
  kicker: 'No ready-made splitter: walk the path and cut it at every slash yourself',
  steps: [
    {
      id: 'story',
      label: 'Messy directions',
      title: 'Where does the robot end up?',
      tone: 'teal',
      body: [
        'A delivery robot walks through folders. Its directions are a path: [[blue|/../home/./pics/../docs/]].',
        'Between the slashes, **..** means “go up to the parent folder”, **.** means “stay here”, and a name means “go into that folder”. Write the shortest path to where it ends up.',
      ],
      note: 'The path starts at the root, /. Nothing is above the root, so .. there does nothing.',
      scene: {
        kind: 'story',
        headline: 'Clean up /../home/./pics/../docs/',
        props: [
          { icon: 'map', label: 'Directions', sub: '/../home/./pics…', tone: 'blue' },
          { icon: 'robot', label: 'Robot', sub: 'follows each part', tone: 'purple' },
          { icon: 'folder', label: 'Where it ends', sub: 'shortest path?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint' },
          { from: 1, to: 2, label: 'walk', tone: 'faint' },
        ],
        footer: 'This time: walk the path and find each slash yourself.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Split first, or cut as you go?',
      tone: 'pink',
      body: [
        'The main way asks strings.Split to chop the whole path into a list of parts first, then reads the list with a stack.',
        'This way uses no splitter. It [[blue|walks the characters]] once, and each time it reaches a slash it cuts out the piece since the last one and handles it right away, with the [[purple|same stack]].',
      ],
      note: 'Same stack rules, same answer. The difference is who finds the slashes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to get the parts',
        cards: [
          {
            title: 'Split, then read',
            lines: ['strings.Split cuts', 'every part first', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'Cut as you go',
            lines: ['walk char by char', 'cut at each slash', 'no list of parts'],
            value: 'O(n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the hand-cut scan. Both keep the same stack.',
      },
    },
    {
      id: 'cut',
      label: 'Cut at a slash',
      title: 'start and index cut out a piece',
      tone: 'blue',
      body: [
        '[[purple|start]] marks where the current piece begins. [[blue|index]] walks right. A letter? Keep walking. A slash? The piece is everything from start up to (not including) the slash.',
        'Then start jumps to just after that slash, ready for the next piece.',
      ],
      note: 'Warm-up on the short path /pics/, character by character.',
      scene: {
        kind: 'array',
        headline: 'Cutting /pics/',
        rows: [{ label: 'path', values: ['/', 'p', 'i', 'c', 's', '/'] }],
        frames: [
          {
            hint: 'index 0 is a slash. From start 0 up to 0 is nothing: an empty piece. start = 1.',
            pointers: cut(0, 0),
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'piece', value: '"" (empty)', tone: 'teal' },
              { label: 'start', value: '0 → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'index 1 to 4 are p, i, c, s: not slashes, so index just keeps walking.',
            pointers: cut(1, 4),
            marks: [{ from: 1, to: 4, tone: 'faint', style: 'fill' }],
            board: [{ label: 'start', value: '1', tone: 'purple' }],
          },
          {
            hint: 'index 5 is a slash: cut path[1:5] = "pics". start jumps to 6.',
            pointers: cut(1, 5),
            marks: [
              { from: 1, to: 4, tone: 'green', style: 'bracket' },
              { from: 5, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'piece', value: '"pics"', tone: 'green' },
              { label: 'start', value: '1 → 6', tone: 'purple' },
            ],
          },
          {
            hint: 'index 6 is one past the end. The loop still runs: the end counts as a slash.',
            pointers: cut(6, 6),
            board: [
              { label: 'piece', value: '"" (empty)', tone: 'teal' },
              { label: 'pieces', value: '"", "pics", ""', tone: 'blue' },
            ],
            say: { text: 'same 3 pieces strings.Split would give', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'rules',
      label: 'Three kinds of piece',
      title: 'Stay, go up, or go in',
      tone: 'orange',
      body: [
        'Each piece is handled the moment it is cut. An empty piece and **.** mean [[teal|stay put]].',
        '**..** means [[orange|go up one folder]] — unless you are at the root already. Any other piece is a folder name: [[green|go into it]].',
      ],
      note: 'The stack holds the way from the root down to the robot.',
      scene: {
        kind: 'cards',
        headline: 'What each piece tells the robot',
        cards: [
          {
            title: 'Empty or .',
            lines: ['stay where', 'you are'],
            value: 'skip',
            tone: 'teal',
            icon: 'flag',
          },
          {
            title: '..',
            lines: ['up to the parent', 'at the root:', 'do nothing'],
            value: 'pop',
            tone: 'orange',
            icon: 'stairs',
          },
          {
            title: 'A name',
            lines: ['go into', 'that folder'],
            value: 'push',
            tone: 'green',
            icon: 'folder',
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Scan the path',
      title: 'Cut and handle each piece',
      tone: 'green',
      body: [
        'Here each piece between two slashes sits in one box, so index jumps from slash to slash. Really it walks every character in between: the board shows its true position.',
        'At each slash: cut the piece from start, handle it with the stack, and move start past the slash.',
      ],
      note: 'The stack strip’s shaded item is its top: the folder the robot is in.',
      scene: {
        kind: 'array',
        headline: '/../home/./pics/../docs/ in 13 boxes',
        showIndex: false,
        rows: [{ label: 'path', values: chunks }],
        frames: [
          {
            hint: 'The very first character is a slash. The piece before it is empty: skip.',
            pointers: cut(0, 0),
            marks: [{ from: 0, tone: 'teal', style: 'ring' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cut at', value: 'index 0', tone: 'blue' },
              { label: 'piece', value: '"" (empty)', tone: 'teal' },
              { label: 'do', value: 'skip', tone: 'teal' },
            ],
          },
          {
            hint: 'index walks over the two dots to the slash at 3. Piece "..", but nothing to pop.',
            pointers: cut(1, 2),
            marks: [{ from: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cut at', value: 'index 3', tone: 'blue' },
              { label: 'piece', value: '".."', tone: 'orange' },
              { label: 'do', value: 'nothing to pop', tone: 'orange' },
            ],
          },
          {
            hint: 'Over h, o, m, e to the slash at 8. Piece "home" is a name: push it.',
            pointers: cut(3, 4),
            marks: [{ from: 3, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['home'] },
            board: [
              { label: 'cut at', value: 'index 8', tone: 'blue' },
              { label: 'piece', value: '"home"', tone: 'green' },
              { label: 'do', value: 'push home', tone: 'green' },
            ],
          },
          {
            hint: 'Slash at 10. Piece "." means stay here: skip it.',
            pointers: cut(5, 6),
            marks: [{ from: 5, tone: 'teal', style: 'bracket' }],
            strip: { label: 'stack', items: ['home'] },
            board: [
              { label: 'cut at', value: 'index 10', tone: 'blue' },
              { label: 'piece', value: '"."', tone: 'teal' },
              { label: 'do', value: 'skip', tone: 'teal' },
            ],
          },
          {
            hint: 'Slash at 15. Piece "pics" is a name: push it. The robot is in /home/pics.',
            pointers: cut(7, 8),
            marks: [{ from: 7, tone: 'green', style: 'bracket' }],
            strip: { label: 'stack', items: ['home', 'pics'] },
            board: [
              { label: 'cut at', value: 'index 15', tone: 'blue' },
              { label: 'piece', value: '"pics"', tone: 'green' },
              { label: 'do', value: 'push pics', tone: 'green' },
            ],
          },
          {
            hint: 'Slash at 18. Piece ".." with pics on top: pop it. Back in /home.',
            pointers: cut(9, 10),
            marks: [
              { from: 9, tone: 'orange', style: 'bracket' },
              { from: 7, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['home'] },
            board: [
              { label: 'cut at', value: 'index 18', tone: 'blue' },
              { label: 'piece', value: '".."', tone: 'orange' },
              { label: 'do', value: 'pop pics', tone: 'orange' },
            ],
          },
          {
            hint: 'Slash at 23. Piece "docs" is a name: push it. The robot is in /home/docs.',
            pointers: cut(11, 12),
            marks: [
              { from: 7, tone: 'red', style: 'cross' },
              { from: 11, tone: 'green', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [
              { label: 'cut at', value: 'index 23', tone: 'blue' },
              { label: 'piece', value: '"docs"', tone: 'green' },
              { label: 'do', value: 'push docs', tone: 'green' },
            ],
          },
          {
            hint: 'index 24 is past the end, which counts as a slash. The piece is empty: skip.',
            pointers: cut(13, 13),
            marks: [{ from: 7, tone: 'red', style: 'cross' }],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [
              { label: 'cut at', value: 'index 24 (end)', tone: 'blue' },
              { label: 'piece', value: '"" (empty)', tone: 'teal' },
              { label: 'do', value: 'skip', tone: 'teal' },
            ],
            say: { text: 'left on the stack: home, docs', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'the-end',
      label: 'The end is a slash',
      title: 'Why the scan runs one step extra',
      tone: 'purple',
      body: [
        'The loop runs while index ≤ len(path) — one step past the last character. At that step it acts as if it found a slash.',
        'Our path ends with a slash, so that cut is empty. But [[blue|/a/b]] does not: without the extra step, the last name [[red|b]] would never be cut.',
      ],
      note: 'strings.Split does this for you; a hand-made scanner has to remember it.',
      scene: {
        kind: 'array',
        headline: 'A path with no slash at the end',
        rows: [{ label: 'path', values: ['/', 'a', '/', 'b'] }],
        frames: [
          {
            hint: 'The slashes at 0 and 2 cut "" and "a". index 3 is b: not a slash, keep walking.',
            pointers: cut(3, 3),
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['a'] },
            board: [{ label: 'start', value: '3', tone: 'purple' }],
          },
          {
            hint: 'index 4 = len(path): the end counts as a slash. Cut path[3:4] = "b" and push it.',
            pointers: cut(3, 4),
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['a', 'b'] },
            board: [
              { label: 'piece', value: '"b"', tone: 'green' },
              { label: 'answer', value: '/a/b', tone: 'pink' },
            ],
            say: { text: 'the last name is saved by the extra step', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Write the stack with slashes',
      tone: 'pink',
      body: [
        'A builder writes one slash, then the names on the stack from the bottom up, with a slash **between** names: [[pink|/home/docs]].',
        'The detour into pics and the useless .. and . are all gone.',
      ],
      note: 'Answer: "/home/docs". An empty stack would leave just "/".',
      scene: {
        kind: 'array',
        headline: 'Building "/home/docs"',
        showIndex: false,
        rows: [{ label: 'answer', values: ['/', '', '', ''] }],
        frames: [
          {
            hint: 'The builder always starts with one slash.',
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'built', value: '/', tone: 'pink' }],
          },
          {
            hint: 'First name, home: no slash before it, just the name.',
            values: [['/', 'home', '', '']],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'built', value: '/home', tone: 'pink' }],
          },
          {
            hint: 'Next name, docs: a slash between the names, then docs.',
            values: [['/', 'home', '/', 'docs']],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'answer', value: '/home/docs', tone: 'pink' }],
            say: { text: 'one slash in front, slashes between names', tone: 'green' },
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
        'start and index cut the pieces; segments is the stack. The first loop scans and handles each piece; the second writes the answer with a strings.Builder.',
      ],
      note: 'The second loop’s index counts names, not characters: it only decides when to write a slash between them.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc simplifyPath(path string) string {\n\tsegments := []string{}\n\tstart := 0\n\tfor index := 0; index <= len(path); index++ {\n\t\tif index < len(path) && path[index] != \'/\' {\n\t\t\tcontinue\n\t\t}\n\t\tsegment := path[start:index]\n\t\tstart = index + 1\n\t\tif segment == "" || segment == "." {\n\t\t\tcontinue\n\t\t}\n\t\tif segment == ".." {\n\t\t\tif len(segments) > 0 {\n\t\t\t\tsegments = segments[:len(segments)-1]\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\tsegments = append(segments, segment)\n\t}\n\tvar simplified strings.Builder\n\tsimplified.WriteByte(\'/\')\n\tfor index, segment := range segments {\n\t\tif index > 0 {\n\t\t\tsimplified.WriteByte(\'/\')\n\t\t}\n\t\tsimplified.WriteString(segment)\n\t}\n\treturn simplified.String()\n}\n',
        notes: [
          {
            match: 'segments := []string{}',
            note: 'the stack of folder names',
            tone: 'purple',
            role: 'setup',
            why: 'The folders we are inside, top of the stack = deepest folder.',
          },
          {
            match: 'start := 0',
            note: 'where the current piece begins',
            tone: 'purple',
            role: 'setup',
            why: 'Without strings.Split we remember where each piece starts and cut it ourselves.',
          },
          {
            match: 'for index := 0; index <= len(path)',
            note: 'one step extra: the end is a slash',
            tone: 'blue',
            role: 'loop',
            why: 'Going to len(path) cuts the last piece even with no slash after it, like "b" in "/a/b".',
          },
          {
            match: "if index < len(path) && path[index] != '/'",
            note: 'not a slash: keep walking',
            tone: 'blue',
            role: 'guard',
            why: 'Letters are only collected by the cut at the next slash, so skip past them.',
          },
          {
            match: 'continue',
            note: 'next character',
            tone: 'blue',
            role: 'guard',
            why: 'Nothing to cut yet.',
          },
          {
            match: 'segment := path[start:index]',
            note: 'cut from start up to the slash',
            tone: 'green',
            role: 'lookup',
            why: 'At index 8 this cuts "home"; the slash itself is left out.',
          },
          {
            match: 'start = index + 1',
            note: 'next piece starts after it',
            tone: 'purple',
            role: 'move',
            why: 'Move the start past the slash for the next cut.',
          },
          {
            match: 'if segment == "" || segment == "."',
            note: 'empty or .: stay put',
            tone: 'teal',
            role: 'guard',
            why: 'Double slashes give "" and . means "this folder": neither changes where we are.',
          },
          {
            match: 'continue',
            note: 'nothing to do',
            tone: 'teal',
            role: 'guard',
            why: 'Skip to the next slash.',
          },
          {
            match: 'if segment == ".."',
            note: 'go up one folder',
            tone: 'orange',
            role: 'branch',
            why: 'A .. undoes the deepest folder, which is the top of the stack.',
          },
          {
            match: 'if len(segments) > 0',
            note: 'only if not at the root',
            tone: 'orange',
            role: 'guard',
            why: 'You cannot go above /, so the .. at index 3 does nothing.',
          },
          {
            match: 'segments = segments[:len(segments)-1]',
            note: 'pop the last name',
            tone: 'orange',
            role: 'pop',
            why: 'At index 18 the .. pops "pics", leaving [home].',
          },
          {
            match: 'continue',
            note: '.. handled',
            tone: 'orange',
            role: 'guard',
            why: 'A .. is never pushed as a name.',
          },
          {
            match: 'segments = append(segments, segment)',
            note: 'a name: push it',
            tone: 'green',
            role: 'push',
            why: 'A real folder name means we step into it: home, pics, then docs.',
          },
          {
            match: 'var simplified strings.Builder',
            note: 'the answer, built piece by piece',
            tone: 'pink',
            role: 'setup',
            why: 'A builder adds text without copying it each time, standing in for strings.Join.',
          },
          {
            match: "simplified.WriteByte('/')",
            note: 'one slash in front',
            tone: 'pink',
            role: 'push',
            why: 'Every simplified path starts at the root, even when the stack is empty.',
          },
          {
            match: 'for index, segment := range segments',
            note: 'each name, bottom of the stack first',
            tone: 'green',
            role: 'loop',
            why: 'The bottom of the stack is the outermost folder, so it is written first.',
          },
          {
            match: 'if index > 0',
            note: 'a slash between names',
            tone: 'pink',
            role: 'guard',
            why: 'The first name already follows the root slash, so only later names need one.',
          },
          {
            match: "simplified.WriteByte('/')",
            note: 'the slash itself',
            tone: 'pink',
            role: 'push',
            why: 'Separates "home" from "docs".',
          },
          {
            match: 'simplified.WriteString(segment)',
            note: 'then the name',
            tone: 'green',
            role: 'push',
            why: 'Builds "/" → "/home" → "/home/docs".',
          },
          {
            match: 'return simplified.String()',
            note: '"/home/docs"',
            tone: 'pink',
            role: 'result',
            why: 'The hand-made scan gives the same answer as Split and Join, with no extra slices.',
          },
        ],
        cost: {
          time: 'one walk over the characters → O(n)',
          space: 'the stack of names and the answer → O(n)',
        },
      },
    },
  ],
};

export default spec;
