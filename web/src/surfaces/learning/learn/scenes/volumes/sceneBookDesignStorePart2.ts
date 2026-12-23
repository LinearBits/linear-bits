import { requireDesignStoreProblem } from '../problems/sceneDesignStoreProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const CALENDAR_MOTIFS = [
  'overlap-test',
  'span-registry',
  'sorted-rails',
] as const satisfies readonly SceneMotifId[];

const LOGGER_MOTIFS = [
  'per-key-clock',
  'hash-brown-map',
  'time-window',
  'check-before-store',
] as const satisfies readonly SceneMotifId[];

const PARKING_MOTIFS = [
  'bounded-counter',
  'check-before-store',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const TICTACTOE_MOTIFS = [
  'line-tallies',
  'four-direction-counters',
  'shadow-structure',
] as const satisfies readonly SceneMotifId[];

const DETECT_SQUARES_MOTIFS = [
  'corner-partners',
  'frequency-ledger',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

export const DESIGN_STORE_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireDesignStoreProblem('prep-design-my-calendar-i'),
    eyebrow: 'Share a middle, lose the booking',
    method: 'Scan every booking · one strict overlap test',
    accent: 'ice',
    requiredMotifIds: CALENDAR_MOTIFS,
    samples: [
      {
        id: 'calendar-shared-middle',
        title: 'Shared Middle',
        trigger: 'Shared middle? Refuse the booking',
        story:
          'The calendar already holds 10 to 20 when 15 to 25 arrives, and 15 < 20 together with 10 < 25 hands both bookings the stretch 15 to 20, so the request is refused and the list is left exactly as it was.',
        art: drawn({
          archetype: 'interval',
          caption: 'the shared middle refuses',
          values: [10, 15, 20, 25, 30],
          labels: ['10', '15', '20', '25', '30'],
          marks: [0, 2],
          cursors: [
            { at: 1, label: '15 < 20', tone: 'pivot', step: 0 },
            { at: 3, label: 'new end', tone: 'right', step: 0 },
          ],
          band: { from: 1, to: 2, label: '15..20 belongs to both' },
          note: '[15,25) refused',
        }),
        motifIds: [...CALENDAR_MOTIFS, 'sort-by-start'],
      },
      {
        id: 'calendar-only-two-neighbours',
        title: 'Only Two Neighbors',
        trigger: 'Only the two neighbors can clash',
        story:
          'Bookings 0–5, 10–20 and 40–50 sit sorted when 22–26 arrives, and only the segment ending at 20 and the one starting at 40 can possibly touch it, so two comparisons settle the answer and 0–5 is never read.',
        art: drawn({
          archetype: 'rail',
          caption: 'two tests, never n',
          values: [0, 10, 22, 40],
          labels: ['[0,5)', '[10,20)', '[22,26)', '[40,50)'],
          marks: [1, 3],
          hollowMarks: [0],
          cursors: [{ at: 2, label: 'new booking', tone: 'write', step: 0 }],
          band: { from: 1, to: 3, label: 'only these two can clash' },
          note: 'accepted',
        }),
        motifIds: [...CALENDAR_MOTIFS, 'first-true-boundary', 'gap-test'],
      },
      {
        id: 'calendar-touching-refused',
        title: 'Touching Refused',
        trigger: 'Touching is not overlapping',
        story:
          'Half-open ends let 20 to 30 start exactly where 10 to 20 stops, but an overlap test written with ≤ fires on 20 ≤ 20, refuses that third booking, and leaves the calendar holding one event where the example needs two.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one sign, one lost booking',
          // Top lane: the strict test. Bottom lane: the same three bookings
          // judged with ≤.
          values: [1, 0, 1],
          labels: ['[10,20) ok', '[15,25) no', '[20,30) ok'],
          secondary: [1, 0, 0],
          secondaryLabels: ['[10,20) ok', '[15,25) no', '[20,30) no'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [{ at: 2, label: '20 ≤ 20 fires', tone: 'pivot', lane: 'bottom', step: 0 }],
          band: { from: 2, to: 2 },
          note: 'holds 1, not 2',
        }),
        motifIds: [...CALENDAR_MOTIFS, 'gap-test'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-logger-rate-limiter'),
    eyebrow: 'One clock per name',
    method: 'Per-key timestamp · stamp only on print',
    accent: 'amber',
    requiredMotifIds: LOGGER_MOTIFS,
    samples: [
      {
        id: 'logger-stamp-per-name',
        title: 'Stamp Per Name',
        trigger: 'Stamp is 7 old? Refuse, touch nothing',
        story:
          'The map holds foo at 1 and bar at 5, so foo arriving at 8 reads its own stamp, finds 8 − 1 = 7 short of ten, is refused, and leaves both stamps standing exactly where they were before the call.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one clock per message',
          values: [1, 5, 0, 0],
          labels: ['foo → 1', 'bar → 5', '', ''],
          marks: [0],
          focus: 0,
          secondary: [8],
          secondaryLabels: ['foo at t=8'],
          cursors: [{ at: 1, label: 'bar untouched', tone: 'read', step: 0 }],
          band: { label: '8 − 1 = 7, under ten: refuse' },
          note: 'map unchanged',
        }),
        motifIds: [...LOGGER_MOTIFS, 'shadow-structure'],
      },
      {
        id: 'logger-ten-second-shadow',
        title: 'Ten Second Shadow',
        trigger: 'Each name gets its own ten seconds',
        story:
          'foo printing at 1 casts a ten-second shadow across 1 through 10, so the calls at 8 and 9 fall inside it and are swallowed, while bar at 5 prints anyway because it carries its own stamp and its own shadow.',
        art: drawn({
          archetype: 'interval',
          caption: 'a shadow ten wide',
          values: [1, 5, 8, 9, 11],
          labels: ['t1 foo', 't5 bar', 't8 foo', 't9 foo', 't11 foo'],
          marks: [0, 1, 4],
          cursors: [
            { at: 2, label: 'refused', tone: 'pivot', step: 0 },
            { at: 3, label: 'refused', tone: 'pivot', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'foo’s shadow covers 1..10' },
          note: 't1, t5 and t11 print',
        }),
        motifIds: [...LOGGER_MOTIFS, 'front-expiry'],
      },
      {
        id: 'logger-crawling-stamp',
        title: 'The Crawling Stamp',
        trigger: 'Refused calls must not restamp',
        story:
          'Rewriting foo’s stamp on a refused call drags it from 1 to 8 and then to 9, so the call at 11 measures 11 − 9 = 2 and is refused too, and a message repeating every nine seconds is silenced forever.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the stamp crawls forward',
          // Top lane: the stamp when only prints write it. Bottom lane: the
          // stamp when refusals write it too.
          values: [1, 1, 1, 11],
          labels: ['t1 print', 't8 keep 1', 't9 keep 1', 't11 print'],
          secondary: [1, 8, 9, 9],
          secondaryLabels: ['t1 print', 'stamp → 8', 'stamp → 9', 't11 refused'],
          marks: [3],
          secondaryMarks: [3],
          cursors: [{ at: 3, label: 'silenced', tone: 'pivot', lane: 'bottom', step: 0 }],
          band: { from: 1, to: 3 },
          note: '11 − 1 = 10 should print',
        }),
        motifIds: [...LOGGER_MOTIFS, 'time-window'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-design-parking-system'),
    eyebrow: 'Counters, not cars',
    method: 'Three capped counters · read, then spend',
    accent: 'ice',
    requiredMotifIds: PARKING_MOTIFS,
    samples: [
      {
        id: 'parking-three-counters-only',
        title: 'Three Counters Only',
        trigger: 'Three numbers are the whole lot',
        story:
          'The lot opens with one big space, one medium and zero small, and those three counters are the entire memory of the design — no plate, no slot number and no car is stored anywhere behind them.',
        art: drawn({
          archetype: 'tally',
          caption: 'the lot is three numbers',
          values: [1, 1, 0],
          labels: ['big', 'medium', 'small'],
          marks: [0, 1],
          band: { from: 0, to: 2 },
        }),
        motifIds: [...PARKING_MOTIFS, 'shadow-structure'],
      },
      {
        id: 'parking-spend-or-refuse',
        title: 'Spend Or Refuse',
        trigger: 'Read one counter, then spend or refuse',
        story:
          'Car type 3 rolls up and the gate reads only the small counter, sees 0, answers false and spends nothing, while the big and medium counters beside it stay where they are because a car never takes a space of another size.',
        art: drawn({
          archetype: 'capacity',
          caption: 'the gate reads one counter',
          values: [1, 1, 0],
          labels: ['big 1', 'med 1', 'small 0'],
          focus: 2,
          secondary: [3],
          secondaryLabels: ['at the gate'],
          band: { label: 'a small car may not take a big space' },
          note: 'addCar(3) → false',
        }),
        motifIds: [...PARKING_MOTIFS, 'bounded-keep'],
      },
      {
        id: 'parking-below-zero',
        title: 'Below Zero',
        trigger: 'Zero is empty: test > 0, not ≥ 0',
        story:
          'A gate guarding with "at least 0" lets 0 ≥ 0 through, so the first type-3 car is waved into a lot with no small space at all and the counter sinks to −1; the answer is true where the example needs false, and only the next small car is refused.',
        art: drawn({
          archetype: 'rail',
          caption: 'the counter goes negative',
          values: [0, -1],
          labels: ['small 0', '−1'],
          marks: [0],
          hollowMarks: [1],
          cursors: [
            { at: 0, label: 'refuse here', tone: 'pivot', step: 0 },
            { at: 1, label: '0 ≥ 0 waved it in', tone: 'write', step: 1 },
          ],
          band: { from: 1, to: 1, label: 'a count that cannot exist' },
          note: 'answers true, needs false',
        }),
        motifIds: [...PARKING_MOTIFS, 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-design-tic-tac-toe'),
    eyebrow: 'Lines, not cells',
    method: 'Signed line totals · ±n crowns the winner',
    accent: 'amber',
    requiredMotifIds: TICTACTOE_MOTIFS,
    samples: [
      {
        id: 'tictactoe-signed-line-totals',
        title: 'Signed Line Totals',
        trigger: 'Line hits ±n? Crown it now',
        story:
          'After five moves row 0 stands at +3 while row 1 sits at −2 and both diagonals rest at 0, so the line reaching +3 on a board of size 3 crowns player 1 without a single cell being read back.',
        art: drawn({
          archetype: 'rail',
          caption: 'one number per line',
          values: [3, -2, 0, 0, 0, 1, 0, 0],
          labels: ['r0', 'r1', 'r2', 'c0', 'c1', 'c2', 'diag', 'anti'],
          marks: [0],
          cursors: [
            { at: 0, label: '+3 = n', tone: 'write', step: 0 },
            { at: 1, label: 'P2 at −2', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'P1 pushes up, P2 pushes down' },
          note: '2n + 2 counters, no board',
        }),
        motifIds: [...TICTACTOE_MOTIFS, 'bounded-counter'],
      },
      {
        id: 'tictactoe-centre-feeds-four',
        title: 'Center Feeds Four',
        trigger: 'Center cell? Four counters move',
        story:
          'The move at (1,1) is the one cell of a 3×3 board sitting on both diagonals, so its −1 lands on row 1, column 1, the main diagonal and the anti-diagonal, and four counters change from a single mark.',
        art: drawn({
          archetype: 'grid',
          caption: 'the center sits on both',
          values: [1, 1, 1, 2, 2, 0, 0, 0, 0],
          labels: ['X', 'X', 'X', 'O', 'O', '·', '·', '·', '·'],
          columns: 3,
          marks: [0, 1, 2],
          // The four corner cells whose diagonals run through the centre.
          secondaryMarks: [0, 2, 6, 8],
          focus: 4,
          band: { label: '(1,1) is on r1, c1, diag and anti' },
        }),
        motifIds: [...TICTACTOE_MOTIFS, 'diagonal-parent'],
      },
      {
        id: 'tictactoe-missed-diagonal',
        title: 'The Missed Diagonal',
        trigger: 'Anti-diagonal is row + col == n−1',
        story:
          'The true anti-diagonal of a 3×3 board is (0,2), (1,1) and (2,0), where row + col equals 2, while a test written col == n − row picks (0,3) off the board entirely, never counts a true anti-diagonal cell, and so never reports an anti-diagonal win.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'a diagonal that is not one',
          // Top lane: the real anti-diagonal cells. Bottom lane: the cells the
          // off-by-one test names instead.
          values: [2, 4, 6],
          labels: ['(0,2)', '(1,1)', '(2,0)'],
          secondary: [3, 5, 7],
          secondaryLabels: ['(0,3) ✗', '(1,2)', '(2,1)'],
          marks: [0, 1, 2],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'off the board', tone: 'pivot', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 2 },
          note: 'row + col == 2',
        }),
        motifIds: [...TICTACTOE_MOTIFS, 'anti-diagonal-parent'],
      },
    ],
  },
  {
    problem: requireDesignStoreProblem('prep-design-detect-squares'),
    eyebrow: 'Corners come in fours',
    method: 'Point frequency map · pick the diagonal corner',
    accent: 'ice',
    requiredMotifIds: DETECT_SQUARES_MOTIFS,
    samples: [
      {
        id: 'detectsquares-opposite-corner',
        title: 'The Opposite Corner',
        trigger: 'Pick the corner opposite the query',
        story:
          'With (0,0), (0,1) and (1,0) stored, count(1,1) tries (0,0) as the diagonal corner, and because that point differs from the query by exactly 1 in both coordinates, the other two corners are forced to be (0,1) and (1,0).',
        art: drawn({
          archetype: 'grid',
          caption: 'the corner opposite',
          // Row 0 is y = 1, row 1 is y = 0, so the plate reads like the plane.
          values: [1, 0, 1, 1],
          labels: ['(0,1)', '(1,1) ?', '(0,0)', '(1,0)'],
          columns: 2,
          marks: [0, 2, 3],
          secondaryMarks: [2],
          focus: 1,
          band: { label: '(0,0) is the diagonal partner of (1,1)' },
        }),
        motifIds: [...DETECT_SQUARES_MOTIFS, 'squared-distance'],
      },
      {
        id: 'detectsquares-multiply-the-counts',
        title: 'Multiply The Counts',
        trigger: 'Multiply three counts, not one',
        story:
          'The store keeps (0,0) twice, so its count is 2 while (0,1) and (1,0) each stay at 1, and count(1,1) multiplies 2 × 1 × 1 into 2 — the answer counts corner multiplicities, not distinct squares.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'counts, not points',
          values: [2, 1, 1, 0],
          labels: ['(0,0) ×2', '(0,1)', '(1,0)', ''],
          marks: [0],
          focus: 0,
          secondary: [2],
          secondaryLabels: ['2 × 1 × 1'],
          cursors: [{ at: 1, label: 'one each', tone: 'read', step: 0 }],
          band: { label: 'the query’s own count never joins in' },
          note: 'count(1,1) = 2',
        }),
        motifIds: [...DETECT_SQUARES_MOTIFS, 'seen-set'],
      },
      {
        id: 'detectsquares-side-of-zero',
        title: 'Side Of Zero',
        trigger: 'The query is not its own corner',
        story:
          'Once (1,1) is itself in the store, a loop without the px ≠ qx guard lets the query stand as its own diagonal corner at side 0, so count(1,1) adds that flat square to the one real one and answers 2 where the honest count is 1.',
        art: drawn({
          archetype: 'rail',
          caption: 'the query counts itself',
          // Four candidates for count(1,1): one true corner, two killed by the
          // unequal sides, and the query itself, which only px ≠ qx turns away.
          values: [1, 0, 0, 0],
          labels: ['(0,0) d=1', '(0,1) dx≠dy', '(1,0) dx≠dy', '(1,1) d=0'],
          marks: [0],
          hollowMarks: [1, 2],
          cursors: [{ at: 3, label: 'side 0 slips in', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 3, label: 'only px ≠ qx keeps the query out' },
          note: 'answers 2, needs 1',
        }),
        motifIds: [...DETECT_SQUARES_MOTIFS, 'axis-separation'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
