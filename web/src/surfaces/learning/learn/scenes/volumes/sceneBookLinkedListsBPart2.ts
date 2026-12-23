import { requireLinkedListProblem } from '../problems/sceneLinkedListProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const LINKED_LIST_SCENE_ENTRIES_B_PART_2 = [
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
