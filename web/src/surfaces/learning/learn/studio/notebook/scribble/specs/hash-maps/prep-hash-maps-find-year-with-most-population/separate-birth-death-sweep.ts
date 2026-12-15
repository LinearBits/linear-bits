import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's): years [[1950, 1961], [1960, 1971], [1970, 1981]] → 1960.
 * Trace of the two-list sweep (instrumented Go):
 *   births = [1950, 1960, 1970], deaths = [1961, 1971, 1981].
 *   birth 1950: 1961 < 1950? no. pop 1 > 0 → best 1 @1950.
 *   birth 1960: 1961 < 1960? no. pop 2 > 1 → best 2 @1960.
 *   birth 1970: 1961 < 1970 → pop 1, deathIndex 1; 1971 < 1970? no. pop 2, 2 > 2 false.
 *   loop ends; 1971 was only compared (never < a birth), 1981 never read → 1960.
 * Edge (checked by running [[1950, 1960], [1960, 1971]] → 1960 with 2 alive):
 * a last year equal to a birth year is not removed, since 1960 < 1960 is false.
 */

const births = [1950, 1960, 1970];
const deaths = [1961, 1971, 1981];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-year-with-most-population',
  solution: {
    approachId: 'separate-birth-death-sweep',
    label: 'Separate birth/death sweep',
    file: 'variants/birth-death-sweep.go',
  },
  title: 'Most Populated Year by two sorted lists',
  kicker: 'Sorted births, sorted last years, and a finger that lets people go just in time',
  steps: [
    {
      id: 'story',
      label: 'Three lifelines',
      title: 'When were the most people around?',
      tone: 'teal',
      body: [
        'A tiny village keeps a record of three people. [[blue|Ada]] lived 1950 to 1961, [[orange|Ben]] 1960 to 1971, and [[purple|Cal]] 1970 to 1981.',
        'Each person counts in **every** year from their first year to their last, both ends included. Which year had the most people alive? If there is a tie, pick the **earliest** year.',
      ],
      scene: {
        kind: 'story',
        headline: 'Busiest year in the village?',
        props: [
          { icon: 'person', label: 'Ada', sub: '1950 to 1961', tone: 'blue' },
          { icon: 'person', label: 'Ben', sub: '1960 to 1971', tone: 'orange' },
          { icon: 'person', label: 'Cal', sub: '1970 to 1981', tone: 'purple' },
          { icon: 'calendar', label: 'Busiest year', sub: 'earliest if tied', tone: 'pink' },
        ],
        arrows: [{ from: 2, to: 3, tone: 'faint', dashed: true }],
        footer: 'This time: one sorted list of births, one of last years.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A change notebook, or two lists?',
      tone: 'pink',
      body: [
        'The main way writes a **+1** on each first year and a **−1** on the year after each last year in a map, then sorts those years and adds the changes up.',
        'This way pulls the first years into one list and the last years into [[green|another]], sorts both, and walks the births, letting people go just in time.',
      ],
      note: 'Same O(n log n): the main way sorts up to 2n map years once, this way two lists of n. No map and no “year + 1” trick; a careful < does that job.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the busiest year',
        cards: [
          {
            title: 'Change notebook',
            lines: ['+1 on the first year', '−1 the year after the last', 'sort years, add up'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Two sorted lists',
            lines: ['births sorted', 'last years sorted', 'walk births, let go'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'calendar',
            wins: true,
          },
        ],
        footer: 'Here we follow the two lists.',
      },
    },
    {
      id: 'key-idea',
      label: 'Only births matter',
      title: 'The count can only rise at a birth',
      tone: 'purple',
      body: [
        'Split the lifelines: every first year into a [[green|births]] list, every last year into a [[red|deaths]] list. Sort both. Who was born with whom no longer matters.',
        'The number alive only goes **up** when someone is born. So the busiest year is always one of the birth years, and those are the only years to check.',
      ],
      note: 'Between two births, people can only leave. A peak can never hide there.',
      scene: {
        kind: 'array',
        headline: 'Two sorted lists',
        showIndex: false,
        rows: [
          { label: 'births', values: births },
          { label: 'deaths', values: deaths },
        ],
        frames: [
          {
            hint: 'First years 1950, 1960, 1970 in one list. Last years 1961, 1971, 1981 in the other.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'fill' },
            ],
          },
          {
            hint: 'Only a birth adds someone. So check the count at each birth year, and nowhere else.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'fill' },
            ],
            say: { text: 'the answer is always a birth year', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'strictly-earlier',
      label: 'Strictly earlier',
      title: 'Gone only if the last year is earlier',
      tone: 'orange',
      body: [
        'Before counting a birth, let out everyone whose last year is [[red|earlier]] than that birth year.',
        'Ada’s last year is 1961, and she counts all through 1961. A baby born in 1961 would still meet her. A baby born in 1962 would not.',
      ],
      note: 'In code: deaths[deathIndex] < birth. Strictly less: 1961 < 1961 is false, so Ada stays.',
      scene: {
        kind: 'array',
        headline: 'Ada around her last year',
        showIndex: false,
        rows: [
          { label: 'year', values: [1959, 1960, 1961, 1962, 1963] },
          { label: 'Ada here?', values: [1, 1, 1, 0, 0] },
        ],
        frames: [
          {
            hint: '1961 is Ada’s last year, and she still counts in it.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'blue', style: 'ring' },
            ],
          },
          {
            hint: 'A birth in 1961: is 1961 < 1961? No. Ada is not let out; she is alive that year.',
            pointers: [{ row: 0, at: 2, label: 'birth', tone: 'green' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
            ],
            say: { text: 'same year: still here', tone: 'green' },
          },
          {
            hint: 'A birth in 1962: is 1961 < 1962? Yes. Ada is let out before the baby is counted.',
            pointers: [{ row: 0, at: 3, label: 'birth', tone: 'red' }],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
            ],
            say: { text: 'earlier last year: gone', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the births',
      title: 'Let go, then count the newborn',
      tone: 'green',
      body: [
        'Walk the births in order. A finger [[red|d]] waits on the earliest death not handled yet. Before each birth, move d past every death earlier than it, taking one off the count each time.',
        'Then add the newborn. If the count is now **higher** than the best so far, remember this year. A tie is not higher, so an earlier year keeps its place.',
      ],
      note: 'd only ever moves right, so each death is looked at once.',
      scene: {
        kind: 'array',
        headline: 'births and deaths, both sorted',
        showIndex: false,
        rows: [
          { label: 'births', values: births },
          { label: 'deaths', values: deaths },
        ],
        frames: [
          {
            hint: 'Nobody counted yet: alive = 0, best = 0. d waits on 1961.',
            pointers: [{ row: 1, at: 0, label: 'd', tone: 'red' }],
            board: [
              { label: 'alive', value: '0' },
              { label: 'best', value: '0' },
            ],
          },
          {
            hint: 'Birth 1950: is 1961 < 1950? No. Add Ada: alive = 1. 1 beats 0: best is 1 in 1950.',
            pointers: [
              { row: 0, at: 0, label: 'birth', tone: 'green' },
              { row: 1, at: 0, label: 'd', tone: 'red' },
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'alive', value: '1' },
              { label: 'best', value: '1 in 1950', tone: 'green' },
            ],
          },
          {
            hint: 'Birth 1960: is 1961 < 1960? No, Ada stays. Add Ben: alive = 2. Best is 2 in 1960.',
            pointers: [
              { row: 0, at: 1, label: 'birth', tone: 'green' },
              { row: 1, at: 0, label: 'd', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'done' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'alive', value: '2' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
          },
          {
            hint: 'Birth 1970: is 1961 < 1970? Yes: Ada has gone. alive = 1, d moves on to 1971.',
            pointers: [
              { row: 0, at: 2, label: 'birth', tone: 'green' },
              { row: 1, at: 1, label: 'd', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'done' },
              { row: 1, from: 0, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'alive', value: '1' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
          },
          {
            hint: 'Is 1971 < 1970? No, Ben stays. Add Cal: alive = 2. A tie with 2, not higher: keep 1960!',
            pointers: [
              { row: 0, at: 2, label: 'birth', tone: 'green' },
              { row: 1, at: 1, label: 'd', tone: 'red' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'done' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 2, tone: 'orange', style: 'fill' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'alive', value: '2' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
            say: { text: '2 > 2 is false, so the earlier year wins', tone: 'orange' },
          },
          {
            hint: 'No births left, so the walk stops. Deaths 1971 and 1981 never let anyone out.',
            pointers: [{ row: 1, at: 1, label: 'd', tone: 'red' }],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, to: 2, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'best', value: '2 in 1960', tone: 'green' }],
            say: { text: 'later deaths could only lower the count', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The busiest year is 1960',
      tone: 'pink',
      body: [
        'Counted at each birth: 1 alive in 1950, [[green|2]] in 1960, 2 again in 1970. Nobody was ever alive with two others, so 2 is the most.',
        '1970 also had 2 (Ben and Cal), but 1960 comes **earlier**, so 1960 wins the tie, just as with the change notebook.',
      ],
      note: 'Answer: 1960.',
      scene: {
        kind: 'array',
        headline: 'Alive right after each birth',
        showIndex: false,
        rows: [
          { label: 'birth', values: births },
          { label: 'alive', values: [1, 2, 2] },
        ],
        frames: [
          {
            hint: 'Two peaks of 2: at 1960 and at 1970. The first one wins.',
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'most alive', value: '2' },
              { label: 'answer', value: '1960', tone: 'pink' },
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
        'births and deaths are the two lists, sorted. The outer loop walks the births. The inner loop is the finger deathIndex letting out everyone whose last year is earlier.',
      ],
      note: 'The inner loop never restarts: across the whole walk, deathIndex moves at most n times.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findYearWithMostPopulation(years [][]int) int {\n\tif len(years) == 0 {\n\t\treturn 0\n\t}\n\tbirths := make([]int, len(years))\n\tdeaths := make([]int, len(years))\n\tfor index, yearsLived := range years {\n\t\tbirths[index] = yearsLived[0]\n\t\tdeaths[index] = yearsLived[1]\n\t}\n\tsort.Ints(births)\n\tsort.Ints(deaths)\n\tpopulation, bestPopulation, bestYear := 0, 0, 0\n\tdeathIndex := 0\n\tfor _, birth := range births {\n\t\tfor deathIndex < len(deaths) && deaths[deathIndex] < birth {\n\t\t\tpopulation--\n\t\t\tdeathIndex++\n\t\t}\n\t\tpopulation++\n\t\tif population > bestPopulation {\n\t\t\tbestPopulation = population\n\t\t\tbestYear = birth\n\t\t}\n\t}\n\treturn bestYear\n}\n',
        notes: [
          {
            match: 'if len(years) == 0',
            note: 'no people: no year',
            tone: 'red',
            role: 'guard',
            why: 'With nobody alive there is no busiest year, so 0 comes back.',
          },
          {
            match: 'births := make([]int, len(years))',
            note: 'a list of first years',
            tone: 'green',
            role: 'setup',
            why: 'This method splits each life into two separate events, so births and deaths can be sorted on their own.',
          },
          {
            match: 'deaths := make([]int, len(years))',
            note: 'a list of last years',
            tone: 'red',
            role: 'setup',
            why: 'A second list holds every last year, sorted apart from the births.',
          },
          {
            match: 'for index, yearsLived := range years',
            note: 'each person once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass copies both years of every life into the two lists.',
          },
          {
            match: 'births[index] = yearsLived[0]',
            note: 'first years into one list',
            tone: 'green',
            role: 'store',
            why: 'births ends as [1950, 1960, 1970].',
          },
          {
            match: 'deaths[index] = yearsLived[1]',
            note: 'last years into another',
            tone: 'red',
            role: 'store',
            why: 'deaths ends as [1961, 1971, 1981].',
          },
          {
            match: 'sort.Ints(births)',
            note: 'both lists in time order',
            tone: 'purple',
            role: 'sort',
            why: 'Sorted lists let two fingers walk through time together — no year map or year-by-year array.',
          },
          {
            match: 'sort.Ints(deaths)',
            note: 'deaths in time order too',
            tone: 'purple',
            role: 'sort',
            why: 'The death finger only ever moves forward, so each death is handled once.',
          },
          {
            match: 'population, bestPopulation, bestYear := 0, 0, 0',
            note: 'alive now, best count, best year',
            tone: 'green',
            role: 'setup',
            why: 'The sweep only needs the current count and the best seen so far.',
          },
          {
            match: 'deathIndex := 0',
            note: 'finger on the earliest death',
            tone: 'red',
            role: 'setup',
            why: 'Deaths are removed in order as the sweep passes them.',
          },
          {
            match: 'for _, birth := range births {',
            note: 'only births can raise the count',
            tone: 'green',
            role: 'loop',
            why: 'The busiest year is always a birth year, so only births need checking.',
          },
          {
            match: 'deaths[deathIndex] < birth',
            note: 'strictly earlier: that person is gone',
            tone: 'red',
            role: 'compare',
            why: 'A person whose last year equals the birth year is still alive then, so only strictly earlier deaths leave.',
          },
          {
            match: 'population--',
            note: 'one person fewer',
            tone: 'red',
            role: 'update',
            why: 'At birth 1970, the 1961 death takes the count from 2 to 1.',
          },
          {
            match: 'deathIndex++',
            note: 'move to the next death',
            tone: 'red',
            role: 'move',
            why: 'That death is counted, so the finger moves on and never looks back.',
          },
          {
            match: 'population++',
            note: 'count the newborn',
            tone: 'green',
            role: 'update',
            why: 'After removing earlier deaths, the new birth joins the living.',
          },
          {
            match: 'if population > bestPopulation {',
            note: 'strictly higher: ties keep the earlier',
            tone: 'orange',
            role: 'compare',
            why: 'At 1970 the count is 2 again, not more than 2, so 1960 stays the answer.',
          },
          {
            match: 'bestPopulation = population',
            note: 'the new record count',
            tone: 'orange',
            role: 'update',
            why: 'The record rises to 2 at 1960.',
          },
          {
            match: 'bestYear = birth',
            note: 'remember the busiest year so far',
            tone: 'orange',
            role: 'update',
            why: 'The year goes with the record: 1960.',
          },
          {
            match: 'return 0',
            note: 'no busiest year: 0',
            tone: 'red',
            role: 'result',
            why: 'With no births to sweep there is no year to name, so 0 comes back.',
          },
          {
            match: 'return bestYear',
            note: 'the busiest year: 1960',
            tone: 'pink',
            role: 'result',
            why: '1960 is the first birth year with 2 alive; 1970 only ties, so it never took over.',
          },
        ],
        cost: {
          time: 'two sorts of n years, then one walk → O(n log n)',
          space: 'the two lists of n years → O(n)',
        },
      },
    },
  ],
};

export default spec;
