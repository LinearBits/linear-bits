import type { MemoryRoomSceneBase, MemoryRoomSceneFact, MemoryRoomSceneSpec } from './types';
import {
  ALIEN_DICTIONARY_VISUAL_CUE_DECODE,
  ALIEN_DICTIONARY_VISUAL_CUE_KEY,
  ALIEN_DICTIONARY_VISUAL_CUE_PATH,
} from './alienDictionaryRoomDecode';
import { CURRENT_AUTHORED_MEMORY_ROOM_SCENES } from './authoredRoomSceneCurrent';
import {
  INTERVAL_SCHEDULING,
  INTERVAL_SCHEDULING_CURRENT_KEY,
  INTERVAL_SCHEDULING_LEGACY_KEY,
  LEGACY_AUTHORED_MEMORY_ROOM_SCENES,
  N_QUEENS,
  N_QUEENS_CURRENT_KEY,
  N_QUEENS_LEGACY_KEY,
  N_QUEENS_V2_PLATE_KEY,
} from './authoredRoomSceneLegacy';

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
