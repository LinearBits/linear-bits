import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: add(lake,4) add(cave,7) add(pier,2) get() add(bay,4) get() add(zoo,9) get() get()
 *   → gets answer cave, bay, bay, lake (same as the main explainer).
 * From the instrumented Go: adds only append, in arrival order; each get sorts a copy:
 *   get #1 (requests 0): cave 7, lake 4, pier 2               → box 0: cave
 *   get #2 (requests 1): cave 7, bay 4, lake 4, pier 2         → box 1: bay
 *   get #3 (requests 2): zoo 9, cave 7, bay 4, lake 4, pier 2  → box 2: bay
 *   get #4 (requests 3): same order, sorted again              → box 3: lake
 * Rows: the notebook (arrival order), its stars, and the sorted copy a get makes
 * (blank between gets: the copy is thrown away when get returns).
 */

const _ = '';
const none = [_, _, _, _, _];

const arrived = ['lake', 'cave', 'pier', 'bay', 'zoo'];
const stars = [4, 7, 2, 4, 9];
const finalRank = ['zoo', 'cave', 'bay', 'lake', 'pier'];

/** The first k arrivals, padded with blank boxes. */
const firstNames = (k: number) => [...arrived.slice(0, k), ...none.slice(k)];
const firstStars = (k: number) => [...stars.slice(0, k), ...none.slice(k)];

const rowsAt = (k: number, ranked = none): ArrayScene['rows'] => [
  { label: 'notebook', values: firstNames(k) },
  { label: 'stars', values: firstStars(k), showIndex: false },
  { label: 'ranked', values: ranked },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-sequentially-ordinal-rank-tracker',
  solution: {
    approachId: 'deferred-full-ranking-sort',
    label: 'Deferred full-ranking sort',
    file: 'variants/deferred-full-ranking-sort.go',
  },
  title: 'Rank Tracker by sorting on every get',
  kicker: 'Jot every place down as it comes, and rank the whole notebook when asked',
  steps: [
    {
      id: 'story',
      label: 'The travel guide',
      title: 'Show me the next best place',
      tone: 'teal',
      body: [
        'A travel guide collects places, each with a star score: [[teal|lake 4★, cave 7★, pier 2★]]… New places keep arriving.',
        'A tourist keeps tapping **next**. The 1st tap shows the best place so far, the 2nd tap the 2nd best, the 3rd tap the 3rd best. It always counts every place added so far.',
      ],
      note: 'Same stars? The name that comes first in the alphabet ranks higher: bay beats lake.',
      scene: {
        kind: 'story',
        headline: 'Tap 1 → best, tap 2 → 2nd best, …',
        props: [
          { icon: 'map', label: 'Places', sub: 'name + stars', tone: 'teal', badge: '5' },
          { icon: 'person', label: 'Tourist', sub: 'keeps tapping next', tone: 'purple' },
          { icon: 'crown', label: 'The i-th best', sub: '1st, 2nd, 3rd…', tone: 'orange' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'tap', tone: 'faint' },
          { from: 0, to: 2, label: 'show', tone: 'faint', dashed: true },
        ],
        footer: 'This time: jot places down, and rank them only when asked.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two piles, or sort when asked?',
      tone: 'pink',
      body: [
        'The main way keeps two **heaps** — a chosen pile and a waiting pile — so each button only moves the two tops.',
        'This way is lazier: add just [[green|writes the place at the end]] of a notebook. Each get makes a copy, [[orange|sorts all of it]], and reads the right rank. Adds are instant; every get pays for a whole sort.',
      ],
      note: 'Same places, same answers. Good when gets are rare; slow when they are many.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the i-th best',
        cards: [
          {
            title: 'Two piles',
            lines: ['a chosen and a waiting heap', 'only the two tops move', 'the main way'],
            value: 'O(log n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Sort on get',
            lines: ['add: write at the end', 'get: sort everything', 'read the right rank'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow sort-on-get.',
      },
    },
    {
      id: 'key-idea',
      label: 'Rank when asked',
      title: 'A notebook and a sorted copy',
      tone: 'orange',
      body: [
        'The [[blue|notebook]] keeps places in the order they arrived. Nothing in it is ever sorted.',
        'A get makes a [[orange|sorted copy]]: more stars first, a tie in alphabet order. Count the gets so far, this one not included: that count is the box to read.',
      ],
      note: 'Boxes count from 0: the 1st get reads box 0, the 2nd get box 1, and so on.',
      scene: {
        kind: 'array',
        headline: 'After all five adds',
        rows: rowsAt(5),
        frames: [
          {
            hint: 'The notebook: lake, cave, pier, bay, zoo — in the order they arrived.',
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'fill' }],
            board: [{ label: 'add', value: 'write at the end', tone: 'green' }],
          },
          {
            hint: 'A get sorts a copy: zoo 9★ first, then cave 7★. bay beats lake on 4★: b before l.',
            values: [arrived, stars, finalRank],
            marks: [{ row: 2, from: 0, to: 4, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'get', value: 'sort a copy', tone: 'orange' },
              { label: 'tie', value: 'bay before lake', tone: 'purple' },
            ],
          },
          {
            hint: '2 gets came before this one, so it reads box 2 of the copy: bay, the 3rd best.',
            pointers: [{ row: 2, at: 2, label: 'read', tone: 'pink' }],
            marks: [{ row: 2, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'gets before', value: '2', tone: 'pink' },
              { label: 'gives', value: 'bay', tone: 'pink' },
            ],
            say: { text: 'the copy is thrown away when get is done', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'Press 1 to 4',
      title: 'Three adds and the first get',
      tone: 'green',
      body: [
        'Each frame is one button press. Top: the notebook. Middle: each place’s stars. Bottom: the sorted copy, made only by a get.',
        'Watch how little an add does: it writes one box at the end.',
      ],
      note: 'gets is the number of gets so far. The first get reads box 0.',
      scene: {
        kind: 'array',
        headline: 'Gets so far: 0, then 1',
        rows: rowsAt(0),
        frames: [
          {
            hint: 'Constructor(): an empty notebook and no gets yet.',
            board: [
              { label: 'call', value: 'Constructor()', tone: 'teal' },
              { label: 'gets', value: '0' },
            ],
          },
          {
            hint: 'add(lake, 4): write lake at the end of the notebook. No sorting.',
            values: [firstNames(1), firstStars(1), none],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'add(lake, 4)', tone: 'green' },
              { label: 'places', value: '1' },
            ],
          },
          {
            hint: 'add(cave, 7): cave goes on the end, even though it has more stars.',
            values: [firstNames(2), firstStars(2), none],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'add(cave, 7)', tone: 'green' },
              { label: 'places', value: '2' },
            ],
          },
          {
            hint: 'add(pier, 2): pier goes on the end too.',
            values: [firstNames(3), firstStars(3), none],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'add(pier, 2)', tone: 'green' },
              { label: 'places', value: '3' },
            ],
          },
          {
            hint: 'get(): sort a copy of all 3: cave, lake, pier. 0 gets so far → box 0: cave.',
            values: [firstNames(3), firstStars(3), ['cave', 'lake', 'pier', _, _]],
            pointers: [{ row: 2, at: 0, label: 'read', tone: 'pink' }],
            marks: [
              { row: 2, from: 0, to: 2, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'cave', tone: 'pink' },
              { label: 'gets', value: '0 → 1' },
            ],
            say: { text: '3 places sorted for one answer', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'Press 5 to 9',
      title: 'Every get sorts it all again',
      tone: 'purple',
      body: [
        'The sorted copy from the last get is gone, so every get starts from the notebook and sorts **everything** again — even when nothing new arrived.',
        'zoo (9★) arrives between gets and pushes everyone down one rank. That is why [[pink|bay]] is the answer twice.',
      ],
      note: 'The 4th get sorts all 5 places again, just to read one more box.',
      scene: {
        kind: 'array',
        headline: 'Gets so far: 1, then 2, 3, 4',
        rows: rowsAt(3),
        frames: [
          {
            hint: 'Start: 3 places in the notebook, 1 get so far. The old sorted copy is gone.',
            board: [
              { label: 'places', value: '3' },
              { label: 'gets', value: '1' },
            ],
          },
          {
            hint: 'add(bay, 4): bay goes on the end.',
            values: [firstNames(4), firstStars(4), none],
            marks: [{ row: 0, from: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'add(bay, 4)', tone: 'green' },
              { label: 'places', value: '4' },
            ],
          },
          {
            hint: 'get(): sort all 4: cave, bay, lake, pier (bay ties lake, b < l). 1 get → box 1: bay.',
            values: [firstNames(4), firstStars(4), ['cave', 'bay', 'lake', 'pier', _]],
            pointers: [{ row: 2, at: 1, label: 'read', tone: 'pink' }],
            marks: [
              { row: 2, from: 0, to: 3, tone: 'orange', style: 'fill' },
              { row: 2, from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'bay', tone: 'pink' },
              { label: 'gets', value: '1 → 2' },
            ],
          },
          {
            hint: 'add(zoo, 9): zoo goes on the end. The sorted copy was thrown away.',
            values: [arrived, stars, none],
            marks: [{ row: 0, from: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'add(zoo, 9)', tone: 'green' },
              { label: 'places', value: '5' },
            ],
          },
          {
            hint: 'get(): sort all 5: zoo, cave, bay, lake, pier. 2 gets → box 2: bay again!',
            values: [arrived, stars, finalRank],
            pointers: [{ row: 2, at: 2, label: 'read', tone: 'pink' }],
            marks: [
              { row: 2, from: 0, to: 4, tone: 'orange', style: 'fill' },
              { row: 2, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'bay', tone: 'pink' },
              { label: 'gets', value: '2 → 3' },
            ],
            say: { text: 'zoo pushed bay from box 1 to box 2', tone: 'purple' },
          },
          {
            hint: 'get(): nothing new, but it sorts all 5 again. 3 gets → box 3: lake.',
            pointers: [{ row: 2, at: 3, label: 'read', tone: 'pink' }],
            marks: [
              { row: 2, from: 0, to: 4, tone: 'orange', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'get()', tone: 'pink' },
              { label: 'gives', value: 'lake', tone: 'pink' },
              { label: 'gets', value: '3 → 4' },
            ],
            say: { text: 'gets said: cave, bay, bay, lake', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What get() said',
      tone: 'pink',
      body: [
        'Four gets, four answers: [[pink|cave, bay, bay, lake]]. Each one was the i-th best place at the moment of asking — the same answers as the two piles.',
        'bay shows up twice because zoo arrived in between and pushed it from 2nd to 3rd.',
      ],
      note: 'Answers: cave, bay, bay, lake.',
      scene: {
        kind: 'array',
        headline: 'Each get and its answer',
        showIndex: false,
        rows: [
          { label: 'get', values: ['1st', '2nd', '3rd', '4th'] },
          { label: 'answer', values: ['cave', 'bay', 'bay', 'lake'] },
          { label: 'sorted', values: [3, 4, 5, 5] },
        ],
        frames: [
          {
            hint: 'Bottom row: how many places each get had to sort. 17 in all, for 4 answers.',
            marks: [
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 0, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'gets', value: '4', tone: 'pink' },
              { label: 'repeat', value: 'bay', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The cost',
      title: 'Cheap adds, costly gets',
      tone: 'red',
      body: [
        'An add is one write at the end: instant. A get sorts **all** N places, about N × log N steps, and throws the work away.',
        'With 40,000 places and 40,000 gets, that is [[red|40,000 full sorts]]. The two piles answer each get with a few swaps.',
      ],
      note: 'N is the number of places added so far. Sorting N things takes about N × log N comparisons.',
      scene: {
        kind: 'growth',
        headline: 'What one get has to sort',
        rows: [
          { left: '5 places', right: 'sort 5 every get' },
          { left: '1,000 places', right: 'sort 1,000 every get' },
          { left: '40,000', right: 'sort 40,000 every get' },
        ],
        mood: 'worried',
        footer: 'Fine for a few gets; slow when gets are many.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'locations is the notebook and requests counts the gets. Add appends. Get copies the notebook, sorts the copy with sort.Slice, and reads box number requests.',
      ],
      note: 'append([]location(nil), …) makes a copy, so sorting never shuffles the notebook itself.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype location struct {\n\tname  string\n\tscore int\n}\n\ntype SORTracker struct {\n\tlocations []location\n\trequests  int\n}\n\nfunc Constructor() SORTracker {\n\treturn SORTracker{}\n}\n\nfunc (t *SORTracker) Add(name string, score int) {\n\tt.locations = append(t.locations, location{name: name, score: score})\n}\n\nfunc (t *SORTracker) Get() string {\n\tranked := append([]location(nil), t.locations...)\n\tsort.Slice(ranked, func(i int, j int) bool {\n\t\tif ranked[i].score == ranked[j].score {\n\t\t\treturn ranked[i].name < ranked[j].name\n\t\t}\n\t\treturn ranked[i].score > ranked[j].score\n\t})\n\tresult := ranked[t.requests].name\n\tt.requests++\n\treturn result\n}\n',
        notes: [
          {
            match: 'type location struct {',
            note: 'a place: its name and stars',
            tone: 'teal',
            role: 'setup',
            why: 'Name and stars travel together, so sorting can use the stars and break ties by name.',
          },
          {
            match: 'locations []location',
            note: 'the notebook, in arrival order',
            tone: 'blue',
            role: 'setup',
            why: 'Nothing here is ever sorted — adds stay instant and gets pay for the order instead.',
          },
          {
            match: 'requests  int',
            note: 'how many gets so far',
            tone: 'pink',
            role: 'setup',
            why: 'The i-th get shows the i-th best place, so the count of gets picks the box to read.',
          },
          {
            match: 'return SORTracker{}',
            note: 'an empty notebook, 0 gets',
            tone: 'blue',
            role: 'result',
            why: 'No places and no gets yet.',
          },
          {
            match: 't.locations = append(t.locations, location{name: name, score: score})',
            note: 'add: write it at the end',
            tone: 'green',
            role: 'push',
            why: 'One write and done — unlike the main way, add never moves anything between piles.',
          },
          {
            match: 'ranked := append([]location(nil), t.locations...)',
            note: 'get: copy the whole notebook…',
            tone: 'orange',
            role: 'setup',
            why: 'Sorting a copy keeps the notebook untouched, but the work is thrown away after this get.',
          },
          {
            match: 'sort.Slice(ranked, func(i int, j int) bool {',
            note: '…and sort the copy',
            tone: 'orange',
            role: 'sort',
            why: 'Every get sorts all N places again, about N × log N steps — the price of lazy adds.',
          },
          {
            match: 'if ranked[i].score == ranked[j].score {',
            note: 'same stars?',
            tone: 'purple',
            role: 'compare',
            why: 'Equal stars need a tie-break so the ranking is the same every time.',
          },
          {
            match: 'return ranked[i].name < ranked[j].name',
            note: 'tie: earlier in the alphabet first',
            tone: 'purple',
            role: 'compare',
            why: 'The rules rank a tie by name, alphabet order first.',
          },
          {
            match: 'return ranked[i].score > ranked[j].score',
            note: 'more stars ranks higher',
            tone: 'purple',
            role: 'compare',
            why: 'Best places first, so box 0 is the best place so far.',
          },
          {
            match: 'result := ranked[t.requests].name',
            note: 'read box number = gets so far',
            tone: 'pink',
            role: 'lookup',
            why: 'The 1st get reads box 0, the 2nd reads box 1 — zoo arriving pushed bay into box 2.',
          },
          {
            match: 't.requests++',
            note: 'one more get',
            tone: 'pink',
            role: 'update',
            why: 'The next get will show the next rank down.',
          },
          {
            match: 'return result',
            note: 'gives: cave, bay, bay, lake',
            tone: 'pink',
            role: 'result',
            why: 'The same answers as the two piles, found by sorting everything each time.',
          },
        ],
        cost: {
          time: 'add: O(1) · get: sort all N places, O(N log N)',
          space: 'every place, plus a sorted copy per get → O(N)',
        },
      },
    },
  ],
};

export default spec;
