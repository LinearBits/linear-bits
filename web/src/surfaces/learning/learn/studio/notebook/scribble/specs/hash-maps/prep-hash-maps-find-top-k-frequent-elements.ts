import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: votes a = [1, 1, 1, 2, 2, 3], k = 2 → [1, 2].
 * Trace from the catalog solution:
 *   freq after 3 votes {1: 3}; after 5 {1: 3, 2: 2}; after 6 {1: 3, 2: 2, 3: 1}.
 *   7 buckets (0..6): [[], [3], [2], [1], [], [], []].
 *   i=6, 5, 4 empty; i=3 takes 1 → [1]; i=2 takes 2 → [1, 2].
 * Go reference: len(res) == k hits `break` (inner loop only), then i-- makes
 * i = 1 and the loop test len(res) < k is false, so bucket 1 is never opened.
 * Every bucket here holds one flavour, so Go's random map order cannot change
 * the answer (checked by running the Go reference: [1 2]).
 */

const votes = [1, 1, 1, 2, 2, 3];
const empty = ['', '', '', '', '', '', ''];
const filled = ['', 3, 2, 1, '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-top-k-frequent-elements',
  title: 'How Top K Frequent Elements works',
  kicker: 'An ice-cream vote, a tally sheet, and a row of jars numbered by votes',
  steps: [
    {
      id: 'story',
      label: 'The flavour vote',
      title: 'Which flavours got the most votes?',
      tone: 'teal',
      body: [
        'The class votes for ice-cream flavours by number. The ballot box holds 1, 1, 1, 2, 2, 3.',
        'The shop will stock the **k = 2** flavours with the most votes. Which two?',
      ],
      note: 'Any order is fine. If two flavours tied at the cut-off, either one could be picked.',
      scene: {
        kind: 'story',
        headline: 'Stock the top 2 flavours',
        props: [
          { icon: 'ticket', label: 'Ballot box', sub: '1 1 1 2 2 3', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Tally sheet', sub: 'flavour → votes', tone: 'blue' },
          { icon: 'trophy', label: 'Top 2', sub: 'most votes', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'k says how many flavours to hand back.',
      },
    },
    {
      id: 'two-ways',
      label: 'Sort or jars?',
      title: 'Sorting the counts is more than we need',
      tone: 'pink',
      body: [
        'After counting, we could **sort** the flavours by votes, most first. That works, but sorting costs extra work.',
        'A trick: no flavour can get more votes than there are ballots. So set out one [[purple|jar]] for every possible vote count, 0 to 6.',
      ],
      note: 'Jar 3 holds every flavour that got exactly 3 votes.',
      scene: {
        kind: 'cards',
        headline: 'How to line up the vote counts?',
        cards: [
          {
            title: 'Sort counts',
            lines: ['compare and swap', 'many passes', 'O(n log n)'],
            value: 'slower',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Jars by count',
            lines: ['one jar per count', 'drop each flavour in', 'O(n)'],
            value: 'faster',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'The jars are already in order: 0, 1, 2, 3 …',
      },
    },
    {
      id: 'tally',
      label: 'Tally the votes',
      title: 'Count every ballot once',
      tone: 'blue',
      body: [
        'Open the box and read each ballot. Add one to that flavour on the [[blue|tally sheet]].',
      ],
      note: 'The tally sheet is a map: flavour → votes. A map keeps no order.',
      scene: {
        kind: 'array',
        headline: 'Ballots onto the tally sheet',
        rows: [
          { label: 'ballots', values: votes, showIndex: false },
          { label: 'flavour', values: ['', '', ''], showIndex: false },
          { label: 'votes', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Six ballots. The tally sheet is empty.',
          },
          {
            hint: 'The first three ballots all say 1: flavour 1 has 3 votes.',
            values: [votes, [1, '', ''], [3, '', '']],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            pointers: [{ at: 2, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'Two ballots say 2: flavour 2 has 2 votes.',
            values: [votes, [1, 2, ''], [3, 2, '']],
            marks: [{ row: 0, from: 3, to: 4, tone: 'blue', style: 'bracket' }],
            pointers: [{ at: 4, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'The last ballot says 3: flavour 3 has 1 vote. All six read.',
            values: [votes, [1, 2, 3], [3, 2, 1]],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 2, tone: 'blue', style: 'fill' },
            ],
            pointers: [{ at: 5, label: 'here', tone: 'blue' }],
            say: { text: '3 + 2 + 1 = 6 ballots', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'jars',
      label: 'Fill the jars',
      title: 'Drop each flavour in its jar',
      tone: 'purple',
      body: [
        'Set out **7** jars, numbered 0 to 6: six ballots means at most 6 votes.',
        'Each flavour goes into the jar that matches its votes. Flavour 1 has 3 votes, so it goes into jar **3**.',
      ],
      note: 'Go reads a map in random order, so flavours may drop in any order. The jars end up the same.',
      scene: {
        kind: 'array',
        headline: 'Jar number = how many votes',
        rows: [
          { label: 'flavour', values: [1, 2, 3], showIndex: false },
          { label: 'votes', values: [3, 2, 1], showIndex: false },
          { label: 'jars', values: empty, showIndex: true },
        ],
        frames: [
          {
            hint: 'Seven empty jars, 0 to 6.',
          },
          {
            hint: 'Flavour 1 has 3 votes: into jar 3.',
            values: [
              [1, 2, 3],
              [3, 2, 1],
              ['', '', '', 1, '', '', ''],
            ],
            links: [{ from: [1, 0], to: [2, 3], tone: 'purple', label: '1' }],
          },
          {
            hint: 'Flavour 2 has 2 votes: into jar 2.',
            values: [
              [1, 2, 3],
              [3, 2, 1],
              ['', '', 2, 1, '', '', ''],
            ],
            links: [{ from: [1, 1], to: [2, 2], tone: 'purple', label: '2' }],
          },
          {
            hint: 'Flavour 3 has 1 vote: into jar 1.',
            values: [[1, 2, 3], [3, 2, 1], filled],
            links: [{ from: [1, 2], to: [2, 1], tone: 'purple', label: '3' }],
            say: { text: 'jars 0, 4, 5 and 6 stay empty', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Pick from the top',
      title: 'Walk from the fullest jar down',
      tone: 'green',
      body: [
        'Finger [[green|i]] starts at jar 6, the most votes possible, and walks left, taking every flavour it finds.',
        'Once it holds **k = 2**, a [[green|break]] leaves the jar. Then the loop test len(res) < k fails, and the walk ends.',
      ],
      note: 'Empty jars cost one quick look each, and there are only 7 of them.',
      scene: {
        kind: 'array',
        headline: 'The jar row, read right to left',
        rows: [
          { label: 'jars', values: filled, showIndex: true },
          { label: 'top 2', values: ['', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'i starts at jar 6: six votes, the most possible.',
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            board: [{ label: 'found', value: '0 of 2' }],
          },
          {
            hint: 'Jars 6, 5 and 4 are empty. Keep walking left.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [{ from: 4, to: 6, tone: 'faint', style: 'bracket' }],
            board: [{ label: 'found', value: '0 of 2' }],
          },
          {
            hint: 'Jar 3 holds flavour 1. Take it.',
            values: [filled, [1, '']],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 0], tone: 'green' }],
            marks: [{ from: 3, tone: 'green', style: 'ring' }],
            board: [{ label: 'found', value: '1 of 2' }],
          },
          {
            hint: 'Jar 2 holds flavour 2. Take it. That makes 2: break!',
            values: [filled, [1, 2]],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            links: [{ from: [0, 2], to: [1, 1], tone: 'green' }],
            marks: [
              { from: 3, tone: 'green', style: 'ring' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'found', value: '2 of 2', tone: 'green' }],
          },
          {
            hint: 'i steps to jar 1, but len(res) < k is now false. The loop stops.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 1, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'found', value: '2 of 2', tone: 'green' },
              { label: 'res', value: '[1, 2]', tone: 'green' },
            ],
            say: { text: 'jar 1 is never opened', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Stock flavours 1 and 2',
      tone: 'pink',
      body: [
        'Flavour 1 got three votes and flavour 2 got two. Flavour 3 got only one, so it misses out.',
      ],
      note: 'Answer: [1, 2] (any order is fine).',
      scene: {
        kind: 'array',
        headline: 'The two flavours with the most votes',
        showIndex: false,
        rows: [
          { label: 'top 2', values: [1, 2] },
          { label: 'votes', values: [3, 2] },
        ],
        frames: [
          {
            hint: '3 votes and 2 votes. No other flavour has more than 1.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'answer', value: '[1, 2]', tone: 'green' },
            ],
            say: { text: 'most votes wins ✓', tone: 'green' },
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
        'freq is the tally sheet. buckets is the row of jars, one per possible vote count. The last loop is finger i walking down from the fullest jar.',
      ],
      note: 'break only leaves the inner loop. The outer loop’s len(res) < k test is what ends the walk.',
      scene: {
        kind: 'code',
        code: 'func findTopKFrequentElements(a []int, k int) []int {\n\tfreq := make(map[int]int)\n\tfor _, x := range a {\n\t\tfreq[x]++\n\t}\n\tbuckets := make([][]int, len(a)+1)\n\tfor num, cnt := range freq {\n\t\tbuckets[cnt] = append(buckets[cnt], num)\n\t}\n\tvar res []int\n\tfor i := len(buckets) - 1; i >= 0 && len(res) < k; i-- {\n\t\tfor _, num := range buckets[i] {\n\t\t\tres = append(res, num)\n\t\t\tif len(res) == k {\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'freq := make(map[int]int)',
            note: 'the tally sheet: flavour → votes',
            tone: 'blue',
            role: 'setup',
            why: 'A map gives each flavour one line, found instantly, so counting is one pass.',
          },
          {
            match: 'for _, x := range a',
            note: 'read every ballot once',
            tone: 'blue',
            role: 'loop',
            why: 'Six ballots, six looks — the tally ends as 1 → 3, 2 → 2, 3 → 1.',
          },
          {
            match: 'freq[x]++',
            note: 'one more vote for this flavour',
            tone: 'blue',
            role: 'update',
            why: 'A missing flavour reads 0, so its first vote makes 1 with no extra check.',
          },
          {
            match: 'buckets := make([][]int, len(a)+1)',
            note: 'jars 0 to n, one per vote count',
            tone: 'purple',
            role: 'setup',
            why: 'No flavour can get more votes than there are ballots, so jars 0 to 6 cover every count.',
          },
          {
            match: 'for num, cnt := range freq',
            note: 'each flavour on the tally',
            tone: 'purple',
            role: 'loop',
            why: 'Dropping flavours into jars by count lines them up without any sorting.',
          },
          {
            match: 'buckets[cnt] = append(buckets[cnt], num)',
            note: 'drop the flavour in its jar',
            tone: 'purple',
            role: 'store',
            why: 'Flavour 1 goes in jar 3, flavour 2 in jar 2 — the jar number is the vote count.',
          },
          {
            match: 'var res []int',
            note: 'the top-k pile, empty',
            tone: 'green',
            role: 'setup',
            why: 'Flavours are added here from most votes to fewest.',
          },
          {
            match: 'for i := len(buckets) - 1; i >= 0 && len(res) < k; i--',
            note: 'finger i: from the fullest jar down',
            tone: 'green',
            role: 'loop',
            why: 'Walking from jar 6 down meets the most-voted flavours first, and stops once k are found.',
          },
          {
            match: 'for _, num := range buckets[i]',
            note: 'every flavour in this jar',
            tone: 'green',
            role: 'loop',
            why: 'Several flavours can share a vote count, so one jar may hold more than one.',
          },
          {
            match: 'res = append(res, num)',
            note: 'take every flavour in this jar',
            tone: 'green',
            role: 'push',
            why: 'Jar 3 gives flavour 1, then jar 2 gives flavour 2.',
          },
          {
            match: 'if len(res) == k',
            note: 'got k flavours yet?',
            tone: 'green',
            role: 'compare',
            why: 'A crowded jar could push us past k, so check after every flavour.',
          },
          {
            match: 'break',
            note: 'holding k: leave this jar',
            tone: 'green',
            role: 'guard',
            why: 'The outer loop also checks len(res) < k, so the whole scan ends here.',
          },
          {
            match: 'return res',
            note: 'flavours 1 and 2',
            tone: 'green',
            role: 'result',
            why: '3 votes and 2 votes — no other flavour has more than 1.',
          },
        ],
        cost: {
          time: 'count, fill, scan: each one pass → O(n)',
          space: 'tally sheet plus n + 1 jars → O(n)',
        },
      },
    },
  ],
};

export default spec;
