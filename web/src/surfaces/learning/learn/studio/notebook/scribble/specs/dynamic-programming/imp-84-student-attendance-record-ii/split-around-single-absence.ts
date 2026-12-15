import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 4 → 43 (the same records as the main way).
 * No-A counts w[d] (records of d days using only P and L, never LLL):
 *   w = [1, 2, 4, 7, 13]   (w[3] = 4 + 2 + 1, w[4] = 7 + 4 + 2)
 * total starts at w[4] = 13 (no A at all), then the one A on box `before`:
 *   before 0: 1 × 7 → 20 · before 1: 2 × 4 → 28 · before 2: 4 × 2 → 36 · before 3: 7 × 1 → 43
 */

const e = '';

const spec: ScribbleSpec = {
  itemId: 'imp-84-student-attendance-record-ii',
  solution: {
    approachId: 'split-around-single-absence',
    label: 'Split around the single absence',
    file: 'variants/split-around-single-absence.go',
  },
  title: 'Attendance II by splitting at the A',
  kicker: 'Count the records with no A, then slide one A through every day',
  steps: [
    {
      id: 'story',
      label: 'The award',
      title: 'Who wins the award?',
      tone: 'teal',
      body: [
        'Every school day your record gets one letter: [[green|P]] present, [[orange|L]] late, or [[red|A]] absent.',
        'You win the award if you have **fewer than 2 A’s** in total and **never 3 L’s in a row**. How many different 4-day records win?',
      ],
      note: 'PLLP wins. LLLP doesn’t (three L’s in a row). APAP doesn’t (two A’s).',
      scene: {
        kind: 'story',
        headline: 'How many 4-day records win?',
        props: [
          { icon: 'book', label: 'Report card', sub: '4 school days', tone: 'blue' },
          { icon: 'clock', label: 'P, L or A', sub: 'one per day', tone: 'orange' },
          { icon: 'trophy', label: 'The award', sub: '< 2 A’s, no LLL', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: records with no A first, then add one A.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Six boxes, or split at the A?',
      tone: 'pink',
      body: [
        'The main way keeps [[blue|six boxes]] (A’s so far × L’s at the end) and moves all six forward one day at a time.',
        'This way splits the question in two. A winning record has **no A** or **exactly one A**. Count the no-A records for every length first. Then a one-A record is just a no-A piece, the [[red|A]], and another no-A piece.',
      ],
      note: 'Same 43 at the end — only the counting changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the winners',
        cards: [
          {
            title: 'Six boxes',
            lines: ['A’s so far × L’s at end', 'move all six each day', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'calendar',
          },
          {
            title: 'Split at the A',
            lines: [
              'count no-A records first',
              'the one A splits a record',
              'left × right, every spot',
            ],
            value: 'O(n) space',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Both take O(n) time; this one keeps n + 1 counts.',
      },
    },
    {
      id: 'split',
      label: 'Split at the A',
      title: 'One A cuts the record in two',
      tone: 'orange',
      body: [
        'Put the one A on a day. The days [[blue|before]] it and the days [[green|after]] it must have no A, and each side must never have LLL.',
        'The A also **breaks** any run of L’s, so any left piece fits any right piece. That means: ways = left ways × right ways.',
      ],
      note: 'No A at all is the easy case: just the no-A records of all 4 days.',
      scene: {
        kind: 'array',
        headline: 'A on box 1: 1 day before, 2 days after',
        rows: [{ label: 'record', values: [e, 'A', e, e] }],
        frames: [
          {
            hint: 'The A sits on box 1. One day comes before it and two days come after it.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'before', value: '1 day', tone: 'blue' },
              { label: 'after', value: '2 days', tone: 'green' },
            ],
          },
          {
            hint: 'Left: P or L (2 ways). Right: PP, PL, LP or LL (4 ways). L A L L is fine!',
            values: [['L', 'A', 'L', 'L']],
            fresh: true,
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'left', value: '2 ways', tone: 'blue' },
              { label: 'right', value: '4 ways', tone: 'green' },
              { label: 'A on box 1', value: '2 × 4 = 8', tone: 'red' },
            ],
            say: { text: 'the A keeps the two L-runs apart', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'endings',
      label: 'Three endings',
      title: 'Count the records with no A',
      tone: 'purple',
      body: [
        'Now count records made of only P and L, with no LLL. Look at how one of 3 or more days ends: its last L-run is 0, 1 or 2 long, and a [[green|P]] sits just before that run.',
        'So a record of d days is a shorter no-A record plus [[green|P]], [[orange|P L]] or [[orange|P L L]]. Write w[d] for the count.',
      ],
      note: 'Records shorter than 3 days are counted by hand: w[0] = 1 (the empty record), w[1] = 2, w[2] = 4.',
      scene: {
        kind: 'cards',
        headline: 'A no-A record ends in P, PL or PLL',
        cards: [
          {
            title: 'Ends in P',
            lines: ['1 day shorter', '+ P'],
            value: 'w[d−1]',
            tone: 'green',
          },
          {
            title: 'Ends in PL',
            lines: ['2 days shorter', '+ P L'],
            value: 'w[d−2]',
            tone: 'orange',
          },
          {
            title: 'Ends in PLL',
            lines: ['3 days shorter', '+ P L L'],
            value: 'w[d−3]',
            tone: 'purple',
          },
        ],
        footer: 'w[d] = w[d−1] + w[d−2] + w[d−3]',
      },
    },
    {
      id: 'no-a-walk',
      label: 'No-A counts',
      title: 'Fill the no-A counts',
      tone: 'green',
      body: [
        'Box d holds w[d], the number of d-day records with no A. The code calls this list **withoutAbsence**.',
        'Each new box is the [[orange|three boxes before it]] added up.',
      ],
      note: 'Records of 3 days with no A: PPP, PPL, PLP, PLL, LPP, LPL, LLP — exactly 7.',
      scene: {
        kind: 'array',
        headline: 'w[d] = d-day records with no A',
        rows: [{ label: 'no A', values: [1, 2, 4, e, e] }],
        frames: [
          {
            hint: 'Start: 0 days → 1 empty record, 1 day → 2 (P, L), 2 days → 4 (PP PL LP LL).',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
          },
          {
            hint: '3 days: ends in P (w[2] = 4) + ends in PL (w[1] = 2) + ends in PLL (w[0] = 1) = 7.',
            values: [[1, 2, 4, 7, e]],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'w[3]', value: '4 + 2 + 1 = 7', tone: 'green' }],
          },
          {
            hint: '4 days: the three boxes before it, 7 + 4 + 2 = 13.',
            values: [[1, 2, 4, 7, 13]],
            marks: [
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'w[4]', value: '7 + 4 + 2 = 13', tone: 'green' }],
            say: { text: '13 four-day records have no A', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'slide-a',
      label: 'Slide the A',
      title: 'Put the one A on every day',
      tone: 'red',
      body: [
        'Start the total with the [[green|13]] records that have no A. Then put the A on box 0, 1, 2 and 3 in turn.',
        'With **before** days in front of the A, there are 4 − 1 − before days behind it. Add w[before] × w[behind] each time.',
      ],
      note: 'An empty side counts as 1 way (w[0] = 1): there is exactly one way to write nothing.',
      scene: {
        kind: 'array',
        headline: 'total = no A + every place for the A',
        rows: [{ label: 'record', values: [e, e, e, e] }],
        frames: [
          {
            hint: 'No A at all: any of the w[4] = 13 no-A records. The total starts at 13.',
            marks: [{ from: 0, to: 3, tone: 'green', style: 'fill' }],
            board: [{ label: 'total', value: '13', tone: 'pink' }],
          },
          {
            hint: 'A on box 0: 0 days before (w[0] = 1), 3 days after (w[3] = 7). Add 1 × 7 = 7.',
            values: [['A', e, e, e]],
            fresh: true,
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'before', value: 'w[0] = 1', tone: 'blue' },
              { label: 'after', value: 'w[3] = 7', tone: 'green' },
              { label: 'total', value: '13 + 7 = 20', tone: 'pink' },
            ],
          },
          {
            hint: 'A on box 1: 1 day before (w[1] = 2), 2 days after (w[2] = 4). Add 2 × 4 = 8.',
            values: [[e, 'A', e, e]],
            fresh: true,
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'before', value: 'w[1] = 2', tone: 'blue' },
              { label: 'after', value: 'w[2] = 4', tone: 'green' },
              { label: 'total', value: '20 + 8 = 28', tone: 'pink' },
            ],
          },
          {
            hint: 'A on box 2: 2 days before (w[2] = 4), 1 day after (w[1] = 2). Add 4 × 2 = 8.',
            values: [[e, e, 'A', e]],
            fresh: true,
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'red', style: 'ring' },
              { from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'before', value: 'w[2] = 4', tone: 'blue' },
              { label: 'after', value: 'w[1] = 2', tone: 'green' },
              { label: 'total', value: '28 + 8 = 36', tone: 'pink' },
            ],
          },
          {
            hint: 'A on box 3: 3 days before (w[3] = 7), 0 days after (w[0] = 1). Add 7 × 1 = 7.',
            values: [[e, e, e, 'A']],
            fresh: true,
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'before', value: 'w[3] = 7', tone: 'blue' },
              { label: 'after', value: 'w[0] = 1', tone: 'green' },
              { label: 'total', value: '36 + 7 = 43', tone: 'pink' },
            ],
            say: { text: 'return 43', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'No A: [[green|13]] records. Exactly one A: 7 + 8 + 8 + 7 = [[red|30]] records. Together [[pink|43]] winning records out of 81.',
        'That is the same 43 the main way found — and the same split, 13 and 30, as its two rows of boxes.',
      ],
      note: 'Answer: 43. Every sum and product keeps only its remainder after dividing by 1,000,000,007; 43 is far below that.',
      scene: {
        kind: 'grid',
        headline: '4 days: 43 winning records',
        rowLabels: ['ways'],
        colLabels: ['no A', 'A@0', 'A@1', 'A@2', 'A@3'],
        cells: [[13, 7, 8, 8, 7]],
        frames: [
          {
            hint: '13 with no A, then 7, 8, 8 and 7 with the A on box 0, 1, 2 or 3: 43 in all.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 1, c2: 4, tone: 'red', style: 'fill' },
              { r: 0, c: 0, c2: 4, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'no A', value: '13', tone: 'green' },
              { label: 'one A', value: '30', tone: 'red' },
              { label: 'answer', value: '43', tone: 'pink' },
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
        'The first loop fills the no-A counts. The second slides the A across every day and adds left × right to the total.',
      ],
      note: 'The list of n + 1 counts is the price: the main way gets by with just twelve numbers.',
      scene: {
        kind: 'code',
        code: 'func checkRecord(n int) int {\n\tconst mod int64 = 1_000_000_007\n\twithoutAbsence := make([]int64, n+1)\n\twithoutAbsence[0] = 1\n\tif n >= 1 {\n\t\twithoutAbsence[1] = 2\n\t}\n\tif n >= 2 {\n\t\twithoutAbsence[2] = 4\n\t}\n\tfor length := 3; length <= n; length++ {\n\t\twithoutAbsence[length] = (withoutAbsence[length-1] + withoutAbsence[length-2] + withoutAbsence[length-3]) % mod\n\t}\n\ttotal := withoutAbsence[n]\n\tfor before := 0; before < n; before++ {\n\t\ttotal = (total + withoutAbsence[before]*withoutAbsence[n-1-before]) % mod\n\t}\n\treturn int(total)\n}\n',
        notes: [
          {
            match: 'const mod int64 = 1_000_000_007',
            note: 'keep only the remainder: counts get huge',
            tone: 'purple',
            role: 'setup',
            why: 'The number of records grows about 1.8× per day, so it would overflow; the problem asks for the remainder instead.',
          },
          {
            match: 'withoutAbsence := make([]int64, n+1)',
            note: 'w[d]: d-day records with no A',
            tone: 'blue',
            role: 'setup',
            why: 'At most one A is allowed, so every record is "no A" or "no-A piece, A, no-A piece" — only no-A counts are needed.',
          },
          {
            match: 'withoutAbsence[0] = 1',
            note: '0 days: just the empty record',
            tone: 'green',
            role: 'store',
            why: 'An A on the first or last day leaves an empty piece, which counts as one way.',
          },
          {
            match: 'if n >= 1',
            note: 'room for a 1-day box?',
            tone: 'green',
            role: 'guard',
            why: 'The table has only n + 1 boxes, so box 1 exists only when n ≥ 1.',
          },
          {
            match: 'withoutAbsence[1] = 2',
            note: '1 day: P or L',
            tone: 'green',
            role: 'store',
            why: 'Either letter alone is fine.',
          },
          {
            match: 'if n >= 2',
            note: 'room for a 2-day box?',
            tone: 'green',
            role: 'guard',
            why: 'Same bounds check for box 2.',
          },
          {
            match: 'withoutAbsence[2] = 4',
            note: '2 days: PP, PL, LP, LL',
            tone: 'green',
            role: 'store',
            why: 'LL is still allowed — only three Ls in a row break the rule.',
          },
          {
            match: 'for length := 3; length <= n; length++',
            note: 'longer: ends in P, PL or PLL',
            tone: 'orange',
            role: 'loop',
            why: 'Every no-A record ends in exactly one of those tails, so w[d] = w[d−1] + w[d−2] + w[d−3].',
          },
          {
            match: 'withoutAbsence[length] = (withoutAbsence[length-1]',
            note: 'add the three shorter boxes',
            tone: 'orange',
            role: 'store',
            why: 'w[3] = 4 + 2 + 1 = 7, w[4] = 7 + 4 + 2 = 13.',
          },
          {
            match: 'total := withoutAbsence[n]',
            note: 'records with no A at all',
            tone: 'green',
            role: 'setup',
            why: 'The 13 four-day records without an A are all allowed.',
          },
          {
            match: 'for before := 0; before < n; before++',
            note: 'put the one A on every day',
            tone: 'red',
            role: 'loop',
            why: 'Unlike the reference’s six running counts, this splits around the single A: one loop over where it goes.',
          },
          {
            match: 'total = (total + withoutAbsence[before]*withoutAbsence[n-1-before]) % mod',
            note: 'piece before × piece after',
            tone: 'pink',
            role: 'update',
            why: 'Any no-A piece before pairs with any after: A on day 1 adds 2 × 4 = 8.',
          },
          {
            match: 'return int(total)',
            note: 'all allowed records',
            tone: 'pink',
            role: 'result',
            why: '13 + 7 + 8 + 8 + 7 = [[pink|43]] for 4 days.',
          },
        ],
        cost: {
          time: 'one loop to count, one to slide the A → O(n)',
          space: 'a list of n + 1 no-A counts → O(n)',
        },
      },
    },
  ],
};

export default spec;
