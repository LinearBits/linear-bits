import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: SnapshotArray(3), then set(0,4) snap()→0 set(0,7) set(0,9) set(1,3)
 * snap()→1 set(0,2) get(0,1)→9 get(1,0)→0. Sticker lists [photo, toys] after
 * each press, from the catalog solution (Python and Go agree):
 *   set(0,4) c0 [0 4]                  (last sticker already photo 0 → changed)
 *   snap()   next photo 1
 *   set(0,7) c0 [0 4][1 7]             set(0,9) c0 [0 4][1 9] (changed)
 *   set(1,3) c1 [0 0][1 3]             snap() next photo 2
 *   set(0,2) c0 [0 4][1 9][2 2]
 *   get(0,1): search mid 1 (1 > 1? no) lo=2, mid 2 (2 > 1? yes) hi=2 → step back → 9
 *   get(1,0): mid 1 (1 > 0? yes) hi=1, mid 0 (0 > 0? no) lo=1 → step back → 0
 * A sticker "1:9" is the pair [1, 9]: photo 1, 9 toys.
 */

const _ = '';

type Pointers = NonNullable<ArrayFrame['pointers']>;

const search = (row: number, lo: number, hi: number, mid?: number): Pointers => [
  { row, at: lo, label: 'lo', tone: 'blue' },
  { row, at: hi, label: 'hi', tone: 'purple' },
  ...(mid === undefined ? [] : [{ row, at: mid, label: 'mid', tone: 'orange' as const }]),
];

const next = (photo: number) => ({
  label: 'next photo',
  value: `#${photo}`,
  tone: 'purple' as const,
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-snapshot-array',
  title: 'How Snapshot Array works',
  kicker: 'A toy shelf, a camera, and a list of stickers in every cubby',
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
        footer: 'Change cubbies, take photos, ask about old photos.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The shelf has three buttons',
      tone: 'blue',
      body: [
        '[[green|set(index, val)]] changes one cubby. [[purple|snap()]] takes a photo and gives back its number. [[pink|get(index, snapId)]] asks what cubby index held in photo snapId.',
        'Our example: a 3-cubby shelf, then nine button presses.',
      ],
      note: 'get only asks about photos already taken.',
      scene: {
        kind: 'cards',
        headline: 'Change, click, look back',
        cards: [
          {
            title: 'set(i, val)',
            lines: ['cubby i now', 'holds val toys'],
            tone: 'green',
            icon: 'box',
          },
          {
            title: 'snap()',
            lines: ['take a photo', 'give back its', 'number: 0, 1, 2…'],
            tone: 'purple',
            icon: 'camera',
          },
          {
            title: 'get(i,snapId)',
            lines: ['in photo snapId,', 'how many toys', 'were in cubby i?'],
            tone: 'pink',
            icon: 'magnifier',
          },
        ],
      },
    },
    {
      id: 'slow-way',
      label: 'Copy everything?',
      title: 'A full copy for every photo?',
      tone: 'pink',
      body: [
        'The first idea: every snap() copies all the cubbies onto a new album page. Then get is easy — open that page.',
        'But a shelf can have 50,000 cubbies, and most don’t change between photos. Copying them all, photo after photo, is [[red|a mountain of copying]].',
      ],
      note: 'Smarter: write something down only when a cubby actually changes.',
      scene: {
        kind: 'growth',
        headline: 'Copies for a 50,000-cubby shelf',
        rows: [
          { left: '1 photo', right: '50,000 copies' },
          { left: '1,000 photos', right: '50 million copies' },
          { left: '50,000 photos', right: '2.5 billion!' },
        ],
        mood: 'worried',
        footer: 'And most pages are the same as the page before.',
      },
    },
    {
      id: 'stickers',
      label: 'Stickers',
      title: 'Stickers, not copies',
      tone: 'green',
      body: [
        'Give each cubby its own [[blue|sticker list]]. A sticker **1:9** means: in photo 1, this cubby held 9 toys. A cubby gets a new sticker only when its toys change.',
        'snap() copies nothing. It only moves the [[purple|photo counter]] on by one. New stickers use the counter’s number: the next photo.',
      ],
      note: 'No sticker for a photo? Nothing changed, so the sticker before it still tells the truth.',
      scene: {
        kind: 'cards',
        headline: 'Write only what changes',
        cards: [
          {
            title: 'A sticker list',
            lines: ['one list per cubby', 'sticker = photo : toys', 'new one only on a change'],
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'A photo counter',
            lines: ['snap() adds 1 to it', 'copies nothing at all', 'stickers use its number'],
            tone: 'purple',
            icon: 'camera',
          },
        ],
        footer: 'An untouched cubby costs nothing, however many photos.',
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Seven presses: set and snap',
      tone: 'green',
      body: [
        'Each row is one cubby’s sticker list. Every cubby starts with **0:0**: from photo 0, no toys. The board shows the [[purple|next photo]] number.',
        'New stickers are shaded [[green|green]]. A sticker that gets changed shows the old one crossed out.',
      ],
      note: 'Two changes before the next photo? Only the last one will be in the photo, so the sticker is changed, not added.',
      scene: {
        kind: 'array',
        headline: 'A shelf of 3 cubbies',
        rows: [
          { label: 'cubby 0', values: ['0:0', _, _] },
          { label: 'cubby 1', values: ['0:0', _, _] },
          { label: 'cubby 2', values: ['0:0', _, _] },
        ],
        frames: [
          {
            hint: 'set(0, 4): cubby 0’s last sticker is for photo 0 — the next photo. Change it to 0:4.',
            values: [
              ['0:4', _, _],
              ['0:0', _, _],
              ['0:0', _, _],
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 4)', tone: 'green' }, next(0)],
          },
          {
            hint: 'snap(): click! Photo #0 is taken and snap gives back 0. No sticker is written.',
            board: [
              { label: 'call', value: 'snap()', tone: 'purple' },
              { label: 'gives', value: '0' },
              next(1),
            ],
            say: { text: 'the counter moves on: the next photo is #1', tone: 'purple' },
          },
          {
            hint: 'set(0, 7): cubby 0’s last sticker is for photo 0, already taken. Add a new one: 1:7.',
            values: [
              ['0:4', '1:7', _],
              ['0:0', _, _],
              ['0:0', _, _],
            ],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 7)', tone: 'green' }, next(1)],
          },
          {
            hint: 'set(0, 9): the last sticker is already for photo 1, not taken yet. Change it to 1:9.',
            values: [
              ['0:4', '1:9', _],
              ['0:0', _, _],
              ['0:0', _, _],
            ],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 9)', tone: 'green' }, next(1)],
            say: { text: 'the 7 never made it into a photo', tone: 'green' },
          },
          {
            hint: 'set(1, 3): cubby 1 only has 0:0, for photo 0, already taken. Add 1:3.',
            values: [
              ['0:4', '1:9', _],
              ['0:0', '1:3', _],
              ['0:0', _, _],
            ],
            marks: [{ row: 1, from: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(1, 3)', tone: 'green' }, next(1)],
          },
          {
            hint: 'snap(): click! Photo #1 is taken and snap gives back 1. Still nothing copied.',
            board: [
              { label: 'call', value: 'snap()', tone: 'purple' },
              { label: 'gives', value: '1' },
              next(2),
            ],
            say: { text: 'cubby 2 never changed: still one sticker', tone: 'purple' },
          },
          {
            hint: 'set(0, 2): cubby 0’s last sticker, 1:9, is for photo 1, already taken. Add 2:2.',
            values: [
              ['0:4', '1:9', '2:2'],
              ['0:0', '1:3', _],
              ['0:0', _, _],
            ],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'call', value: 'set(0, 2)', tone: 'green' }, next(2)],
          },
        ],
      },
    },
    {
      id: 'look-back',
      label: 'Look back',
      title: 'Open the album in the middle',
      tone: 'orange',
      body: [
        'get(index, snapId) wants the **last sticker whose photo is not newer than snapId**. The code finds the **first sticker that is too new**, then steps back one.',
        'To find it fast it uses **binary search**. Open the list in the middle and throw away the wrong half — like hunting for a page in a photo album.',
      ],
      note: '[[blue|lo]] and [[purple|hi]] fence in the stickers still in play; hi starts just past the last sticker. [[orange|mid]] is the one we open.',
      scene: {
        kind: 'array',
        headline: 'Two questions about old photos',
        rows: [
          { label: 'cubby 0', values: ['0:4', '1:9', '2:2'] },
          { label: 'cubby 1', values: ['0:0', '1:3', _] },
        ],
        frames: [
          {
            hint: 'get(0, 1): open cubby 0 in the middle: 1:9. Photo 1 is not newer than 1, so lo = 2.',
            pointers: search(0, 0, 3, 1),
            marks: [{ row: 0, from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(0, 1)', tone: 'pink' },
              { label: '1 > 1?', value: 'no', tone: 'orange' },
            ],
          },
          {
            hint: 'Next middle: 2:2. Photo 2 is newer than 1 — too new. hi = 2.',
            pointers: search(0, 2, 3, 2),
            marks: [{ row: 0, from: 2, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(0, 1)', tone: 'pink' },
              { label: '2 > 1?', value: 'yes, too new', tone: 'orange' },
            ],
          },
          {
            hint: 'lo meets hi at 2, the first too-new sticker. Step back one: 1:9. The answer is 9.',
            pointers: search(0, 2, 2),
            hops: [{ row: 0, from: 2, to: 1, tone: 'green', label: 'step back' }],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(0, 1)', tone: 'pink' },
              { label: 'gives', value: '9', tone: 'green' },
            ],
            say: { text: 'in photo 1, cubby 0 held 9 toys', tone: 'green' },
          },
          {
            hint: 'get(1, 0): cubby 1’s middle sticker is 1:3. Photo 1 is newer than 0 — too new. hi = 1.',
            pointers: search(1, 0, 2, 1),
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(1, 0)', tone: 'pink' },
              { label: '1 > 0?', value: 'yes, too new', tone: 'orange' },
            ],
          },
          {
            hint: 'Next middle: 0:0. Photo 0 is not newer than 0, so lo = 1.',
            pointers: search(1, 0, 1, 0),
            marks: [{ row: 1, from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'call', value: 'get(1, 0)', tone: 'pink' },
              { label: '0 > 0?', value: 'no', tone: 'orange' },
            ],
          },
          {
            hint: 'lo meets hi at 1. Step back one: 0:0. The answer is 0.',
            pointers: search(1, 1, 1),
            hops: [{ row: 1, from: 1, to: 0, tone: 'green', label: 'step back' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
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
        'get(1, 0) gave [[green|0]]: cubby 1 got its 3 toys only after photo 0.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'snaps holds one sticker list per cubby; each sticker is a pair [photo, toys]. sid is the photo counter. Get uses sort.Search, Go’s binary search.',
      ],
      note: 'Set only ever touches the last sticker of one cubby, so it is instant.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype SnapshotArray struct {\n\tsnaps [][]([2]int)\n\tsid   int\n}\n\nfunc Constructor(length int) SnapshotArray {\n\ts := make([][]([2]int), length)\n\tfor i := range s {\n\t\ts[i] = [][2]int{{0, 0}}\n\t}\n\treturn SnapshotArray{snaps: s}\n}\n\nfunc (s *SnapshotArray) Set(index, val int) {\n\tarr := s.snaps[index]\n\tif arr[len(arr)-1][0] == s.sid {\n\t\tarr[len(arr)-1][1] = val\n\t} else {\n\t\ts.snaps[index] = append(arr, [2]int{s.sid, val})\n\t}\n}\n\nfunc (s *SnapshotArray) Snap() int { s.sid++; return s.sid - 1 }\n\nfunc (s *SnapshotArray) Get(index, snapId int) int {\n\tarr := s.snaps[index]\n\ti := sort.Search(len(arr), func(i int) bool { return arr[i][0] > snapId }) - 1\n\treturn arr[i][1]\n}\n',
        notes: [
          {
            match: 'snaps [][]([2]int)',
            note: 'a sticker list per cubby: [photo, toys]',
            tone: 'blue',
            role: 'setup',
            why: 'Only changes are written, so a snap never copies the whole shelf.',
          },
          {
            match: 'sid   int',
            note: 'the photo counter: number of the next photo',
            tone: 'purple',
            role: 'setup',
            why: 'Every set belongs to the photo not taken yet.',
          },
          {
            match: 's := make([][]([2]int), length)',
            note: 'one sticker list per cubby',
            tone: 'blue',
            role: 'setup',
            why: 'The shelf has 3 cubbies in our story.',
          },
          {
            match: 'for i := range s {',
            note: 'every cubby',
            tone: 'blue',
            role: 'loop',
            why: 'Each cubby needs a starting sticker.',
          },
          {
            match: 's[i] = [][2]int{{0, 0}}',
            note: 'every cubby starts with sticker 0:0',
            tone: 'blue',
            role: 'store',
            why: 'So get always finds a sticker — get(1, 0) reads this 0.',
          },
          {
            match: 'return SnapshotArray{snaps: s}',
            note: 'the shelf, before any photo',
            tone: 'purple',
            role: 'result',
            why: 'The counter starts at 0: the first snap is photo 0.',
          },
          {
            match: 'arr := s.snaps[index]',
            note: 'this cubby’s sticker list',
            tone: 'green',
            role: 'lookup',
            why: 'Only this cubby changes.',
          },
          {
            match: 'if arr[len(arr)-1][0] == s.sid {',
            note: 'last sticker is for the next photo?',
            tone: 'green',
            role: 'compare',
            why: 'No photo was taken since that sticker, so it can just be fixed.',
          },
          {
            match: 'arr[len(arr)-1][1] = val',
            note: 'yes: change it — no photo in between',
            tone: 'green',
            role: 'store',
            why: 'set(0, 9) changes 1:7 to 1:9; nobody photographed the 7.',
          },
          {
            match: 's.snaps[index] = append(arr, [2]int{s.sid, val})',
            note: 'no: add a new sticker',
            tone: 'green',
            role: 'push',
            why: 'An older photo needs its old sticker kept, so set(0, 7) adds 1:7.',
          },
          {
            match: 'func (s *SnapshotArray) Snap()',
            note: 'click: the counter moves on, nothing copied',
            tone: 'purple',
            role: 'update',
            why: 'A photo is just a number; the stickers already remember everything.',
          },
          {
            match: 'arr := s.snaps[index]',
            note: 'this cubby’s stickers',
            tone: 'orange',
            role: 'lookup',
            why: 'Stickers are in photo order, so we can halve.',
          },
          {
            match: 'i := sort.Search(',
            note: 'first too-new sticker, then step back one',
            tone: 'orange',
            role: 'lookup',
            why: 'The last sticker not newer than the photo holds its toys: get(0, 1) finds 1:9.',
          },
          {
            match: 'return arr[i][1]',
            note: 'the toys written on that sticker',
            tone: 'pink',
            role: 'result',
            why: 'get(0, 1) gives 9; get(1, 0) gives 0.',
          },
        ],
        cost: {
          time: 'set and snap → O(1); get binary-searches → O(log u)',
          space: 'a sticker per cubby + one per set (u sets) → O(n + u)',
        },
      },
    },
  ],
};

export default spec;
