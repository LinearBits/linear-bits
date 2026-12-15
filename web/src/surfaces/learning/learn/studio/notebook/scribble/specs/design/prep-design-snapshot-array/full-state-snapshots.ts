import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: SnapshotArray(3), then set(0,4) snap()→0 set(0,7) set(0,9) set(1,3)
 * snap()→1 set(0,2) get(0,1)→9 get(1,0)→0 (same as the main explainer).
 * From the instrumented Go, shelf (values) and album (snapshots) after each press:
 *   set(0,4) [4 0 0] · snap → page 0 = [4 0 0] · set(0,7) [7 0 0] · set(0,9) [9 0 0]
 *   set(1,3) [9 3 0] · snap → page 1 = [9 3 0] · set(0,2) [2 3 0]
 *   get(0,1) = page 1, cubby 0 = 9 · get(1,0) = page 0, cubby 1 = 0
 * Changing the shelf after a snap never changes a page (the copy is its own slice).
 */

const _ = '';
const blankPage = [_, _, _];

const rows: ArrayScene['rows'] = [
  { label: 'shelf', values: [0, 0, 0] },
  { label: 'photo 0', values: blankPage },
  { label: 'photo 1', values: blankPage },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-snapshot-array',
  solution: {
    approachId: 'full-state-snapshots',
    label: 'Full-state snapshots',
    file: 'variants/full-state-snapshots.go',
  },
  title: 'Snapshot Array by full copies',
  kicker: 'Every snap glues a full copy of the shelf into an album; get just opens a page',
  steps: [
    {
      id: 'story',
      label: 'The toy shelf',
      title: 'Photos of a toy shelf',
      tone: 'teal',
      body: [
        'A shelf has [[teal|3 cubbies]] for toys. All start empty: 0 toys. You can change what a cubby holds, and every now and then [[purple|snap a photo]] of the whole shelf.',
        'Later someone asks: “In photo 1, how many toys were in cubby 0?” The shelf has changed since, so we must remember.',
      ],
      note: 'Photos are numbered 0, 1, 2… in the order they are taken.',
      scene: {
        kind: 'story',
        headline: 'What did cubby 0 hold in photo 1?',
        props: [
          { icon: 'shelf', label: 'Toy shelf', sub: '3 cubbies', tone: 'teal', badge: '3' },
          { icon: 'camera', label: 'Camera', sub: 'photo 0, 1, 2…', tone: 'purple' },
          { icon: 'magnifier', label: 'Look back', sub: 'photo 1, cubby 0?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'snap!', tone: 'faint' },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: every photo is a full copy of the shelf.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Stickers, or full copies?',
      tone: 'pink',
      body: [
        'The main way gives each cubby a **sticker list** and writes a sticker only when that cubby changes. A look back binary-searches one list.',
        'This way is the simple one: every snap copies [[purple|all the cubbies]] onto a new album page. A look back opens that page and reads the cubby — no search. But every page holds every cubby, changed or not.',
      ],
      note: 'Same shelf, same answers. The difference: what a snap costs, and how big the album gets.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember old photos',
        cards: [
          {
            title: 'Stickers',
            lines: ['a sticker per change', 'search a cubby’s list', 'the main way'],
            value: 'O(1) snap',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Full copies',
            lines: ['snap copies every cubby', 'get opens that page', 'no searching at all'],
            value: 'O(n) snap',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
        footer: 'Here we follow the full copies.',
      },
    },
    {
      id: 'key-idea',
      label: 'An album of copies',
      title: 'A page that never changes',
      tone: 'orange',
      body: [
        'snap() copies every cubby of the shelf onto a [[purple|new album page]]. The page is its own copy, not a window onto the shelf.',
        'So when the shelf changes later, the page keeps exactly what it saw.',
      ],
      note: 'A real copy matters: if the page only pointed at the shelf, it would change along with it.',
      scene: {
        kind: 'array',
        headline: 'Snap, then change the shelf',
        rows: [
          { label: 'shelf', values: [4, 0, 0] },
          { label: 'photo 0', values: blankPage },
        ],
        frames: [
          {
            hint: 'The shelf holds 4, 0, 0. Nothing in the album yet.',
            board: [{ label: 'album', value: 'no pages' }],
          },
          {
            hint: 'snap(): copy all 3 cubbies onto page 0.',
            values: [
              [4, 0, 0],
              [4, 0, 0],
            ],
            links: [0, 1, 2].map((k) => ({
              from: [0, k] as [number, number],
              to: [1, k] as [number, number],
              tone: 'purple' as const,
            })),
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'snap()', tone: 'purple' },
              { label: 'copied', value: '3 cubbies', tone: 'purple' },
            ],
          },
          {
            hint: 'set(0, 7) changes the shelf. Page 0 still says 4: it is a copy.',
            values: [
              [7, 0, 0],
              [4, 0, 0],
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'set(0, 7)', tone: 'green' },
              { label: 'page 0', value: 'still 4, 0, 0', tone: 'purple' },
            ],
            say: { text: 'the shelf moves on; the page stays put', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Seven presses: set and snap',
      tone: 'green',
      body: [
        'Top row: the shelf right now. Below it: the album, one full page per photo. set changes only the shelf. snap copies the whole shelf onto the next page.',
        'Changed cubbies are shaded [[green|green]], with the old number crossed out. New pages are shaded [[purple|purple]].',
      ],
      note: 'Two changes before the next photo? The page only ever sees the last one: the 7 never makes it into a photo.',
      scene: {
        kind: 'array',
        headline: 'A shelf of 3 cubbies',
        rows,
        frames: [
          {
            hint: 'SnapshotArray(3): three cubbies, all 0. The album is empty.',
            board: [
              { label: 'call', value: 'SnapshotArray(3)', tone: 'teal' },
              { label: 'pages', value: '0' },
            ],
          },
          {
            hint: 'set(0, 4): cubby 0 on the shelf now holds 4. The album is not touched.',
            values: [[4, 0, 0], blankPage, blankPage],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'set(0, 4)', tone: 'green' },
              { label: 'pages', value: '0' },
            ],
          },
          {
            hint: 'snap(): copy all 3 cubbies onto page 0. snap gives back 0.',
            values: [[4, 0, 0], [4, 0, 0], blankPage],
            links: [0, 1, 2].map((k) => ({
              from: [0, k] as [number, number],
              to: [1, k] as [number, number],
              tone: 'purple' as const,
            })),
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'snap()', tone: 'purple' },
              { label: 'gives', value: '0', tone: 'purple' },
              { label: 'copied', value: '3 cubbies' },
            ],
          },
          {
            hint: 'set(0, 7): the shelf changes. Page 0 keeps its 4.',
            values: [[7, 0, 0], [4, 0, 0], blankPage],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 7)', tone: 'green' }],
          },
          {
            hint: 'set(0, 9): cubby 0 changes again, 7 → 9. No photo saw the 7.',
            values: [[9, 0, 0], [4, 0, 0], blankPage],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 9)', tone: 'green' }],
            say: { text: 'the 7 never made it into a photo', tone: 'green' },
          },
          {
            hint: 'set(1, 3): cubby 1 on the shelf now holds 3.',
            values: [[9, 3, 0], [4, 0, 0], blankPage],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(1, 3)', tone: 'green' }],
          },
          {
            hint: 'snap(): copy all 3 cubbies onto page 1 — even cubby 2, which never changed.',
            values: [
              [9, 3, 0],
              [4, 0, 0],
              [9, 3, 0],
            ],
            links: [0, 1, 2].map((k) => ({
              from: [0, k] as [number, number],
              to: [2, k] as [number, number],
              tone: 'purple' as const,
            })),
            marks: [{ row: 2, from: 0, to: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'snap()', tone: 'purple' },
              { label: 'gives', value: '1', tone: 'purple' },
              { label: 'copied', value: '3 cubbies' },
            ],
          },
          {
            hint: 'set(0, 2): the shelf’s cubby 0 now holds 2. Both pages stay as they were.',
            values: [
              [2, 3, 0],
              [4, 0, 0],
              [9, 3, 0],
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'set(0, 2)', tone: 'green' },
              { label: 'pages', value: '2' },
            ],
          },
        ],
      },
    },
    {
      id: 'look-back',
      label: 'Look back',
      title: 'Open the page, read the cubby',
      tone: 'orange',
      body: [
        'get(index, snapId) opens album page snapId and reads cubby index. That is all: [[orange|one look]], no searching.',
        'The shelf itself is never read by get — it only holds what is there now.',
      ],
      note: 'get only asks about photos already taken, so the page is always there.',
      scene: {
        kind: 'array',
        headline: 'Two questions about old photos',
        rows: [
          { label: 'shelf', values: [2, 3, 0] },
          { label: 'photo 0', values: [4, 0, 0] },
          { label: 'photo 1', values: [9, 3, 0] },
        ],
        frames: [
          {
            hint: 'get(0, 1): open page 1, read cubby 0: 9 toys.',
            pointers: [{ row: 2, at: 0, label: 'read', tone: 'orange' }],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(0, 1)', tone: 'pink' },
              { label: 'gives', value: '9', tone: 'green' },
            ],
            say: { text: 'in photo 1, cubby 0 held 9 toys', tone: 'green' },
          },
          {
            hint: 'get(1, 0): open page 0, read cubby 1: 0 toys. The 3 came after photo 0.',
            pointers: [{ row: 1, at: 1, label: 'read', tone: 'orange' }],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(1, 0)', tone: 'pink' },
              { label: 'gives', value: '0', tone: 'green' },
            ],
            say: { text: 'the 3 toys came after photo 0 was taken', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the buttons gave back',
      tone: 'pink',
      body: [
        'The two snaps gave the photo numbers 0 and 1. get(0, 1) gave [[green|9]]: in photo 1, cubby 0 held 9 toys, even though it holds 2 now.',
        'get(1, 0) gave [[green|0]]: cubby 1 got its 3 toys only after photo 0. The same answers as the sticker way.',
      ],
      note: 'Answers: snap → 0, snap → 1, get → 9, get → 0.',
      scene: {
        kind: 'array',
        headline: 'Every press that answered',
        showIndex: false,
        rows: [
          { label: 'button', values: ['snap', 'snap', 'get', 'get'] },
          { label: 'gave', values: [0, 1, 9, 0] },
        ],
        frames: [
          {
            hint: 'snap gives photo numbers. get gives toys from an old photo.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'get(0, 1)', value: '9', tone: 'green' },
              { label: 'get(1, 0)', value: '0', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The album grows',
      title: 'Every page copies every cubby',
      tone: 'red',
      body: [
        'set and get are one box each: instant. snap is the slow button: it copies **all** N cubbies, even the ones that did not change.',
        'A 50,000-cubby shelf snapped 50,000 times fills [[red|2.5 billion boxes]] of album. The sticker way writes only what changed.',
      ],
      note: 'N is the number of cubbies and S the number of snaps: the album holds N × S numbers.',
      scene: {
        kind: 'growth',
        headline: 'Album boxes for a 50,000-cubby shelf',
        rows: [
          { left: '1 photo', right: '50,000 boxes' },
          { left: '1,000 photos', right: '50 million boxes' },
          { left: '50,000 photos', right: '2.5 billion!' },
        ],
        mood: 'worried',
        footer: 'Fine for a small shelf or few photos.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values is the shelf and snapshots is the album. Set writes one box of the shelf. Snap copies the whole shelf and glues the copy in. Get reads one box of one page.',
      ],
      note: 'append([]int(nil), s.values...) makes a real copy, so later sets can’t reach old pages.',
      scene: {
        kind: 'code',
        code: 'type SnapshotArray struct {\n\tvalues    []int\n\tsnapshots [][]int\n}\n\nfunc Constructor(length int) SnapshotArray {\n\treturn SnapshotArray{values: make([]int, length)}\n}\n\nfunc (s *SnapshotArray) Set(index int, val int) {\n\ts.values[index] = val\n}\n\nfunc (s *SnapshotArray) Snap() int {\n\tsnapshot := append([]int(nil), s.values...)\n\ts.snapshots = append(s.snapshots, snapshot)\n\treturn len(s.snapshots) - 1\n}\n\nfunc (s *SnapshotArray) Get(index int, snapId int) int {\n\treturn s.snapshots[snapId][index]\n}\n',
        notes: [
          {
            match: 'values    []int',
            note: 'the shelf as it is right now',
            tone: 'teal',
            role: 'setup',
            why: 'set only touches this live shelf; the album pages are never changed.',
          },
          {
            match: 'snapshots [][]int',
            note: 'the album: one full page per photo',
            tone: 'purple',
            role: 'setup',
            why: 'Full copies make looking back one read, but every page stores every cubby.',
          },
          {
            match: 'return SnapshotArray{values: make([]int, length)}',
            note: 'every cubby starts with 0 toys',
            tone: 'teal',
            role: 'result',
            why: 'Go fills new slices with 0, which matches the empty shelf; the album starts empty.',
          },
          {
            match: 's.values[index] = val',
            note: 'set: change the shelf only',
            tone: 'green',
            role: 'store',
            why: "Changing the live shelf can't disturb old pages, because each page is its own copy.",
          },
          {
            match: 'snapshot := append([]int(nil), s.values...)',
            note: 'snap: copy every cubby',
            tone: 'purple',
            role: 'setup',
            why: "A real copy, not a window: later sets won't show up on this page. It costs N boxes per snap.",
          },
          {
            match: 's.snapshots = append(s.snapshots, snapshot)',
            note: 'glue the copy into the album',
            tone: 'purple',
            role: 'push',
            why: 'Page number = position in the album, so snap ids count up from 0.',
          },
          {
            match: 'return len(s.snapshots) - 1',
            note: "the new page's number",
            tone: 'purple',
            role: 'result',
            why: 'The first snap gives 0, the second 1.',
          },
          {
            match: 'return s.snapshots[snapId][index]',
            note: 'get: open the page, read the cubby',
            tone: 'orange',
            role: 'result',
            why: 'No search like the sticker way: page 1, cubby 0 still says 9.',
          },
        ],
        cost: {
          time: 'set and get: O(1) · snap: copy all N cubbies, O(N)',
          space: 'N cubbies on each of S pages → O(N·S)',
        },
      },
    },
  ],
};

export default spec;
