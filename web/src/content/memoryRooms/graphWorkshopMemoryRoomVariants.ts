import type { SceneBookMemoryRoomVariant } from './sceneBookMemoryRoomVariants';

type WorkshopSeed = Omit<
  SceneBookMemoryRoomVariant,
  | 'id'
  | 'catalogLogicalPath'
  | 'imageWidth'
  | 'imageHeight'
  | 'event_effects'
  | 'asset_version'
  | 'publication_state'
  | 'codeLanguage'
  | 'style_mode'
  | 'palace_wing'
> & {
  /**
   * Explicit room id for an image name too long to prefix: the Pad API accepts
   * room ids of at most 80 characters (`memoryRoomIDPattern`).
   */
  id?: string;
};

const workshopRoom = (seed: WorkshopSeed): SceneBookMemoryRoomVariant => ({
  id: seed.id ?? `scene-book-memory-${seed.imageName}`,
  catalogLogicalPath: `scene-book/${seed.imageName}.webp`,
  imageWidth:
    seed.imageName === 'course-schedule-zero-indegree-course-zero-v2'
      ? 1670
      : seed.imageName === 'course-schedule-dfs-finish-four-second-solution-v2'
        ? 1671
        : 1672,
  imageHeight: 941,
  event_effects: [],
  asset_version: seed.imageName.endsWith('-v3') ? 'v3' : 'v2',
  publication_state: 'published',
  codeLanguage: 'go',
  style_mode: 'grounded-physical',
  palace_wing: 'The Arched Bridge Catacombs · Bicycle Assembly Alcove',
  ...seed,
});

export const graphWorkshopMemoryRoomVariants: readonly SceneBookMemoryRoomVariant[] = [
  workshopRoom({
    title: 'Zero in-degree wheel',
    imageName: 'alien-dictionary-zero-indegree-w-wheel-v3',
    itemIds: ['imp-2-alien-dictionary'],
    overlay: false,
    cue: 'free wheel first',
    isMain: true,
    source: 'words=["wrt","wrf","er","ett","rftt"]; edges w→e→r→t→f; answer "wertf".',
    visible_motion: 'Gigabyte lifts the only zero-in-degree w wheel toward the clamped bicycle.',
    anchor: [71, 40],
    sourceAnchor: [12, 58],
    ruleAnchor: [41, 57],
    temporal_mode: 'three-zone-depth',
    sensory_tells: [
      'The w cord trembles as its wheel leaves the rack.',
      'Steam curls above the brass counter.',
    ],
    causal_inference: {
      visual_paradox: 'The w wheel can be mounted while e, r, t, and f remain tethered.',
      constraint_question: 'Which letter has no earlier letter waiting on it?',
      invariant_rule:
        'Register every character, add one edge for each first adjacent-word mismatch, then emit only zero-in-degree letters; reject an invalid prefix or unfinished cycle.',
      code_mapping:
        'inDeg[ch] += 0; if firstMismatch && !adj[a][b] { adj[a][b]=true; inDeg[b]++ }; pop q; for neighbor: inDeg[neighbor]--; enqueue at 0',
      counterfactual: {
        scenario: 'Mount e before w or accept ["abc","ab"].',
        consequence: 'The order violates a dependency or accepts an impossible prefix.',
      },
    },
    performer: 'gigabyte',
    room: 'A bicycle assembly bench beneath a Roman brick arch with an amber lamp, blue clamped frame, keyed adjacency-map cabinet, brass dependency rack, and three-stripe rug.',
    friction_model:
      'One sweep of input characters and adjacent words builds the graph; one FIFO traversal releases each letter and edge.',
    method: 'first-mismatch graph and Kahn FIFO',
    time: 'O(C + U + E)',
    space: 'O(U + E)',
  }),
  workshopRoom({
    title: 'DFS finish order',
    imageName: 'alien-dictionary-dfs-finish-f-second-solution-v3',
    itemIds: ['imp-2-alien-dictionary'],
    overlay: false,
    cue: 'finish, then reverse',
    source:
      'Same five words and w→e→r→t→f graph; f finishes first; reversing [f,t,r,e,w] yields "wertf".',
    visible_motion:
      'Badger places terminal f into the first postorder slot while e, r, and t remain active and w is still unvisited.',
    anchor: [60, 61],
    sourceAnchor: [9, 57],
    ruleAnchor: [46, 45],
    temporal_mode: 'kinetic-vector',
    sensory_tells: [
      'Badger’s headlamp catches dust on the finish shelf.',
      'A taut recursion cord hums behind the f token.',
    ],
    causal_inference: {
      visual_paradox:
        'The last letter f enters the finish shelf first, yet the valid order begins with w.',
      constraint_question:
        'Why does a prerequisite enter the answer only after every dependent visit returns?',
      invariant_rule:
        'DFS marks a letter active, visits successors, appends it after descendants, then reverses postorder; an active-neighbor edge is a cycle.',
      code_mapping:
        'state[c]=1; for next in adjacency[c] { visit(next) }; state[c]=2; order=append(order,c); reverse(order)',
      counterfactual: {
        scenario: 'Append on entry or ignore an active neighbor.',
        consequence: 'The order may put a prerequisite after its dependent or miss a cycle.',
      },
    },
    performer: 'badger',
    room: 'The same arched bicycle alcove, with keyed adjacency drawers, Badger’s nested return cords, tri-state markers, and a finish shelf.',
    friction_model:
      'Each character and edge is traversed once, with a recursive stack proportional to graph depth.',
    approachId: 'depth-first-character-order',
    method: 'DFS state and reverse postorder',
    time: 'O(C + U + E)',
    space: 'O(U + E)',
  }),
  workshopRoom({
    title: 'Course zero is ready',
    imageName: 'course-schedule-zero-indegree-course-zero-v2',
    itemIds: ['course-schedule', 'imp-20-course-schedule'],
    overlay: false,
    cue: 'only unlocked courses enter FIFO',
    isMain: true,
    source:
      'Five courses; prerequisites [[1,0],[2,0],[3,1],[3,2],[4,3]]; one valid order [0,1,2,3,4].',
    visible_motion:
      'Gigabyte lifts the only ready course 0 token; both outgoing dependency cords remain taut before processing.',
    anchor: [74, 29],
    sourceAnchor: [10, 58],
    ruleAnchor: [43, 63],
    temporal_mode: 'kinetic-vector',
    sensory_tells: [
      'The first brass mounting clamp clicks under Gigabyte’s hand.',
      'A puff of steam rises beside the in-degree board.',
    ],
    causal_inference: {
      visual_paradox:
        'Course 3 has two incoming locks and cannot be mounted when only one prerequisite finishes.',
      constraint_question: 'What makes a course eligible for the build order?',
      invariant_rule:
        'For each [course, prerequisite], direct an edge prerequisite→course; enqueue zero-in-degree courses and release a dependent only after its last incoming edge is removed.',
      code_mapping:
        'adj[pre]=append(adj[pre],course); indeg[course]++; pop q; order=append(order,course); for next: indeg[next]--; enqueue at 0; return nil if len(order)!=numCourses',
      counterfactual: {
        scenario: 'Release course 3 after only course 1.',
        consequence: 'Course 2 is still unfinished, so the produced schedule is invalid.',
      },
    },
    performer: 'gigabyte',
    room: 'The same brick-arched bicycle assembly alcove with a five-course brass board, blue clamped frame, and woven rug.',
    friction_model:
      'Each course enters the ready tray once and each prerequisite cord slackens once.',
    method: 'Kahn topological FIFO',
    time: 'O(V + E)',
    space: 'O(V + E)',
  }),
  workshopRoom({
    title: 'DFS finish course four',
    imageName: 'course-schedule-dfs-finish-four-second-solution-v2',
    itemIds: ['course-schedule', 'imp-20-course-schedule'],
    overlay: false,
    cue: 'finish, then reverse',
    source:
      'Same five-course graph; DFS branch 0→1→3→4 finishes 4 first; reverse postorder yields a valid schedule.',
    visible_motion:
      'Badger places completed course 4 into the first postorder slot while 0, 1, and 3 stay active.',
    anchor: [56, 64],
    sourceAnchor: [10, 57],
    ruleAnchor: [46, 44],
    temporal_mode: 'kinetic-vector',
    sensory_tells: [
      'Badger’s lamp glints off course 4’s green done rim.',
      'The return cord vibrates against the wooden shelf.',
    ],
    causal_inference: {
      visual_paradox: 'Course 4 finishes first even though its prerequisite chain begins at 0.',
      constraint_question:
        'Why does the completed stack need to be reversed before it is a schedule?',
      invariant_rule:
        'A DFS visit marks a course active, visits dependents, appends the course on return, and reverses postorder; reaching an active course means a cycle and no schedule.',
      code_mapping:
        'state[c]=1; for next in adj[c] { if !visit(next) return nil }; state[c]=2; order=append(order,c); reverse(order)',
      counterfactual: {
        scenario: 'Use postorder without reversal or ignore an active neighbor.',
        consequence: 'A dependent can precede its prerequisite or a cycle can appear schedulable.',
      },
    },
    performer: 'badger',
    room: 'The same brick-arched bicycle alcove, now with a DFS return shelf and tri-state course markers instead of a FIFO counter.',
    friction_model:
      'Badger enters each course once and follows each prerequisite edge once, retaining a recursive stack.',
    approachId: 'dfs-topological-sort',
    method: 'DFS state and reverse postorder',
    time: 'O(V + E)',
    space: 'O(V + E)',
  }),
  workshopRoom({
    title: 'Three houses reach one tile',
    imageName: 'shortest-distance-all-buildings-three-house-total-seven-v3',
    itemIds: ['imp-0-07-shortest-distance-from-all-buildings'],
    overlay: false,
    cue: 'every house reaches it',
    isMain: true,
    source:
      'grid=[[1,0,2,0,1],[0,0,0,0,0],[0,0,1,0,0]]; tile (1,2) is reached by all three houses at distances 3,3,1; answer 7.',
    visible_motion:
      'The third-house BFS marks target (1,2) in its fresh visited grid; the FIFO cart holds (2,3), (2,1), (1,2), and the target ledgers click to distance 7 and reach 3.',
    anchor: [53, 49],
    sourceAnchor: [54, 30],
    ruleAnchor: [87, 52],
    temporal_mode: 'three-zone-depth',
    sensory_tells: [
      'A brass wheel clicks as the neighbor joins the FIFO cart.',
      'The visited peg knocks dust from cracked grout.',
    ],
    causal_inference: {
      visual_paradox:
        'An empty tile can look close to one house yet win only if every house can reach it.',
      constraint_question:
        'How is the shortest distance from every building proved before comparing totals?',
      invariant_rule:
        'Run a fresh level-order BFS from each building, mark an empty cell visited on enqueue, accumulate its distance and reach count, then minimize totals only where reach equals building count.',
      code_mapping:
        'for each building: fresh vis and FIFO q; for empty neighbor: mark vis, totalDist+=level, reach++; scan cells where reach==buildings',
      counterfactual: {
        scenario: 'Reuse visited marks or choose a cell reached by only two houses.',
        consequence: 'A required building is excluded and the reported meeting tile is invalid.',
      },
    },
    performer: 'gigabyte',
    room: 'A tiled courtyard adjoining the arched bicycle alcove, with three house models, a blocked crate, FIFO cart, fresh visited-grid card, and indexed totalDist and reach ledgers.',
    friction_model:
      'A full grid-level walk can repeat for each building; queue and ledgers occupy grid-sized space.',
    method: 'per-building BFS with distance and reach grids',
    time: 'O(B · m · n)',
    space: 'O(m · n)',
  }),
  workshopRoom({
    title: 'Mark the shared frontier',
    id: 'scene-book-memory-shortest-distance-progressive-mark-second-solution-v3',
    imageName: 'shortest-distance-all-buildings-progressive-mark-second-solution-v3',
    itemIds: ['imp-0-07-shortest-distance-from-all-buildings'],
    overlay: false,
    cue: 'only prior mark enters',
    source:
      'Same 3×5 grid and target (1,2); after the third building reaches it, its grid mark becomes -3 and its cumulative distance is 7.',
    visible_motion:
      'Gigabyte stamps eligible target tile (1,2) from -2 to -3 as the third building’s BFS enqueues it.',
    anchor: [42, 45],
    sourceAnchor: [54, 46],
    ruleAnchor: [89, 47],
    temporal_mode: 'kinetic-vector',
    sensory_tells: [
      'The new red stamp scrapes the previous blue mark.',
      'A click from the FIFO cart echoes over damp stone.',
    ],
    causal_inference: {
      visual_paradox:
        'The same empty stone changes 0→-1→-2→-3 while only one distance ledger remains.',
      constraint_question:
        'How can the grid itself prove that every earlier building reached this tile?',
      invariant_rule:
        'For building b, enter only cells stamped with the prior mark, stamp them with the next mark on enqueue, add BFS distance, and accept only cells carrying the final mark.',
      code_mapping:
        'if grid[nr][nc]==mark { grid[nr][nc]=mark-1; distances[nr][nc]+=distance; enqueue }; mark--; scan grid==mark',
      counterfactual: {
        scenario: 'Enter a cell with an older or missing mark.',
        consequence:
          'The cell was unreachable from an earlier building and cannot be a common meeting place.',
      },
    },
    performer: 'gigabyte',
    room: 'The same tiled courtyard and clamped blue bicycle in the background; painted grid stamps and one indexed distances grid replace the reference visited and reach matrices.',
    friction_model:
      'Each building still performs BFS, but the input grid itself carries progressive eligibility marks and is mutated.',
    approachId: 'progressive-grid-marking',
    method: 'in-place progressive grid marking',
    time: 'O(B · m · n)',
    space: 'O(m · n)',
  }),
  workshopRoom({
    title: 'Bread becomes a supply',
    imageName: 'recipes-given-supplies-bread-becomes-supply-v3',
    itemIds: ['imp-15-find-all-possible-recipes-from-given-supplies'],
    overlay: false,
    cue: 'bread becomes supply',
    isMain: true,
    source:
      'supplies=[yeast,flour,meat]; bread=[yeast,flour]; sandwich=[bread,meat]; answer [bread,sandwich].',
    visible_motion:
      'Gigabyte releases flour; bread’s final missing bead drops to zero and bread rolls into the ready-supply tray while sandwich still needs bread and meat.',
    anchor: [55, 61],
    sourceAnchor: [21, 71],
    ruleAnchor: [55, 48],
    temporal_mode: 'three-zone-depth',
    sensory_tells: [
      'Flour dust blooms from Gigabyte’s grip.',
      'The bread latch rings when its final bead falls.',
    ],
    causal_inference: {
      visual_paradox: 'A finished bread recipe becomes a new supply that can unlock sandwich.',
      constraint_question:
        'How can a recipe make a later recipe possible without rescanning all recipes?',
      invariant_rule:
        'Map each ingredient to dependent recipes, count missing ingredients, drain the supplies FIFO, and append a recipe to both result and queue when its count becomes zero.',
      code_mapping:
        'adj[ingredient]=append(adj[ingredient],recipe); inDeg[recipe]++; q=copy(supplies); for item in q: decrement dependents; if zero { q=append(q,recipe); result=append(result,recipe) }',
      counterfactual: {
        scenario: 'Record bread as an answer but never enqueue it.',
        consequence: 'Sandwich remains locked even though bread is now available.',
      },
    },
    performer: 'gigabyte',
    room: 'The same brick-arched bicycle workshop, with keyed adjacency and missing-count drawers, a flour-dusted dependency counter, FIFO tray, and four-stripe rug.',
    friction_model:
      'Each supply or made recipe leaves the queue once, and each ingredient dependency is decremented once.',
    method: 'ingredient graph and missing-count FIFO',
    time: 'O(V + E)',
    space: 'O(V + E)',
  }),
  workshopRoom({
    title: 'Scan again for sandwich',
    imageName: 'recipes-given-supplies-fixed-point-scan-second-solution-v2',
    itemIds: ['imp-15-find-all-possible-recipes-from-given-supplies'],
    overlay: false,
    cue: 'scan again',
    source:
      'Recipe scan order [sandwich,bread]; initial supplies yeast, flour, meat; first pass makes bread, second pass makes sandwich.',
    visible_motion:
      'Dex inserts newly prepared bread into the availability cabinet while sandwich waits for the next scan.',
    anchor: [37, 56],
    sourceAnchor: [21, 76],
    ruleAnchor: [68, 48],
    temporal_mode: 'kinetic-vector',
    sensory_tells: [
      'The bread key clicks into its brass hook.',
      'Flour dust drifts over the stopped first-pass rail.',
    ],
    causal_inference: {
      visual_paradox:
        'Sandwich is skipped first, yet it becomes makeable after bread is added to the same cabinet.',
      constraint_question:
        'Why must the recipe rail be scanned again after the available set grows?',
      invariant_rule:
        'Repeatedly inspect each unprepared recipe; if every ingredient is in the availability map, mark it prepared, add its name to availability and result, and stop only after a pass makes no recipe.',
      code_mapping:
        'for changed { changed=false; for recipe if !prepared: if all ingredients available { prepared=true; available[recipe]=true; result=append(result,recipe); changed=true } }',
      counterfactual: {
        scenario: 'Stop after the first pass.',
        consequence: 'Sandwich was checked before bread existed and is missed.',
      },
    },
    performer: 'dex',
    room: 'The same brick-arched workshop, with a brass availability-key cabinet and repeated scan rail instead of dependency edges or FIFO.',
    friction_model:
      'A newly made recipe can force another full recipe-and-ingredient scan; the availability map and prepared flags grow with the input.',
    approachId: 'fixed-point-availability-scan',
    method: 'repeated availability-map scan',
    time: 'O(R · (R + E))',
    space: 'O(S + R)',
  }),
];
