import type { ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: path = "/../home/./pics/../docs/" → "/home/docs".
 * strings.Split gives 8 parts: "" ".." "home" "." "pics" ".." "docs" "".
 * Instrumented catalog solution (Python and Go agree):
 *   ""     skip          []
 *   ".."   at the root   []
 *   "home" push          [home]
 *   "."    skip          [home]
 *   "pics" push          [home pics]
 *   ".."   pop           [home]
 *   "docs" push          [home docs]
 *   ""     skip          [home docs]
 *   → "/" + "home/docs"
 */

const parts = ['', '..', 'home', '.', 'pics', '..', 'docs', ''];

const part = (at: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { at, label: 'part', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-simplify-path',
  title: 'How Simplify Path works',
  kicker: 'A delivery robot, a messy set of directions, and a stack of folders',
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
        footer: 'Answer: one slash, then folder names joined by slashes.',
      },
    },
    {
      id: 'rules',
      label: 'Three kinds of part',
      title: 'Stay, go up, or go in',
      tone: 'blue',
      body: [
        'An empty part (from // or a slash at the end) and **.** both mean [[teal|stay put]].',
        '**..** means [[orange|go up one folder]] — unless you are at the root already. Any other part is a folder name: [[green|go into it]].',
      ],
      note: 'Only names and .. ever change where the robot stands.',
      scene: {
        kind: 'cards',
        headline: 'What each part tells the robot',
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
      id: 'tree',
      label: 'Path = stack',
      title: 'Where you stand is a stack',
      tone: 'purple',
      body: [
        'The folders form a tree. The way from the root down to the robot is a list of names: home, then pics.',
        'Going into a folder adds a name at the end. Going up takes the **last** name off. Add at the end, take from the end — that is a [[purple|stack]].',
      ],
      note: 'The stack strip shows the path from the root down; its top (shaded) is where the robot stands.',
      scene: {
        kind: 'graph',
        headline: 'The folder tree',
        directed: true,
        nodes: [
          { id: '/', x: 50, y: 12 },
          { id: 'home', x: 50, y: 45 },
          { id: 'pics', x: 25, y: 80 },
          { id: 'docs', x: 75, y: 80 },
        ],
        edges: [
          { from: '/', to: 'home' },
          { from: 'home', to: 'pics' },
          { from: 'home', to: 'docs' },
        ],
        frames: [
          {
            hint: 'The robot is in pics. The way down from the root: home, then pics.',
            nodes: { '/': 'visited', home: 'visited', pics: 'current' },
            edges: [
              { from: '/', to: 'home', tone: 'purple', style: 'bold' },
              { from: 'home', to: 'pics', tone: 'purple', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['home', 'pics'] },
          },
          {
            hint: '..: go up to home. The last name, pics, comes off the stack.',
            nodes: { '/': 'visited', home: 'current', pics: 'dim' },
            edges: [
              { from: '/', to: 'home', tone: 'purple', style: 'bold' },
              { from: 'home', to: 'pics', tone: 'orange', style: 'dashed' },
            ],
            strip: { label: 'stack', items: ['home'] },
            board: [{ label: '..', value: 'pop pics', tone: 'orange' }],
          },
          {
            hint: 'docs: go into docs. Its name goes on top of the stack.',
            nodes: { '/': 'visited', home: 'visited', docs: 'current', pics: 'dim' },
            edges: [
              { from: '/', to: 'home', tone: 'purple', style: 'bold' },
              { from: 'home', to: 'docs', tone: 'green', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'docs', value: 'push docs', tone: 'green' }],
            say: { text: 'the stack is the way from / to the robot', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'split',
      label: 'Cut at the slashes',
      title: 'Cut the path into parts',
      tone: 'orange',
      body: [
        'Cut the path at every “/”. The slash at the very start and the one at the end leave **empty** parts behind.',
        'That gives 8 parts. Now read them one by one.',
      ],
      note: 'Empty boxes are the empty parts.',
      scene: {
        kind: 'array',
        headline: '/../home/./pics/../docs/ in 8 parts',
        rows: [{ label: 'parts', values: parts }],
        frames: [
          {
            hint: 'Teal: stay put (empty and .). Orange: go up (..). Green: folder names.',
            marks: [
              { from: 0, tone: 'teal', style: 'fill' },
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'green', style: 'fill' },
              { from: 7, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'stay', value: '3 parts', tone: 'teal' },
              { label: 'up', value: '2 parts', tone: 'orange' },
              { label: 'names', value: '3 parts', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Follow the parts',
      title: 'Read the 8 parts with a stack',
      tone: 'green',
      body: [
        'Skip empty parts and **.**. On **..**, pop the top name — if there is one. On a name, push it.',
      ],
      note: 'The stack strip’s shaded item is its top: the folder the robot is in.',
      scene: {
        kind: 'array',
        headline: 'One part at a time',
        rows: [{ label: 'parts', values: parts }],
        frames: [
          {
            hint: 'Part 0 is empty (the leading slash). Skip it. The robot is at the root.',
            pointers: part(0),
            marks: [{ from: 0, tone: 'teal', style: 'fill' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'do', value: 'skip', tone: 'teal' }],
          },
          {
            hint: '.. at the root: the stack is empty, nothing is above /. Do nothing.',
            pointers: part(1),
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'do', value: 'nothing to pop', tone: 'orange' }],
          },
          {
            hint: 'home is a name: push it. The robot is in /home.',
            pointers: part(2),
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['home'] },
            board: [{ label: 'do', value: 'push home', tone: 'green' }],
          },
          {
            hint: '. means stay here. Skip it.',
            pointers: part(3),
            marks: [{ from: 3, tone: 'teal', style: 'fill' }],
            strip: { label: 'stack', items: ['home'] },
            board: [{ label: 'do', value: 'skip', tone: 'teal' }],
          },
          {
            hint: 'pics is a name: push it. The robot is in /home/pics.',
            pointers: part(4),
            marks: [{ from: 4, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['home', 'pics'] },
            board: [{ label: 'do', value: 'push pics', tone: 'green' }],
          },
          {
            hint: '.. with a name on top: pop pics. The robot is back in /home.',
            pointers: part(5),
            marks: [
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'stack', items: ['home'] },
            board: [{ label: 'do', value: 'pop pics', tone: 'orange' }],
          },
          {
            hint: 'docs is a name: push it. The robot is in /home/docs.',
            pointers: part(6),
            marks: [
              { from: 4, tone: 'red', style: 'cross' },
              { from: 6, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'do', value: 'push docs', tone: 'green' }],
          },
          {
            hint: 'Part 7 is empty (the trailing slash). Skip it. All parts read.',
            pointers: part(7),
            marks: [
              { from: 4, tone: 'red', style: 'cross' },
              { from: 7, tone: 'teal', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['home', 'docs'] },
            board: [{ label: 'do', value: 'skip', tone: 'teal' }],
            say: { text: 'left on the stack: home, docs', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Join the stack with slashes',
      tone: 'pink',
      body: [
        'The stack holds home, docs, from the root down. Put a slash in front of each and you get [[pink|/home/docs]].',
        'The detour into pics and the useless .. and . are all gone.',
      ],
      note: 'Answer: "/home/docs". An empty stack would give just "/".',
      scene: {
        kind: 'array',
        headline: '"/" + "home/docs"',
        showIndex: false,
        rows: [{ label: 'answer', values: ['/', 'home', '/', 'docs'] }],
        frames: [
          {
            hint: 'One leading slash, then the stack’s names joined by slashes.',
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'purple', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: '/home/docs', tone: 'pink' }],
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
        'strings.Split cuts the path into parts. stack is the way from the root to the robot. At the end, Join glues the names with slashes.',
      ],
      note: 'len(stack) > 0 is the “nothing above the root” check.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc simplifyPath(path string) string {\n\tvar stack []string\n\tfor _, part := range strings.Split(path, "/") {\n\t\tif part == "" || part == "." {\n\t\t\tcontinue\n\t\t}\n\t\tif part == ".." {\n\t\t\tif len(stack) > 0 {\n\t\t\t\tstack = stack[:len(stack)-1]\n\t\t\t}\n\t\t} else {\n\t\t\tstack = append(stack, part)\n\t\t}\n\t}\n\treturn "/" + strings.Join(stack, "/")\n}\n',
        notes: [
          {
            match: 'var stack []string',
            note: 'the way from / to the robot',
            tone: 'purple',
            role: 'setup',
            why: 'Going in adds a name at the end, going up takes the last one off: a stack.',
          },
          {
            match: 'strings.Split(path, "/")',
            note: 'cut at every slash',
            tone: 'orange',
            role: 'loop',
            why: 'Gives 8 parts, including empty ones from the first and last slash.',
          },
          {
            match: 'if part == "" || part == "."',
            note: 'empty or .: stay put',
            tone: 'teal',
            role: 'guard',
            why: 'Neither moves the robot, so they are skipped.',
          },
          {
            match: 'continue',
            note: 'next part',
            tone: 'teal',
            role: 'move',
            why: 'Nothing changes on the stack.',
          },
          {
            match: 'if part == ".."',
            note: 'go up one folder',
            tone: 'orange',
            role: 'branch',
            why: '.. undoes the last "go in" — like pics.',
          },
          {
            match: 'if len(stack) > 0',
            note: 'only if not at the root',
            tone: 'orange',
            role: 'guard',
            why: 'The first .. comes at the root, where there is no parent: it does nothing.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'pop the last name',
            tone: 'orange',
            role: 'pop',
            why: 'The detour into pics disappears.',
          },
          {
            match: 'stack = append(stack, part)',
            note: 'a name: push it',
            tone: 'green',
            role: 'push',
            why: 'home, pics, then docs go in.',
          },
          {
            match: 'return "/" + strings.Join(stack, "/")',
            note: 'one slash, then the names',
            tone: 'pink',
            role: 'result',
            why: 'The leading "/" also makes an empty stack come out as just "/". Here: /home/docs.',
          },
        ],
        cost: {
          time: 'one pass over the parts → O(n)',
          space: 'the parts and the stack → O(n)',
        },
      },
    },
  ],
};

export default spec;
