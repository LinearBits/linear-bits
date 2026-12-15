import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: folder /r holding cat.jpg 3 MiB, folder music/ with song.wav 7 MiB,
 * music.zip 9 MiB, notes.txt exactly 5 MiB (5,242,880 bytes) and video.mp4 12 MiB.
 * Go reference run on a real temp folder (sparse files of those sizes):
 *   visit dir .            (skip)
 *   visit cat.jpg   3145728  > limit false   found 0
 *   visit dir music        (skip, but Walk goes inside)
 *   visit music/song.wav 7340032 true        found 1
 *   visit music.zip 9437184  true            found 2
 *   visit notes.txt 5242880  false           found 2
 *   visit video.mp4 12582912 true            found 3
 *   before sort: /r/music/song.wav /r/music.zip /r/video.mp4
 *   after sort:  /r/music.zip /r/music/song.wav /r/video.mp4
 * Walk reads each folder's names in a-to-z order, so music/ (and its song) comes
 * before music.zip. sort.Strings then puts music.zip first: '.' (46) < '/' (47).
 * The catalog Python (rglob + sorted) returns the same three paths.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'r', x: 50, y: 8 },
    { id: 'cat', x: 10, y: 50 },
    { id: 'mus', x: 30, y: 50 },
    { id: 'zip', x: 50, y: 50 },
    { id: 'note', x: 70, y: 50 },
    { id: 'vid', x: 90, y: 50 },
    { id: 'song', x: 30, y: 90 },
  ],
  edges: [
    { from: 'r', to: 'cat' },
    { from: 'r', to: 'mus' },
    { from: 'r', to: 'zip' },
    { from: 'r', to: 'note' },
    { from: 'r', to: 'vid' },
    { from: 'mus', to: 'song' },
  ],
};

const SIZES: Record<string, string> = {
  r: 'dir',
  cat: '3M',
  mus: 'dir',
  zip: '9M',
  note: '5M',
  vid: '12M',
  song: '7M',
};

const ORDER = ['r', 'cat', 'mus', 'song', 'zip', 'note', 'vid'];
const KEPT = new Set(['song', 'zip', 'vid']);
const FOLDERS = new Set(['r', 'mus']);

/**
 * The walk after visiting ORDER[0..step]: the current entry, earlier ones done,
 * kept files green, too-small files red, folders purple; the found pile so far.
 */
function visit(step: number): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const found: string[] = [];
  ORDER.forEach((id, i) => {
    if (i > step) return;
    nodes[id] = i === step ? 'current' : 'visited';
    tones[id] = FOLDERS.has(id) ? 'purple' : KEPT.has(id) ? 'green' : 'red';
    if (KEPT.has(id)) found.push(id);
  });
  return { nodes, tones, tags: SIZES, strip: { label: 'found', items: found } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-files-size-larger-than-5m',
  title: 'How Find Files Larger Than 5M works',
  kicker: 'A folder full of stuff, a size tag on every file, and a list of the giants',
  steps: [
    {
      id: 'story',
      label: 'The full drive',
      title: 'Which files are the giants?',
      tone: 'teal',
      body: [
        'Your drive is almost full. Inside folder [[teal|/r]] are photos, songs and videos, and even a folder inside the folder.',
        'Find every **file** bigger than [[orange|5 MiB]], and hand back their paths in a to z order. Folders never count, only files.',
      ],
      note: 'A path is a file’s full address, like /r/music/song.wav: folder r, then folder music, then the file.',
      scene: {
        kind: 'story',
        headline: 'Find the files over 5 MiB',
        props: [
          { icon: 'folder', label: 'Folder /r', sub: '5 files, 2 folders', tone: 'teal' },
          { icon: 'scale', label: 'Size check', sub: 'more than 5 MiB?', tone: 'orange' },
          { icon: 'scroll', label: 'Giants list', sub: 'paths, a to z', tone: 'green', badge: '?' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'each file', tone: 'faint' },
          { from: 1, to: 2, label: 'big ones', tone: 'faint', dashed: true },
        ],
        footer: 'Folders are opened and searched, never weighed.',
      },
    },
    {
      id: 'how-big',
      label: 'How big is 5M?',
      title: 'Five MiB is not five million',
      tone: 'orange',
      body: [
        'Computers count in twos. One **KiB** is 1,024 bytes, and one **MiB** is 1,024 KiB. So 5 MiB is 5 × 1024 × 1024 = [[orange|5,242,880]] bytes.',
        'And the word is **larger**: a file of exactly 5,242,880 bytes is not larger, so it stays off the list.',
      ],
      note: 'Our notes.txt is exactly 5 MiB. Watch it get left out.',
      scene: {
        kind: 'cards',
        headline: 'Where is the line?',
        cards: [
          {
            title: '5 million bytes',
            lines: ['5,000,000 bytes', 'that is 5 MB, not 5 MiB', 'the line is too low'],
            value: '5,000,000',
            tone: 'red',
            icon: 'coin',
          },
          {
            title: '5 × 1024 × 1024',
            lines: ['5,242,880 bytes', 'strictly more than that', 'exactly 5 MiB: left out'],
            value: '5,242,880',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'In the pictures, 3M means 3 MiB.',
      },
    },
    {
      id: 'slow-way',
      label: 'Don’t count bytes',
      title: 'Counting every byte is slow',
      tone: 'red',
      body: [
        'One way to weigh a file: open it and count its bytes one by one. A 12 MiB video is over [[red|12 million]] bytes to count.',
        'But the drive already writes a **size tag** on every file. Reading that tag takes one look, however big the file is.',
      ],
      note: 'In Go, the tag is info.Size(). The walk hands it to us for free.',
      scene: {
        kind: 'growth',
        headline: 'Bytes to count if we open every file',
        rows: [
          { left: 'cat.jpg', right: '3,145,728 bytes' },
          { left: 'video.mp4', right: '12,582,912 bytes' },
          { left: 'all 5 files', right: '37,748,736 bytes' },
        ],
        mood: 'dizzy',
        footer: 'Or read 5 size tags. That is 5 looks.',
      },
    },
    {
      id: 'tree',
      label: 'The folder tree',
      title: 'Folders inside folders make a tree',
      tone: 'purple',
      body: [
        'Draw /r at the top and everything inside it underneath. A [[purple|folder]] has its own things hanging below it, like music has song.wav.',
        'We must visit **every** spot in the tree, or a giant hiding deep inside a folder would be missed.',
      ],
      note: 'Go’s filepath.Walk does the visiting: it opens each folder and reads its names in a to z order.',
      scene: {
        ...tree,
        headline: 'Folder /r and everything inside it',
        frames: [
          {
            hint: 'Each spot wears its size tag. dir means a folder: it holds things, it has no size.',
            tags: SIZES,
          },
          {
            hint: 'Two folders: /r and music. We go inside them, but never weigh them.',
            tags: SIZES,
            tones: { r: 'purple', mus: 'purple' },
            nodes: { r: 'current', mus: 'current' },
            edges: [{ from: 'mus', to: 'song', tone: 'purple', style: 'bold' }],
          },
          {
            hint: 'Five files to weigh. song.wav hides one level down, inside music.',
            tags: SIZES,
            tones: { cat: 'orange', zip: 'orange', note: 'orange', vid: 'orange', song: 'orange' },
            nodes: {
              cat: 'frontier',
              zip: 'frontier',
              note: 'frontier',
              vid: 'frontier',
              song: 'frontier',
            },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the tree',
      title: 'Visit every spot, a to z',
      tone: 'green',
      body: [
        'The walk visits /r, then each name inside it in a to z order. When it meets a folder, it goes all the way inside before moving on.',
        'Folders: skip. Files: read the tag. Over 5M → the path goes on the [[green|found]] pile. Not over → [[red|left out]].',
      ],
      note: '“music” comes before “music.zip” in a to z order, so the walk goes into the music folder first.',
      scene: {
        ...tree,
        headline: 'filepath.Walk on /r',
        frames: [
          {
            hint: 'Start: the found pile is empty. The walk begins at the top folder.',
            tags: SIZES,
            strip: { label: 'found', items: [] },
          },
          {
            hint: '/r is a folder: nothing to weigh. Next, its names in a to z order.',
            ...visit(0),
            board: [
              { label: 'visit', value: '/r', tone: 'purple' },
              { label: 'is', value: 'folder: skip' },
            ],
          },
          {
            hint: 'cat.jpg wears 3M. Not over 5M, so it is left out.',
            ...visit(1),
            board: [
              { label: 'visit', value: 'cat.jpg' },
              { label: 'size', value: '3M ≤ 5M', tone: 'red' },
            ],
          },
          {
            hint: 'music is a folder: skip it, but the walk goes inside it right now.',
            ...visit(2),
            board: [
              { label: 'visit', value: 'music', tone: 'purple' },
              { label: 'is', value: 'folder: go in' },
            ],
          },
          {
            hint: 'song.wav wears 7M. Over 5M! Its path goes on the found pile.',
            ...visit(3),
            board: [
              { label: 'visit', value: 'music/song.wav' },
              { label: 'size', value: '7M > 5M', tone: 'green' },
            ],
          },
          {
            hint: 'Back up in /r. music.zip wears 9M: over 5M, found.',
            ...visit(4),
            board: [
              { label: 'visit', value: 'music.zip' },
              { label: 'size', value: '9M > 5M', tone: 'green' },
            ],
          },
          {
            hint: 'notes.txt is exactly 5M. Not larger, so it is left out.',
            ...visit(5),
            board: [
              { label: 'visit', value: 'notes.txt' },
              { label: 'size', value: '5M = 5M', tone: 'red' },
            ],
          },
          {
            hint: 'video.mp4 wears 12M: found. Every spot visited, 3 giants on the pile.',
            ...visit(6),
            board: [
              { label: 'visit', value: 'video.mp4' },
              { label: 'size', value: '12M > 5M', tone: 'green' },
            ],
            say: { text: 'found, in walk order: song, zip, video', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort the pile',
      title: 'The walk order is not a to z',
      tone: 'blue',
      body: [
        'The pile came out as music/song.wav, then music.zip. But sorted a to z, [[blue|music.zip]] goes first! Compare the two paths letter by letter.',
        'They share /r/music. Then one has a **dot** and the other a **slash**. Computers number every symbol, and the dot (46) comes before the slash (47).',
      ],
      note: 'That is why the code sorts at the end instead of trusting the walk’s order.',
      scene: {
        kind: 'array',
        headline: 'Both paths after /r/',
        rows: [
          { label: 'zip path', values: ['m', 'u', 's', 'i', 'c', '.', 'z', 'i', 'p'] },
          { label: 'song path', values: ['m', 'u', 's', 'i', 'c', '/', 's', 'o', 'n', 'g'] },
        ],
        frames: [
          {
            hint: 'Both paths letter by letter, after the shared /r/. The song path’s .wav is cut off.',
            board: [{ label: 'walk order', value: 'song, then zip' }],
          },
          {
            hint: 'Letters 0 to 4 match: m, u, s, i, c. Keep going.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Letter 5: a dot against a slash. Dot is 46, slash is 47, so zip comes first.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 5, tone: 'blue', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'ring' },
            ],
            pointers: [{ row: 1, at: 5, label: 'differ', tone: 'orange' }],
            board: [
              { label: '.', value: '46', tone: 'blue' },
              { label: '/', value: '47', tone: 'orange' },
              { label: 'sorted', value: 'zip, then song', tone: 'blue' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three giants, a to z',
      tone: 'pink',
      body: [
        'After sorting, the list reads [[pink|/r/music.zip]], /r/music/song.wav, /r/video.mp4.',
        'cat.jpg was too small, notes.txt was exactly on the line, and the two folders were never weighed.',
      ],
      note: 'Answer: ["/r/music.zip", "/r/music/song.wav", "/r/video.mp4"].',
      scene: {
        kind: 'array',
        headline: 'The sorted giants list',
        rows: [{ label: 'giants', values: ['zip', 'song', 'vid'] }],
        frames: [
          {
            hint: 'The three paths, in the order the code hands them back.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: '0', value: '/r/music.zip', tone: 'pink' },
              { label: '1', value: '/r/music/song.wav' },
              { label: '2', value: '/r/video.mp4' },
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
        'filepath.Walk visits every spot in the tree and calls our little function on each one. The function skips folders and keeps the giants. One sort at the end.',
      ],
      note: 'info.Size() is the size tag: no bytes are read, however big the file is.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n\t"path/filepath"\n\t"sort"\n)\n\nfunc findFilesSizeLargerThan5m(root string) ([]string, error) {\n\tconst limit = 5 * 1024 * 1024\n\tmatches := []string{}\n\terr := filepath.Walk(root, func(path string, info os.FileInfo, err error) error {\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif info.IsDir() {\n\t\t\treturn nil\n\t\t}\n\t\tif info.Size() > limit {\n\t\t\tmatches = append(matches, path)\n\t\t}\n\t\treturn nil\n\t})\n\tsort.Strings(matches)\n\treturn matches, err\n}\n',
        notes: [
          {
            match: 'const limit = 5 * 1024 * 1024',
            note: 'the line: 5,242,880 bytes',
            tone: 'orange',
            role: 'setup',
            why: '5 MiB means 5 × 1024 × 1024 bytes, not 5 million — writing it as a product keeps that clear.',
          },
          {
            match: 'matches := []string{}',
            note: 'the found pile, empty',
            tone: 'green',
            role: 'setup',
            why: 'An empty (not nil) list means a folder with no giants still returns a clean [] answer.',
          },
          {
            match: 'err := filepath.Walk(root',
            note: 'visit every spot, a to z in each folder',
            tone: 'green',
            role: 'loop',
            why: 'Walk goes into every folder for us, so music/song.wav is reached without writing our own recursion.',
          },
          {
            match: 'if err != nil {',
            note: 'an unreadable spot stops the walk',
            tone: 'red',
            role: 'guard',
            why: 'If a spot cannot be read its size tag is unknown, so the walk hands the error back instead.',
          },
          {
            match: 'return err',
            note: 'pass the error out',
            tone: 'red',
            role: 'result',
            why: 'Returning an error from the callback stops Walk, and Walk returns that same error.',
          },
          {
            match: 'if info.IsDir()',
            note: 'folders: go inside, never weigh',
            tone: 'purple',
            role: 'branch',
            why: '/r and music are folders: they hold things but have no size of their own to compare.',
          },
          {
            match: 'return nil',
            note: 'keep walking',
            tone: 'purple',
            role: 'result',
            why: "nil tells Walk to carry on and still enter the folder's insides.",
          },
          {
            match: 'if info.Size() > limit',
            note: 'strictly over: exactly 5 MiB stays out',
            tone: 'orange',
            role: 'compare',
            why: 'Reading the size tag is one look, no byte counting; note.txt at exactly 5M is left out.',
          },
          {
            match: 'matches = append(matches, path)',
            note: 'onto the found pile',
            tone: 'green',
            role: 'push',
            why: 'Only the full path is kept, so the answer says where each giant lives.',
          },
          {
            match: 'sort.Strings(matches)',
            note: 'a to z: music.zip before music/…',
            tone: 'blue',
            role: 'sort',
            why: 'Walk gave song before zip; sorting by the whole path fixes the order the answer needs.',
          },
          {
            match: 'return matches, err',
            note: 'the giants, plus any walk error',
            tone: 'green',
            role: 'result',
            why: 'For /r this hands back music.zip, song.wav and video.mp4 — three giants, a to z.',
          },
          {
            match: 'return nil',
            note: 'on to the next spot',
            tone: 'green',
            role: 'result',
            why: 'Big enough or not, nil keeps Walk going, so every file under /r is weighed.',
          },
        ],
        cost: {
          time: 'O(n + m log m): n spots walked, m giants sorted',
          space: 'O(m) for the found paths, plus the folder depth',
        },
      },
    },
  ],
};

export default spec;
