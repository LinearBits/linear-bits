import { requireDesignStreamProblem } from '../problems/sceneDesignStreamProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const STOCK_PRICE_MOTIFS = [
  'lazy-heap',
  'two-heaps',
  'shadow-structure',
] as const satisfies readonly SceneMotifId[];

const RANK_TRACKER_MOTIFS = [
  'two-heaps',
  'cross-then-balance',
  'derived-key',
] as const satisfies readonly SceneMotifId[];

const ROOMS_III_MOTIFS = [
  'free-and-busy',
  'two-heaps',
  'room-counter',
] as const satisfies readonly SceneMotifId[];

const SERVERS_MOTIFS = [
  'free-and-busy',
  'round-robin-ring',
  'busiest-anchor',
] as const satisfies readonly SceneMotifId[];

const NEW_AREA_MOTIFS = [
  'painted-so-far',
  'jump-pointer',
  'path-compression',
] as const satisfies readonly SceneMotifId[];

export const DESIGN_STREAM_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireDesignStreamProblem('prep-design-stock-price-fluctuation'),
    eyebrow: 'Ghosts ride on top',
    method: 'Map is truth · heaps discard at the pop',
    accent: 'ice',
    requiredMotifIds: STOCK_PRICE_MOTIFS,
    samples: [
      {
        id: 'stock-price-ledger-is-truth',
        title: 'Ledger Is Truth',
        trigger: 'Write the map first, push slips after',
        story:
          'update(1,10) and update(2,5) write two lines in the ledger and push a slip of each into both heaps, and because 2 is the largest timestamp on the wall, current reads 5 straight off the ledger without touching a heap.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the ledger of timestamps',
          // The timestamp → price map; the last two slots are still unwritten.
          values: [10, 5, 0, 0],
          labels: ['t1: 10', 't2: 5', '', ''],
          marks: [1],
          focus: 1,
          secondary: [5],
          secondaryLabels: ['current'],
          band: { label: 'largest timestamp is 2' },
          note: 'current → 5',
        }),
        motifIds: [...STOCK_PRICE_MOTIFS, 'version-stamp'],
      },
      {
        id: 'stock-price-pop-the-ghost',
        title: 'Pop The Ghost',
        trigger: 'Top disagrees with the map? Pop it',
        story:
          'A correction update(1,3) leaves the slip 10@1 sitting on the max-heap, so maximum peeks it, finds the ledger now says t1 is 3, throws that slip away and answers 5 from the first slip the ledger agrees with.',
        art: drawn({
          archetype: 'heap',
          caption: 'pop until the ledger agrees',
          // Max-heap of price slips; the root is stale after the correction.
          values: [10, 5, 3],
          labels: ['10@1', '5@2', '3@1'],
          marks: [1],
          secondary: [3, 5],
          secondaryLabels: ['t1: 3', 't2: 5'],
          cursors: [{ at: 0, label: 'ghost', tone: 'pivot' }],
          band: { label: 'ledger disowns 10@1' },
          note: 'maximum → 5',
        }),
        motifIds: [...STOCK_PRICE_MOTIFS, 'root-crate', 'amortized-once'],
      },
      {
        id: 'stock-price-trusted-the-top',
        title: 'Trusted The Top',
        trigger: 'Never read a top the map has not confirmed',
        story:
          'Reading the max-heap root without asking the ledger returns 10 even after update(1,3) has rewritten t1, so maximum keeps answering 10 forever while the true maximum over the live prices 3 and 5 is 5.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the top nobody checked',
          // Top lane: the slips still in the max-heap, newest correction last.
          values: [10, 5, 3],
          labels: ['10@1', '5@2', '3@1'],
          // Bottom lane: what the ledger says those timestamps are worth now.
          secondary: [3, 5],
          secondaryLabels: ['t1: 3', 't2: 5'],
          marks: [0],
          secondaryMarks: [0],
          band: { from: 0, to: 0 },
          note: 'answers 10, not 5',
        }),
        motifIds: [...STOCK_PRICE_MOTIFS, 'version-stamp'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-sequentially-ordinal-rank-tracker'),
    eyebrow: 'The border only moves right',
    method: 'Two piles · score down, name up',
    accent: 'amber',
    requiredMotifIds: RANK_TRACKER_MOTIFS,
    samples: [
      {
        id: 'rank-tracker-border-between-piles',
        title: 'Border Between Piles',
        trigger: 'Served left, waiting right, never back',
        story:
          'The first get carries alameda across into the served pile, leaving branta and bradford in the waiting pile with branta on top, so the second get lifts branta straight off that top without a scan.',
        art: drawn({
          archetype: 'heap',
          caption: 'the border after one get',
          // The waiting pile, ordered by score down then name up.
          values: [3, 2],
          labels: ['bran', 'brad'],
          // The served pile: everything already handed out.
          secondary: [3],
          secondaryLabels: ['alameda'],
          marks: [0],
          cursors: [{ at: 0, label: 'get #2', tone: 'read' }],
          band: { label: 'the best one so far, served' },
          note: '→ branta',
        }),
        motifIds: [...RANK_TRACKER_MOTIFS, 'root-crate'],
      },
      {
        id: 'rank-tracker-frozen-order',
        title: 'Ranked Line',
        trigger: 'Score descending, name ascending',
        story:
          'bradford at 2, branta at 3 and alameda at 3 line up as alameda, branta, bradford because the score falls first and the name rises to break the tie, so the two gets read the first two names off that line.',
        art: drawn({
          archetype: 'rail',
          caption: 'score down, name up',
          // The three locations in ranked order; the value is the score.
          values: [3, 3, 2],
          labels: ['alameda', 'branta', 'bradford'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: 'get #1', tone: 'write', step: 0 },
            { at: 1, label: 'get #2', tone: 'write', step: 1 },
          ],
          band: { from: 0, to: 1, label: 'two gets, two names' },
          note: '→ alameda, branta',
        }),
        motifIds: [...RANK_TRACKER_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'rank-tracker-tie-left-to-arrival',
        title: 'Tie Left To Arrival',
        trigger: 'Equal scores? The name decides, not time',
        story:
          'Ranking on score alone leaves branta ahead of alameda because branta was added first, so the first get returns branta and the pair comes back as branta, alameda instead of alameda, branta.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the tie decided by arrival',
          // Top lane: score-only order, where arrival breaks the tie at 3.
          values: [3, 3, 2],
          labels: ['branta', 'alameda', 'bradford'],
          // Bottom lane: the ranking the statement actually asks for.
          secondary: [3, 3, 2],
          secondaryLabels: ['alameda', 'branta', 'bradford'],
          marks: [0],
          secondaryMarks: [1],
          band: { from: 0, to: 1 },
          note: 'branta first, wrongly',
        }),
        motifIds: [...RANK_TRACKER_MOTIFS, 'sort-then-scan'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-meeting-rooms-iii'),
    eyebrow: 'Two racks, free and busy',
    method: 'Free by number · busy by clock',
    accent: 'ice',
    requiredMotifIds: ROOMS_III_MOTIFS,
    samples: [
      {
        id: 'rooms3-nothing-free-at-two',
        title: 'Nothing Free At Two',
        trigger: 'No free room? Wait for the earliest end',
        story:
          'Meeting [2,7] arrives with room 0 booked until 10 and room 1 until 5, so the free rack is empty, the busy rack hands over its earliest release at 5, and the meeting runs 5 to 10 keeping all five of its minutes.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'nothing free at time 2',
          // Top lane: the free rack at time 2 — both rooms are out.
          values: [0, 0],
          labels: ['0 busy', '1 busy'],
          // Bottom lane: the busy rack, keyed by the time each room frees.
          secondary: [10, 5],
          secondaryLabels: ['frees @10', 'frees @5'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: 'earliest', tone: 'read', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 1 },
          note: 'room 1 from 5 to 10',
        }),
        motifIds: [...ROOMS_III_MOTIFS, 'nearest-first-pop', 'sort-by-start'],
      },
      {
        id: 'rooms3-tie-goes-low',
        title: 'Tie Goes Low',
        trigger: 'Count meetings, break the tie low',
        story:
          'Room 0 hosts [0,10] and the delayed [3,4] while room 1 hosts [1,5] and the delayed [2,7], so the four meetings split two and two and the tie is settled by the lower number rather than by the longer hours.',
        art: drawn({
          archetype: 'tally',
          caption: 'two apiece, tie to the low number',
          // Meetings booked into each of the two rooms.
          values: [2, 2],
          labels: ['room 0', 'room 1'],
          marks: [0],
          band: { from: 0, to: 1 },
          note: 'answer: room 0',
        }),
        motifIds: [...ROOMS_III_MOTIFS, 'mode-crown'],
      },
      {
        id: 'rooms3-delay-that-loses-time',
        title: 'Delay Loses Time',
        trigger: 'Delayed means later, not shorter',
        story:
          'Booking the delayed [2,7] until 7 instead of for its full five minutes frees room 1 three minutes early, so [3,4] takes room 1 as well and the busiest room comes back as room 1 with three meetings instead of room 0 with two.',
        art: drawn({
          archetype: 'interval',
          caption: 'a delay that loses time',
          // The four meetings by their requested spans; the last two are delayed.
          values: [10, 5, 7, 4],
          labels: ['0–10', '1–5', '2–7', '3–4'],
          marks: [2],
          cursors: [
            { at: 2, label: 'ends at 7?', tone: 'pivot' },
            { at: 3, label: 'takes room 1', tone: 'read' },
          ],
          band: { from: 2, to: 3, label: 'a shortened delay frees room 1 early' },
          note: 'answers room 1',
        }),
        motifIds: [...ROOMS_III_MOTIFS, 'nearest-first-pop'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem(
      'prep-design-find-servers-that-handled-most-number-of-requests',
    ),
    eyebrow: 'Start at i mod k, wrap once',
    method: 'Free ring · busy heap keyed by release',
    accent: 'amber',
    requiredMotifIds: SERVERS_MOTIFS,
    samples: [
      {
        id: 'servers-walk-forward-from-the-dial',
        title: 'Walk From The Dial',
        trigger: 'Preferred busy? Step round, wrap once',
        story:
          'Request 3 prefers server 3 mod 3, which is server 0, but server 0 is loaded until 6, so the dial turns one step to server 1 — free again since 3 — and request 3 lands there.',
        art: drawn({
          archetype: 'ring',
          caption: 'walk forward, wrap once',
          // The k = 3 servers arranged as the dial the search turns.
          values: [0, 1, 2],
          labels: ['s0', 's1', 's2'],
          marks: [1],
          cursors: [
            { at: 0, label: '3 mod 3', tone: 'read' },
            { at: 1, label: 'free', tone: 'write' },
          ],
          band: { from: 0, to: 1, label: 'first free at or after 0' },
          note: 'request 3 → server 1',
        }),
        motifIds: [...SERVERS_MOTIFS, 'index-not-value'],
      },
      {
        id: 'servers-crown-of-counters',
        title: 'Crown Of Counters',
        trigger: 'Return every server tied at the top',
        story:
          'Servers 0 and 2 take one request each while server 1 takes two, so the crown sits on server 1 alone and the answer is [1]; had two servers tied at the top, both would be crowned.',
        art: drawn({
          archetype: 'tally',
          caption: 'the busiest wears the crown',
          // Requests handled by each server across the five arrivals.
          values: [1, 2, 1],
          labels: ['s0', 's1', 's2'],
          marks: [1],
          band: { from: 0, to: 2 },
          note: 'answer: [1]',
        }),
        motifIds: [...SERVERS_MOTIFS, 'mode-crown', 'group-answer'],
      },
      {
        id: 'servers-searched-before-releasing',
        title: 'Searched Too Soon',
        trigger: 'Release at end ≤ arrival, then search',
        story:
          'With loads 4, 4, 3, 1, 2, 1, server 0 finishes at exactly 5, the instant request 4 arrives, so a search that runs before the release pass sees three busy servers and drops it; server 0 then takes request 5 instead of server 2, and the answer shrinks from [0,2] to [0].',
        art: drawn({
          archetype: 'queue',
          caption: 'the front expires at 5',
          // The busy heap ordered by release time when request 4 arrives (k = 3, arrivals 1–6).
          values: [5, 6, 6],
          labels: ['s0 @5', 's1 @6', 's2 @6'],
          marks: [0],
          cursors: [{ at: 0, label: 'arrival 5', tone: 'read', step: -1 }],
          band: { from: 0, to: 0, label: 'release before you search' },
          note: 'skipped → [0]',
        }),
        motifIds: [...SERVERS_MOTIFS, 'front-expiry', 'nearest-first-pop'],
      },
    ],
  },
  {
    problem: requireDesignStreamProblem('prep-design-amount-of-new-area-painted-each-day'),
    eyebrow: 'Paint once, then teleport',
    method: 'Jump pointers · compress the painted block',
    accent: 'ice',
    requiredMotifIds: NEW_AREA_MOTIFS,
    samples: [
      {
        id: 'new-area-eat-and-hop',
        title: 'Eat And Hop',
        trigger: 'Unpainted cell? Eat it and repoint it',
        story:
          'Day [1,4] stands on cell 1, eats it and repoints it at cell 2, eats cell 2 and repoints it at 3, eats cell 3 and stops at cell 4, so the day reports 3 and cells 4, 5 and 6 stay bare.',
        art: drawn({
          archetype: 'sweep',
          caption: 'unpainted cells eat paint',
          // The wall as unit cells; day one owns cells 1, 2 and 3.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['1', '2', '3', '4', '5', '6'],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5],
          cursors: [{ at: 0, label: 'start 1', tone: 'write' }],
          band: { from: 0, to: 2, label: 'three cells eaten' },
          note: 'day 1 → 3',
        }),
        motifIds: [...NEW_AREA_MOTIFS, 'amortized-once'],
      },
      {
        id: 'new-area-every-pointer-past-the-paint',
        title: 'Pointers Past Paint',
        trigger: 'Painted cell? Hop its pointer, then aim it at the day’s end',
        story:
          'Day [2,5] lands on painted cell 2 and hops 2 → 3 → 4, repointing both hopped cells at the day’s end 5; it eats bare cell 4, aims it at 5 as well, and reports 1.',
        art: drawn({
          archetype: 'forest',
          caption: 'every pointer aims past the paint',
          // Cells 2..5 after day 2; the parent of each is where its jump pointer now leads.
          // (Cell 1, which day 2 never visits, still points at 2.)
          values: [2, 3, 4, 5],
          labels: ['2', '3', '4', '5'],
          secondary: [3, 3, 3, 3],
          secondaryLabels: ['day end 5'],
          marks: [0, 1, 2],
          focus: 2,
          band: { label: 'day 2 painted only cell 4' },
          note: 'day 2 → 1',
        }),
        motifIds: [...NEW_AREA_MOTIFS, 'parent-chain', 'set-representative'],
      },
      {
        id: 'new-area-shared-endpoint',
        title: 'Shared Endpoint',
        trigger: 'Range [s,e] owns cells s through e − 1',
        story:
          'A loop running 1 through 4 inclusive lets day [1,4] claim cell 4 as well and report 4, so the touching day [4,7] finds cell 4 already painted and [[1,4],[4,7]] answers 4 and 3 where both days truly paint 3.',
        art: drawn({
          archetype: 'interval',
          caption: 'the cell claimed twice',
          // Cells 1..6: day one owns 1–3, day two owns 4–6, and 4 is the seam.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['1', '2', '3', '4', '5', '6'],
          marks: [3],
          cursors: [{ at: 3, label: 'claimed twice', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'the inclusive loop swallows cell 4' },
          note: 'answers 4, 3',
        }),
        motifIds: [...NEW_AREA_MOTIFS, 'amortized-once'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
