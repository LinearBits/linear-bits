/**
 * Turns an authored room sentence into the decoder's scene spec — the facts the
 * side panel reads, the cast it names, and the dots it draws over the plate.
 *
 * Scene content comes from the workstation. Historical plates with different
 * examples have revision-specific facts; measured coordinates for each image
 * replace the grammar's fallback zones.
 */
import VARIANT_FACTS from '@/content/memoryRoomVariantFacts.json';
import ALTERNATE_METHODS from '@/content/memoryRoomAlternateMethods.json';
import { pullMemoryRoom } from '@/platform/api/memoryRoomsApi';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { MemoryRoomReferencedLexicon, MemoryRoomSpec } from '@/lib/memory/roomSpec';
import { applyMeasuredHotspots } from './platePlacements';
import { castId, type LexiconLookup } from './specDecodeCodeCues';
import { buildFacts, type FactDraft } from './specDecodeFacts';
import type {
  MemoryRoomCharacterId,
  MemoryRoomHotspot,
  MemoryRoomSceneBase,
  MemoryRoomSceneCharacter,
  MemoryRoomSceneSpec,
} from './types';

function lexiconLookup(lexicon?: MemoryRoomReferencedLexicon): LexiconLookup {
  return {
    settings: new Map(lexicon?.settings.map((entry) => [entry.id, entry]) ?? []),
    beacons: new Map(lexicon?.beacons.map((entry) => [entry.id, entry]) ?? []),
    props: new Map(lexicon?.props.map((entry) => [entry.id, entry]) ?? []),
    characters: new Map(lexicon?.characters.map((entry) => [entry.id, entry]) ?? []),
  };
}

function buildCharacters(spec: MemoryRoomSpec, lexicon: LexiconLookup): MemoryRoomSceneCharacter[] {
  const characters: MemoryRoomSceneCharacter[] = [];
  const seen = new Set<MemoryRoomCharacterId>();

  const push = (
    rawId: string | null | undefined,
    role: MemoryRoomSceneCharacter['role'],
    action: string,
    face: string | null,
    beaconId: string | null,
  ) => {
    const id = castId(rawId);
    // Duplicates are real: a human can perform the anchor and appear in `cast`.
    // First mention wins, because roles are pushed in significance order.
    if (!id || seen.has(id)) return;
    seen.add(id);
    const beacon = beaconId ? lexicon.beacons.get(beaconId) : undefined;
    characters.push({
      id,
      role,
      mode:
        beacon?.name ??
        (rawId && lexicon.characters.get(rawId)?.kind === 'owner'
          ? 'Owner — performs himself'
          : 'In frame'),
      action,
      ...(face ? { face } : {}),
      ...(beaconId ? { beaconId } : {}),
      ...(beacon?.name ? { beaconName: beacon.name } : {}),
      ...(beacon?.meaning ? { beaconMeaning: beacon.meaning } : {}),
    });
  };

  const anchorRole: MemoryRoomSceneCharacter['role'] =
    spec.anchor.performers.length > 1 ? 'co-anchor' : 'anchor';
  if (spec.anchor.owner) {
    push(spec.anchor.owner, 'anchor', spec.anchor.action, spec.anchor.face, null);
  }
  for (const performer of spec.anchor.performers) {
    push(performer, anchorRole, spec.anchor.action, spec.anchor.face, spec.anchor.beacon);
  }
  for (const support of spec.support) {
    push(support.owner, 'support', support.doing, support.face, null);
    for (const performer of support.performers) {
      push(performer, 'support', support.doing, support.face, support.beacon);
    }
  }
  if (spec.witness) {
    // A witness carries the room's reaction. They are not performing a beacon,
    // so they must not inherit the cast member's own technique.
    push(spec.witness.human, 'witness', spec.witness.doing, spec.witness.face, null);
  }
  for (const person of spec.cast) {
    push(person, 'support', 'In frame', null, null);
  }
  return characters;
}

function buildHotspots(facts: readonly FactDraft[]): MemoryRoomHotspot[] {
  return facts.flatMap((fact) => {
    if (!fact.hotspot) return [];
    return [
      {
        id: fact.id,
        label: fact.hotspot.label,
        x: fact.hotspot.x,
        y: fact.hotspot.y,
        detail: fact.detail ? `${fact.value} — ${fact.detail}` : fact.value,
        factId: fact.id,
        ...(fact.code ? { code: fact.code } : {}),
        ...(fact.hotspot.characterId ? { characterId: fact.hotspot.characterId } : {}),
        placement: 'derived' as const,
      },
    ];
  });
}

/**
 * Build the decoder spec for an authored room.
 *
 * `plateAlignment` is the caller's to decide: only the manifest knows whether
 * the painting on screen was rendered from this sentence, and the honest answer
 * today is `legacy` for every published plate.
 */
export function memoryRoomSceneSpecFromRoomSpec(
  spec: MemoryRoomSpec,
  base: MemoryRoomSceneBase,
  plateAlignment: NonNullable<MemoryRoomSceneSpec['plateAlignment']> = 'legacy',
  referencedLexicon?: MemoryRoomReferencedLexicon,
): MemoryRoomSceneSpec {
  const lexicon = lexiconLookup(referencedLexicon);
  const variant = (VARIANT_FACTS as Record<string, { data?: string; oddity?: string }>)[
    base.assetKey ?? ''
  ];
  const alternate = (
    ALTERNATE_METHODS as Record<
      string,
      {
        name: string;
        structure: string;
        data: string;
        oddity: string;
        turn: string;
        code: string;
        trap: string;
        complexity: string;
      }
    >
  )[base.assetPath];
  const drafts = buildFacts(spec, lexicon).map((fact) => {
    if (alternate) {
      switch (fact.id) {
        case 'anchor':
          return {
            ...fact,
            value: alternate.structure,
            detail: alternate.name,
            code: alternate.code,
            ...(fact.hotspot ? { hotspot: { ...fact.hotspot, label: alternate.name } } : {}),
          };
        case 'data':
          return { ...fact, value: alternate.data };
        case 'oddity':
          return { ...fact, value: alternate.oddity };
        case 'turn':
          return {
            ...fact,
            value: alternate.turn,
            detail: alternate.code,
            code: alternate.code,
            ...(fact.hotspot ? { hotspot: { ...fact.hotspot, label: alternate.turn } } : {}),
          };
        case 'climb':
          return {
            ...fact,
            value: alternate.complexity,
            detail: alternate.complexity,
            code: alternate.complexity,
            ...(fact.hotspot
              ? { hotspot: { ...fact.hotspot, label: `Climb — ${alternate.complexity}` } }
              : {}),
          };
        case 'trap':
          return { ...fact, value: alternate.trap, code: `do not: ${alternate.trap}` };
      }
    }
    const value =
      fact.id === 'data' ? variant?.data : fact.id === 'oddity' ? variant?.oddity : null;
    return value
      ? { ...fact, value, detail: 'This historical painting uses a different example.' }
      : fact;
  });
  const setting = lexicon.settings.get(spec.setting);
  const scene: MemoryRoomSceneSpec = {
    ...base,
    ...(alternate ? { variantLabel: alternate.name } : {}),
    roomName: setting?.name ?? base.roomName,
    encoding: alternate?.turn ?? spec.turn,
    turn: alternate?.turn ?? spec.turn,
    grammar: 'v2.0',
    cueCodeLanguage: 'python',
    verification: 'authored',
    // "Verified" here means the SPEC is authored and complete, which is what
    // the panel renders. Whether the dots have been checked against this exact
    // painting is `plateAlignment`, and the two are not the same claim.
    status: 'verified',
    plateAlignment,
    characters: buildCharacters(spec, lexicon),
    facts: drafts.map(({ hotspot: _hotspot, ...fact }) => fact),
    hotspots: buildHotspots(drafts),
    probe: alternate
      ? { ...spec.probe, impossible: alternate.oddity, means: alternate.code }
      : variant?.oddity
        ? { ...spec.probe, impossible: variant.oddity }
        : spec.probe,
  };
  // Zones first, then the plate. A cue measured against THIS published render
  // beats the composition law that guessed where it would be.
  return applyMeasuredHotspots(scene, base.assetKey);
}

/**
 * Decode a problem's room in one call, from its id.
 *
 * This is the entry point every surface should reach for, and it exists to keep
 * the spec index, the lexicon and this module OUT of the studio's static
 * closure. `useMemoryRoomSceneSpec` dynamic-imports it, so the ~32 KB gzip of
 * room vocabulary is fetched when a learner opens a room — not when they open
 * the workspace.
 */
export async function decodeMemoryRoom(
  itemId: string,
  pluginId: string | undefined,
  base: MemoryRoomSceneBase,
  plateAlignment: NonNullable<MemoryRoomSceneSpec['plateAlignment']> = 'legacy',
  runtime: AppRuntime,
): Promise<MemoryRoomSceneSpec | null> {
  let result = await pullMemoryRoom(itemId, undefined, runtime);
  if (!result.ok && result.status === 404 && pluginId && pluginId !== itemId) {
    result = await pullMemoryRoom(pluginId, undefined, runtime);
  }
  if (!result.ok || !result.data) return null;
  return memoryRoomSceneSpecFromRoomSpec(
    result.data.spec,
    base,
    plateAlignment,
    result.data.referencedLexicon,
  );
}
