import { MEMORY_ROOM_CLIMB_RUNS, memoryRoomClimbKey } from '@/lib/memory/roomSpec';

/** Structural slice of `MemoryLanguageShowcase` required to derive cipher art keys. */
export interface CipherArtShowcaseInput {
  readonly beacons: readonly { readonly id: string }[];
  readonly states: readonly { readonly event: string }[];
  readonly modifiers: readonly { readonly name: string }[];
  readonly settings: readonly { readonly structure: string }[];
  readonly props: readonly { readonly id: string }[];
  readonly tones: readonly { readonly register: string }[];
  readonly difficulties: readonly { readonly difficulty: string }[];
  readonly climbs: readonly { readonly complexity: string }[];
  readonly inferences: readonly { readonly id: string }[];
}

/**
 * The one place that says how a cipher entry is named in the art manifest.
 *
 * The showcase manifest is derived from the grammar doc, so most of its rows
 * have no stable id — a setting is "Array / list", a climb is "O(n²)", a body
 * state is "Comparison — midpoint". Art has to be keyed by something that
 * survives a rewording of a cue but not a change of identity, so each kind
 * picks the most durable handle it has: the asset id where one exists, the
 * workstation's setting id for a structure, the climb bucket for a
 * complexity, and a slug of the name for the rest.
 *
 * Used by the build script (to know which keys MUST have a crop) and by the
 * page (to look the art up), so neither can drift from the other.
 */
export type CipherArtKind =
  | 'beacon'
  | 'prop'
  | 'setting'
  | 'state'
  | 'modifier'
  | 'tone'
  | 'difficulty'
  | 'climb'
  | 'inference';

export function cipherSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Grammar §5 structure → workstation setting id (`assets/settings/<id>`). */
export const SETTING_ART_IDS: Readonly<Record<string, string>> = {
  'Array / list': 'pantry-run',
  String: 'compositor-bench',
  'Hash map / set': 'key-cabinet',
  Stack: 'plate-tower',
  Queue: 'ticket-hallway',
  'Linked list': 'chain-workshop',
  Tree: 'stairwell-landing',
  Graph: 'detective-corkboard',
  Maze: 'partition-maze',
  'Grid / matrix': 'tiled-floor',
  Heap: 'trophy-shelf',
  Trie: 'nesting-drawers',
  'Intervals / ranges': 'hotel-booking-board',
  Stream: 'conveyor-slot',
  'Recursion / call stack': 'gear-machine',
  'Weighted graph / shortest path': 'lantern-corridors',
  'Range query / segment tree': 'breaker-panel',
  'Design / system': 'workshop-bench',
  'Topological sort (mandated analogy)': 'bike-stand',
};

export function settingArtId(structure: string): string {
  return SETTING_ART_IDS[structure.trim()] ?? cipherSlug(structure);
}

/** `O(n²)` and `O(n)` slug to the same string, so climbs key on the bucket's run name. */
export function climbArtId(complexity: string): string {
  return MEMORY_ROOM_CLIMB_RUNS[memoryRoomClimbKey(complexity)];
}

export const cipherArtKey = {
  beacon: (id: string) => `beacon/${id}`,
  prop: (id: string) => `prop/${id}`,
  setting: (structure: string) => `setting/${settingArtId(structure)}`,
  state: (event: string) => `state/${cipherSlug(event)}`,
  modifier: (name: string) => `modifier/${cipherSlug(name)}`,
  tone: (register: string) => `tone/${cipherSlug(register)}`,
  difficulty: (difficulty: string) => `difficulty/${cipherSlug(difficulty)}`,
  climb: (complexity: string) => `climb/${climbArtId(complexity)}`,
  inference: (id: string) => `inference/${id}`,
} as const;

/** Every key the public cipher renders, in page order. */
export function cipherArtKeysFor(
  showcase: CipherArtShowcaseInput,
): { key: string; kind: CipherArtKind }[] {
  return [
    ...showcase.beacons.map((b) => ({ key: cipherArtKey.beacon(b.id), kind: 'beacon' as const })),
    ...showcase.states.map((s) => ({ key: cipherArtKey.state(s.event), kind: 'state' as const })),
    ...showcase.modifiers.map((m) => ({
      key: cipherArtKey.modifier(m.name),
      kind: 'modifier' as const,
    })),
    ...showcase.settings.map((s) => ({
      key: cipherArtKey.setting(s.structure),
      kind: 'setting' as const,
    })),
    ...showcase.props.map((p) => ({ key: cipherArtKey.prop(p.id), kind: 'prop' as const })),
    ...showcase.tones.map((t) => ({ key: cipherArtKey.tone(t.register), kind: 'tone' as const })),
    ...showcase.difficulties.map((d) => ({
      key: cipherArtKey.difficulty(d.difficulty),
      kind: 'difficulty' as const,
    })),
    ...showcase.climbs.map((c) => ({
      key: cipherArtKey.climb(c.complexity),
      kind: 'climb' as const,
    })),
    ...showcase.inferences.map((rule) => ({
      key: cipherArtKey.inference(rule.id),
      kind: 'inference' as const,
    })),
  ];
}
