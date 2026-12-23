/**
 * A depth room's v3.1 spec in `linear-memory-language/docs/memory-room-specs`
 * is the source of truth for its publication state and its causal-inference
 * chain (Visual Paradox → Constraint Question → Invariant Rule → Code Mapping).
 * `localDepthRoomSpecs.generated.ts` indexes every current spec by room id, spec
 * filename and preview plate; the depth-room lookup lays the matching spec over
 * each room it serves, and the export refuses a room whose spec is missing.
 */
import type {
  MemoryRoomEdgeCaseProbe,
  MemoryRoomExtraInference,
  MemoryRoomRecallProbeItem,
  MemoryRoomSceneSpec,
  MemoryRoomWorkedTrace,
} from './decoder/types';
import { plateStem, type DepthSceneOverlay } from './depthRoomTypes';
import { DEPTH_ROOM_SPEC_INDEX } from './localDepthRoomSpecs.generated';

type DepthRoomPublicationState = NonNullable<MemoryRoomSceneSpec['publicationState']>;

export type DepthRoomSpecRecord = Readonly<{
  publication: DepthRoomPublicationState;
  temporal_mode: NonNullable<MemoryRoomSceneSpec['temporal_mode']>;
  style_mode: NonNullable<MemoryRoomSceneSpec['style_mode']>;
  causal_inference: NonNullable<MemoryRoomSceneSpec['causal_inference']>;
  worked_trace?: MemoryRoomWorkedTrace;
  extra_inferences?: readonly MemoryRoomExtraInference[];
  edge_case_probes?: readonly MemoryRoomEdgeCaseProbe[];
  recall_probe?: readonly MemoryRoomRecallProbeItem[];
}>;

export type DepthRoomSpecIndex = Readonly<{
  /** Spec filename (without `.md`) → the fields a served room carries. */
  specs: Readonly<Record<string, DepthRoomSpecRecord>>;
  /** `id:<room id or spec filename>` and `plate:<preview file stem>` → spec filename. */
  keys: Readonly<Record<string, string>>;
}>;

/** The spec a served room answers to: its own id first, then the plate it shows. */
export function depthRoomSpecFor(
  room: Readonly<{ id: string; imageLogicalPath?: string }>,
  index: DepthRoomSpecIndex = DEPTH_ROOM_SPEC_INDEX,
): Readonly<{ name: string; spec: DepthRoomSpecRecord }> | null {
  const name =
    index.keys[`id:${room.id}`] ??
    (room.imageLogicalPath ? index.keys[`plate:${plateStem(room.imageLogicalPath)}`] : undefined);
  const spec = name ? index.specs[name] : undefined;
  return name && spec ? { name, spec } : null;
}

/**
 * The overlay a served room lays, with its spec's chain and publication state.
 * Only a `published` spec keeps the authored "verified"/"aligned" claims; a
 * `test` spec serves the room as unreviewed, and a room without a spec makes
 * no claim at all.
 */
export function withDepthRoomSpec(
  overlay: DepthSceneOverlay,
  room: Readonly<{ id: string; imageLogicalPath?: string }>,
  index: DepthRoomSpecIndex = DEPTH_ROOM_SPEC_INDEX,
): DepthSceneOverlay {
  const match = depthRoomSpecFor(room, index);
  if (!match) return { ...overlay, status: 'needs-review', plateAlignment: 'unknown' };
  const {
    publication,
    temporal_mode,
    style_mode,
    causal_inference,
    worked_trace,
    extra_inferences,
    edge_case_probes,
    recall_probe,
  } = match.spec;
  return {
    ...overlay,
    publicationState: publication,
    temporal_mode,
    style_mode,
    causal_inference,
    ...(worked_trace ? { worked_trace } : {}),
    ...(extra_inferences?.length ? { extra_inferences } : {}),
    ...(edge_case_probes?.length ? { edge_case_probes } : {}),
    ...(recall_probe?.length ? { recall_probe } : {}),
    ...(publication === 'published' ? {} : { status: 'needs-review', plateAlignment: 'unknown' }),
  };
}
