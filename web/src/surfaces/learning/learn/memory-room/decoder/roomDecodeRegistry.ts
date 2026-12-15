import type { MemoryRoomSceneBase, MemoryRoomSceneFact, MemoryRoomSceneSpec } from './types';
import {
  ALIEN_DICTIONARY_VISUAL_CUE_DECODE,
  ALIEN_DICTIONARY_VISUAL_CUE_KEY,
  ALIEN_DICTIONARY_VISUAL_CUE_PATH,
} from './alienDictionaryRoomDecode';

const INTERVAL_SCHEDULING = 'memory-scenes/problems/greedy/interval-scheduling.webp';
const N_QUEENS = 'memory-scenes/problems/backtracking/n-queens.webp';

const INTERVAL_SCHEDULING_LEGACY_KEY =
  'memory-scenes/problems/greedy/interval-scheduling.6e0a0b024b03.webp';
const INTERVAL_SCHEDULING_CURRENT_KEY =
  'memory-scenes/problems/greedy/interval-scheduling.679127af5aa3.webp';
const N_QUEENS_LEGACY_KEY = 'memory-scenes/problems/backtracking/n-queens.49f3ecf3bb8a.webp';
const N_QUEENS_CURRENT_KEY = 'memory-scenes/problems/backtracking/n-queens.e21bd160aab0.webp';
const N_QUEENS_V2_PLATE_KEY = 'memory-scenes/problems/backtracking/n-queens.4710ae092ee7.webp';

const authored = (
  spec: Omit<MemoryRoomSceneSpec, 'grammar' | 'verification' | 'status'>,
): MemoryRoomSceneSpec => ({
  ...spec,
  grammar: 'v1.10',
  verification: 'authored',
  status: 'verified',
});

const LEGACY_AUTHORED_MEMORY_ROOM_SCENES: Readonly<Record<string, MemoryRoomSceneSpec>> = {
  [INTERVAL_SCHEDULING]: authored({
    key: INTERVAL_SCHEDULING,
    assetPath: INTERVAL_SCHEDULING,
    assetKey: INTERVAL_SCHEDULING_LEGACY_KEY,
    title: 'Interval Scheduling',
    roomName: 'Booking office',
    kindLabel: 'Problem room',
    encoding: 'Sort by finish time and keep the next interval whose start clears the last end.',
    route: 'Memory House / Greedy wing / Intervals / Door 2',
    difficulty: 'Medium',
    imageWidth: 1672,
    imageHeight: 941,
    characters: [
      {
        id: 'ben',
        role: 'anchor',
        mode: 'greedy choice',
        action: 'Lifts the band whose finish edge is nearest the brass sun.',
        face: 'working',
      },
      {
        id: 'tya',
        role: 'support',
        mode: 'sorting',
        action: 'Seats the candidate bands in true finish-time order.',
        face: 'reaction',
      },
      {
        id: 'link',
        role: 'support',
        mode: 'interval relink',
        action: 'Waits at the kept track with an open carabiner for the accepted band.',
        face: 'working',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Booking office',
        value: 'Calendar wall with a shared time rail',
        detail:
          'The brass sun fixes the start of the day; a band’s wall position is its real time.',
      },
      {
        id: 'anchor-ben',
        slot: 'anchor',
        label: 'Greedy anchor',
        value: 'Ben takes the earliest-finishing candidate',
      },
      {
        id: 'support-tya',
        slot: 'support',
        label: 'Sorting support',
        value: 'Tya orders the bands by their finish edges',
      },
      {
        id: 'support-link',
        slot: 'support',
        label: 'Interval support',
        value: 'Link clips accepted bands onto the kept track',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Meeting data',
        value: 'Six bands occupy true positions on one shared timeline',
        detail: 'One band is held, three overhang its finish and only two start clear beyond it.',
      },
      {
        id: 'rug',
        slot: 'rug',
        label: 'Difficulty rug',
        value: 'Medium · two orange border stripes',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Impossible free room',
        value: 'A crowd of empty brass hooks erupts after the chosen finish edge',
        detail: 'Finishing earliest preserves the most room for every later compatible interval.',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Hushed wonder · theatrical',
      },
      {
        id: 'climb',
        slot: 'climb',
        label: 'Complexity climb',
        value: 'O(n log n) · climb picture pending in this legacy plate',
      },
      {
        id: 'locus',
        slot: 'locus',
        label: 'Frozen address',
        value: 'greedy / intervals / door 2',
      },
    ],
    hotspots: [
      {
        id: 'setting-sun',
        label: 'The shared timeline',
        x: 9.5,
        y: 13,
        factId: 'setting',
        detail: 'The brass sun fixes the day’s start and gives every band one true position.',
      },
      {
        id: 'tya-sort',
        label: 'Tya · sorting support',
        x: 24,
        y: 52,
        characterId: 'tya',
        factId: 'support-tya',
        detail: 'Tya has just seated the bands by finish edge.',
      },
      {
        id: 'data-bands',
        label: 'The meeting bands',
        x: 30,
        y: 12,
        factId: 'data',
        detail: 'The bands are the interval data, staged on one wall timeline.',
      },
      {
        id: 'oddity-hooks',
        label: 'Impossible empty hooks',
        x: 46,
        y: 20,
        factId: 'oddity',
        detail: 'The hooks visualize how much future room the earliest finish leaves.',
      },
      {
        id: 'ben-choice',
        label: 'Ben · greedy anchor',
        x: 55,
        y: 44,
        characterId: 'ben',
        factId: 'anchor-ben',
        detail: 'Ben holds the long band that nevertheless finishes first.',
      },
      {
        id: 'link-kept',
        label: 'Link · kept track',
        x: 75,
        y: 45,
        characterId: 'link',
        factId: 'support-link',
        detail: 'Link waits with an open carabiner to accept the chosen band.',
      },
      {
        id: 'rug-medium',
        label: 'Medium rug',
        x: 46,
        y: 84,
        factId: 'rug',
        detail: 'Two border stripes redundantly encode Medium difficulty.',
      },
    ],
    probe: {
      room: 'The wooden booking office with the shared timeline and brass sun medallion.',
      who: 'Ben lifting the earliest-finishing band; Tya sorts and Link waits to clip it.',
      impossible: 'A crowd of empty brass hooks erupts beyond that band’s finish edge.',
      means:
        'Sort by end time; take a band whose start clears the last end; earliest finish leaves the most room.',
    },
  }),
  [N_QUEENS]: authored({
    key: N_QUEENS,
    assetPath: N_QUEENS,
    assetKey: N_QUEENS_LEGACY_KEY,
    title: 'N-Queens',
    roomName: 'Ness · Queen sightline garden',
    kindLabel: 'Problem room',
    encoding: 'Place one queen per row, block her columns and diagonals, then undo a dead choice.',
    route: 'Memory House / Backtracking wing / N-Queens',
    difficulty: 'Hard',
    imageWidth: 1672,
    imageHeight: 941,
    characters: [
      {
        id: 'ness',
        role: 'anchor',
        mode: 'backtracking',
        action: 'Turns the mechanism that tries one queen while preserving the earlier rows.',
        face: 'working',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Queen sightline garden',
        value: 'A walkable chess workshop arranged in rising rows',
      },
      {
        id: 'anchor-ness',
        slot: 'anchor',
        label: 'Backtracking anchor',
        value: 'Ness advances one candidate queen at a time',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Candidate rows',
        value: 'One queen is staged on each successive chess platform',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Burning sightlines',
        value: 'The active queen throws impossible colored beams across every attacked square',
        detail:
          'Columns and both diagonal families become unavailable before the next row is tried.',
      },
      {
        id: 'climb',
        slot: 'climb',
        label: 'Recursion climb',
        value: 'The staircase of boards descends one decision deeper per row',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Focused discovery under a single garden light',
      },
    ],
    hotspots: [
      {
        id: 'garden-room',
        label: 'Chess workshop',
        x: 43,
        y: 24,
        factId: 'setting',
        detail: 'The outdoor workshop is a stable, walkable room rather than a code diagram.',
      },
      {
        id: 'row-platforms',
        label: 'Candidate rows',
        x: 31,
        y: 46,
        factId: 'data',
        detail: 'Each raised board is one row in the current partial placement.',
      },
      {
        id: 'recursion-stairs',
        label: 'Recursion climb',
        x: 22,
        y: 39,
        factId: 'climb',
        detail: 'The platforms form a physical decision staircase.',
      },
      {
        id: 'ness-mechanism',
        label: 'Ness · backtracking anchor',
        x: 65,
        y: 40,
        characterId: 'ness',
        factId: 'anchor-ness',
        detail: 'Ness works the mechanism that advances and repairs the placement.',
      },
      {
        id: 'queen-sightlines',
        label: 'Impossible sightlines',
        x: 53,
        y: 73,
        factId: 'oddity',
        detail: 'The glowing beams are the attacked columns and diagonals that prune the next row.',
      },
    ],
    probe: {
      room: 'The garden chess workshop with rising row platforms.',
      who: 'Ness, turning the mechanism that tries one queen and repairs a failed placement.',
      impossible: 'A queen burns colored sightlines through every square she attacks.',
      means:
        'Mark the used column and diagonals, recurse to the next row, then unmark when the branch fails.',
    },
  }),
};

const CURRENT_AUTHORED_MEMORY_ROOM_SCENES: Readonly<Record<string, MemoryRoomSceneSpec>> = {
  [ALIEN_DICTIONARY_VISUAL_CUE_PATH]: ALIEN_DICTIONARY_VISUAL_CUE_DECODE,
  [INTERVAL_SCHEDULING]: authored({
    key: INTERVAL_SCHEDULING_CURRENT_KEY,
    assetPath: INTERVAL_SCHEDULING,
    assetKey: INTERVAL_SCHEDULING_CURRENT_KEY,
    title: 'Interval Scheduling',
    roomName: 'Ben · Finish-time rail room',
    kindLabel: 'Problem room',
    encoding:
      'Ben records the earliest compatible finishes while the accepted bands hinge into one glowing route.',
    route: 'Memory House / Greedy wing / Intervals',
    difficulty: 'Medium',
    imageWidth: 1376,
    imageHeight: 768,
    characters: [
      {
        id: 'ben',
        role: 'anchor',
        mode: 'greedy choice',
        action: 'Records the next compatible band after choosing the earliest available finish.',
        face: 'delighted discovery',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Finish-time rail room',
        value: 'Horizontal rails give every colored band a shared time axis',
        detail: 'Each band is an interval; its right edge is the finish time Ben compares.',
      },
      {
        id: 'anchor-ben',
        slot: 'anchor',
        label: 'Greedy anchor',
        value: 'Ben records the earliest compatible finish',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Interval candidates',
        value: 'Colored bands begin and end at different positions on parallel rails',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Impossible accepted route',
        value: 'Chosen bands detach, hinge together, and glow as one unbroken path',
        detail: 'Only mutually compatible intervals can join the accepted route.',
      },
      {
        id: 'rug',
        slot: 'rug',
        label: 'Rug mismatch',
        value: 'Three pale bands are visible even though the problem is Medium',
        detail: 'The plate conflicts with the v1.10 rug code, so the decoder records the mismatch.',
      },
      {
        id: 'route',
        slot: 'route',
        label: 'Route marker',
        value: 'Greedy wing → finish-time rail room',
        detail: 'The winding-road picture and open door preserve the room address.',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Cheerful confidence · bright discovery',
      },
    ],
    hotspots: [
      {
        id: 'rail-room',
        label: 'Shared time rails',
        x: 14,
        y: 22,
        factId: 'setting',
        detail: 'Every interval is placed against the same left-to-right time axis.',
      },
      {
        id: 'ben-ledger',
        label: 'Ben · greedy anchor',
        x: 31,
        y: 42,
        characterId: 'ben',
        factId: 'anchor-ben',
        detail: 'Ben records the locally best compatible finish on his tablet.',
      },
      {
        id: 'candidate-bands',
        label: 'Interval candidates',
        x: 51,
        y: 25,
        factId: 'data',
        detail: 'Left and right edges are the start and finish of each meeting.',
      },
      {
        id: 'accepted-route',
        label: 'Impossible accepted route',
        x: 64,
        y: 40,
        factId: 'oddity',
        detail: 'Compatible chosen bands hinge into a glowing non-overlapping chain.',
      },
      {
        id: 'medium-rug',
        label: 'Conflicting rug bands',
        x: 30,
        y: 90,
        factId: 'rug',
        detail: 'Three visible pale bands conflict with the expected Medium two-band code.',
      },
      {
        id: 'route-picture',
        label: 'Greedy route marker',
        x: 91,
        y: 28,
        factId: 'route',
        detail: 'The winding-road picture freezes the route back to this greedy room.',
      },
    ],
    probe: {
      room: 'The finish-time rail room with colored meeting bands on one shared axis.',
      who: 'Ben, recording the next interval after choosing the earliest compatible finish.',
      impossible: 'Accepted bands detach from separate rails and hinge into one glowing path.',
      means: 'Sort by finish time and accept the next interval whose start clears the last end.',
    },
  }),
  [N_QUEENS]: authored({
    key: N_QUEENS_CURRENT_KEY,
    assetPath: N_QUEENS,
    assetKey: N_QUEENS_CURRENT_KEY,
    title: 'N-Queens',
    roomName: 'Ness · Queen evidence room',
    kindLabel: 'Problem room',
    encoding:
      'Ness tests one queen at a time; red attack fields and crossed-out evidence close unsafe branches.',
    route: 'Memory House / Backtracking wing / N-Queens',
    difficulty: 'Hard',
    imageWidth: 1376,
    imageHeight: 768,
    characters: [
      {
        id: 'ness',
        role: 'anchor',
        mode: 'backtracking and pruning',
        action: 'Draws the current queen into the evidence map, then retracts an unsafe line.',
        face: 'focused',
      },
    ],
    facts: [
      {
        id: 'setting',
        slot: 'setting',
        label: 'Queen evidence room',
        value: 'A walkable chess floor beneath a detective evidence board',
      },
      {
        id: 'anchor-ness',
        slot: 'anchor',
        label: 'Backtracking anchor',
        value: 'Ness tests and retracts one queen placement at a time',
      },
      {
        id: 'data',
        slot: 'data',
        label: 'Candidate queens',
        value: 'One queen occupies each selected row of the floor board',
      },
      {
        id: 'oddity',
        slot: 'oddity',
        label: 'Impossible attack fields',
        value: 'Every placed queen raises a red field over the squares her sightlines forbid',
        detail: 'Columns and both diagonal families are closed before the next row is tried.',
      },
      {
        id: 'trap',
        slot: 'trap',
        label: 'Pruned evidence',
        value: 'Crossed-out photos on the string board are failed partial placements',
        detail:
          'A contradiction sends Ness back to the last decision that still has an alternative.',
      },
      {
        id: 'rug',
        slot: 'rug',
        label: 'Difficulty rug',
        value: 'Hard · deep red triple-line border',
      },
      {
        id: 'route',
        slot: 'route',
        label: 'Route marker',
        value: 'Backtracking wing → queen evidence room',
      },
      {
        id: 'climb',
        slot: 'climb',
        label: 'Recursion climb',
        value: 'The framed staircase rises one decision level at a time',
      },
      {
        id: 'tone',
        slot: 'tone',
        label: 'Emotional score',
        value: 'Focused tension under warm detective-room light',
      },
    ],
    hotspots: [
      {
        id: 'evidence-room',
        label: 'Queen evidence room',
        x: 15,
        y: 27,
        factId: 'setting',
        detail: 'The room combines a chess floor with a physical branch-investigation wall.',
      },
      {
        id: 'ness-thread',
        label: 'Ness · backtracking anchor',
        x: 46,
        y: 30,
        characterId: 'ness',
        factId: 'anchor-ness',
        detail: 'Ness holds the active red thread while testing the current placement.',
      },
      {
        id: 'queen-rows',
        label: 'Candidate queens',
        x: 64,
        y: 69,
        factId: 'data',
        detail: 'The queens are distributed across distinct rows of the walkable board.',
      },
      {
        id: 'attack-fields',
        label: 'Impossible attack fields',
        x: 75,
        y: 64,
        factId: 'oddity',
        detail: 'The red fields make forbidden columns and diagonals impossible to overlook.',
      },
      {
        id: 'pruned-board',
        label: 'Pruned evidence board',
        x: 53,
        y: 20,
        factId: 'trap',
        detail: 'Crossed-out photos are partial placements that cannot be completed.',
      },
      {
        id: 'hard-rug',
        label: 'Hard rug',
        x: 49,
        y: 92,
        factId: 'rug',
        detail: 'The deep red layered border redundantly records Hard difficulty.',
      },
      {
        id: 'stair-climb',
        label: 'Recursion staircase',
        x: 90,
        y: 24,
        factId: 'climb',
        detail: 'The framed stairs preserve the one-level-deeper recursion cue.',
      },
    ],
    probe: {
      room: 'The queen evidence room with a chess floor and red-string investigation board.',
      who: 'Ness, testing a queen placement and retracting the active evidence thread.',
      impossible: 'Placed queens raise red attack fields over every forbidden sightline.',
      means:
        'Mark the used column and diagonals, recurse to the next row, then unmark when the branch fails.',
    },
  }),
};

const AUTHORED_MEMORY_ROOM_REVISIONS: Readonly<
  Record<string, Readonly<Record<string, MemoryRoomSceneSpec>>>
> = {
  [ALIEN_DICTIONARY_VISUAL_CUE_PATH]: {
    [ALIEN_DICTIONARY_VISUAL_CUE_KEY]: ALIEN_DICTIONARY_VISUAL_CUE_DECODE,
  },
  [INTERVAL_SCHEDULING]: {
    [INTERVAL_SCHEDULING_LEGACY_KEY]: LEGACY_AUTHORED_MEMORY_ROOM_SCENES[INTERVAL_SCHEDULING]!,
    [INTERVAL_SCHEDULING_CURRENT_KEY]: CURRENT_AUTHORED_MEMORY_ROOM_SCENES[INTERVAL_SCHEDULING]!,
  },
  [N_QUEENS]: {
    [N_QUEENS_LEGACY_KEY]: LEGACY_AUTHORED_MEMORY_ROOM_SCENES[N_QUEENS]!,
    [N_QUEENS_CURRENT_KEY]: CURRENT_AUTHORED_MEMORY_ROOM_SCENES[N_QUEENS]!,
  },
};

function catalogFacts(base: MemoryRoomSceneBase): readonly MemoryRoomSceneFact[] {
  const metadata = base.metadata;
  return [
    {
      id: 'catalog-room',
      slot: 'setting',
      label: 'Room',
      value: metadata?.setting.structure ?? base.roomName,
      detail: metadata
        ? `${base.kindLabel}; semantic publication metadata.`
        : `${base.kindLabel}; verified catalog identity only.`,
    },
    {
      id: 'catalog-target',
      slot: 'turn',
      label: 'Mnemonic',
      value: metadata?.mnemonic ?? base.title,
      detail: metadata?.enrichment ?? metadata?.solutionCue ?? base.encoding,
    },
    ...(metadata
      ? [
          {
            id: 'catalog-techniques',
            slot: 'anchor' as const,
            label: 'Pattern',
            value: metadata.techniques.pattern,
            detail: metadata.techniques.beacons
              .map((beacon) => `${beacon.id}: ${beacon.meaning}`)
              .join('; '),
          },
        ]
      : []),
    ...(metadata?.techniques.modifiers.length
      ? [
          {
            id: 'catalog-modifiers',
            slot: 'modifier' as const,
            label: 'Modifiers',
            value: metadata.techniques.modifiers.join(', '),
          },
        ]
      : []),
    ...(metadata?.characters.length
      ? [
          {
            id: 'catalog-characters',
            slot: 'support' as const,
            label: 'Characters',
            value: metadata.characters
              .map((character) => `${character.id} (${character.roles.join(', ')})`)
              .join('; '),
          },
        ]
      : []),
    ...(metadata?.props.length
      ? [
          {
            id: 'catalog-props',
            slot: 'prop' as const,
            label: 'Coding props',
            value: metadata.props.map((prop) => `${prop.id}: ${prop.meaning}`).join('; '),
          },
        ]
      : []),
    ...(metadata
      ? [
          {
            id: 'catalog-complexity',
            slot: 'climb' as const,
            label: 'Complexity',
            value: metadata.channels.complexity,
            detail: metadata.channels.difficulty,
          },
        ]
      : []),
    ...(metadata?.channels.trap
      ? [
          {
            id: 'catalog-trap',
            slot: 'trap' as const,
            label: 'Trap',
            value: metadata.channels.trap,
          },
        ]
      : []),
    ...(base.route
      ? [
          {
            id: 'catalog-route',
            slot: 'route' as const,
            label: 'Route',
            value: base.route,
          },
        ]
      : []),
  ];
}

/**
 * The hand-written decode for a plate, if there is one.
 *
 * Keyed by logical path FIRST, revision second. Keying only on the content hash
 * is what silently switched this whole feature off: the manifest was
 * republished on 2026-08-17 and every pinned key went stale, so
 * `resolveMemoryRoomScene` returned null for both authored rooms and not
 * one test noticed — the catalog fallback is a legal state, so CI stayed green
 * while no learner saw a dot. Now an unrecognised revision degrades to the
 * newest authored decode for that path and says so through `plateAlignment`,
 * which is a claim someone can see and correct.
 */
export function resolveMemoryRoomScene(
  assetPath: string,
  assetKey?: string,
): MemoryRoomSceneSpec | null {
  // This published repaint has its own measured v2 sentence. The older scene's
  // queen/thread dots point at objects this image does not depict.
  if (assetPath === N_QUEENS && assetKey === N_QUEENS_V2_PLATE_KEY) return null;
  const revisions = AUTHORED_MEMORY_ROOM_REVISIONS[assetPath];
  if (!revisions) return null;
  if (assetKey && revisions[assetKey]) {
    return { ...revisions[assetKey]!, plateAlignment: 'aligned' };
  }
  const current = CURRENT_AUTHORED_MEMORY_ROOM_SCENES[assetPath];
  return current ? { ...current, plateAlignment: 'legacy' } : null;
}

export function buildMemoryRoomSceneSpec(
  base: MemoryRoomSceneBase,
  /**
   * The v2.0 room sentence for this problem, once its shard has loaded. It
   * covers every catalogued problem, so it beats the catalog fallback — but a
   * hand-written decode pinned to THIS exact plate revision beats both, because
   * someone verified those coordinates against this painting.
   */
  authoredSpec?: MemoryRoomSceneSpec | null,
): MemoryRoomSceneSpec {
  const pinned = resolveMemoryRoomScene(base.assetPath, base.assetKey);
  const decode = pinned?.plateAlignment === 'aligned' ? pinned : (authoredSpec ?? pinned);
  if (!decode) {
    return {
      ...base,
      grammar: 'v1.10',
      verification: 'catalog',
      status: 'needs-review',
      plateAlignment: 'unknown',
      characters: [],
      facts: catalogFacts(base),
      hotspots: [],
    };
  }
  const scene: MemoryRoomSceneSpec = {
    ...decode,
    ...base,
    ...(decode.route ? { route: decode.route } : {}),
    roomName: decode.roomName,
    encoding: decode.encoding,
    grammar: decode.grammar,
    verification: decode.verification,
    status: decode.status,
    plateAlignment: decode.plateAlignment ?? 'legacy',
    ...(decode.turn ? { turn: decode.turn } : {}),
    characters: decode.characters,
    facts: decode.facts,
    hotspots: decode.hotspots,
  };
  return decode.probe ? { ...scene, probe: decode.probe } : scene;
}

export function validateMemoryRoomSceneSpec(spec: MemoryRoomSceneSpec): readonly string[] {
  const errors: string[] = [];
  const facts = new Set(spec.facts.map((fact) => fact.id));
  const characters = new Set(spec.characters.map((character) => character.id));
  const hotspotIds = new Set<string>();
  for (const hotspot of spec.hotspots) {
    if (hotspotIds.has(hotspot.id)) errors.push(`duplicate hotspot id: ${hotspot.id}`);
    hotspotIds.add(hotspot.id);
    if (hotspot.x < 0 || hotspot.x > 100 || hotspot.y < 0 || hotspot.y > 100) {
      errors.push(`hotspot outside plate: ${hotspot.id}`);
    }
    if (hotspot.factId && !facts.has(hotspot.factId)) {
      errors.push(`unknown fact for hotspot ${hotspot.id}: ${hotspot.factId}`);
    }
    if (hotspot.characterId && !characters.has(hotspot.characterId)) {
      errors.push(`unknown character for hotspot ${hotspot.id}: ${hotspot.characterId}`);
    }
  }
  return errors;
}

for (const revisions of Object.values(AUTHORED_MEMORY_ROOM_REVISIONS)) {
  for (const scene of Object.values(revisions)) {
    const errors = validateMemoryRoomSceneSpec(scene);
    if (errors.length)
      throw new Error(`Invalid memory-room decode ${scene.assetPath}: ${errors.join('; ')}`);
  }
}

export const AUTHORED_MEMORY_ROOM_ASSET_PATHS = Object.freeze(
  Object.keys(CURRENT_AUTHORED_MEMORY_ROOM_SCENES),
);
