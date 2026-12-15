import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (catalog Python and the Go reference agree):
 *   set("car", 2) → history [{} {car:2}]
 *   set("ball", 5) → [{} {car:2} {car:2 ball:5}]
 *   set("car", 3) → [{} {car:2} {car:2 ball:5} {car:3 ball:5}]
 *   currentVersion() → 3
 *   get("car", 1) → (2, true)   get("ball", 1) → (0, false)
 *   get("car", 7) → (0, false)  get("ball", 3) → (5, true)
 * The classic mistake (one shared map appended each time), run the same way:
 *   [{} {car:2}] → [{} {car:2 ball:5} ×2] → [{} {car:3 ball:5} ×3].
 * Grid rows are album pages (versions 0–3); "—" = that toy is not on the page,
 * an empty box = that page is not glued in yet.
 */

const _ = '';
const no = '—';

const album: Omit<GridScene, 'frames' | 'headline'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['car', 'ball'],
  cells: [
    [no, no],
    [_, _],
    [_, _],
    [_, _],
  ],
};

const full: GridScene['cells'] = [
  [no, no],
  ['2', no],
  ['2', '5'],
  ['3', '5'],
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-version-control-snapshot',
  title: 'How Version Control works',
  kicker: 'A toy box, a robot camera, and an album with one full photo per change',
  steps: [
    {
      id: 'story',
      label: 'The toy album',
      title: 'A new photo for every change',
      tone: 'teal',
      body: [
        'A toy box holds named toys: cars, balls… Every time a count changes, a robot takes a [[purple|full photo]] of the box. It glues the photo into an album as the next page.',
        'Page 0 is a photo of the empty box. Later you can ask: “On page 1, how many cars were there?”',
      ],
      note: 'A page number is called a **version**. Version 0 is the empty box.',
      scene: {
        kind: 'story',
        headline: 'Every change, a new album page',
        props: [
          { icon: 'box', label: 'Toy box', sub: 'cars, balls…', tone: 'teal' },
          { icon: 'camera', label: 'Robot camera', sub: 'photo per change', tone: 'purple' },
          { icon: 'book', label: 'The album', sub: 'page 0, 1, 2…', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'changed!', tone: 'faint' },
          { from: 1, to: 2, label: 'glue in', tone: 'faint' },
        ],
        footer: 'Old pages never change once they are glued in.',
      },
    },
    {
      id: 'buttons',
      label: 'The buttons',
      title: 'Two buttons and a page counter',
      tone: 'blue',
      body: [
        '[[green|set(key, value)]] changes one toy’s count and adds a new page. [[pink|get(key, version)]] looks up a toy on an old page. [[purple|currentVersion()]] says the newest page number.',
        'get answers twice: the count, and true or false for “was it on that page?”',
      ],
      note: 'No such page, or no such toy on it? get answers (0, false).',
      scene: {
        kind: 'cards',
        headline: 'Change a toy, look back at a page',
        cards: [
          {
            title: 'set(key, value)',
            lines: ['copy the newest page', 'change one toy on it', 'glue it in as a new page'],
            tone: 'green',
            icon: 'camera',
          },
          {
            title: 'get(key, ver)',
            lines: ['open that page', 'toy there → (count, true)', 'missing → (0, false)'],
            tone: 'pink',
            icon: 'magnifier',
          },
        ],
        footer: 'currentVersion() → the newest page number.',
      },
    },
    {
      id: 'mistake',
      label: 'The classic mistake',
      title: 'One page, glued in three times',
      tone: 'pink',
      body: [
        'Tempting shortcut: keep **one** page, change it, and glue that same page in again. But gluing it in again does not copy it — every album slot points at the [[red|same page]].',
        'Change it once, and every “old” page changes too. The history is gone.',
      ],
      note: 'Watch page 1: it should always say 2 cars and no ball.',
      scene: {
        ...album,
        headline: 'The same three sets, with one shared page',
        frames: [
          {
            hint: 'set("car", 2) on the shared page. Page 1 says 2 cars. Fine so far.',
            values: [
              [no, no],
              ['2', no],
              [_, _],
              [_, _],
            ],
            board: [{ label: 'page 1', value: '2 cars' }],
          },
          {
            hint: 'set("ball", 5) changes the shared page… so page 1 gets a ball too!',
            values: [
              [no, no],
              ['2', '5'],
              ['2', '5'],
              [_, _],
            ],
            marks: [{ r: 1, c: 1, tone: 'red', style: 'ring' }],
            board: [{ label: 'page 1 ball', value: '5, should be —', tone: 'red' }],
          },
          {
            hint: 'set("car", 3): pages 1, 2 and 3 all say 3 cars now. The old counts are lost.',
            values: [
              [no, no],
              ['3', '5'],
              ['3', '5'],
              ['3', '5'],
            ],
            marks: [
              { r: 1, c: 0, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'page 1 car', value: '3, should be 2', tone: 'red' }],
            say: { text: 'one page glued in three times is not three photos', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'copy',
      label: 'Copy, then change',
      title: 'A real photo, not a shared page',
      tone: 'green',
      body: [
        'The fix: every set makes a [[green|brand-new page]]. Copy every toy from the newest page onto it, change the one toy, then glue it in.',
        'Nobody ever writes on a page that is already in the album, so old pages stay exactly as they were.',
      ],
      note: 'This is called **copy-on-write**: to change something, copy it first and change the copy.',
      scene: {
        kind: 'cards',
        headline: 'Share one page, or copy then change?',
        cards: [
          {
            title: 'Share one page',
            lines: ['every slot = same page', 'change it once…', '…every page changes'],
            value: 'lost',
            tone: 'red',
            icon: 'chain',
          },
          {
            title: 'Copy then change',
            lines: ['new page = full copy', 'change one toy on it', 'old pages never change'],
            value: 'safe',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
        footer: 'The price: each new page copies every toy.',
      },
    },
    {
      id: 'walk',
      label: 'Press set',
      title: 'Three sets, three new pages',
      tone: 'green',
      body: [
        'Each row is one album page; the columns are toys. “—” means that toy is not on the page. An empty row is a page not glued in yet.',
        'Arrows show toys copied from the page before. The [[green|green box]] is the one toy that changed.',
      ],
      note: 'Each set copies the newest page — never an older one.',
      scene: {
        ...album,
        headline: 'Album pages 0 to 3',
        frames: [
          {
            hint: 'set("car", 2): copy page 0 (empty), write 2 cars on the copy, glue it in as page 1.',
            values: [
              [no, no],
              ['2', no],
              [_, _],
              [_, _],
            ],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'blue', label: 'copy' }],
            marks: [{ r: 1, c: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'set("car", 2)', tone: 'green' },
              { label: 'newest page', value: '1' },
            ],
          },
          {
            hint: 'set("ball", 5): copy page 1 — the 2 cars come along — and add 5 balls. Page 2.',
            values: [
              [no, no],
              ['2', no],
              ['2', '5'],
              [_, _],
            ],
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'blue', label: 'copy' }],
            marks: [{ r: 2, c: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'set("ball", 5)', tone: 'green' },
              { label: 'newest page', value: '2' },
            ],
          },
          {
            hint: 'set("car", 3): copy page 2, change cars to 3 on the copy. Page 2 still says 2 cars!',
            values: full,
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'blue', label: 'copy' }],
            marks: [
              { r: 3, c: 0, tone: 'green', style: 'fill' },
              { r: 2, c: 0, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'set("car", 3)', tone: 'green' },
              { label: 'newest page', value: '3' },
            ],
          },
          {
            hint: 'currentVersion(): the album has pages 0 to 3, so the newest is 3.',
            marks: [{ r: 3, c: 0, c2: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'currentVersion', tone: 'purple' },
              { label: 'gives', value: '3', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'look-back',
      label: 'Press get',
      title: 'Open an old page',
      tone: 'pink',
      body: [
        'get(key, version) first checks the page exists. Then it opens that page and looks for the toy — one look, no searching.',
        'Found → [[green|(count, true)]]. No page, or no such toy on it → [[red|(0, false)]].',
      ],
      note: 'Each page is a full photo, so any page can be read on its own.',
      scene: {
        ...album,
        cells: full,
        headline: 'Four questions about old pages',
        frames: [
          {
            hint: 'get("car", 1): open page 1 and look at car: 2 cars. Answer (2, true).',
            marks: [{ r: 1, c: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'get("car", 1)', tone: 'pink' },
              { label: 'gives', value: '(2, true)', tone: 'green' },
            ],
          },
          {
            hint: 'get("ball", 1): page 1 has no ball — the balls came on page 2. Answer (0, false).',
            marks: [{ r: 1, c: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'get("ball", 1)', tone: 'pink' },
              { label: 'gives', value: '(0, false)', tone: 'red' },
            ],
          },
          {
            hint: 'get("car", 7): the newest page is 3, so there is no page 7. Answer (0, false).',
            marks: [{ r: 3, c: 0, c2: 1, tone: 'faint', style: 'ring' }],
            board: [
              { label: 'call', value: 'get("car", 7)', tone: 'pink' },
              { label: 'gives', value: '(0, false)', tone: 'red' },
            ],
            say: { text: 'no page 7 in the album — the last page is 3', tone: 'red' },
          },
          {
            hint: 'get("ball", 3): page 3 got its balls copied from page 2: 5 balls. (5, true).',
            marks: [{ r: 3, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'blue', label: 'copied' }],
            board: [
              { label: 'call', value: 'get("ball", 3)', tone: 'pink' },
              { label: 'gives', value: '(5, true)', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What get and currentVersion said',
      tone: 'pink',
      body: [
        'Four gets: [[green|(2, true)]], [[red|(0, false)]], [[red|(0, false)]], [[green|(5, true)]]. currentVersion() said 3.',
        'The two falses fail for different reasons: page 1 had no ball yet, and page 7 does not exist at all.',
      ],
      note: 'Answers: (2, true), (0, false), (0, false), (5, true); newest page 3.',
      scene: {
        kind: 'array',
        headline: 'Each get and its answer',
        showIndex: false,
        rows: [
          { label: 'count', values: [2, 0, 0, 5] },
          { label: 'there?', values: ['yes', 'no', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: 'In order: car on page 1, ball on page 1, car on page 7, ball on page 3.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'found', value: '2 times', tone: 'green' },
              { label: 'not found', value: '2 times', tone: 'red' },
              { label: 'newest page', value: '3', tone: 'purple' },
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
        'The album is history: a Go list (a slice) of maps, one per version. A map is a lookup table from toy name to count. set builds a fresh map, copies the newest page into it, changes one key, and appends it.',
      ],
      note: 'make builds a new map, so no page is ever shared — the fix for the classic mistake.',
      scene: {
        kind: 'code',
        code: 'type versionControlSnapshot struct {\n\thistory []map[string]int\n}\n\nfunc newVersionControlSnapshot() *versionControlSnapshot {\n\treturn &versionControlSnapshot{history: []map[string]int{{}}}\n}\n\nfunc (vc *versionControlSnapshot) set(key string, value int) {\n\tcur := make(map[string]int, len(vc.history[len(vc.history)-1])+1)\n\tfor k, v := range vc.history[len(vc.history)-1] {\n\t\tcur[k] = v\n\t}\n\tcur[key] = value\n\tvc.history = append(vc.history, cur)\n}\n\nfunc (vc *versionControlSnapshot) get(key string, version int) (int, bool) {\n\tif version < 0 || version >= len(vc.history) {\n\t\treturn 0, false\n\t}\n\tval, ok := vc.history[version][key]\n\treturn val, ok\n}\n\nfunc (vc *versionControlSnapshot) currentVersion() int {\n\treturn len(vc.history) - 1\n}\n',
        notes: [
          {
            match: 'history []map[string]int',
            note: 'the album: one map (one page) per version',
            tone: 'orange',
            role: 'setup',
            why: 'Version v is just page v, so get opens it in one step.',
          },
          {
            match: 'return &versionControlSnapshot{',
            note: 'page 0: a photo of the empty box',
            tone: 'orange',
            role: 'result',
            why: 'Starting with an empty page 0 makes the first set version 1.',
          },
          {
            match: 'cur := make(map[string]int',
            note: 'a brand-new page, never a shared one',
            tone: 'green',
            role: 'setup',
            why: 'Sharing one map would make set("car", 3) rewrite every old page too.',
          },
          {
            match: 'for k, v := range vc.history[len(vc.history)-1] {',
            note: 'walk every toy on the newest page…',
            tone: 'blue',
            role: 'loop',
            why: 'The new page starts as a full copy, so unchanged toys carry over.',
          },
          {
            match: 'cur[k] = v',
            note: '…and copy it onto the new page',
            tone: 'blue',
            role: 'store',
            why: 'That is how page 3 still has 5 balls from page 2.',
          },
          {
            match: 'cur[key] = value',
            note: 'change the one toy',
            tone: 'green',
            role: 'store',
            why: 'Only the copy changes; page 2 keeps 2 cars.',
          },
          {
            match: 'vc.history = append(vc.history, cur)',
            note: 'glue it in as the next page',
            tone: 'green',
            role: 'push',
            why: 'Every set adds exactly one version.',
          },
          {
            match: 'if version < 0 || version >= len(vc.history) {',
            note: 'no such page in the album?',
            tone: 'red',
            role: 'guard',
            why: 'get("car", 7) asks for a page that does not exist yet.',
          },
          {
            match: 'return 0, false',
            note: 'then the answer is (0, false)',
            tone: 'red',
            role: 'result',
            why: 'Reading a missing page would crash, so we answer first.',
          },
          {
            match: 'val, ok := vc.history[version][key]',
            note: 'open the page; ok says if the toy is there',
            tone: 'pink',
            role: 'lookup',
            why: 'Page 1 has no ball, so get("ball", 1) gives ok = false.',
          },
          {
            match: 'return val, ok',
            note: 'the count, and whether it was there',
            tone: 'pink',
            role: 'result',
            why: 'get("car", 1) gives (2, true).',
          },
          {
            match: 'return len(vc.history) - 1',
            note: 'pages start at 0, so newest = count − 1',
            tone: 'purple',
            role: 'result',
            why: 'Four pages, 0 to 3, so currentVersion() is 3.',
          },
        ],
        cost: {
          time: 'set copies all k toys → O(k); get → O(1) on average',
          space: 'every page holds every toy → O(total of all page sizes)',
        },
      },
    },
  ],
};

export default spec;
