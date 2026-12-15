import { requireGraphProblem } from '../problems/sceneGraphProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const DIJKSTRA_MOTIFS = [
  'priority-frontier',
  'nearest-first-pop',
  'tentative-distance',
  'settled-distance',
] as const satisfies readonly SceneMotifId[];

const UNION_FIND_MOTIFS = [
  'parent-chain',
  'set-representative',
  'path-compression',
] as const satisfies readonly SceneMotifId[];

/** The weighted map: pencilled distances that harden into ink, and sets that answer to one name. */
export const GRAPH_WEIGHTED_SCENE_ENTRIES = [
  {
    problem: requireGraphProblem('dijkstra'),
    eyebrow: 'Nonnegative weighted paths',
    method: 'Min-heap · pop nearest, then relax',
    accent: 'amber',
    requiredMotifIds: DIJKSTRA_MOTIFS,
    samples: [
      {
        id: 'dijkstra-pencil-and-ink',
        title: 'Pencil and Ink',
        trigger: 'Ink the settled, pencil the rest',
        story:
          'Stations A and B stand inked and settled while the weighted frontier still holds pencilled distances, and popping the nearest station, B, runs a shortcut check along its track that reprices C from five to three.',
        art: drawn({
          archetype: 'graph',
          caption: 'tentative vs settled',
          values: [0, 2, 3, 6, 9, 9],
          labels: ['A0', 'B2', 'C3?', 'D6?', 'E∞', 'F∞'],
          secondary: [0, 1, 0, 2, 1, 2, 1, 3, 2, 4, 3, 5, 4, 5],
          secondaryMarks: [1, 2],
          marks: [0, 1],
          focus: 1,
          cursors: [
            { at: 2, label: 'frontier 3', tone: 'left' },
            { at: 3, label: 'frontier 6', tone: 'right' },
          ],
          band: { label: 'settled: A, B' },
          note: 'C: 5 → 3',
        }),
        motifIds: [...DIJKSTRA_MOTIFS, 'edge-relaxation'],
      },
      {
        id: 'dijkstra-nearest-is-safe',
        title: 'Nearest Is Safe',
        trigger: 'Why the nearest may be settled',
        story:
          'Because no track runs downhill, the smallest pencilled distance the weighted frontier hands out — C at three — cannot be undercut by a detour through any other unsettled station, which already costs at least three, so the nearest station pops and its distance is inked.',
        art: drawn({
          archetype: 'layers',
          caption: 'smallest is safe',
          values: [0, 2, 3, 6, 9, 9],
          labels: ['A 0', 'B 2', 'C 3', 'D 6', 'E', 'F'],
          secondary: [2, 2, 2],
          secondaryLabels: ['settled', 'pencilled', 'unseen'],
          marks: [0, 1],
          focus: 2,
          band: { label: 'no track weighs below zero' },
          note: 'pops never fall',
        }),
        motifIds: [...DIJKSTRA_MOTIFS, 'nonnegative-tracks'],
      },
      {
        id: 'dijkstra-losing-detour',
        title: 'The Losing Detour',
        trigger: 'Worse offer? Keep the pencilled distance',
        story:
          'The weighted frontier hands out E at six, the nearest station left, and E’s distance is inked; but the shortcut check along E’s track offers F eight, so F keeps its cheaper pencilled seven.',
        art: drawn({
          archetype: 'graph',
          caption: 'the worse offer loses',
          values: [0, 2, 3, 6, 6, 7],
          labels: ['A0', 'B2', 'C3', 'D6', 'E6', 'F7?'],
          secondary: [0, 1, 0, 2, 1, 2, 1, 3, 2, 4, 3, 5, 4, 5],
          secondaryMarks: [5, 6],
          marks: [0, 1, 2, 3],
          focus: 4,
          cursors: [{ at: 5, label: 'F stays 7', tone: 'left' }],
          band: { label: 'relax keeps the smaller' },
          note: '8 loses to 7',
        }),
        motifIds: [...DIJKSTRA_MOTIFS, 'edge-relaxation', 'running-best'],
      },
    ],
  },

  {
    problem: requireGraphProblem('union-find'),
    eyebrow: 'Disjoint sets, merged',
    method: 'Parent forest · find, then union roots',
    accent: 'ice',
    requiredMotifIds: UNION_FIND_MOTIFS,
    samples: [
      {
        id: 'union-find-two-roots-meet',
        title: 'Two Roots Meet',
        trigger: 'Union links roots, never members',
        story:
          'Each station points through parent doors to one representative station, so joining B and E climbs both chains to their roots A and D; the ranks tie, so D hangs beneath A and A’s rank grows, while the members B and E are never linked to each other.',
        art: drawn({
          archetype: 'forest',
          caption: 'roots do the merging',
          values: [0, 1, 2, 3, 4],
          labels: ['A', 'B', 'C', 'D', 'E'],
          secondary: [0, 0, 0, 3, 3],
          secondaryLabels: ['rank 1 · stays the root', 'rank 1 · hangs under A'],
          marks: [0, 3],
          focus: 3,
          band: { label: 'union(B, E) links A and D' },
          note: 'members never link',
        }),
        motifIds: [...UNION_FIND_MOTIFS, 'union-by-size'],
      },
      {
        id: 'union-find-short-climb',
        title: 'The Short Climb',
        trigger: 'find flattens the chain it climbs',
        story:
          'Climbing D’s parent doors up through C to the representative station A, the find flattens the climb behind it and repoints D straight at A, so D’s next climb is a single step.',
        art: drawn({
          archetype: 'forest',
          caption: 'flatten the chain',
          values: [0, 1, 2, 3, 4],
          labels: ['A', 'B', 'C', 'D', 'E'],
          secondary: [0, 0, 0, 0, 0],
          secondaryLabels: ['A · the one root'],
          marks: [2, 3],
          focus: 3,
          band: { label: 'find(D) climbed D → C → A' },
          note: 'depth 2 → 1',
        }),
        motifIds: UNION_FIND_MOTIFS,
      },
      {
        id: 'union-find-rejected-track',
        title: 'The Rejected Track',
        trigger: 'Same root? The edge closes a cycle',
        story:
          'Kruskal’s next track in weight order finds both endpoints climbing their flattened parent doors to the same representative station A, so the matching-roots gate rejects it as the cycle it would close and no roots merge.',
        art: drawn({
          archetype: 'forest',
          caption: 'same root, skip it',
          values: [0, 1, 2, 3, 4, 5],
          labels: ['A', 'B', 'C', 'D', 'E', 'F'],
          secondary: [0, 0, 0, 0, 4, 4],
          secondaryLabels: ['one set', 'the other set'],
          marks: [1, 3],
          focus: 0,
          band: { label: 'find(B) = find(D) = A' },
          note: 'cycle, not a merge',
        }),
        motifIds: [...UNION_FIND_MOTIFS, 'same-root-skip', 'sorted-rails', 'cycle-loop'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
