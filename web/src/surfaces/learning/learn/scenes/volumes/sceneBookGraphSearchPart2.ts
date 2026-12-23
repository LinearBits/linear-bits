import { requireGraphSearchProblem } from '../problems/sceneGraphSearchProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const ALL_PATHS_MOTIFS = [
  'path-stack',
  'partial-path',
  'undo-step',
  'record-at-leaf',
] as const satisfies readonly SceneMotifId[];

const CLONE_MOTIFS = [
  'clone-mirror',
  'hash-brown-map',
  'memo-cache',
  'station-stamp',
] as const satisfies readonly SceneMotifId[];

const WORD_LADDER_MOTIFS = [
  'implicit-node',
  'generated-neighbour',
  'level-count',
  'visited-on-push',
] as const satisfies readonly SceneMotifId[];

const REMOVE_PARENS_MOTIFS = [
  'implicit-node',
  'generated-neighbour',
  'level-count',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

const ALIEN_DICT_MOTIFS = [
  'implicit-node',
  'in-degree-board',
  'emitted-order',
  'degree-tally',
] as const satisfies readonly SceneMotifId[];

export const GRAPH_SEARCH_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireGraphSearchProblem('imp-0-06-print-all-paths-from-source-to-destination'),
    eyebrow: 'Snapshot, then undo',
    method: 'DFS backtracking · the path is the state',
    accent: 'amber',
    requiredMotifIds: ALL_PATHS_MOTIFS,
    samples: [
      {
        id: 'all-paths-push-before-you-look',
        title: 'Push Before Looking',
        trigger: 'Push, read the row, then pop it back',
        story:
          'Descending 0, 1, 3 the path list grows by one node per open call, and stepping onto 5 makes it read 0, 1, 3, 5, so the snapshot is taken before a single pop happens and the first of three paths is banked.',
        art: drawn({
          archetype: 'rail',
          caption: 'the open calls, in order',
          // adj = [[1,2],[3],[3,4],[5],[5],[]]: the path list on the first arrival at dest 5.
          values: [0, 1, 3, 5],
          labels: ['0', '1', '3', '5'],
          marks: [0, 1, 2],
          cursors: [{ at: 3, label: 'snapshot', tone: 'write', step: 0 }],
          band: { from: 0, to: 3, label: 'path = [0, 1, 3, 5]' },
          note: 'then pop 5, pop 3, pop 1',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'choice-fork', 'snapshot-copy'],
      },
      {
        id: 'all-paths-three-snapshots',
        title: 'Three Snapshots',
        trigger: 'Copy at dest, or they all alias',
        story:
          'The three answers 0-1-3-5, 0-2-3-5 and 0-2-4-5 are three separate copies of one list taken at three different arrivals at node 5, and node 3 appears in two of them because nothing outside the current path is ever marked.',
        art: drawn({
          archetype: 'layers',
          caption: 'three copies of one list',
          // The three emitted paths, stacked one row each.
          values: [0, 1, 3, 5, 0, 2, 3, 5, 0, 2, 4, 5],
          labels: ['0', '1', '3', '5', '0', '2', '3', '5', '0', '2', '4', '5'],
          secondary: [4, 4, 4],
          secondaryLabels: ['1st', '2nd', '3rd'],
          // The arrival at dest that triggered each copy.
          marks: [3, 7, 11],
          focus: 11,
          band: { label: 'node 3 is reused by two of them' },
          note: '3 paths',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'snapshot-copy', 'record-every-node'],
      },
      {
        id: 'all-paths-one-visited-set',
        title: 'One Visited Set',
        trigger: 'Global stamps make this reachability',
        story:
          'Node 3 lies on both 0, 1, 3, 5 and 0, 2, 3, 5, so a global visited set that stamps 3 during the first descent locks the second one out and the printout stops at 2 paths where 3 exist.',
        art: drawn({
          archetype: 'graph',
          caption: 'a global stamp eats a path',
          // adj = [[1,2],[3],[3,4],[5],[5],[]], src 0, dest 5.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0', '1', '2', '3', '4', '5'],
          // Edge pairs: 0→1, 0→2, 1→3, 2→3, 2→4, 3→5, 4→5.
          secondary: [0, 1, 0, 2, 1, 3, 2, 3, 2, 4, 3, 5, 4, 5],
          // The first descent: 0→1, 1→3, 3→5.
          secondaryMarks: [0, 2, 5],
          // Stamped on the first descent; dest 5 is not stamped, or even 0, 2, 4, 5 would be lost.
          marks: [0, 1, 3],
          focus: 3,
          cursors: [{ at: 3, label: 'stamped forever', tone: 'pivot' }],
          band: { label: '0, 2, 3, 5 never printed' },
          note: 'answers 2 paths',
        }),
        motifIds: [...ALL_PATHS_MOTIFS, 'seen-set', 'station-stamp'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-0-02-clone-graph'),
    eyebrow: 'Twin before the walk',
    method: 'DFS · memo the shell, then wire the spokes',
    accent: 'ice',
    requiredMotifIds: CLONE_MOTIFS,
    samples: [
      {
        id: 'clone-graph-file-the-twin',
        title: 'File The Twin',
        trigger: 'Map it empty, then walk its spokes',
        story:
          'Cloning node 2 files an empty-listed 2′ into the cubby beside 0′ and 1′ before a single one of node 2’s neighbors 0, 1 and 4 is followed, so the map already holds 2′ while its neighbor list is still empty.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'shell filed, then recurse',
          // One cubby per original node; a filled cubby holds its copy.
          values: [0, 1, 2, 3, 4],
          labels: ['0′', '1′', '2′', '', ''],
          marks: [0, 1],
          focus: 2,
          // What the recursion is holding at this instant.
          secondary: [2],
          secondaryLabels: ['shell of 2'],
          band: { label: '2′ exists before 2’s spokes are read' },
          note: 'nodes 3 and 4 unfiled',
        }),
        motifIds: [...CLONE_MOTIFS, 'check-before-store', 'shadow-structure'],
      },
      {
        id: 'clone-graph-cycle-finds-shell',
        title: 'The Triangle Closes',
        trigger: 'Neighbor already mapped? Return the copy',
        story:
          'Cloning 0 descends into 1 and then into 2, whose row lists 0 again, and because 0′ is already in the map that lookup hands back 0′ instead of building a second copy of 0, so the count settles at 5 cloned.',
        art: drawn({
          archetype: 'graph',
          caption: 'the triangle closes',
          // adj = [[1,2],[0,2,3],[0,1,4],[1,4],[2,3]].
          values: [0, 1, 2, 3, 4],
          labels: ['0', '1', '2', '3', '4'],
          // Edge pairs: 0-1, 0-2, 1-2, 1-3, 2-4, 3-4.
          secondary: [0, 1, 0, 2, 1, 2, 1, 3, 2, 4, 3, 4],
          // The descent 0→1, 1→2 and the back edge 2→0 that closes it.
          secondaryMarks: [0, 2, 1],
          marks: [0, 1, 2],
          focus: 2,
          cursors: [{ at: 0, label: 'map hit', tone: 'read' }],
          band: { label: '5 cloned, never 6' },
          note: '2′ appends 0′',
        }),
        motifIds: [...CLONE_MOTIFS, 'seen-set', 'cycle-loop'],
      },
      {
        id: 'clone-graph-memo-too-late',
        title: 'Memo Too Late',
        trigger: 'Map after recursing? No base case',
        story:
          'With the map written only after the recursion returns, clone(0) calls clone(1), whose row opens with 0 again, so clone(0) is entered a second time with the map still empty and the chain 0, 1, 0, 1 never bottoms out.',
        art: drawn({
          archetype: 'rail',
          caption: 'memo after = no base case',
          // The calls in order, bouncing across edge 0–1; the open last slot never closes.
          values: [0, 1, 0, 1, 0, 1],
          labels: ['0', '1', '0', '1', '0', '…'],
          marks: [0, 1],
          hollowMarks: [5],
          cursors: [{ at: 2, label: 'map still empty', tone: 'pivot' }],
          band: { from: 2, to: 5, label: 'one undirected edge is cycle enough' },
          note: 'stack overflow, not 5',
        }),
        motifIds: [...CLONE_MOTIFS, 'call-stack-frames', 'cycle-loop'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-10-word-ladder'),
    eyebrow: 'Neighbors nobody stored',
    method: 'BFS levels · 26 × L candidates per word',
    accent: 'amber',
    requiredMotifIds: WORD_LADDER_MOTIFS,
    samples: [
      {
        id: 'word-ladder-three-dials',
        title: 'Three Dials',
        trigger: 'Spin each slot a–z, keep the set hits',
        story:
          'Standing on hit the search turns each of the three dials through a to z in turn, and of the seventy-five strings it spells — each dial skips its own letter — only hot appears in the word set, so hot is the entire neighbor list of hit.',
        art: drawn({
          archetype: 'rail',
          caption: 'seventy-five tries, one hit',
          // The three character slots of "hit".
          values: [0, 1, 2],
          labels: ['h', 'i', 't'],
          // The slot whose swap lands inside the word set.
          marks: [1],
          cursors: [
            { at: 0, label: 'a–z', tone: 'read', step: 0 },
            { at: 1, label: 'i → o', tone: 'write', step: 0 },
            { at: 2, label: 'a–z', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 2, label: 'only hot is in the set' },
          note: 'no adjacency list exists',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'state-tuple', 'seen-set'],
      },
      {
        id: 'word-ladder-five-rungs',
        title: 'Five Rungs',
        trigger: 'The rung is the level, level is the answer',
        story:
          'Each word’s rung is the level it first appears on — hit 1, hot 2, dot and lot 3, dog and log 4, cog 5 — and both dog and log offer cog, so cog is generated twice and queued once.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the rung is the level',
          // Level at which BFS first reaches each word.
          values: [1, 2, 3, 3, 4, 4, 5],
          labels: ['hit', 'hot', 'dot', 'lot', 'dog', 'log', 'cog'],
          // One shortest ladder: hit, hot, dot, dog, cog.
          marks: [0, 1, 2, 4, 6],
          // Both level-4 words generate cog.
          secondaryMarks: [4, 5],
          focus: 6,
          cursors: [{ at: 6, label: 'level 5', tone: 'write' }],
          band: { label: 'ladder 5' },
          note: 'lot and log are the twin route',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'frozen-level', 'open-frontier'],
      },
      {
        id: 'word-ladder-counted-the-changes',
        title: 'Counted The Changes',
        trigger: 'Answer is plates, not the dial turns',
        story:
          'The ladder hit, hot, dot, dog, cog hangs four single-letter changes between five door plates, so a level counter that starts hit at 0 hands back 4 while the statement asks for the plate count 5.',
        art: drawn({
          archetype: 'chain',
          caption: 'four links, five plates',
          // The winning ladder as a chain of door plates.
          values: [0, 1, 2, 3, 4],
          labels: ['hit', 'hot', 'dot', 'dog', 'cog'],
          marks: [0, 4],
          // Every link is one letter changed.
          secondaryMarks: [0, 1, 2, 3],
          focus: 4,
          cursors: [{ at: 0, label: 'seed at 1', tone: 'pivot' }],
          band: { label: '4 changes, 5 words' },
          note: 'off by one prints 4',
        }),
        motifIds: [...WORD_LADDER_MOTIFS, 'index-not-value', 'state-tuple'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-3-remove-invalid-parentheses'),
    eyebrow: 'One deletion per level',
    method: 'BFS over strings · finish the level',
    accent: 'ice',
    requiredMotifIds: REMOVE_PARENS_MOTIFS,
    samples: [
      {
        id: 'remove-parens-peel-one-char',
        title: 'Peel One Char',
        trigger: 'Every index is one child, letters aside',
        story:
          'Cutting one character at each of the seven indices of ()())() spells seven children, and cuts 3 and 4 both spell ()()() because the two closers are interchangeable, so the level holds six distinct strings.',
        art: drawn({
          archetype: 'rail',
          caption: 'one cut per child',
          // The seven indices of "()())()".
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['(', ')', '(', ')', ')', '(', ')'],
          // The two cuts that spell the same child.
          marks: [3, 4],
          cursors: [
            { at: 3, label: 'cut 3', tone: 'write', step: 0 },
            { at: 4, label: 'cut 4', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 6, label: '7 cuts, 6 distinct children' },
          note: 'both spell ()()()',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'choice-fork', 'duplicate-skip'],
      },
      {
        id: 'remove-parens-finish-the-level',
        title: 'Finish The Level',
        trigger: 'One validates? Sweep the whole row',
        story:
          'Level 1 holds the six distinct single-cut children of ()())() — cut 4 repeats cut 3 and the seen-set never queues it — and cut 1 spells (())() while cut 3 spells ()()(), so sweeping the whole row returns exactly the two answers.',
        art: drawn({
          archetype: 'layers',
          caption: 'the level is the answer',
          // Level 0 is the input; level 1 is one distinct child per deleted index (cut 4 = cut 3).
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['s', '−0', '−1', '−2', '−3', '−5', '−6'],
          secondary: [1, 6],
          secondaryLabels: ['0 cuts', '1 cut'],
          // The children that pass the balance test.
          marks: [2, 4],
          focus: 2,
          band: { label: 'cuts 1 and 3 validate; cut 4 was a repeat' },
          note: 'two distinct answers',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'frozen-level', 'record-at-leaf'],
      },
      {
        id: 'remove-parens-first-hit-quits',
        title: 'First Hit Quits',
        trigger: 'Returning on the first valid loses siblings',
        story:
          'Scanning level 1 the search validates cut 1, the string (())(), before it ever reaches cut 3, so returning on the spot abandons ()()() and prints one answer where the problem asks for two.',
        art: drawn({
          archetype: 'queue',
          caption: 'returning at the first valid',
          // The level-1 queue, in the order the cuts were generated (cut 4 repeats cut 3, never queued).
          values: [0, 1, 2, 3, 4, 5],
          labels: ['−0', '−1', '−2', '−3', '−5', '−6'],
          marks: [1, 3],
          focus: 1,
          cursors: [{ at: 1, label: 'valid → return?', tone: 'pivot' }],
          band: { from: 1, to: 3, label: '()()() is still behind it' },
          note: 'prints 1 of 2',
        }),
        motifIds: [...REMOVE_PARENS_MOTIFS, 'drain-at-end', 'duplicate-skip'],
      },
    ],
  },
  {
    problem: requireGraphSearchProblem('imp-2-alien-dictionary'),
    eyebrow: 'Order hides in the mismatch',
    method: 'First-mismatch edges · Kahn’s queue',
    accent: 'amber',
    requiredMotifIds: ALIEN_DICT_MOTIFS,
    samples: [
      {
        id: 'alien-dict-first-mismatch-only',
        title: 'First Mismatch Only',
        trigger: 'Stop at the split; the rest says nothing',
        story:
          'The pair wrt and wrf agrees on w and r and splits at index 2, so it proves t → f and nothing more, and the four adjacent pairs of the five words yield exactly four edges: t → f, w → e, r → t and e → r.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one edge per pair',
          // Top lane: the sorted words, in the order they were given.
          values: [0, 1, 2, 3, 4],
          labels: ['wrt', 'wrf', 'er', 'ett', 'rftt'],
          // Bottom lane: the single edge each adjacent pair proves.
          secondary: [0, 1, 2, 3],
          secondaryLabels: ['t→f', 'w→e', 'r→t', 'e→r'],
          marks: [0, 1],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'split at index 2', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1 },
          note: '5 words, 4 edges',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'generated-neighbour', 'sorted-rails'],
      },
      {
        id: 'alien-dict-zero-in-degree',
        title: 'Zero In-Degree',
        trigger: 'Emit whatever nothing points at',
        story:
          'Only w has an empty in-degree column, so Kahn seeds the queue with w alone; emitting w drops e to zero, e drops r, r drops t and t drops f, and the departure board spells wertf.',
        art: drawn({
          archetype: 'graph',
          caption: 'the board empties in a line',
          // The five letters of the alien alphabet.
          values: [0, 1, 2, 3, 4],
          labels: ['w', 'e', 'r', 't', 'f'],
          // Edge pairs: w→e, e→r, r→t, t→f.
          secondary: [0, 1, 1, 2, 2, 3, 3, 4],
          secondaryMarks: [0, 1, 2, 3],
          marks: [0, 1, 2, 3, 4],
          focus: 0,
          cursors: [{ at: 0, label: 'in-degree 0', tone: 'read' }],
          band: { label: 'emits w e r t f' },
          note: 'a single chain, one order',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'open-frontier', 'cycle-verdict'],
      },
      {
        id: 'alien-dict-prefix-impossible',
        title: 'Prefix Impossible',
        trigger: 'Words ran out? That is not “no edge”',
        story:
          'In the list abc then ab the comparison matches a and then b and the shorter word simply ends, so a loop hunting only for a mismatch records no edge and Kahn emits abc, when a longer word sorting before its own prefix has no alphabet at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'the shorter word runs out',
          // The three positions of "abc" against the two of "ab".
          values: [0, 1, 2],
          labels: ['a', 'b', 'c'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'ab ended here', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'match, match, then nothing' },
          note: 'answer must be ""',
        }),
        motifIds: [...ALIEN_DICT_MOTIFS, 'cycle-verdict', 'length-gate'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
