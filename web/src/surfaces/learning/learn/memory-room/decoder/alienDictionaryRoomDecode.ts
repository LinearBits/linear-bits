import type { MemoryRoomSceneSpec } from './types';

export const ALIEN_DICTIONARY_VISUAL_CUE_PATH =
  'memory-scenes/problems/graphs/imp-2-alien-dictionary/visual-cue.webp';
export const ALIEN_DICTIONARY_VISUAL_CUE_KEY =
  'memory-scenes/problems/graphs/imp-2-alien-dictionary/visual-cue.e5ffe9f6edfe.webp';

export const ALIEN_DICTIONARY_VISUAL_CUE_DECODE: MemoryRoomSceneSpec = {
  key: ALIEN_DICTIONARY_VISUAL_CUE_PATH,
  assetPath: ALIEN_DICTIONARY_VISUAL_CUE_PATH,
  assetKey: ALIEN_DICTIONARY_VISUAL_CUE_KEY,
  title: 'Alien Dictionary',
  roomName: "Gigabyte's bicycle workshop",
  kindLabel: 'Problem room',
  encoding:
    'Compare neighboring words at their first mismatch, then mount only letter parts with no remaining prerequisites.',
  turn: 'First mismatches set the strings; free letters build the bike.',
  route: 'Memory House / Graph Wing / Bicycle workshop',
  difficulty: 'Hard',
  imageWidth: 1376,
  imageHeight: 768,
  grammar: 'v3.1',
  verification: 'authored',
  status: 'verified',
  characters: [
    {
      id: 'gigabyte',
      role: 'anchor',
      mode: "Kahn's breadth-first topological sort",
      action:
        'Three size-graded echoes show Gigabyte comparing words, fastening dependencies, and lifting the first free wheel.',
      face: 'focused relief',
    },
  ],
  facts: [
    {
      id: 'word-rails',
      slot: 'data',
      label: 'Near station · all letters',
      value: 'wrt, wrf, er, ett, rftt',
      detail: 'The word walk seeds every distinct letter before deriving edges.',
      code: 'for each character in words: initialize its adjacency set and zero in-degree',
    },
    {
      id: 'first-mismatch',
      slot: 'turn',
      label: 'Near station · first mismatch',
      value: 'wrt over wrf stops at t versus f',
      detail:
        'The first different letters provide one directed edge; an invalid longer-before-prefix pair ends the attempt.',
      code: 'reject a longer word before its own prefix; add only the first differing pair as a unique edge',
    },
    {
      id: 'graph-board',
      slot: 'prop',
      label: 'Middle station · prerequisites',
      value: 't→f, w→e, r→t, e→r',
      detail: 'Each successor has one incoming string. Only w has none.',
      code: 'if edge is new: adj[from][to] = true; inDeg[to]++',
    },
    {
      id: 'free-wheel',
      slot: 'oddity',
      label: 'Far station · free wheel',
      value: 'Gigabyte lifts w while its string to e slackens',
      detail: 'w starts with zero incoming strings. Releasing it makes e ready next.',
      code: 'pop zero-indegree letter; append it; decrement neighbors; enqueue each neighbor at zero',
    },
    {
      id: 'waiting-parts',
      slot: 'climb',
      label: 'Far station · finish check',
      value: 'e, r, t, f wait; the rack reads w e r t f',
      detail:
        'If any letter stays clipped after the queue empties, a cycle prevents a complete order.',
      code: 'if result length != distinct letter count: return ""; otherwise return the order',
    },
  ],
  hotspots: [
    {
      id: 'near-gigabyte',
      label: 'Gigabyte · inspect',
      x: 21,
      y: 56,
      characterId: 'gigabyte',
      factId: 'word-rails',
      detail: 'The smallest echo inspects the complete five-word input.',
    },
    {
      id: 'word-comparison',
      label: 'First mismatch caliper',
      x: 46,
      y: 73,
      factId: 'first-mismatch',
      detail: 'Matching w and r pass; t and f create the first directed constraint.',
    },
    {
      id: 'middle-gigabyte',
      label: 'Gigabyte · connect',
      x: 36,
      y: 41,
      characterId: 'gigabyte',
      factId: 'graph-board',
      detail: 'The taller echo has fastened the four unique prerequisite strings.',
    },
    {
      id: 'prerequisite-board',
      label: 'Dependency board',
      x: 55,
      y: 47,
      factId: 'graph-board',
      detail: 'w has no incoming edge; e, r, t and f each have one.',
    },
    {
      id: 'far-gigabyte',
      label: 'Gigabyte · release',
      x: 62,
      y: 29,
      characterId: 'gigabyte',
      factId: 'free-wheel',
      detail: 'The full-size echo lifts the one letter part that is ready.',
    },
    {
      id: 'free-w-wheel',
      label: 'Free w wheel',
      x: 70,
      y: 21,
      factId: 'free-wheel',
      detail: 'Removing w slackens its outgoing string and frees e.',
    },
    {
      id: 'waiting-letter-parts',
      label: 'Waiting letter parts',
      x: 84,
      y: 61,
      factId: 'waiting-parts',
      detail: 'The remaining parts wait for their incoming strings to go slack.',
    },
  ],
  probe: {
    room: 'The deep bicycle workshop with five sorted word rails.',
    who: 'Three progressively larger echoes of Gigabyte.',
    impossible: 'Only the w wheel rises while its string to e slackens.',
    means: 'First-mismatch edges feed a zero-indegree queue; each removal frees its dependents.',
  },
};
