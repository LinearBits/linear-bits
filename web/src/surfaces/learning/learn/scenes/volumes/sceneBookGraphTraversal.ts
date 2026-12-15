import { requireGraphProblem } from '../problems/sceneGraphProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The map of stations: nodes are stations, edges are tracks, and the queue or
 * stack of stations still to open is the frontier. A station is stamped once and
 * never stamped twice.
 */

const IS_BIPARTITE_MOTIFS = [
  'two-colour-split',
  'station-stamp',
  'open-frontier',
  'colour-clash',
] as const satisfies readonly SceneMotifId[];

const NUMBER_OF_ISLANDS_MOTIFS = [
  'grid-scan',
  'station-stamp',
  'flood-sink',
  'component-count',
] as const satisfies readonly SceneMotifId[];

const TOPOLOGICAL_SORT_MOTIFS = [
  'station-stamp',
  'finish-stack',
  'emitted-order',
  'cycle-verdict',
] as const satisfies readonly SceneMotifId[];

const COURSE_SCHEDULE_MOTIFS = [
  'in-degree-board',
  'open-frontier',
  'emitted-order',
  'cycle-verdict',
] as const satisfies readonly SceneMotifId[];

/** Traversal and ordering: colour the map, sink the islands, then depart in order. */
export const GRAPH_TRAVERSAL_SCENE_ENTRIES = [
  {
    problem: requireGraphProblem('is-bipartite'),
    eyebrow: 'Two-color the map',
    method: 'BFS frontier · paint neighbors opposite',
    accent: 'amber',
    requiredMotifIds: IS_BIPARTITE_MOTIFS,
    samples: [
      {
        id: 'is-bipartite-seed-and-paint',
        title: 'Seed Station',
        trigger: 'Uncolored station? Seed it amber',
        story:
          'Two-color paint stamps station A amber and pushes both neighbors onto the station frontier as ice, since a single track joining two like colors is the only thing that can fail.',
        art: drawn({
          archetype: 'graph',
          caption: 'seed then paint',
          // Colour per station: 0 amber, 1 ice, -1 still uncoloured.
          values: [0, 1, -1, -1, -1, 1],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          // Tracks A–B, B–C, C–D, D–E, E–F, F–A: a six-station ring.
          secondary: [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 0],
          // Edge indices, not station indices: A–B and F–A, the two just painted.
          secondaryMarks: [0, 5],
          marks: [0],
          focus: 0,
          cursors: [
            { at: 1, label: 'B ice', tone: 'right' },
            { at: 5, label: 'F ice', tone: 'right' },
          ],
          band: { label: 'A is stamped amber' },
          note: 'frontier: B, F',
        }),
        motifIds: IS_BIPARTITE_MOTIFS,
      },
      {
        id: 'is-bipartite-same-colour-clash',
        title: 'Amber Meets Amber',
        trigger: 'Neighbor already the same color? Stop',
        story:
          'Two-color paint has stamped every station, then the station frontier opens C only to find D already amber one track away — a same-color track closing an odd cycle.',
        art: drawn({
          archetype: 'graph',
          caption: 'same color clash',
          // BFS from A paints B and E ice, then C and D amber from opposite
          // sides of the odd ring, so the clash lands on the C–D track.
          values: [0, 1, 0, 0, 1],
          labels: ['A', 'B', 'C', 'D', 'E'],
          // Tracks A–B, B–C, C–D, D–E, E–A: a five-station ring.
          secondary: [0, 1, 1, 2, 2, 3, 3, 4, 4, 0],
          secondaryMarks: [2],
          marks: [0, 1, 2, 3, 4],
          focus: 2,
          cursors: [
            { at: 2, label: 'C amber', tone: 'left' },
            { at: 3, label: 'D amber', tone: 'left' },
          ],
          band: { label: 'one track, two ambers' },
          note: 'odd cycle: false',
        }),
        motifIds: [...IS_BIPARTITE_MOTIFS, 'cycle-loop'],
      },
      {
        id: 'is-bipartite-second-component',
        title: 'Fresh Seed',
        trigger: 'Component unreached? Seed it too',
        story:
          'Three stations already carry stamps, yet the station frontier has emptied, so the outer loop gives the two-color paint a fresh amber start at D — where a same-color track still waits.',
        art: drawn({
          archetype: 'graph',
          caption: 'seed every component',
          values: [0, 1, 0, -1, -1, -1],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          // Tracks A–B, B–C, then a separate triangle D–E, E–F, F–D.
          secondary: [0, 1, 1, 2, 3, 4, 4, 5, 5, 3],
          secondaryMarks: [2, 3, 4],
          marks: [0, 1, 2],
          focus: 3,
          cursors: [{ at: 3, label: 'new seed', tone: 'left' }],
          band: { label: 'component two hides the clash' },
          note: 'unreached is unsafe',
        }),
        motifIds: [...IS_BIPARTITE_MOTIFS, 'cycle-loop'],
      },
    ],
  },
  {
    problem: requireGraphProblem('number-of-islands'),
    eyebrow: 'Flood and count',
    method: 'Grid scan · flood every land cell',
    accent: 'ice',
    requiredMotifIds: NUMBER_OF_ISLANDS_MOTIFS,
    samples: [
      {
        id: 'number-of-islands-door-cell',
        title: 'Door Cell',
        trigger: 'Unstamped land? Count it once',
        story:
          'The row-major scout halts at the first unstamped land cell, the component tally clicks to one, and the flood begins sinking every cell reachable from that door.',
        art: drawn({
          archetype: 'islands',
          caption: 'count at the door',
          values: [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1],
          columns: 4,
          marks: [0],
          focus: 0,
          band: { label: 'the scan halts on the first land cell' },
          note: 'islands = 1',
        }),
        motifIds: NUMBER_OF_ISLANDS_MOTIFS,
      },
      {
        id: 'number-of-islands-next-island',
        title: 'Next Island',
        trigger: 'First island sunk · scan resumes',
        story:
          'With the first island stamped and sunk, the row-major scout resumes mid-grid, meets fresh land, and the component tally clicks to two.',
        art: drawn({
          archetype: 'islands',
          caption: 'resume the scan',
          values: [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1],
          labels: ['1', '1', '', '', '1', '1', '', '', '', '', '2', '', '', '', '', ''],
          columns: 4,
          marks: [10],
          secondaryMarks: [0, 1, 4, 5],
          focus: 10,
          band: { label: 'the sunk island is never counted again' },
          note: 'islands = 2',
        }),
        motifIds: NUMBER_OF_ISLANDS_MOTIFS,
      },
      {
        id: 'number-of-islands-stamp-on-push',
        title: 'Stamp Early',
        trigger: 'Stamp when pushed, never when popped',
        story:
          'Popping (0, 0) stamps both land neighbors the moment they are pushed, so the corner cell they share enters the frontier once, from whichever of them is popped first; stamping only at the pop lets both of them push it, and on open land the re-queues snowball.',
        art: drawn({
          archetype: 'islands',
          caption: 'stamp on push',
          values: [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1],
          // (0, 0) is popped; its two land neighbors were stamped as they were pushed.
          labels: ['pop', 'push', '', '', 'push', 'once', '', '', '', '', '', '', '', '', '', ''],
          columns: 4,
          marks: [0, 1, 4],
          band: { label: 'a cell enters the frontier once' },
          note: 'never twice',
        }),
        motifIds: [...NUMBER_OF_ISLANDS_MOTIFS, 'mark-on-push'],
      },
    ],
  },
  {
    problem: requireGraphProblem('topological-sort'),
    eyebrow: 'Emit a real order',
    method: 'DFS stack · reverse the finish order',
    accent: 'amber',
    requiredMotifIds: TOPOLOGICAL_SORT_MOTIFS,
    samples: [
      {
        id: 'topological-sort-descend-first',
        title: 'Deepest First',
        trigger: 'Recurse before you push anything',
        story:
          'The walk stamps A, C and D on the way down to E, meeting no looping track, and the finish stack stays empty because a place on the departure board is earned only by returning.',
        art: drawn({
          archetype: 'graph',
          caption: 'go deep first',
          // Finish rank per station: nothing has returned yet, so every slot is 0.
          values: [0, 0, 0, 0, 0, 0],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          // Tracks A→C, B→C, C→D, D→E, C→F.
          secondary: [0, 2, 1, 2, 2, 3, 3, 4, 2, 5],
          secondaryMarks: [0, 2, 3],
          marks: [0, 2, 3],
          focus: 4,
          cursors: [
            { at: 0, label: 'A open', tone: 'left' },
            { at: 4, label: 'dead end', tone: 'read' },
          ],
          band: { label: 'E has nowhere to go' },
          note: 'stack is empty',
        }),
        motifIds: TOPOLOGICAL_SORT_MOTIFS,
      },
      {
        id: 'topological-sort-push-on-finish',
        title: 'Finish Ticket',
        trigger: 'Recursion returns? Push it now',
        story:
          'E returns first and lands on the finish stack, then D and F, each stamped station earning its place only after every station it reaches, so C, whose tracks now all end at finished stations, can finish next.',
        art: drawn({
          archetype: 'graph',
          caption: 'push when finished',
          // Finish rank per station: E returns 1st, D 2nd, F 3rd, then C, A, B.
          values: [5, 6, 4, 2, 1, 3],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          // Tracks A→C, B→C, C→D, D→E, C→F.
          secondary: [0, 2, 1, 2, 2, 3, 3, 4, 2, 5],
          secondaryMarks: [2, 3, 4],
          marks: [3, 4, 5],
          focus: 2,
          cursors: [
            { at: 4, label: '1st', tone: 'write' },
            { at: 3, label: '2nd', tone: 'write' },
            { at: 5, label: '3rd', tone: 'write' },
          ],
          band: { label: 'children finish first' },
          note: 'stack: E D F',
        }),
        motifIds: TOPOLOGICAL_SORT_MOTIFS,
      },
      {
        id: 'topological-sort-reverse-order',
        title: 'Order Out',
        trigger: 'Reverse the stack · that is the answer',
        story:
          'Reversing the finish stack fills the departure board with B, A, C, F, D, E: every stamped station departs before the ones it points at, and no looping track ever appeared.',
        art: drawn({
          archetype: 'layers',
          caption: 'reverse the stack',
          // Position in the emitted order, station by station.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['B', 'A', 'C', 'F', 'D', 'E'],
          secondary: [2, 2, 2],
          secondaryLabels: ['out first', 'then', 'out last'],
          marks: [0, 1, 2, 3, 4, 5],
          band: { label: 'sources before targets' },
          note: 'order is the answer',
        }),
        motifIds: TOPOLOGICAL_SORT_MOTIFS,
      },
    ],
  },
  {
    problem: requireGraphProblem('course-schedule'),
    eyebrow: 'An order, or null',
    method: 'In-degree queue · count the departures',
    accent: 'ice',
    requiredMotifIds: COURSE_SCHEDULE_MOTIFS,
    samples: [
      {
        id: 'course-schedule-open-gates',
        title: 'Open Gates',
        trigger: 'In-degree zero? It may depart',
        story:
          'The in-degree board shows A and B owing nothing, so both join the station frontier, depart, and knock C’s count to zero; the departure board holds two names and no looping track blocks them.',
        art: drawn({
          archetype: 'layers',
          caption: 'peel the zero layer',
          // Starting in-degree of each course, in departure order: A,B → C → D,E → F.
          values: [0, 0, 2, 1, 1, 1],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          secondary: [2, 1, 2, 1],
          secondaryLabels: ['owe 0', 'then', 'then', 'last'],
          marks: [0, 1],
          focus: 2,
          band: { label: 'only in-degree zero may depart' },
          note: 'popped 2 of 6',
        }),
        motifIds: [...COURSE_SCHEDULE_MOTIFS, 'station-stamp'],
      },
      {
        id: 'course-schedule-locked-triangle',
        title: 'Locked Triangle',
        trigger: 'Queue empty but courses remain',
        story:
          'The station frontier drains after three departures while D, E and F sit on a looping track, each in-degree board entry stuck at one, so the departure board stops short of six names.',
        art: drawn({
          archetype: 'graph',
          caption: 'the queue runs dry',
          values: [0, 0, 2, 1, 1, 1],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          // Tracks A→C, B→C, then the closed ring D→E, E→F, F→D.
          secondary: [0, 2, 1, 2, 3, 4, 4, 5, 5, 3],
          secondaryMarks: [2, 3, 4],
          marks: [0, 1, 2],
          cursors: [
            { at: 3, label: 'D: 1', tone: 'pivot' },
            { at: 4, label: 'E: 1', tone: 'pivot' },
            { at: 5, label: 'F: 1', tone: 'pivot' },
          ],
          band: { label: 'three stations never depart' },
          note: 'popped 3 of 6',
        }),
        motifIds: COURSE_SCHEDULE_MOTIFS,
      },
      {
        id: 'course-schedule-six-of-six',
        title: 'Six of Six',
        trigger: 'Popped count equals n? Return the order',
        story:
          'All six stations leave the station frontier with the in-degree board reading zero everywhere, so the departure board carries six names — no looping track — and that full board is returned as the order.',
        art: drawn({
          archetype: 'layers',
          caption: 'full board, return it',
          // Remaining in-degree once the last layer has departed: zero everywhere.
          values: [0, 0, 0, 0, 0, 0],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          secondary: [2, 1, 2, 1],
          // Running popped count, layer by layer — six of six means the order is complete.
          secondaryLabels: ['2 out', '3 out', '5 out', '6 out'],
          marks: [0, 1, 2, 3, 4, 5],
          band: { label: 'six of six: return the order' },
          note: 'popped 6 of 6',
        }),
        motifIds: [...COURSE_SCHEDULE_MOTIFS, 'station-stamp'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
