import type { MemoryRoomSceneSpec } from './types';

export type MemoryRoomPlacementOverlay = Readonly<{
  /** Operator-placed coordinates, keyed by the fact id each dot points at. */
  placements: Readonly<Record<string, { x: number; y: number }>>;
  /**
   * The operator's own verdict that this painting was rendered from this spec.
   *
   * Deliberately NOT inferred from "every dot has been placed". Placing dots
   * says where things are in the picture; `plateAligned` says the picture is
   * the one the sentence describes. An operator can mark every cue on a plate
   * from the previous grammar generation — that is a useful thing to do, and it
   * does not make the plate aligned. Inferring one from the other put a green
   * "photo verified" badge on rooms nobody had verified.
   */
  plateAligned: boolean;
}>;

/**
 * The coordinate an operator stored for this cue, if any.
 *
 * Placements are keyed by fact id. Hand-authored rooms often use a different
 * hotspot id (`id: 'room'`, `factId: 'setting'`), so fact id is tried first
 * and the hotspot id is only a fallback for older rows that keyed on it.
 */
export function authoredPlacementFor<T>(
  placements: Readonly<Record<string, T>>,
  hotspot: Readonly<{ id: string; factId?: string }>,
): T | undefined {
  const keys =
    hotspot.factId && hotspot.factId !== hotspot.id
      ? [hotspot.factId, hotspot.id]
      : [hotspot.factId ?? hotspot.id];
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(placements, key)) return placements[key];
  }
  return undefined;
}

function withOperatorAlignment(
  spec: MemoryRoomSceneSpec,
  overlay: MemoryRoomPlacementOverlay,
): MemoryRoomSceneSpec {
  if (overlay.plateAligned) return { ...spec, plateAlignment: 'aligned' as const };
  return demoteRegistryAligned(spec, overlay);
}

/** Operator said the plate does not match; do not leave a registry `aligned` badge. */
function demoteRegistryAligned(
  spec: MemoryRoomSceneSpec,
  overlay: MemoryRoomPlacementOverlay,
): MemoryRoomSceneSpec {
  return overlay.plateAligned === false && spec.plateAlignment === 'aligned'
    ? { ...spec, plateAlignment: 'unknown' }
    : spec;
}

/**
 * Replace derived dots with operator-placed ones.
 *
 * Placements arrive keyed by fact id, so an operator can pin the three that
 * matter on a given plate and leave the rest derived; a placement naming a fact
 * the spec does not have is dropped rather than drawn at a coordinate with no
 * meaning behind it.
 */
export function applyAuthoredHotspots(
  spec: MemoryRoomSceneSpec,
  overlay: MemoryRoomPlacementOverlay | undefined,
): MemoryRoomSceneSpec {
  if (!overlay) return spec;
  const placements = overlay.placements;
  if (!placements || !Object.keys(placements).length) {
    return demoteRegistryAligned(spec, overlay);
  }

  let changed = false;
  const hotspots = spec.hotspots.map((hotspot) => {
    const placed = authoredPlacementFor(placements, hotspot);
    if (!placed) return hotspot;
    changed = true;
    return { ...hotspot, x: placed.x, y: placed.y, placement: 'authored' as const };
  });
  if (!changed) {
    return demoteRegistryAligned(spec, overlay);
  }

  return withOperatorAlignment({ ...spec, hotspots }, overlay);
}
