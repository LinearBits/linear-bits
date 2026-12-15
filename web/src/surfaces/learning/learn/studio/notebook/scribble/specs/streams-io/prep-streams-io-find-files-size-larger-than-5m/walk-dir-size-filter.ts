import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the main explainer's): folder /r holding cat.jpg 3 MiB, folder music/
 * with song.wav 7 MiB, music.zip 9 MiB, notes.txt exactly 5 MiB (5,242,880 bytes)
 * and video.mp4 12 MiB. This WalkDir variant, run on a real temp folder (sparse files):
 *   visit /r              type d  not regular → skip (WalkDir still goes inside)
 *   visit cat.jpg         regular  3145728 > limit false   found 0
 *   visit music           type d  not regular → skip, goes inside
 *   visit music/song.wav  regular  7340032 true            found 1
 *   visit music.zip       regular  9437184 true            found 2
 *   visit notes.txt       regular  5242880 false           found 2
 *   visit video.mp4       regular 12582912 true            found 3
 *   before sort: /r/music/song.wav /r/music.zip /r/video.mp4
 *   after sort:  /r/music.zip /r/music/song.wav /r/video.mp4
 * Extra check (not drawn): a symlink to video.mp4 has type L, is not regular, and is skipped.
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

const KINDS: Record<string, string> = {
  r: 'dir',
  cat: 'file',
  mus: 'dir',
  zip: 'file',
  note: 'file',
  vid: 'file',
  song: 'file',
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
 * The walk after visiting ORDER[0..step]: folders purple with no size asked,
 * files tagged with the size they were asked for, kept green, too small red.
 */
function visit(step: number): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: Record<string, string> = { ...KINDS };
  const found: string[] = [];
  ORDER.forEach((id, i) => {
    if (i > step) return;
    nodes[id] = i === step ? 'current' : 'visited';
    tones[id] = FOLDERS.has(id) ? 'purple' : KEPT.has(id) ? 'green' : 'red';
    tags[id] = SIZES[id] ?? '';
    if (KEPT.has(id)) found.push(id);
  });
  return { nodes, tones, tags, strip: { label: 'found', items: found } };
}

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-files-size-larger-than-5m',
  solution: {
    approachId: 'walk-dir-size-filter',
    label: 'WalkDir size filter',
    file: 'variants/walk-dir-size-filter.go',
  },
  title: 'Find Big Files with WalkDir',
  kicker: 'Ask each spot what kind it is first; only real files get weighed',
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
        footer: 'This time the walk asks each spot its kind before weighing.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Weigh every spot, or ask first?',
      tone: 'pink',
      body: [
        'The main way uses filepath.Walk, which fetches a full info card, size tag and all, for [[purple|every spot]], folders too, and then skips the folders.',
        'This way uses [[green|filepath.WalkDir]]. Each folder’s listing already says what **kind** every name is, so the walk asks for a size tag only when the spot is a regular file.',
      ],
      note: 'Same answer, same visiting order. WalkDir just skips the size look-ups it never needed.',
      scene: {
        kind: 'cards',
        headline: 'Two walks over the same tree',
        cards: [
          {
            title: 'filepath.Walk',
            lines: ['an info card per spot', 'then skip the folders', 'the main way'],
            value: 'every spot',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'filepath.WalkDir',
            lines: ['ask the kind first', 'weigh regular files only', 'skip folders and links'],
            value: 'files only',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow WalkDir.',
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
      id: 'kinds',
      label: 'What kind?',
      title: 'Kind first, size only for files',
      tone: 'purple',
      body: [
        'Every spot in the tree has a [[purple|kind]]: a folder (dir) or a regular file. A kind is free: it comes with the folder’s list of names.',
        'Only a [[orange|regular file]] is asked for its size tag. Folders are walked into, never weighed.',
      ],
      note: 'A link (a shortcut to another file) is not a regular file either, so it would be skipped too. Our folder has none.',
      scene: {
        ...tree,
        headline: 'entry.Type(), then entry.Info() for files',
        frames: [
          {
            hint: 'The kinds, straight from the folder listings: two folders, five regular files.',
            tags: KINDS,
            tones: { r: 'purple', mus: 'purple' },
          },
          {
            hint: 'Only the five regular files get asked for a size tag. The folders keep dir.',
            tags: SIZES,
            tones: {
              r: 'purple',
              mus: 'purple',
              cat: 'orange',
              zip: 'orange',
              note: 'orange',
              vid: 'orange',
              song: 'orange',
            },
            nodes: {
              cat: 'frontier',
              zip: 'frontier',
              note: 'frontier',
              vid: 'frontier',
              song: 'frontier',
            },
            say: { text: '5 size tags asked: one per regular file', tone: 'orange' },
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
        'WalkDir visits /r, then each name inside it in a to z order, going all the way into a folder before moving on.',
        'Not a regular file: skip. Regular file: ask its size. Over 5M → the path goes on the [[green|found]] pile. Not over → [[red|left out]].',
      ],
      note: '“music” comes before “music.zip” in a to z order, so the walk goes into the music folder first.',
      scene: {
        ...tree,
        headline: 'filepath.WalkDir on /r',
        frames: [
          {
            hint: 'Start: the found pile is empty. The walk begins at the top folder.',
            tags: KINDS,
            strip: { label: 'found', items: [] },
          },
          {
            hint: '/r is a folder, not a regular file: skip it, no size asked. Its names come next.',
            ...visit(0),
            board: [
              { label: 'visit', value: '/r', tone: 'purple' },
              { label: 'kind', value: 'folder: skip' },
            ],
          },
          {
            hint: 'cat.jpg is a regular file. Its size tag says 3M: not over 5M, left out.',
            ...visit(1),
            board: [
              { label: 'visit', value: 'cat.jpg' },
              { label: 'kind', value: 'regular file' },
              { label: 'size', value: '3M ≤ 5M', tone: 'red' },
            ],
          },
          {
            hint: 'music is a folder: skip it, no size asked. But the walk goes inside it now.',
            ...visit(2),
            board: [
              { label: 'visit', value: 'music', tone: 'purple' },
              { label: 'kind', value: 'folder: go in' },
            ],
          },
          {
            hint: 'song.wav is a regular file of 7M. Over 5M! Its path goes on the found pile.',
            ...visit(3),
            board: [
              { label: 'visit', value: 'music/song.wav' },
              { label: 'kind', value: 'regular file' },
              { label: 'size', value: '7M > 5M', tone: 'green' },
            ],
          },
          {
            hint: 'Back up in /r. music.zip is a regular file of 9M: over 5M, found.',
            ...visit(4),
            board: [
              { label: 'visit', value: 'music.zip' },
              { label: 'kind', value: 'regular file' },
              { label: 'size', value: '9M > 5M', tone: 'green' },
            ],
          },
          {
            hint: 'notes.txt is exactly 5M. Not larger, so it is left out.',
            ...visit(5),
            board: [
              { label: 'visit', value: 'notes.txt' },
              { label: 'kind', value: 'regular file' },
              { label: 'size', value: '5M = 5M', tone: 'red' },
            ],
          },
          {
            hint: 'video.mp4 is 12M: found. Every spot visited, 3 giants on the pile.',
            ...visit(6),
            board: [
              { label: 'visit', value: 'video.mp4' },
              { label: 'kind', value: 'regular file' },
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
        'After sorting, the list reads [[pink|/r/music.zip]], /r/music/song.wav, /r/video.mp4: the same as the main way.',
        'cat.jpg was too small, notes.txt was exactly on the line, and the two folders were never asked for a size at all.',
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
        'filepath.WalkDir visits every spot and calls our little function with a DirEntry. entry.Type() is the kind; entry.Info() fetches the size tag, and only regular files get that far.',
      ],
      note: 'info.Size() is the size tag: no bytes of the file are read, however big it is.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n\t"path/filepath"\n\t"sort"\n)\n\nfunc findFilesSizeLargerThan5m(root string) ([]string, error) {\n\tconst limit int64 = 5 * 1024 * 1024\n\tmatches := []string{}\n\terr := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif !entry.Type().IsRegular() {\n\t\t\treturn nil\n\t\t}\n\t\tinfo, err := entry.Info()\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif info.Size() > limit {\n\t\t\tmatches = append(matches, path)\n\t\t}\n\t\treturn nil\n\t})\n\tsort.Strings(matches)\n\treturn matches, err\n}\n',
        notes: [
          {
            match: 'const limit int64 = 5 * 1024 * 1024',
            note: 'the line: 5,242,880 bytes',
            tone: 'orange',
            role: 'setup',
            why: '5 MiB written as 5 × 1024 × 1024, so nobody has to trust a long typed-out number; int64 matches what Size() returns.',
          },
          {
            match: 'matches := []string{}',
            note: 'the found pile, empty',
            tone: 'green',
            role: 'setup',
            why: 'An empty (not nil) slice means "no big files" still comes back as a real list.',
          },
          {
            match: 'filepath.WalkDir(root',
            note: 'visit every spot, a to z in each folder',
            tone: 'blue',
            role: 'loop',
            why: 'WalkDir does the folder-diving itself, so this method needs no recursion or stack of its own.',
          },
          {
            match: 'if err != nil {',
            note: 'an unreadable spot stops the walk',
            tone: 'red',
            role: 'guard',
            why: 'A folder that cannot be opened would hide files, so the walk stops instead of giving a short list.',
          },
          {
            match: 'return err',
            note: 'hand the error up',
            tone: 'red',
            role: 'result',
            why: 'Returning an error from the callback ends WalkDir with that error.',
          },
          {
            match: 'if !entry.Type().IsRegular()',
            note: 'folder or link? skip, no size asked',
            tone: 'purple',
            role: 'guard',
            why: 'Only real files have a size to judge; WalkDir still goes inside music/ on its own.',
          },
          {
            match: 'return nil',
            note: 'move on to the next spot',
            tone: 'purple',
            role: 'guard',
            why: 'nil means "keep walking" — skipping a folder here does not skip its contents.',
          },
          {
            match: 'info, err := entry.Info()',
            note: 'a regular file: fetch its size tag',
            tone: 'blue',
            role: 'lookup',
            why: 'The size is only looked up for real files, never for folders like /r or music.',
          },
          {
            match: 'if err != nil {',
            note: 'size tag unreadable? stop',
            tone: 'red',
            role: 'guard',
            why: 'A file whose size cannot be read cannot be judged, so the walk reports it.',
          },
          {
            match: 'return err',
            note: 'hand that error up',
            tone: 'red',
            role: 'result',
            why: 'The caller gets the real reason the walk stopped.',
          },
          {
            match: 'if info.Size() > limit',
            note: 'strictly over: exactly 5 MiB stays out',
            tone: 'orange',
            role: 'compare',
            why: '"Larger than" means strictly bigger, so notes.txt at exactly 5,242,880 bytes is left out.',
          },
          {
            match: 'matches = append(matches, path)',
            note: 'onto the found pile',
            tone: 'green',
            role: 'push',
            why: 'song.wav, music.zip and video.mp4 land here in walk order.',
          },
          {
            match: 'sort.Strings(matches)',
            note: 'a to z: music.zip before music/…',
            tone: 'yellow',
            role: 'sort',
            why: 'Walk order puts music/song.wav first; byte order puts "." before "/", so the answer is sorted the same as the main way.',
          },
          {
            match: 'return matches, err',
            note: 'the pile and any walk error',
            tone: 'green',
            role: 'result',
            why: 'Three paths come back, with err nil when the whole walk worked.',
          },
          {
            match: 'return nil',
            note: 'on to the next spot',
            tone: 'green',
            role: 'result',
            why: 'Big enough or not, nil keeps WalkDir going to the next entry.',
          },
        ],
        cost: {
          time: 'O(E log E + M log M): names sorted per folder, giants too',
          space: 'O(E + M): folder listings and the found paths',
        },
      },
    },
  ],
};

export default spec;
