import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: years [[1950, 1961], [1960, 1971], [1970, 1981]] → 1960.
 * Trace from the catalog solution (instrumented):
 *   after Ada  [1950, 1961]: {1950: +1, 1962: −1}
 *   after Ben  [1960, 1971]: {1950: +1, 1960: +1, 1962: −1, 1972: −1}
 *   after Cal  [1970, 1981]: {1950: +1, 1960: +1, 1962: −1, 1970: +1, 1972: −1, 1982: −1}
 *   sorted keys 1950 1960 1962 1970 1972 1982, changes +1 +1 −1 +1 −1 −1
 *   pop after each: 1, 2, 1, 2, 1, 0; best becomes 1 @1950, then 2 @1960;
 *   1970 also reaches 2 but 2 > 2 is false, so best stays 1960.
 * Checked by brute force: 1960 and 1961 have 2 alive, 1970 and 1971 too.
 */

const years = [1950, 1960, 1962, 1970, 1972, 1982];
const changes = ['+1', '+1', '-1', '+1', '-1', '-1'];
const blank = ['', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-year-with-most-population',
  title: 'How Most Populated Year works',
  kicker: 'Three lifelines, a notebook of arrivals and leavings, one walk through time',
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
        footer: 'Both the first and the last year count as alive.',
      },
    },
    {
      id: 'two-ways',
      label: 'Every year?',
      title: 'Count every year, or note the changes?',
      tone: 'pink',
      body: [
        'The obvious way: for each year from 1950 to 1981, ask all three people “were you alive?”. That is 32 years × 3 questions, and real records span centuries and millions of people.',
        'But the number alive only changes in a year when someone **arrives** or **leaves**. Between those years it stays flat. So only write down the [[green|changes]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the busiest year',
        cards: [
          {
            title: 'Every year',
            lines: ['1950, 1951 … 1981', 'ask every person', '32 × 3 questions'],
            value: '96 checks',
            tone: 'red',
            icon: 'calendar',
          },
          {
            title: 'Only changes',
            lines: ['+1 when someone arrives', '−1 when someone leaves', 'one note per change'],
            value: '6 notes',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'year-after',
      label: 'Leave the year after',
      title: 'Leaving counts the year after',
      tone: 'orange',
      body: [
        'Ada is still alive all through 1961, her last year. So she does not leave the count in 1961. She leaves in [[red|1962]].',
        'That is why the note for leaving goes on **last year + 1**. Arriving is simpler: Ada counts from 1950 itself.',
      ],
      note: 'In code: delta[birth]++ and delta[death+1]−−.',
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
            hint: 'The first year without Ada is 1962. The −1 note goes there.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
            ],
            pointers: [{ row: 1, at: 3, label: '−1', tone: 'red' }],
            say: { text: 'last year 1961 → note −1 on 1962', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'notes',
      label: 'Write the notes',
      title: 'One +1 and one −1 per person',
      tone: 'blue',
      body: [
        'Walk through the people once. Each one adds [[green|+1]] on their first year and [[red|−1]] on the year after their last.',
        'The notebook is a map: year → total change. The drawing keeps the years in order, but a Go map has none. The code sorts the years next.',
      ],
      note: 'If one person left the same year another arrived, the +1 and −1 would share a year and add up to 0.',
      scene: {
        kind: 'array',
        headline: 'The change notebook',
        showIndex: false,
        rows: [
          { label: 'year', values: blank },
          { label: 'change', values: blank },
        ],
        frames: [
          {
            hint: 'An empty notebook.',
          },
          {
            hint: 'Ada, 1950 to 1961: +1 on 1950, −1 on 1962.',
            values: [
              [1950, '', 1962, '', '', ''],
              ['+1', '', '-1', '', '', ''],
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'person', value: 'Ada', tone: 'blue' }],
          },
          {
            hint: 'Ben, 1960 to 1971: +1 on 1960, −1 on 1972.',
            values: [
              [1950, 1960, 1962, '', 1972, ''],
              ['+1', '+1', '-1', '', '-1', ''],
            ],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 4, tone: 'red', style: 'fill' },
            ],
            board: [{ label: 'person', value: 'Ben', tone: 'orange' }],
          },
          {
            hint: 'Cal, 1970 to 1981: +1 on 1970, −1 on 1982. Six notes in all.',
            values: [years, changes],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 5, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'person', value: 'Cal', tone: 'purple' },
              { label: 'notes', value: '6' },
            ],
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Walk through time',
      title: 'Add up the notes, year by year',
      tone: 'green',
      body: [
        'Sort the note years, then walk them in order, keeping a running count of who is [[green|alive]]. Each note just adds its +1 or −1.',
        'Whenever the count goes **higher** than the best so far, remember that year. A tie is not higher, so an earlier year keeps its place.',
      ],
      note: 'Between two note years the count stays flat, so checking only the note years is enough.',
      scene: {
        kind: 'array',
        headline: 'Running count, from 1950 on',
        showIndex: false,
        rows: [
          { label: 'year', values: years },
          { label: 'change', values: changes },
          { label: 'alive', values: blank },
        ],
        frames: [
          {
            hint: 'Years sorted. Nobody is counted yet: alive = 0, best = 0.',
            board: [
              { label: 'alive', value: '0' },
              { label: 'best', value: '0' },
            ],
          },
          {
            hint: '1950: +1 → 1 alive (Ada). 1 beats 0, so best is 1 in 1950.',
            values: [years, changes, [1, '', '', '', '', '']],
            pointers: [{ row: 2, at: 0, label: 'yr', tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'alive', value: '1' },
              { label: 'best', value: '1 in 1950', tone: 'green' },
            ],
          },
          {
            hint: '1960: +1 → 2 alive (Ada and Ben). 2 beats 1: best is 2 in 1960.',
            values: [years, changes, [1, 2, '', '', '', '']],
            pointers: [{ row: 2, at: 1, label: 'yr', tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'alive', value: '2' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
          },
          {
            hint: '1962: −1 → 1 alive (Ada has left). Not higher, best stays.',
            values: [years, changes, [1, 2, 1, '', '', '']],
            pointers: [{ row: 2, at: 2, label: 'yr', tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'alive', value: '1' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
          },
          {
            hint: '1970: +1 → 2 alive (Ben and Cal). A tie with 2, not higher: keep 1960!',
            values: [years, changes, [1, 2, 1, 2, '', '']],
            pointers: [{ row: 2, at: 3, label: 'yr', tone: 'green' }],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'alive', value: '2' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
            say: { text: '2 > 2 is false, so the earlier year wins', tone: 'orange' },
          },
          {
            hint: '1972: −1 → 1 alive. 1982: −1 → 0. Nobody is left.',
            values: [years, changes, [1, 2, 1, 2, 1, 0]],
            pointers: [{ row: 2, at: 5, label: 'yr', tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'ring' }],
            board: [
              { label: 'alive', value: '0' },
              { label: 'best', value: '2 in 1960', tone: 'green' },
            ],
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
        'In 1960 Ada and Ben were both alive: [[green|2 people]]. Nobody was ever alive with two others, so 2 is the most.',
        '1970 also had 2 (Ben and Cal), but 1960 comes **earlier**, so 1960 wins the tie.',
      ],
      note: 'Answer: 1960.',
      scene: {
        kind: 'array',
        headline: 'Alive count between the notes',
        showIndex: false,
        rows: [
          { label: 'from', values: [1950, 1960, 1962, 1970, 1972] },
          { label: 'alive', values: [1, 2, 1, 2, 1] },
        ],
        frames: [
          {
            hint: 'Two peaks of 2: from 1960 and from 1970. The first one wins.',
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'faint', style: 'fill' },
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
        'delta is the change notebook. yearKeys is the list of note years, sorted. The last loop is the walk through time, with pop as the running alive count.',
      ],
      note: 'Go hands map keys back in random order, which is why yearKeys must be sorted before the walk.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\nfunc findYearWithMostPopulation(years [][]int) int {\n\tdelta := make(map[int]int)\n\tfor _, y := range years {\n\t\tbirth, death := y[0], y[1]\n\t\tdelta[birth]++\n\t\tdelta[death+1]--\n\t}\n\tyearKeys := make([]int, 0, len(delta))\n\tfor yr := range delta {\n\t\tyearKeys = append(yearKeys, yr)\n\t}\n\tsort.Ints(yearKeys)\n\tpop, bestPop, bestYear := 0, 0, 0\n\tfor _, yr := range yearKeys {\n\t\tpop += delta[yr]\n\t\tif pop > bestPop {\n\t\t\tbestPop = pop\n\t\t\tbestYear = yr\n\t\t}\n\t}\n\treturn bestYear\n}\n',
        notes: [
          {
            match: 'delta := make(map[int]int)',
            note: 'the change notebook: year → change',
            tone: 'blue',
            role: 'setup',
            why: 'Only years where someone arrives or leaves matter, so the notebook holds 6 notes, not 32 years.',
          },
          {
            match: 'for _, y := range years',
            note: 'each person once',
            tone: 'blue',
            role: 'loop',
            why: 'Every person adds exactly two notes, so this pass is quick.',
          },
          {
            match: 'birth, death := y[0], y[1]',
            note: 'their first and last year',
            tone: 'blue',
            role: 'lookup',
            why: 'Ada lives 1950 to 1961; both ends count as alive.',
          },
          {
            match: 'delta[birth]++',
            note: '+1 on the first year',
            tone: 'green',
            role: 'update',
            why: 'From 1950 on, Ada adds one to the count of people around.',
          },
          {
            match: 'delta[death+1]--',
            note: '−1 on the year after the last',
            tone: 'red',
            role: 'update',
            why: 'Ada still counts in 1961, so her −1 goes on 1962, the first year without her.',
          },
          {
            match: 'yearKeys := make([]int, 0, len(delta))',
            note: 'a list for the note years',
            tone: 'teal',
            role: 'setup',
            why: 'Map keys come out in random order, so they are copied into a list we can sort.',
          },
          {
            match: 'for yr := range delta',
            note: 'every year with a note',
            tone: 'teal',
            role: 'loop',
            why: 'Six note years: 1950, 1960, 1962, 1970, 1972, 1982.',
          },
          {
            match: 'yearKeys = append(yearKeys, yr)',
            note: 'add it to the list',
            tone: 'teal',
            role: 'push',
            why: 'Only the years go in; their changes stay in the notebook.',
          },
          {
            match: 'sort.Ints(yearKeys)',
            note: 'note years in time order',
            tone: 'teal',
            role: 'sort',
            why: 'A running count only makes sense walking forward through time.',
          },
          {
            match: 'pop, bestPop, bestYear := 0, 0, 0',
            note: 'nobody counted yet',
            tone: 'orange',
            role: 'setup',
            why: 'Before 1950 nobody is alive, so the count and the best both start at 0.',
          },
          {
            match: 'for _, yr := range yearKeys',
            note: 'walk the notes in time order',
            tone: 'green',
            role: 'loop',
            why: 'Between two notes nobody arrives or leaves, so checking only note years is enough.',
          },
          {
            match: 'pop += delta[yr]',
            note: 'running count of who is alive',
            tone: 'green',
            role: 'update',
            why: 'Adding the notes in order gives 1, 2, 1, 2, 1, 0 people alive.',
          },
          {
            match: 'if pop > bestPop',
            note: 'strictly higher: ties keep the earlier',
            tone: 'orange',
            role: 'compare',
            why: '1970 also reaches 2, but 2 is not more than 2, so 1960 stays the answer.',
          },
          {
            match: 'bestPop = pop',
            note: 'the new most-alive count',
            tone: 'orange',
            role: 'update',
            why: 'Later years must beat this count to take over.',
          },
          {
            match: 'bestYear = yr',
            note: 'remember the busiest year so far',
            tone: 'pink',
            role: 'update',
            why: 'The year where the new peak started is the answer candidate.',
          },
          {
            match: 'return bestYear',
            note: 'the busiest year: 1960',
            tone: 'pink',
            role: 'result',
            why: 'Ada and Ben are both around from 1960 — the first year with 2 alive.',
          },
        ],
        cost: {
          time: 'n people + sorting at most 2n years → O(n log n)',
          space: 'the notebook holds at most 2n years → O(n)',
        },
      },
    },
  ],
};

export default spec;
