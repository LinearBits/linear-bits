/**
 * Dot coordinates read off the paintings themselves.
 *
 * The grammar can say where a cue BELONGS in a room rendered to spec (§9), and
 * that is what {@link specDecode}'s zone table encodes. It cannot say where a
 * given render actually put it, and the two are not the same thing: on a plate
 * whose anchor stands right of centre and whose data sits low-left, the §9 dots
 * land on empty rug and blank wall. A dot that names a jar and points at the
 * floor is worse than no dot — it reads as authoritative.
 *
 * So the measured plates were looked at and their cues pinned against the
 * picture, keyed by the IMMUTABLE published asset key (path + content hash).
 * A re-render publishes a new key, misses this table, and falls back to the
 * derived zones — stale coordinates never survive a repaint.
 *
 * Each entry is `[x, y]`, or `[x, y, 0]` when the cue's own object is not in
 * that render and the pin sits on the nearest visible stand-in — see
 * {@link MemoryRoomHotspot.standIn}.
 *
 * Operator placements from the annotation mirror still win over these: someone
 * who opened the dot editor on one plate has the last word (see
 * {@link applyAuthoredHotspots}).
 */
import PLATE_PLACEMENTS from '@/content/memoryRoomPlatePlacements.json';
import type { MemoryRoomSceneSpec } from './types';
import { authoredPlacementFor } from './hotspotPlacement';

type PlacementTable = Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;

const TABLE = PLATE_PLACEMENTS as PlacementTable;

function measuredPlacements(
  assetKey: string | undefined,
): Readonly<Record<string, readonly number[]>> | undefined {
  if (!assetKey || !Object.prototype.hasOwnProperty.call(TABLE, assetKey)) return undefined;
  return TABLE[assetKey];
}

/**
 * Move every dot this plate has a measurement for onto the thing it names.
 *
 * Cue by cue, not all-or-nothing: a spec that grew a cue after the plate was
 * measured keeps its derived dot for that one and its measured dots for the
 * rest, which is a better room than throwing the measurements away. A
 * measurement for a cue the spec no longer has is dropped — there is nothing
 * for it to point at.
 */
export function applyMeasuredHotspots(
  spec: MemoryRoomSceneSpec,
  assetKey: string | undefined,
): MemoryRoomSceneSpec {
  const placements = measuredPlacements(assetKey);
  if (!placements) return spec;

  let changed = false;
  const hotspots = spec.hotspots.map((hotspot) => {
    const placed = authoredPlacementFor(placements, hotspot);
    const x = placed?.[0];
    const y = placed?.[1];
    // Out-of-plate coordinates are dropped rather than clamped: a dot pinned to
    // the frame edge still looks like a reading of something.
    if (
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      x > 100 ||
      y < 0 ||
      y > 100
    ) {
      return hotspot;
    }
    changed = true;
    // A trailing 0 marks a cue whose own object is absent from this render:
    // the coordinate is still a reading of the plate, but of a stand-in.
    const standIn = placed?.[2] === 0;
    return {
      ...hotspot,
      x,
      y,
      placement: 'measured' as const,
      ...(standIn ? { standIn: true } : {}),
    };
  });

  return changed ? { ...spec, hotspots } : spec;
}
