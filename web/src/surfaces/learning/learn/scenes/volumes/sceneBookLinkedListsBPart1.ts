import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const LINKED_LIST_SCENE_ENTRIES_B_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
