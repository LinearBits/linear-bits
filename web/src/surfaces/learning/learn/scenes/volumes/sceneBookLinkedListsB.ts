import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Linked lists, second half: the runners, the mergers and the cloners.
 *
 * The volume's cast is a row of carriages coupled by next pointers. You may
 * only hold a handle on a carriage you have already reached, a dummy head
 * protects the front, and a coupling once relinked cannot be walked back — so
 * every scene here is a state a single forward walk genuinely arrives at, on
 * one small traced example per problem.
 *
 * Tokens are reused only where the picture is honestly theirs: 'tortoise-hare',
 * 'cycle-loop' and 'reset-and-meet' mean exactly what they say in a chain, and
 * the merge family really is an ordered path zipped by a zipper beam. Nothing
 * from the array workshop is borrowed — no penguins, no crates.
 *
 * `prep-linked-lists-merge-k-sorted-lists` is absent because one problem may only
 * hold one spread and its spread lives in the heaps volume — although that spread
 * now teaches the primary pairwise rounds of dummy-head zips, this family's own
 * mechanism, rather than the heap of heads.
 */

const LINKED_LIST_CYCLE_MOTIFS = [
  'tortoise-hare',
  'cycle-loop',
  'next-coupling',
] as const satisfies readonly SceneMotifId[];

const DETECT_LOOP_MOTIFS = [
  'tortoise-hare',
  'cycle-loop',
  'reset-and-meet',
] as const satisfies readonly SceneMotifId[];

const LAST_MEN_STANDING_MOTIFS = [
  'ring-of-survivors',
  'fixed-stride',
  'held-handle',
  'one-way-relink',
] as const satisfies readonly SceneMotifId[];

const MERGE_TWO_SORTED_MOTIFS = [
  'sorted-rails',
  'zip-merge',
  'dummy-head',
  'relinked-not-copied',
] as const satisfies readonly SceneMotifId[];

const SORT_LINKED_LIST_MOTIFS = [
  'tortoise-hare',
  'divide-halves',
  'zip-merge',
] as const satisfies readonly SceneMotifId[];

const INTERSECTION_MOTIFS = [
  'parallel-scan',
  'reset-and-meet',
  'next-coupling',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

const COPY_RANDOM_INTERWEAVE_MOTIFS = [
  'positional-identity',
  'next-coupling',
  'one-way-relink',
] as const satisfies readonly SceneMotifId[];

const DEEP_COPY_MAP_MOTIFS = [
  'hash-brown-map',
  'check-before-store',
  'cycle-loop',
] as const satisfies readonly SceneMotifId[];

/** Linked lists: two runners, the merge lane, and the two ways to clone a maze. */
export const LINKED_LIST_SCENE_ENTRIES_B = [
  {
    problem: requireLinkedListProblem('linked-list-cycle'),
    eyebrow: 'Loop or no loop',
    method: 'Two runners · one laps the other',
    accent: 'ice',
    requiredMotifIds: LINKED_LIST_CYCLE_MOTIFS,
    samples: [
      {
        id: 'linked-list-cycle-gap-closes',
        title: 'Gap Closes',
        trigger: 'Hare gains one node every step',
        story:
          'Inside the looping corridor the tortoise and hare stand three carriages apart, and because the hare takes two couplings for every one the tortoise takes, the gap closes by one each step until they collide.',
        art: drawn({
          archetype: 'ring',
          caption: 'the gap shrinks each step',
          // A six-carriage ring after three steps: slow sits at 3, fast at 6 mod 6 = 0.
          values: [1, 2, 3, 4, 5, 6],
          marks: [0, 3],
          cursors: [
            { at: 3, label: 'tortoise', tone: 'left' },
            { at: 0, label: 'hare', tone: 'read' },
          ],
          band: { from: 0, to: 3, label: 'gap 3, closing' },
          note: 'they meet at 1',
        }),
        motifIds: LINKED_LIST_CYCLE_MOTIFS,
      },
      {
        id: 'linked-list-cycle-hare-finds-null',
        title: 'Hare Finds Null',
        trigger: 'Fast runs out of carriages',
        story:
          'With no looping corridor to trap it the hare runs two couplings at a time until nothing is coupled ahead, so the walk ends at the null terminus — the guard checked one carriage early is what stops the hare there, and the tortoise never catches it for a meeting.',
        art: drawn({
          archetype: 'chain',
          caption: 'the hare finds the end',
          // 1→2→3→4→5→null after two steps: slow at index 2, fast at index 4, and
          // fast.next is null, so the guard ends the walk here.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [4],
          focus: 4,
          cursors: [
            { at: 2, label: 'tortoise', tone: 'left' },
            { at: 4, label: 'hare', tone: 'read' },
          ],
          band: { label: 'no coupling loops back' },
          note: 'returns false',
        }),
        motifIds: [...LINKED_LIST_CYCLE_MOTIFS, 'walk-ends-at-null', 'null-terminus'],
      },
      {
        id: 'linked-list-cycle-they-collide',
        title: 'They Collide',
        trigger: 'Same carriage, so the answer is yes',
        story:
          'Both runners stand on the fourth carriage inside the looping corridor, which is the only proof needed: following one coupling against two from the same start has landed the tortoise and hare on a single node.',
        art: drawn({
          archetype: 'rail',
          caption: 'both land on one node',
          // 1→2→3→4→5→3 (a lollipop): slow 0·1·2·3, fast 0·2·4·3, so they meet at index 3.
          values: [1, 2, 3, 4, 5],
          marks: [2, 3, 4],
          cursors: [
            { at: 3, label: 'tortoise', tone: 'left' },
            { at: 3, label: 'hare', tone: 'read' },
          ],
          band: { from: 2, to: 4, label: 'the loop: 3 · 4 · 5' },
          note: 'meet at 4',
        }),
        motifIds: LINKED_LIST_CYCLE_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-detect-loop'),
    eyebrow: 'Where the loop begins',
    method: 'Two runners · meet, then restart one',
    accent: 'amber',
    requiredMotifIds: DETECT_LOOP_MOTIFS,
    samples: [
      {
        id: 'detect-loop-first-collision',
        title: 'First Collision',
        trigger: 'Phase one ends where they touch',
        story:
          'The tortoise and hare collide on carriage five deep inside the looping corridor, and that spot is only the start: a second meeting still has to name the door.',
        art: drawn({
          archetype: 'rail',
          caption: 'phase one: they collide',
          // 1…6 with 6 coupled back to 3: slow 1·2·3·4·5(index 4), fast 2·4·2·4 — both at index 4.
          values: [1, 2, 3, 4, 5, 6],
          marks: [2, 3, 4, 5],
          cursors: [
            { at: 4, label: 'tortoise', tone: 'left' },
            { at: 4, label: 'hare', tone: 'read' },
          ],
          band: { from: 2, to: 5, label: 'the loop' },
          note: 'meet at 5',
        }),
        motifIds: DETECT_LOOP_MOTIFS,
      },
      {
        id: 'detect-loop-send-one-home',
        title: 'Send One Home',
        trigger: 'Head and meeting point, one step each',
        story:
          'For the second meeting one walker restarts at the head and the other stays where the tortoise and hare touched, each stepping once until both stand at the looping corridor’s door.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two walks, equal length',
          // Head walk 1·2·3 and meet walk 5·6·3 both take two steps to carriage 3.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          secondary: [5, 6, 3],
          secondaryLabels: ['5', '6', '3'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 0, label: 'from head', tone: 'left' },
            { at: 0, lane: 'bottom', label: 'from the meet', tone: 'read' },
          ],
          note: 'both reach 3',
        }),
        motifIds: DETECT_LOOP_MOTIFS,
      },
      {
        id: 'detect-loop-entry-door',
        title: 'Entry Door',
        trigger: 'Two steps back to the entry',
        story:
          'Four carriages form the looping corridor, and the runner left at the collision walks two couplings to carriage three — exactly the second meeting the tortoise and hare set up.',
        art: drawn({
          archetype: 'ring',
          caption: 'the door of the loop',
          // The loop alone: 3→4→5→6→3, with the collision at 5 and the entry at 3.
          values: [3, 4, 5, 6],
          marks: [0],
          cursors: [
            { at: 0, label: 'entry', tone: 'pivot' },
            { at: 2, label: 'the meet', tone: 'left' },
          ],
          band: { from: 2, to: 0, label: 'two steps to the door' },
          note: 'entry is 3',
        }),
        motifIds: DETECT_LOOP_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-last-men-standing'),
    eyebrow: 'Last carriage standing',
    method: 'Ring · step k−1, then unlink',
    accent: 'ice',
    requiredMotifIds: LAST_MEN_STANDING_MOTIFS,
    samples: [
      {
        id: 'last-men-standing-behind-the-doomed',
        title: 'Behind The Doomed',
        trigger: 'Stand one short of k, then cut',
        story:
          'From carriage five, the tail, a fixed stride of two parks the handle on carriage one, one short of the doomed, because you can only unlink a carriage whose coupling you already hold; carriage two goes, the ring of survivors closes over it, and that relink cannot be walked back.',
        art: drawn({
          archetype: 'ring',
          caption: 'stand behind the doomed',
          // n = 5, k = 2: cur starts on the tail (node 5) and advances k − 1 = 1 step to node 1,
          // then cur.next (node 2) dies.
          values: [1, 2, 3, 4, 5],
          marks: [1],
          cursors: [
            { at: 0, label: 'cur', tone: 'left' },
            { at: 1, label: 'dies', tone: 'pivot' },
          ],
          band: { from: 4, to: 0, label: 'k − 1 = 1 step' },
          note: 'n 5 · k 2',
        }),
        motifIds: LAST_MEN_STANDING_MOTIFS,
      },
      {
        id: 'last-men-standing-count-restarts',
        title: 'Count Restarts',
        trigger: 'The count resumes after the handle',
        story:
          'Two rounds later the ring of survivors holds three carriages, the fixed stride of two counts on from the handle already in hand rather than from the head, and carriage one is relinked out with no way back in.',
        art: drawn({
          archetype: 'ring',
          caption: 'the count restarts here',
          // After 2 and 4 are gone the ring is 1→3→5→1 with cur parked on 3; it steps to 5 and cuts 1.
          values: [1, 3, 5],
          marks: [0],
          cursors: [
            { at: 1, label: 'handle', tone: 'read' },
            { at: 2, label: 'cur', tone: 'left' },
            { at: 0, label: 'dies', tone: 'pivot' },
          ],
          band: { from: 1, to: 2, label: 'one step, then cut' },
          note: 'ring: 1 · 3 · 5',
        }),
        motifIds: LAST_MEN_STANDING_MOTIFS,
      },
      {
        id: 'last-men-standing-pointing-at-itself',
        title: 'Pointing At Itself',
        trigger: 'cur.next === cur ends the round',
        story:
          'Carriages two, four, one and five are relinked out of the ring of survivors in that order, none of them reachable again, until the fixed stride of two finds nothing but carriage three in the handle, coupled to itself.',
        art: drawn({
          archetype: 'rail',
          caption: 'one carriage left standing',
          // The full n = 5, k = 2 run: 2, 4, 1, 5 fall and node 3 ends up pointing at itself.
          values: [1, 2, 3, 4, 5],
          marks: [2],
          hollowMarks: [0, 1, 3, 4],
          cursors: [{ at: 2, label: 'survivor', tone: 'left', step: 0 }],
          band: { from: 0, to: 4, label: 'falls: 2 · 4 · 1 · 5' },
          note: 'n 5 · k 2 → 3',
        }),
        motifIds: LAST_MEN_STANDING_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-merge-two-sorted-lists'),
    eyebrow: 'Two sorted chains',
    method: 'Dummy head · attach the smaller head',
    accent: 'ice',
    requiredMotifIds: MERGE_TWO_SORTED_MOTIFS,
    samples: [
      {
        id: 'merge-two-sorted-lists-smaller-head-wins',
        title: 'Smaller Head Wins',
        trigger: 'Compare heads, attach one',
        story:
          'Both ordered paths hold a head out; the zipper beam takes the smaller three, only that lane’s solo step arrow moves, and the dummy carriage’s tail is relinked onto the winning node rather than copying it.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the smaller head wins',
          // A[1,2,4] and B[3,5] after 1 and 2 are placed: heads are 4 and 3, so B wins.
          values: [1, 2, 4],
          secondary: [3, 5],
          marks: [2],
          secondaryMarks: [0],
          cursors: [
            { at: 2, label: 'head A', tone: 'left' },
            { at: 0, lane: 'bottom', label: 'head B', tone: 'read' },
          ],
          note: '3 < 4',
        }),
        motifIds: [...MERGE_TWO_SORTED_MOTIFS, 'smaller-advances'],
      },
      {
        id: 'merge-two-sorted-lists-behind-the-dummy',
        title: 'Behind The Dummy',
        trigger: 'The tail always holds the last node',
        story:
          'A dummy carriage fronts the result so attaching the first node is not a special case, and the tail behind it reads one, two, three — each one relinked in by the zipper beam as the ordered paths drain, never rebuilt.',
        art: drawn({
          archetype: 'chain',
          caption: 'build behind a dummy head',
          // The result so far: dummy → 1 → 2 → 3, with tail on 3 and its next still null.
          values: [0, 1, 2, 3],
          labels: ['dummy', '1', '2', '3'],
          marks: [3],
          focus: 0,
          cursors: [{ at: 3, label: 'tail', tone: 'write', step: 0 }],
          band: { label: 'the answer is dummy.next' },
          note: 'tail = 3',
        }),
        motifIds: MERGE_TWO_SORTED_MOTIFS,
      },
      {
        id: 'merge-two-sorted-lists-leftover-splice',
        title: 'Leftover Splice',
        trigger: 'One list empties, splice the rest',
        story:
          'List A runs dry after four, so the leftover ordered path is spliced on whole — relinked, never rebuilt — instead of one zipper beam step at a time, and the answer is still whatever the dummy carriage couples to.',
        art: drawn({
          archetype: 'rail',
          caption: 'the leftover attaches whole',
          // merge([1,2,4], [3,5]) = 1,2,3,4 placed one by one, then B's tail [5] spliced.
          values: [1, 2, 3, 4, 5],
          marks: [4],
          cursors: [{ at: 4, label: 'rest of B', tone: 'read', step: 0 }],
          band: { from: 0, to: 3, label: 'placed one at a time' },
          note: 'B tail spliced',
        }),
        motifIds: MERGE_TWO_SORTED_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-sort-linked-list'),
    eyebrow: 'Sort without indexes',
    method: 'Slow and fast · split, sever, merge',
    accent: 'amber',
    requiredMotifIds: SORT_LINKED_LIST_MOTIFS,
    samples: [
      {
        id: 'sort-linked-list-slow-marks-the-cut',
        title: 'Finding Middle',
        trigger: 'Fast doubles, slow marks the cut',
        story:
          'The tortoise and hare cross a four-carriage chain until the hare can no longer double, leaving the splitting mirrors a cut after two so each zipper beam later joins equal halves.',
        art: drawn({
          archetype: 'rail',
          caption: 'slow marks the cut',
          // [4,2,1,3] with slow = head, fast = head.next: one turn leaves slow at index 1 and
          // fast at index 3, whose next is null, so the loop stops and the cut goes after slow.
          values: [4, 2, 1, 3],
          marks: [1],
          cursors: [
            { at: 1, label: 'slow', tone: 'left' },
            { at: 3, label: 'fast', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'cut after slow' },
          note: 'halves 2 · 2',
        }),
        motifIds: SORT_LINKED_LIST_MOTIFS,
      },
      {
        id: 'sort-linked-list-sever-the-thread',
        title: 'Sever The Thread',
        trigger: 'Cut, or the halves never shrink',
        story:
          'The thread is severed before either half recurses, and that cut is what makes the splitting mirrors real: without it the tortoise and hare re-measure the same chain forever and no zipper beam is ever reached.',
        art: drawn({
          archetype: 'tree',
          caption: 'split until single nodes',
          values: [4, 2, 1, 3],
          secondaryLabels: ['4 · 2', '1 · 3'],
          marks: [1],
          band: { label: 'the whole list' },
          note: 'cut after 2',
        }),
        motifIds: [...SORT_LINKED_LIST_MOTIFS, 'severed-thread'],
      },
      {
        id: 'sort-linked-list-merging-upward',
        title: 'Merging Upward',
        trigger: 'Two sorted halves come back',
        story:
          'Two and four meet one and three on the way up, where a zipper beam relinks them into one order; the splitting mirrors are done and the tortoise and hare stay idle.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'merge on the way up',
          // [4,2] sorts to [2,4] and [1,3] is already sorted; the merge gives 1,2,3,4.
          values: [2, 4],
          secondary: [1, 3],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 0, label: 'left half', tone: 'left' },
            { at: 0, lane: 'bottom', label: 'right half', tone: 'read' },
          ],
          note: 'answer 1 2 3 4',
        }),
        motifIds: SORT_LINKED_LIST_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-find-intersection-of-two-lists'),
    eyebrow: 'Where two chains join',
    method: 'Two runners · switch tracks at null',
    accent: 'ice',
    requiredMotifIds: INTERSECTION_MOTIFS,
    samples: [
      {
        id: 'find-intersection-shared-tail',
        title: 'Shared Tail',
        trigger: 'Same nodes, not the same values',
        story:
          'Twin lanes of five and six carriages run separately until one coupling serves both: past that junction every carriage belongs to each chain and both walks end at the same null, and the junction is what the second meeting has to name.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two lanes, one shared tail',
          // A = a1 a2 c1 c2 c3 (5) and B = b1 b2 b3 c1 c2 c3 (6) share the c-tail.
          values: [1, 2, 7, 8, 9],
          labels: ['a1', 'a2', 'c1', 'c2', 'c3'],
          secondary: [3, 4, 5, 7, 8, 9],
          secondaryLabels: ['b1', 'b2', 'b3', 'c1', 'c2', 'c3'],
          marks: [2, 3, 4],
          secondaryMarks: [3, 4, 5],
          cursors: [
            { at: 0, label: 'pa', tone: 'left' },
            { at: 0, lane: 'bottom', label: 'pb', tone: 'read' },
          ],
          note: 'm 5 · n 6',
        }),
        motifIds: INTERSECTION_MOTIFS,
      },
      {
        id: 'find-intersection-switch-tracks',
        title: 'Switch Tracks',
        trigger: 'Hit null? Start the other list',
        story:
          'Lane A’s walk ends at null, and that is the cue to send the runner to lane B’s head — the second meeting’s restart — so each runner’s route spans both lists, m + n nodes in all, and because both routes end on the same shared tail the two reach the junction on the same move.',
        art: drawn({
          archetype: 'chain',
          caption: 'run off the end, switch',
          values: [1, 2, 7, 8, 9],
          labels: ['a1', 'a2', 'c1', 'c2', 'c3'],
          marks: [2, 3, 4],
          focus: 4,
          cursors: [{ at: 4, label: 'pa → head B', tone: 'left', step: 0 }],
          band: { label: 'end of A, restart at B' },
          note: 'each covers m + n',
        }),
        motifIds: INTERSECTION_MOTIFS,
      },
      {
        id: 'find-intersection-level-at-eight',
        title: 'Level At The Junction',
        trigger: 'Both stand on the junction',
        story:
          'Nine moves in — its own list, the null hop, then the other list’s prefix — each runner stands on c1, because the second meeting’s restart, taken the moment a walk ends at null, makes the twin lanes equal in length and the junction the first node they share.',
        art: drawn({
          archetype: 'rail',
          caption: 'both runners finish level',
          // pa's whole route: A then B, node values as numbered in the two lanes above.
          // pb's mirror route (B then A) reaches the same c1 on the same step.
          values: [1, 2, 7, 8, 9, 3, 4, 5, 7, 8, 9],
          labels: ['a1', 'a2', 'c1', 'c2', 'c3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3'],
          marks: [8],
          cursors: [{ at: 8, label: 'pa = pb', tone: 'pivot' }],
          band: { from: 0, to: 10, label: 'pa walks A then B' },
          note: '9 moves each',
        }),
        motifIds: INTERSECTION_MOTIFS,
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-copy-list-with-random-pointer'),
    eyebrow: 'Clone without a map',
    method: 'Interweave · position is the mapping',
    accent: 'amber',
    requiredMotifIds: COPY_RANDOM_INTERWEAVE_MOTIFS,
    samples: [
      {
        id: 'copy-random-riding-behind',
        title: 'Riding Behind',
        trigger: 'Every clone sits after its original',
        story:
          'Pass one banks each carriage’s successor before overwriting the coupling, then weaves the clone in behind its original, because a repointed coupling cannot be walked back — and from here a node’s partner is simply whatever rides behind it.',
        art: drawn({
          archetype: 'chain',
          caption: 'the copy rides right behind',
          // After pass 1 the list reads A A′ B B′ C C′, and C′.next is null.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['A', 'A′', 'B', 'B′', 'C', 'C′'],
          marks: [1, 3, 5],
          focus: 1,
          cursors: [{ at: 1, label: 'clone of A', tone: 'write', step: 0 }],
          band: { label: 'clone(x) is always x.next' },
          note: 'no map spent',
        }),
        motifIds: [...COPY_RANDOM_INTERWEAVE_MOTIFS, 'saved-successor'],
      },
      {
        id: 'copy-random-one-step-on',
        title: 'One Step On',
        trigger: 'clone.random = x.random.next',
        story:
          'Pass two repoints no coupling at all: a clone’s random is its target’s partner one carriage on, because a clone is whatever rides behind its original, and the couplings woven in pass one are what make that reading true.',
        art: drawn({
          archetype: 'graph',
          caption: 'random, one step on',
          // A.random = B, so A′.random must be B′ = B.next, never B itself.
          values: [1, 2, 3, 4],
          labels: ['A', 'A′', 'B', 'B′'],
          secondary: [0, 1, 1, 2, 2, 3, 0, 2, 1, 3],
          secondaryMarks: [3, 4],
          marks: [1, 3],
          focus: 3,
          band: { label: 'A′.random = A.random.next' },
          note: 'never x.random',
        }),
        motifIds: COPY_RANDOM_INTERWEAVE_MOTIFS,
      },
      {
        id: 'copy-random-unweaving-pass',
        title: 'Unweaving Pass',
        trigger: 'Restore the originals, or else',
        story:
          'Pass three banks each original’s successor before repointing it and lifts out the clone riding behind, so the weave comes apart into twin lanes with every original coupling restored — and these relinks, too, cannot be walked back.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'unweave into two chains',
          values: [1, 2, 3],
          labels: ['A', 'B', 'C'],
          secondary: [1, 2, 3],
          secondaryLabels: ['A′', 'B′', 'C′'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 0, label: 'originals', tone: 'left' },
            { at: 0, lane: 'bottom', label: 'clones', tone: 'write' },
          ],
          note: 'originals restored',
        }),
        motifIds: [...COPY_RANDOM_INTERWEAVE_MOTIFS, 'saved-successor', 'parallel-scan'],
      },
    ],
  },
  {
    problem: requireLinkedListProblem('prep-linked-lists-deep-copy-random-pointers'),
    eyebrow: 'Clone with a map',
    method: 'Hash map · register before recursing',
    accent: 'ice',
    requiredMotifIds: DEEP_COPY_MAP_MOTIFS,
    samples: [
      {
        id: 'deep-copy-register-first',
        title: 'Register First',
        trigger: 'Put the clone in before recursing',
        story:
          'The hash-brown map gets B′ filed the moment it exists, so the check-then-file gate answers every later pointer with the same clone and the looping corridor of references terminates.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one clone per original',
          // Mid-recursion on A → B → C: A′ and B′ are filed, C′ is not built yet.
          values: [1, 2, 3],
          labels: ['A → A′', 'B → B′', 'C → ?'],
          secondary: [2],
          secondaryLabels: ['clones filed'],
          marks: [1],
          focus: 1,
          band: { label: 'filed before its pointers are followed' },
          note: 'cached, never rebuilt',
        }),
        motifIds: DEEP_COPY_MAP_MOTIFS,
      },
      {
        id: 'deep-copy-pointers-reach-back',
        title: 'Pointers Reach Back',
        trigger: 'Random may point backwards',
        story:
          'C’s random reaches back to A, so next and random close a looping corridor A → B → C → A that would clone forever if the check-then-file gate did not consult the hash-brown map first.',
        art: drawn({
          archetype: 'graph',
          caption: 'random pointers reach back',
          // Edges: A→B and B→C are next; C→A is the backward random that closes the loop.
          values: [1, 2, 3],
          labels: ['A', 'B', 'C'],
          secondary: [0, 1, 1, 2, 2, 0],
          secondaryMarks: [2],
          marks: [0, 1, 2],
          focus: 0,
          band: { label: 'the map entry ends the descent' },
          note: 'no infinite recursion',
        }),
        motifIds: DEEP_COPY_MAP_MOTIFS,
      },
      {
        id: 'deep-copy-clones-only',
        title: 'Clones Only',
        trigger: 'No clone may point at an original',
        story:
          'Three fresh carriages come back coupled to each other alone, since every next and random resolved through the hash-brown map, whose check-then-file gate visited each looping corridor node once.',
        art: drawn({
          archetype: 'chain',
          caption: 'a chain of clones only',
          values: [1, 2, 3],
          labels: ['A′', 'B′', 'C′'],
          marks: [0, 1, 2],
          cursors: [{ at: 0, label: 'new head', tone: 'write', step: 0 }],
          band: { label: 'no clone points at an original' },
          note: 'O(n) map space',
        }),
        motifIds: DEEP_COPY_MAP_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
