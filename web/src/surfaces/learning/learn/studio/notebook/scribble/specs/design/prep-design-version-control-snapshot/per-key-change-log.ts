import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference), run on the Go variant:
 *   set("car", 2)  → version 1, logs { car: [v1:2] }
 *   set("ball", 5) → version 2, logs { car: [v1:2], ball: [v2:5] }
 *   set("car", 3)  → version 3, logs { car: [v1:2 v3:3], ball: [v2:5] }
 *   currentVersion() → 3
 *   get("car", 1):  look v3:3 (too new), look v1:2 → (2, true)
 *   get("ball", 1): look v2:5 (too new), no lines left → (0, false)
 *   get("car", 7):  7 > 3 → (0, false), no lines read
 *   get("ball", 3): look v2:5 → (5, true)
 *   (key-idea illustration) get("car", 2): look v3:3, look v1:2 → (2, true)
 * A box vN:c is one log line: "on version N the count became c".
 */

const _ = '';

const call = (value: string) => ({ label: 'call', value, tone: 'purple' as const });

const logs = {
  kind: 'array' as const,
  showIndex: false,
  rows: [
    { label: 'car log', values: ['v1:2', 'v3:3'] },
    { label: 'ball log', values: ['v2:5', _] },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-design-version-control-snapshot',
  solution: {
    approachId: 'per-key-change-log',
    label: 'Per-key change log',
    file: 'variants/per-key-change-log.go',
  },
  title: 'Version Control with change logs',
  kicker: 'No full photos: each toy jots down its own changes, and old pages are read back',
  steps: [
    {
      id: 'story',
      label: 'The toy box',
      title: 'A new page for every change',
      tone: 'teal',
      body: [
        'A toy box holds named toys: cars, balls… Every time a count changes, the box’s history turns to a [[purple|new page]], numbered in order.',
        'Page 0 is the empty box. Later you can ask: “On page 1, how many cars were there?”',
      ],
      note: 'A page number is called a **version**. Version 0 is the empty box.',
      scene: {
        kind: 'story',
        headline: 'Every change, a new page',
        props: [
          { icon: 'box', label: 'Toy box', sub: 'cars, balls…', tone: 'teal' },
          { icon: 'robot', label: 'Robot helper', sub: 'notes each change', tone: 'purple' },
          { icon: 'book', label: 'The history', sub: 'page 0, 1, 2…', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'changed!', tone: 'faint' },
          { from: 1, to: 2, label: 'next page', tone: 'faint' },
        ],
        footer: 'This time: each toy just jots down its own changes.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Full photos, or a change log?',
      tone: 'pink',
      body: [
        'The main way glues in a [[purple|full photo]] for every change: copy every toy onto a new page, change one, keep the page.',
        'This way writes much less. Each toy keeps its own [[green|change log]]: one line per set, like “version 3: 3 cars”. To read an old version, scan that toy’s log backward.',
      ],
      note: 'Setting gets cheap; looking back costs a scan of one toy’s lines.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember every version',
        cards: [
          {
            title: 'Full photos',
            lines: ['copy every toy per set', 'read a page: one look', 'the main way'],
            value: 'O(k) set',
            tone: 'purple',
            icon: 'camera',
          },
          {
            title: 'Change log',
            lines: ['one line per set', 'read: scan back the log', 'nothing is copied'],
            value: 'O(1) set',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the change log.',
      },
    },
    {
      id: 'key-idea',
      label: 'The newest old line',
      title: 'The last line not after the version',
      tone: 'orange',
      body: [
        'A toy’s log only gets a line when **that toy** changes. On versions where it didn’t change, its count is whatever its last line before then said.',
        'So get(key, version) reads the toy’s log from the newest line backward, and stops at the first line whose version is [[green|at or before]] the one asked for.',
      ],
      note: 'Lines are added in version order, so every log runs oldest → newest.',
      scene: {
        ...logs,
        headline: 'Two logs after three sets',
        frames: [
          {
            hint: 'After three sets: the car changed on versions 1 and 3, the ball on version 2.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'version', value: '3', tone: 'purple' }],
          },
          {
            hint: 'Cars on version 2? Version 2 only touched the ball. v3:3 is too new; v1:2 counts → 2.',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'asked', value: 'cars on version 2' },
              { label: 'gives', value: '(2, true)', tone: 'green' },
            ],
            say: { text: 'the newest line at or before version 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-set',
      label: 'Press set',
      title: 'Three sets, three log lines',
      tone: 'green',
      body: [
        'Each row is one toy’s log; each box is one line, written vN:count — “on version N, the count became count”.',
        'set bumps the [[purple|version counter]] and adds one line to the end of that toy’s log. Nothing else is touched.',
      ],
      note: 'No copying: the ball’s log never hears about the cars.',
      scene: {
        ...logs,
        headline: 'Each set adds one line',
        rows: [
          { label: 'car log', values: [_, _] },
          { label: 'ball log', values: [_, _] },
        ],
        frames: [
          {
            hint: 'set("car", 2): the version goes 0 → 1, and the car log gets the line v1:2.',
            values: [
              ['v1:2', _],
              [_, _],
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [call('set("car", 2)'), { label: 'version', value: '1', tone: 'purple' }],
          },
          {
            hint: 'set("ball", 5): version 2. The ball gets its own log, with the line v2:5.',
            values: [
              ['v1:2', _],
              ['v2:5', _],
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [call('set("ball", 5)'), { label: 'version', value: '2', tone: 'purple' }],
          },
          {
            hint: 'set("car", 3): version 3. A second car line goes on the end; v1:2 stays as it was.',
            values: [
              ['v1:2', 'v3:3'],
              ['v2:5', _],
            ],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
            ],
            board: [call('set("car", 3)'), { label: 'version', value: '3', tone: 'purple' }],
          },
          {
            hint: 'currentVersion(): the version counter says 3.',
            board: [call('currentVersion()'), { label: 'gives', value: '3', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'walk-get',
      label: 'Press get',
      title: 'Read old versions back',
      tone: 'pink',
      body: [
        'get(key, version) first checks the version exists. Then it reads that toy’s log from the [[orange|newest line]] backward, until a line is at or before the version asked.',
        'Found one → [[green|(count, true)]]. Ran out of lines, or no such version → [[red|(0, false)]].',
      ],
      note: 'A get may read several lines — that is this way’s price.',
      scene: {
        ...logs,
        headline: 'Four questions about old versions',
        frames: [
          {
            hint: 'get("car", 1): start at the newest car line, v3:3. Version 3 is after 1: too new.',
            pointers: [{ row: 0, at: 1, label: 'look', tone: 'orange' }],
            marks: [{ row: 0, from: 1, tone: 'red', style: 'cross' }],
            board: [call('get("car", 1)'), { label: 'line', value: 'v3:3, too new', tone: 'red' }],
          },
          {
            hint: 'One line back: v1:2. Version 1 is at or before 1, so the answer is (2, true).',
            pointers: [{ row: 0, at: 0, label: 'look', tone: 'orange' }],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              call('get("car", 1)'),
              { label: 'gives', value: '(2, true)', tone: 'green' },
              { label: 'lines read', value: '2' },
            ],
          },
          {
            hint: 'get("ball", 1): the only ball line is v2:5 — too new. No lines left: (0, false).',
            pointers: [{ row: 1, at: 0, label: 'look', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'red', style: 'cross' }],
            board: [
              call('get("ball", 1)'),
              { label: 'gives', value: '(0, false)', tone: 'red' },
              { label: 'lines read', value: '1' },
            ],
            say: { text: 'the ball only arrived on version 2', tone: 'red' },
          },
          {
            hint: 'get("car", 7): the newest version is 3, so version 7 doesn’t exist. (0, false).',
            board: [
              call('get("car", 7)'),
              { label: 'gives', value: '(0, false)', tone: 'red' },
              { label: 'lines read', value: '0' },
            ],
            say: { text: 'no version 7 yet — the newest is 3', tone: 'red' },
          },
          {
            hint: 'get("ball", 3): the ball line v2:5 is at or before 3. Answer (5, true).',
            pointers: [{ row: 1, at: 0, label: 'look', tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'ring' }],
            board: [
              call('get("ball", 3)'),
              { label: 'gives', value: '(5, true)', tone: 'green' },
              { label: 'lines read', value: '1' },
            ],
            say: { text: 'version 3 changed the car, so the ball still had 5', tone: 'green' },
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
        'Four gets: [[green|(2, true)]], [[red|(0, false)]], [[red|(0, false)]], [[green|(5, true)]]. currentVersion() said 3 — the same answers the full photos give.',
        'The two falses fail for different reasons: the ball log had no line old enough, and version 7 does not exist at all.',
      ],
      note: 'Answers: (2, true), (0, false), (0, false), (5, true); newest version 3.',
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
            hint: 'In order: car on version 1, ball on version 1, car on version 7, ball on version 3.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'found', value: '2 times', tone: 'green' },
              { label: 'not found', value: '2 times', tone: 'red' },
              { label: 'lines read', value: '4 in all' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The trade',
      title: 'Cheap sets, longer looks back',
      tone: 'purple',
      body: [
        'A set is now one line: no copying, however many toys the box holds. Memory holds one line per set instead of one full photo per set.',
        'But a get may scan every line of that toy. A toy changed a million times, asked about version 1, reads a million lines.',
      ],
      note: 'The log is sorted by version, so a halving search could jump there faster — this code simply scans.',
      scene: {
        kind: 'growth',
        headline: 'Lines one get may have to read',
        rows: [
          { left: 'car: 2 changes', right: 'up to 2 lines' },
          { left: '100 changes', right: 'up to 100 lines' },
          { left: '1 million', right: 'up to 1 million lines' },
        ],
        mood: 'worried',
        footer: 'Full photos: one look — but each set copies every toy.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'values maps each toy to its log: a list of {version, value} lines. set appends one line; get walks that list from the end.',
      ],
      note: 'version counts every set of every toy, so no two lines share a version.',
      scene: {
        kind: 'code',
        code: 'type versionedSnapshotValue struct {\n\tversion int\n\tvalue   int\n}\n\ntype versionControlSnapshot struct {\n\tversion int\n\tvalues  map[string][]versionedSnapshotValue\n}\n\nfunc newVersionControlSnapshot() *versionControlSnapshot {\n\treturn &versionControlSnapshot{values: make(map[string][]versionedSnapshotValue)}\n}\n\nfunc (vc *versionControlSnapshot) set(key string, value int) {\n\tvc.version++\n\tvc.values[key] = append(vc.values[key], versionedSnapshotValue{\n\t\tversion: vc.version,\n\t\tvalue:   value,\n\t})\n}\n\nfunc (vc *versionControlSnapshot) get(key string, version int) (int, bool) {\n\tif version < 0 || version > vc.version {\n\t\treturn 0, false\n\t}\n\tvalues := vc.values[key]\n\tfor index := len(values) - 1; index >= 0; index-- {\n\t\tif values[index].version <= version {\n\t\t\treturn values[index].value, true\n\t\t}\n\t}\n\treturn 0, false\n}\n\nfunc (vc *versionControlSnapshot) currentVersion() int {\n\treturn vc.version\n}\n',
        notes: [
          {
            match: 'type versionedSnapshotValue struct {',
            note: 'one log line: {version, count}',
            tone: 'blue',
            role: 'setup',
            why: "A line records when a toy's count changed, so old versions can be read back without full photos.",
          },
          {
            match: 'values  map[string][]versionedSnapshotValue',
            note: "each toy's own log of lines",
            tone: 'blue',
            role: 'setup',
            why: "Only the toy that changes gets a line — sets never copy the whole box like the main way's photos.",
          },
          {
            match:
              'return &versionControlSnapshot{values: make(map[string][]versionedSnapshotValue)}',
            note: 'version 0: no logs at all',
            tone: 'teal',
            role: 'result',
            why: 'Page 0 is the empty box: no toy has a line yet.',
          },
          {
            match: 'vc.version++',
            note: 'a new version number',
            tone: 'purple',
            role: 'update',
            why: 'Every set turns to a new page, so versions count up 1, 2, 3.',
          },
          {
            match: 'vc.values[key] = append(vc.values[key], versionedSnapshotValue{',
            note: "add one line to the end of this toy's log",
            tone: 'green',
            role: 'push',
            why: "Versions only grow, so each toy's log stays in version order without sorting.",
          },
          {
            match: 'version: vc.version,',
            note: "the line's version…",
            tone: 'purple',
            role: 'store',
            why: 'Stamped with the page this change made.',
          },
          {
            match: 'value:   value,',
            note: '…and the new count',
            tone: 'green',
            role: 'store',
            why: "The count holds until this toy's next line.",
          },
          {
            match: 'if version < 0 || version > vc.version {',
            note: 'no such version?',
            tone: 'red',
            role: 'guard',
            why: "Version 7 was never made, so it can't be read back.",
          },
          {
            match: 'return 0, false',
            note: 'then (0, false) right away',
            tone: 'red',
            role: 'result',
            why: 'false says the question had no answer.',
          },
          {
            match: 'values := vc.values[key]',
            note: "this toy's log",
            tone: 'blue',
            role: 'lookup',
            why: 'A missing toy gives an empty log, which falls through to (0, false).',
          },
          {
            match: 'for index := len(values) - 1; index >= 0; index-- {',
            note: 'read from the newest line backward',
            tone: 'orange',
            role: 'loop',
            why: 'A toy changed a million times may need a million looks — the price of cheap sets.',
          },
          {
            match: 'if values[index].version <= version {',
            note: 'at or before the version asked?',
            tone: 'green',
            role: 'compare',
            why: "On pages where the toy didn't change, its count is whatever its last earlier line said.",
          },
          {
            match: 'return values[index].value, true',
            note: "that line's count is the answer",
            tone: 'green',
            role: 'result',
            why: 'The newest line not after the version is the count on that page: (2, true) for cars.',
          },
          {
            match: 'return 0, false',
            note: 'ran out of lines → (0, false)',
            tone: 'red',
            role: 'result',
            why: "The ball's log had no line that old, so the toy didn't exist yet on that page.",
          },
          {
            match: 'return vc.version',
            note: 'the newest version number',
            tone: 'purple',
            role: 'result',
            why: 'currentVersion() says 3 after three sets.',
          },
        ],
        cost: {
          time: 'set adds a line → O(1); get scans one toy’s log → O(H)',
          space: 'one line per set, nothing copied → O(E)',
        },
      },
    },
  ],
};

export default spec;
