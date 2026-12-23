import type { PublishedProblemRoomMetadata } from '@/lib/memory/publishedProblemRoomMetadata';
import {
  MEMORY_ROOM_CHARACTER_IDS,
  type MemoryRoomCharacterId,
} from '@/lib/memory/memoryRoomCharacters';

export { MEMORY_ROOM_CHARACTER_IDS, type MemoryRoomCharacterId };
export type MemoryRoomCharacterRole =
  'anchor' | 'co-anchor' | 'support' | 'witness' | 'off-frame-light';

export type MemoryRoomSceneCharacter = Readonly<{
  id: MemoryRoomCharacterId;
  role: MemoryRoomCharacterRole;
  mode: string;
  action: string;
  face?: string;
  /**
   * The beacon this person is PERFORMING, and what it means.
   *
   * Grammar v2.0 inverted ownership: a technique belongs to the beacon, never
   * to the human carrying it, so the answer to "what does this person mean" is
   * the beacon — the cast choice is a retrieval aid and nothing more. Absent on
   * v1.x specs, where the human was the cue.
   */
  beaconId?: string;
  beaconName?: string;
  beaconMeaning?: string;
}>;

export type MemoryRoomGrammarSlot =
  | 'setting'
  | 'anchor'
  | 'support'
  | 'witness'
  | 'data'
  | 'modifier'
  | 'prop'
  | 'rug'
  | 'turn'
  | 'oddity'
  | 'tone'
  | 'climb'
  | 'trap'
  | 'null'
  | 'route'
  | 'locus';

export type MemoryRoomSceneFact = Readonly<{
  id: string;
  slot: MemoryRoomGrammarSlot;
  label: string;
  value: string;
  detail?: string;
  /**
   * The code this cue infers, as the lexicon states it — a beacon's or prop's
   * `infers` line, the climb's worst case, the setting's structure. Shown when
   * the cue is hovered so the room reads back into the solution.
   */
  code?: string;
  /** Lexicon id behind the cue (beacon or prop), when one is bound. */
  cueId?: string;
}>;

/**
 * Where a dot's coordinates came from.
 *
 * - `authored` — someone looked at THIS plate and put the dot on the thing it
 *   names. Trustworthy; drawn solid.
 * - `measured` — read off this exact plate revision by the placement pass and
 *   committed with the content hash it was read against, so a re-render drops
 *   back to `derived` rather than inheriting coordinates for a picture nobody
 *   is looking at any more. Same standing as `authored` for drawing purposes;
 *   kept apart because one is a person's verdict and one is a pass's.
 * - `derived` — placed from the grammar's own composition law (§9: anchor at
 *   the focal point, rug on the floor, climb picture small on the wall, the
 *   boarded door on the flanking wall at the near edge). Right for a plate
 *   rendered to spec, a good guess otherwise; drawn hollow and labelled so no
 *   one mistakes a guess for a reading.
 */
export type MemoryRoomHotspotOrigin = 'authored' | 'measured' | 'derived';

export type MemoryRoomHotspot = Readonly<{
  id: string;
  label: string;
  /** Percentage across the authored plate, from 0 through 100. */
  x: number;
  /** Percentage down the authored plate, from 0 through 100. */
  y: number;
  detail: string;
  characterId?: MemoryRoomCharacterId;
  factId?: string;
  placement?: MemoryRoomHotspotOrigin;
  /**
   * The dot was read off this plate, but the thing the cue names is not in the
   * render — it sits on the nearest visible stand-in instead.
   *
   * A separate flag from `placement` because the two answer different
   * questions: `measured` says where the coordinate came from, this says
   * whether what it landed on is the cue's own object. Silently passing a
   * stand-in off as the object is the failure this whole placement layer
   * exists to end.
   */
  standIn?: boolean;
  /** Mirrors the fact's `code` so a dot can show it without a second lookup. */
  code?: string;
}>;

export type MemoryRoomProbe = Readonly<{
  room: string;
  who: string;
  impossible: string;
  means: string;
  identity?: string;
}>;

export type MemoryRoomWorkedTrace = Readonly<{
  input: string;
  three_stages: readonly string[];
}>;

export type MemoryRoomExtraInference = Readonly<{
  id: string;
  question: string;
  visual_cue: string;
  rule: string;
  bug_prevented: string;
}>;

export type MemoryRoomEdgeCaseProbe = Readonly<{
  case: string;
  trace: string;
  lesson: string;
}>;

export type MemoryRoomRecallProbeItem = Readonly<{
  q: string;
  a: string;
}>;

export type MemoryRoomSceneSpec = Readonly<{
  key: string;
  assetPath: string;
  /** Immutable published catalog key, including the content hash when available. */
  assetKey?: string;
  title: string;
  roomName: string;
  kindLabel: string;
  encoding: string;
  route?: string;
  variantLabel?: string;
  ordinal?: number;
  total?: number;
  difficulty?: string;
  hasMotion?: boolean;
  imageWidth?: number | null;
  imageHeight?: number | null;
  /** Semantic metadata shipped with the published room selection. */
  metadata?: PublishedProblemRoomMetadata;
  /** Language used by authored code cues; solution excerpts use the selected variant. */
  cueCodeLanguage?: string;
  /**
   * Which generation of the grammar this spec encodes against. v1.10 specs are
   * hand-written against a specific published plate; v2.0 specs come from the
   * asset workstation and cover every catalogued problem.
   */
  grammar: 'v1.10' | 'v2.0' | 'v3.1';
  verification: 'authored' | 'catalog';
  status: 'verified' | 'needs-review';
  /**
   * How well the published painting matches this spec. `legacy` means the
   * explanation is right about the problem's room but the picture on screen is
   * an older render of it — the panel says so rather than pretending.
   */
  plateAlignment?: 'aligned' | 'legacy' | 'unknown';
  /**
   * The `publication_state` of the v3.1 spec a served depth room answers to.
   * Only `published` may be claimed as verified; a `test` room is served as
   * unreviewed. Absent on rooms that do not come from a v3.1 spec.
   */
  publicationState?: 'published' | 'test';
  temporal_mode?:
    'three-zone-depth' | 'before-after-echo' | 'kinetic-vector' | 'continuous-narrative';
  style_mode?: 'hybrid-lore' | 'surreal-mnemonic' | 'grounded-physical' | 'dual-layer-posture';
  causal_inference?: Readonly<{
    visual_paradox: string;
    constraint_question: string;
    invariant_rule: string;
    code_mapping: string;
    counterfactual: Readonly<{ scenario: string; consequence: string }>;
  }>;
  worked_trace?: MemoryRoomWorkedTrace;
  extra_inferences?: readonly MemoryRoomExtraInference[];
  edge_case_probes?: readonly MemoryRoomEdgeCaseProbe[];
  recall_probe?: readonly MemoryRoomRecallProbeItem[];
  visible_motion?: string;
  sensory_tells?: readonly [string, string];
  event_effects?: readonly [];
  /** The five-word turn: the solution's insight in one breath (§8). */
  turn?: string;
  characters: readonly MemoryRoomSceneCharacter[];
  facts: readonly MemoryRoomSceneFact[];
  hotspots: readonly MemoryRoomHotspot[];
  probe?: MemoryRoomProbe;
}>;

export type MemoryRoomSceneBase = Readonly<
  Pick<MemoryRoomSceneSpec, 'key' | 'assetPath' | 'title' | 'roomName' | 'kindLabel' | 'encoding'> &
    Partial<
      Pick<
        MemoryRoomSceneSpec,
        | 'assetKey'
        | 'route'
        | 'variantLabel'
        | 'ordinal'
        | 'total'
        | 'difficulty'
        | 'hasMotion'
        | 'imageWidth'
        | 'imageHeight'
        | 'metadata'
      >
    >
>;
