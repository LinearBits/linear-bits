/**
 * Generates the Memory Room spec modules from the asset workstation.
 *
 * The workstation (`catalog/designed`) is where a room is DESIGNED:
 * `problems/rooms.json` holds one room sentence per catalogued problem in the
 * v2.0 grammar, and `assets/asset-index.json` holds the lexicon those sentences
 * are written in. Neither ships to a browser as-is — rooms.json is 1 MB of
 * pretty-printed JSON, 18% of it encoder rationale no reader wants — so this
 * bakes three products:
 *
 *   memoryRoomSpecIdentities.ts  ids and aliases only, safe for public-shell
 *                                 room counts without exposing authored clues.
 *   memoryRoomPublicCast.ts      names and roles for the public painting footer,
 *                                 without loading authored solutions or clues.
 *   memoryRoomSpecIndex.ts        summaries for all 381, statically imported:
 *                                 enough to list, filter, group and COMPARE
 *                                 rooms without loading a single sentence.
 *   memoryRoomSpecs/<setting>.ts  the full sentences, one lazy shard per
 *                                 setting — the access pattern is "this room
 *                                 and its siblings", and siblings share a
 *                                 setting, so a shard is one fetch for a whole
 *                                 family instead of 200 KB gzip for all of them.
 *   memoryRoomLexicon.ts          what each setting / beacon / prop MEANS. A dot
 *                                 labelled `high-water-peg` says nothing on its
 *                                 own; the lexicon is what makes it readable.
 *
 * The workstation is a sibling checkout, not part of this repo, so `--check`
 * degrades to a notice when it is absent rather than failing a build that has
 * no way to succeed. The generated index records a digest of its inputs, so a
 * machine that DOES have the workstation still catches drift.
 *
 * Run `npm run build-memory-room-specs` after editing `problems/rooms.json`
 * (and re-running the workstation's own validate + assemble tools).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { canonicalProblemDifficulty } from '@/content/difficultyLevel';
import { parseMemoryRoomInferences } from '@/lib/memory/roomInferences';
import type { MemoryRoomInference } from '@/lib/memory/roomSpec';
import {
  memoryLanguagePath,
  requireMemoryLanguage,
  skipWithoutMemoryLanguage,
} from '../lib/memoryLanguage.mjs';
import {
  memoryRoomClimbKey,
  memoryRoomPerformers,
  memoryRoomRug,
  normalizeMemoryRoomModifier,
  MEMORY_ROOM_REGISTERS,
} from '@/lib/memory/roomSpec';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = resolve(HERE, '../..');
const OUT_DIR = join(LEARN_ROOT, 'src', 'content', '_generated');
const SHARD_DIR = join(OUT_DIR, 'memoryRoomSpecs');

/**
 * Where the asset workstation is checked out. Overridable because the default
 * assumes the whole `linearbits` tree is cloned side by side.
 */
const WORKSTATION =
  process.env.MEMORY_ROOM_WORKSTATION ?? memoryLanguagePath('catalog', 'designed');

const check = process.argv.includes('--check');
if (!process.env.MEMORY_ROOM_WORKSTATION) {
  if (check && skipWithoutMemoryLanguage('check-memory-room-specs')) process.exit(0);
  requireMemoryLanguage('build-memory-room-specs');
}

type RawAnchor = {
  owner: string | null;
  beacon: string | null;
  performer: string | null;
  action: string;
  face: string | null;
};
type RawSupport = {
  owner: string | null;
  beacon: string | null;
  performer: string | null;
  doing: string;
  face: string | null;
};
type RawRoom = {
  id: string;
  setting: string;
  kit: string;
  settingLine: string;
  anchor: RawAnchor;
  support: RawSupport[];
  cast: string[];
  witness: { human: string; doing: string; face: string | null } | null;
  null_marker: string | null;
  data: string;
  modifiers: { name: string; where: string }[];
  inferences?: readonly MemoryRoomInference[];
  props: { id: string; where: string }[];
  turn: string;
  oddity: string;
  tone: { register: string; intensity: string; light: string; deepSource: boolean };
  climb: { complexity: string } | null;
  trap: string | null;
  probe: { room: string; who: string; impossible: string; means: string };
};
type RawProblem = { id: string; difficulty?: string | null };
type RawLexicon = {
  version: string;
  settings: { id: string; name: string; structure: string; room: string; detail: string }[];
  beacons: {
    id: string;
    name: string;
    family: string;
    meaning: string;
    infers?: string;
    guard?: string;
  }[];
  props: { id: string; group: string; idea: string; infers?: string; rooms?: string }[];
  characters: { id: string; name: string; kind: string }[];
  inferenceCues?: { id: string }[];
};

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

const ROOMS_PATH = join(WORKSTATION, 'problems', 'rooms.json');
const PROBLEMS_PATH = join(WORKSTATION, 'problems', 'problems.json');
const LEXICON_PATH = join(WORKSTATION, 'assets', 'asset-index.json');

if (!existsSync(ROOMS_PATH)) {
  const message =
    `Memory Room workstation not found at ${WORKSTATION}.\n` +
    '  The generated spec modules are committed, so this is only a problem when\n' +
    '  you are trying to REGENERATE them. Set MEMORY_ROOM_WORKSTATION to the\n' +
    '  catalog/designed tree if it lives somewhere else.';
  if (check) {
    console.log(`· memory room specs not verified — ${message.split('\n')[0]}`);
    process.exit(0);
  }
  console.error(`✗ ${message}`);
  process.exit(1);
}

const rooms = readJson<RawRoom[]>(ROOMS_PATH);
const problems = readJson<RawProblem[]>(PROBLEMS_PATH);
const lexicon = readJson<RawLexicon>(LEXICON_PATH);

const problemIds = new Set(problems.map((problem) => problem.id));
const roomIds = new Set(rooms.map((room) => room.id));
const missingRooms = problems
  .filter((problem) => !roomIds.has(problem.id))
  .map((problem) => problem.id);
const unknownRooms = rooms.filter((room) => !problemIds.has(room.id)).map((room) => room.id);
if (
  problems.length !== 381 ||
  rooms.length !== 381 ||
  problemIds.size !== 381 ||
  roomIds.size !== 381 ||
  missingRooms.length ||
  unknownRooms.length
) {
  throw new Error(
    `Expected a unique 381-problem/381-room inventory; problems=${problems.length}/${problemIds.size} unique, ` +
      `rooms=${rooms.length}/${roomIds.size} unique, missing=${missingRooms.join(',') || 'none'}, ` +
      `unknown=${unknownRooms.join(',') || 'none'}.`,
  );
}

const sourceDigest = createHash('sha256')
  .update(readFileSync(ROOMS_PATH))
  .update(readFileSync(PROBLEMS_PATH))
  .update(readFileSync(LEXICON_PATH))
  .digest('hex')
  .slice(0, 16);

// ---------------------------------------------------------------------------
// Validate before emitting. A generated module that ships a dangling prop id or
// an unknown cast member is worse than a failed build: the dot renders with no
// meaning and nothing points at why.
// ---------------------------------------------------------------------------

const settingIds = new Set(lexicon.settings.map((entry) => entry.id));
const beaconIds = new Set(lexicon.beacons.map((entry) => entry.id));
const propIds = new Set(lexicon.props.map((entry) => entry.id));
const characterIds = new Set(lexicon.characters.map((entry) => entry.id));
const humanIds = new Set(
  lexicon.characters.filter((entry) => entry.kind === 'human').map((entry) => entry.id),
);
const inferenceIds = new Set((lexicon.inferenceCues ?? []).map((entry) => entry.id));
const roomInferences = new Map<string, readonly MemoryRoomInference[]>();
const registers = new Set<string>(MEMORY_ROOM_REGISTERS);
/** The seven helper cues §3.3 defines, in their normalised spelling. */
const MODIFIER_VOCABULARY = new Set([
  'sorting',
  'counting',
  'visited',
  'partitioning',
  'reversal',
  'running total',
  'duplicates',
]);

const problemDifficulty = new Map(problems.map((entry) => [entry.id, entry.difficulty ?? null]));
const catalogItemsById = new Map<string, { id: string; pluginId?: string }>();
const pluginAliases = new Map<string, string>();
for (const course of authoringCatalog.courses) {
  for (const topic of course.topics) {
    for (const item of topic.items) {
      const catalogItem = item as { id: string; pluginId?: string };
      catalogItemsById.set(item.id, catalogItem);
      if (catalogItem.pluginId && catalogItem.pluginId !== item.id) {
        pluginAliases.set(catalogItem.pluginId, item.id);
      }
    }
  }
}
const errors: string[] = [];
const warnings: string[] = [];

for (const room of rooms) {
  const where = `${room.id}`;
  const catalogDifficulty = canonicalProblemDifficulty(
    catalogItemsById.get(room.id) ?? { id: room.id },
    undefined,
  );
  if (catalogDifficulty && problemDifficulty.get(room.id) !== catalogDifficulty) {
    errors.push(
      `${where}: workstation difficulty ${problemDifficulty.get(room.id) ?? 'missing'} disagrees with Learn catalog ${catalogDifficulty}`,
    );
  }
  try {
    const inferences = parseMemoryRoomInferences(room.inferences, {
      roomId: room.id,
      cast: room.cast,
      inferenceIds,
      humanIds,
    });
    if (inferences !== undefined) roomInferences.set(room.id, inferences);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  if (!settingIds.has(room.setting)) errors.push(`${where}: unknown setting "${room.setting}"`);
  if (!registers.has(room.tone.register)) {
    errors.push(`${where}: unknown tone register "${room.tone.register}"`);
  }
  if (room.anchor.beacon && !beaconIds.has(room.anchor.beacon)) {
    errors.push(`${where}: unknown anchor beacon "${room.anchor.beacon}"`);
  }
  if (room.anchor.owner && !characterIds.has(room.anchor.owner)) {
    errors.push(`${where}: unknown anchor owner "${room.anchor.owner}"`);
  }
  if (!room.anchor.owner && !room.anchor.beacon) {
    // A modifier may anchor when it IS the whole solution (grammar §3.3) — the
    // kit then names the data cue. Legal, but worth counting.
    warnings.push(
      `${where}: anchor has neither owner nor beacon (modifier anchor, kit ${room.kit})`,
    );
  }
  for (const person of room.cast) {
    if (!characterIds.has(person)) errors.push(`${where}: unknown cast member "${person}"`);
  }
  for (const prop of room.props) {
    if (!propIds.has(prop.id)) errors.push(`${where}: unknown prop "${prop.id}"`);
  }
  if (!problemDifficulty.has(room.id)) {
    warnings.push(`${where}: no catalog difficulty — rug falls back to Medium`);
  }
  for (const question of ['room', 'who', 'impossible', 'means'] as const) {
    if (!room.probe?.[question]?.trim()) errors.push(`${where}: probe.${question} is empty`);
  }
  // §3.3 names seven helper cues. Anything else in this field is a staging
  // phrase that drifted into the name slot, and it ships as a dot label reading
  // like a caption ("Miniature Chain Inside The Machine") with the generic
  // modifier blurb under it. A warning, not an error: the room is still usable
  // and the fix belongs in the workstation.
  for (const modifier of room.modifiers) {
    const name = normalizeMemoryRoomModifier(modifier.name);
    if (!MODIFIER_VOCABULARY.has(name)) {
      warnings.push(`${where}: "${modifier.name}" is not one of the §3.3 helper cues`);
    }
  }
}

if (errors.length) {
  console.error(`✗ ${errors.length} invalid memory room spec(s):`);
  for (const error of errors.slice(0, 40)) console.error(`  ${error}`);
  if (errors.length > 40) console.error(`  … and ${errors.length - 40} more`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Project.
// ---------------------------------------------------------------------------

/** `dex, h` is one co-anchor pair, not one cast member called "dex, h". */
function performersOf(value: string | null): string[] {
  return [...memoryRoomPerformers(value)];
}

function projectSpec(room: RawRoom) {
  const difficulty = problemDifficulty.get(room.id) ?? null;
  return {
    id: room.id,
    setting: room.setting,
    kit: room.kit,
    settingLine: room.settingLine,
    anchor: {
      owner: room.anchor.owner,
      beacon: room.anchor.beacon,
      performers: performersOf(room.anchor.performer),
      action: room.anchor.action,
      face: room.anchor.face,
    },
    support: room.support.map((entry) => ({
      owner: entry.owner,
      beacon: entry.beacon,
      performers: performersOf(entry.performer),
      doing: entry.doing,
      face: entry.face,
    })),
    cast: room.cast,
    witness: room.witness
      ? { human: room.witness.human, doing: room.witness.doing, face: room.witness.face }
      : null,
    nullMarker: room.null_marker,
    data: room.data,
    modifiers: room.modifiers.map((entry) => ({
      name: normalizeMemoryRoomModifier(entry.name),
      where: entry.where,
    })),
    ...(roomInferences.has(room.id) ? { inferences: roomInferences.get(room.id)! } : {}),
    props: room.props.map((entry) => ({ id: entry.id, where: entry.where })),
    turn: room.turn,
    oddity: room.oddity,
    tone: room.tone,
    climb: room.climb?.complexity ?? '',
    climbKey: memoryRoomClimbKey(room.climb?.complexity),
    trap: room.trap,
    rug: memoryRoomRug(difficulty),
    probe: room.probe,
  };
}

function projectSummary(spec: ReturnType<typeof projectSpec>, shard: string) {
  return {
    id: spec.id,
    shard,
    setting: spec.setting,
    kit: spec.kit,
    turn: spec.turn,
    owner: spec.anchor.owner,
    beacon: spec.anchor.beacon,
    performers: spec.anchor.performers,
    cast: spec.cast,
    register: spec.tone.register,
    intensity: spec.tone.intensity,
    climbKey: spec.climbKey,
    props: spec.props.map((prop) => prop.id),
    modifiers: spec.modifiers.map((modifier) => modifier.name),
    witness: spec.witness?.human ?? null,
    hasNull: Boolean(spec.nullMarker),
    hasTrap: Boolean(spec.trap),
    rug: spec.rug,
  };
}

const specs = rooms.map(projectSpec).sort((left, right) => left.id.localeCompare(right.id));

/**
 * Plugin ids are a second name for the same problem, and half the app's call
 * sites hold one rather than the catalog item id. Emitting both keys costs a
 * few hundred bytes and removes a resolution step from every reader.
 */
const specById = new Map(specs.map((spec) => [spec.id, spec]));
const aliasPairs = [...pluginAliases]
  .filter(([pluginId, itemId]) => specById.has(itemId) && !specById.has(pluginId))
  .sort(([left], [right]) => left.localeCompare(right));

/**
 * Shard by setting, then split a crowded setting by scene kit.
 *
 * Setting alone is the right locality — you browse and compare rooms within a
 * family — but the distribution is lopsided (100 of 381 rooms are staged in the
 * pantry run), and one 58 KB gzip chunk to open one room is not a shard, it is
 * the whole payload wearing a disguise. Splitting on kit keeps the rooms that
 * share an anchor in the same chunk, which is the finer-grained version of the
 * same locality argument.
 */
const SHARD_ROOM_CAP = 32;

function shardsForSetting(setting: string, bucket: typeof specs): Map<string, typeof specs> {
  if (bucket.length <= SHARD_ROOM_CAP) return new Map([[setting, bucket]]);

  const byKit = new Map<string, typeof specs>();
  for (const spec of bucket) {
    const kitBucket = byKit.get(spec.kit) ?? [];
    kitBucket.push(spec);
    byKit.set(spec.kit, kitBucket);
  }
  // Largest kit first so the big families land alone rather than being padded
  // out by whatever tail happens to follow them alphabetically.
  const kits = [...byKit.entries()].sort(
    (left, right) => right[1].length - left[1].length || left[0].localeCompare(right[0]),
  );

  const shards = new Map<string, typeof specs>();
  let current: typeof specs = [];
  let index = 1;
  const flush = () => {
    if (!current.length) return;
    shards.set(index === 1 ? setting : `${setting}-${index}`, current);
    index += 1;
    current = [];
  };
  for (const [, kitBucket] of kits) {
    if (current.length && current.length + kitBucket.length > SHARD_ROOM_CAP) flush();
    current.push(...kitBucket);
    if (current.length >= SHARD_ROOM_CAP) flush();
  }
  flush();
  return shards;
}

const bySetting = new Map<string, typeof specs>();
for (const spec of specs) {
  const bucket = bySetting.get(spec.setting) ?? [];
  bucket.push(spec);
  bySetting.set(spec.setting, bucket);
}

/** Shard id → its rooms, and problem id → the shard that holds it. */
const byShard = new Map<string, typeof specs>();
const shardOf = new Map<string, string>();
for (const setting of [...bySetting.keys()].sort()) {
  for (const [shardId, bucket] of shardsForSetting(setting, bySetting.get(setting)!)) {
    byShard.set(
      shardId,
      [...bucket].sort((left, right) => left.id.localeCompare(right.id)),
    );
    for (const spec of bucket) shardOf.set(spec.id, shardId);
  }
}
const shardIds = [...byShard.keys()].sort();

// ---------------------------------------------------------------------------
// Emit.
// ---------------------------------------------------------------------------

const BANNER =
  '// AUTO-GENERATED by scripts/build-memory-room-specs.mts — do not edit by hand.\n' +
  '// Source: catalog/designed (problems/rooms.json + assets/asset-index.json).\n' +
  '// Run `npm run build-memory-room-specs` after amending a room spec.\n';

type Emission = { path: string; body: string };
const emissions: Emission[] = [];

for (const shardId of shardIds) {
  emissions.push({
    path: join(SHARD_DIR, `${shardId}.ts`),
    body:
      BANNER +
      `\nimport type { MemoryRoomSpec } from '@/lib/memory/roomSpec';\n\n` +
      `/** Room sentences in the ${shardId} shard. */\n` +
      `export const SPECS: readonly MemoryRoomSpec[] = ${JSON.stringify(
        byShard.get(shardId),
        null,
        2,
      )};\n`,
  });
}

const shardImports = shardIds
  .map((shardId) => `  '${shardId}': () => import('./${shardId}'),`)
  .join('\n');

emissions.push({
  path: join(SHARD_DIR, 'index.ts'),
  body:
    BANNER +
    `\nimport type { MemoryRoomSpec } from '@/lib/memory/roomSpec';\n` +
    `\n/**\n` +
    ` * One lazy chunk per shard. Rooms are browsed and compared within a family,\n` +
    ` * and a family shares a setting (then a scene kit), so a shard is the\n` +
    ` * natural unit: opening one room warms every room the learner is likely to\n` +
    ` * open next, without paying for the other seventeen settings.\n` +
    ` *\n` +
    ` * Which shard holds a problem is on its summary in \`memoryRoomSpecIndex\`.\n` +
    ` */\n` +
    `const LOADERS: Readonly<Record<string, () => Promise<{ SPECS: readonly MemoryRoomSpec[] }>>> = {\n` +
    `${shardImports}\n};\n\n` +
    `export const MEMORY_ROOM_SPEC_SHARDS = Object.keys(LOADERS);\n\n` +
    `const cache = new Map<string, Promise<ReadonlyMap<string, MemoryRoomSpec>>>();\n\n` +
    `/** Load one shard, memoized. An unknown shard resolves to an empty map. */\n` +
    `export function loadMemoryRoomSpecShard(\n` +
    `  shard: string,\n` +
    `): Promise<ReadonlyMap<string, MemoryRoomSpec>> {\n` +
    `  const cached = cache.get(shard);\n` +
    `  if (cached) return cached;\n` +
    `  const loader = Object.prototype.hasOwnProperty.call(LOADERS, shard)\n` +
    `    ? LOADERS[shard]\n` +
    `    : undefined;\n` +
    `  const pending = loader\n` +
    `    ? loader().then((module) => new Map(module.SPECS.map((spec) => [spec.id, spec])))\n` +
    `    : Promise.resolve(new Map<string, MemoryRoomSpec>());\n` +
    `  cache.set(shard, pending);\n` +
    `  return pending;\n` +
    `}\n`,
});

const summaryEntries = specs
  .map(
    (spec) =>
      `  ${JSON.stringify(spec.id)}: ${JSON.stringify(projectSummary(spec, shardOf.get(spec.id)!))},`,
  )
  .join('\n');
const aliasEntries = aliasPairs
  .map(([pluginId, itemId]) => `  ${JSON.stringify(pluginId)}: ${JSON.stringify(itemId)},`)
  .join('\n');
const identityIds = specs.map((spec) => spec.id);
const publicCastEntries = specs
  .map(
    (spec) =>
      `  ${JSON.stringify(spec.id)}: ${JSON.stringify({
        owner: spec.anchor.owner,
        performers: spec.anchor.performers,
        cast: spec.cast,
        witness: spec.witness?.human ?? null,
      })},`,
  )
  .join('\n');

emissions.push({
  path: join(OUT_DIR, 'memoryRoomSpecIdentities.ts'),
  body:
    BANNER +
    `\n/** Authored room ids without any paid clue or sentence fields. */\n` +
    `export const MEMORY_ROOM_SPEC_IDS: readonly string[] = ${JSON.stringify(identityIds, null, 2)};\n\n` +
    `/** Plugin id → authored room id, for catalog aliases. */\n` +
    `export const MEMORY_ROOM_SPEC_ID_ALIASES: Readonly<Record<string, string>> = {\n` +
    `${aliasEntries}\n};\n`,
});

emissions.push({
  path: join(OUT_DIR, 'memoryRoomSpecIndex.ts'),
  body:
    BANNER +
    `\nimport type { MemoryRoomSpecSummary } from '@/lib/memory/roomSpec';\n\n` +
    `/** Digest of the workstation inputs this was generated from. */\n` +
    `export const MEMORY_ROOM_SPEC_SOURCE_DIGEST = '${sourceDigest}';\n\n` +
    `/** Grammar generation the specs are authored against. */\n` +
    `export const MEMORY_ROOM_SPEC_GRAMMAR = '${lexicon.version}';\n\n` +
    `/** Summary per problem — enough to list, filter, group and compare. */\n` +
    `export const MEMORY_ROOM_SPEC_INDEX: Readonly<Record<string, MemoryRoomSpecSummary>> = {\n` +
    `${summaryEntries}\n};\n\n` +
    `/** Plugin id → catalog item id, for callers holding the other name. */\n` +
    `export const MEMORY_ROOM_SPEC_ALIASES: Readonly<Record<string, string>> = {\n` +
    `${aliasEntries}\n};\n\n` +
    `export const MEMORY_ROOM_SPEC_STATS = ${JSON.stringify(
      {
        rooms: specs.length,
        settings: shardIds.length,
        kits: new Set(specs.map((spec) => spec.kit)).size,
        withWitness: specs.filter((spec) => spec.witness).length,
        withNullMarker: specs.filter((spec) => spec.nullMarker).length,
        withTrap: specs.filter((spec) => spec.trap).length,
      },
      null,
      2,
    )} as const;\n`,
});

emissions.push({
  path: join(OUT_DIR, 'memoryRoomPublicCast.ts'),
  body:
    BANNER +
    `\n/** Public character credits only; no room clue or solution text. */\n` +
    `export type MemoryRoomPublicCast = Readonly<{\n` +
    `  owner: string | null;\n  performers: readonly string[];\n` +
    `  cast: readonly string[];\n  witness: string | null;\n}>;\n\n` +
    `export const MEMORY_ROOM_PUBLIC_CAST: Readonly<Record<string, MemoryRoomPublicCast>> = {\n` +
    `${publicCastEntries}\n};\n\n` +
    `/** Plugin id → catalog item id, for callers holding the other name. */\n` +
    `export const MEMORY_ROOM_PUBLIC_CAST_ALIASES: Readonly<Record<string, string>> = {\n` +
    `${aliasEntries}\n};\n`,
});

emissions.push({
  path: join(OUT_DIR, 'memoryRoomLexicon.ts'),
  body:
    BANNER +
    `\n/**\n` +
    ` * What the room vocabulary MEANS — the half of the grammar a reader needs\n` +
    ` * at the moment they hover a dot. Trimmed to the reading fields: the full\n` +
    ` * staging and render prompts stay in the workstation.\n` +
    ` */\n` +
    `export type MemoryRoomLexiconSetting = Readonly<{\n` +
    `  id: string;\n  name: string;\n  /** The data structure this room IS. */\n  structure: string;\n}>;\n\n` +
    `export type MemoryRoomLexiconBeacon = Readonly<{\n` +
    `  id: string;\n  name: string;\n  family: string;\n  /** The one stable technique this shape always means. */\n  meaning: string;\n` +
    `  /** The code it infers. */\n  infers?: string;\n  /** How to tell it from its confusable sibling. */\n  guard?: string;\n}>;\n\n` +
    `export type MemoryRoomLexiconProp = Readonly<{\n` +
    `  id: string;\n  group: string;\n  /** The one code idea this object carries. */\n  idea: string;\n  infers?: string;\n}>;\n\n` +
    `export type MemoryRoomLexiconCharacter = Readonly<{\n` +
    `  id: string;\n  name: string;\n  kind: 'owner' | 'human';\n}>;\n\n` +
    `export const MEMORY_ROOM_LEXICON = ${JSON.stringify(
      {
        version: lexicon.version,
        settings: lexicon.settings.map((entry) => ({
          id: entry.id,
          name: entry.name,
          structure: entry.structure,
        })),
        beacons: lexicon.beacons.map((entry) => ({
          id: entry.id,
          name: entry.name,
          family: entry.family,
          meaning: entry.meaning,
          ...(entry.infers ? { infers: entry.infers } : {}),
          ...(entry.guard ? { guard: entry.guard } : {}),
        })),
        props: lexicon.props.map((entry) => ({
          id: entry.id,
          group: entry.group,
          idea: entry.idea,
          ...(entry.infers ? { infers: entry.infers } : {}),
        })),
        characters: lexicon.characters.map((entry) => ({
          id: entry.id,
          name: entry.name,
          kind: entry.kind,
        })),
      },
      null,
      2,
    )} as {\n` +
    `  readonly version: string;\n` +
    `  readonly settings: readonly MemoryRoomLexiconSetting[];\n` +
    `  readonly beacons: readonly MemoryRoomLexiconBeacon[];\n` +
    `  readonly props: readonly MemoryRoomLexiconProp[];\n` +
    `  readonly characters: readonly MemoryRoomLexiconCharacter[];\n};\n`,
});

// ---------------------------------------------------------------------------
// Write or verify.
// ---------------------------------------------------------------------------

const expected = new Set(emissions.map((emission) => emission.path));
const stale = existsSync(SHARD_DIR)
  ? readdirSync(SHARD_DIR)
      .map((name) => join(SHARD_DIR, name))
      .filter((path) => !expected.has(path))
  : [];

const drifted = emissions.filter(
  (emission) => !existsSync(emission.path) || readFileSync(emission.path, 'utf8') !== emission.body,
);

function printWarnings() {
  if (!warnings.length) return;
  console.log(`· ${warnings.length} note(s):`);
  for (const warning of warnings.slice(0, 10)) console.log(`  ${warning}`);
  if (warnings.length > 10) console.log(`  … and ${warnings.length - 10} more`);
}

if (check) {
  if (!drifted.length && !stale.length) {
    printWarnings();
    console.log(
      `✓ memory room specs up to date (${specs.length} rooms, ${shardIds.length} shards).`,
    );
    process.exit(0);
  }
  console.error(
    '✗ memory room spec modules are out of date — run `npm run build-memory-room-specs`.',
  );
  for (const emission of drifted.slice(0, 8)) {
    console.error(`  stale: ${emission.path.replace(`${LEARN_ROOT}/`, '')}`);
  }
  for (const path of stale) console.error(`  orphan: ${path.replace(`${LEARN_ROOT}/`, '')}`);
  process.exit(1);
}

if (stale.length) {
  throw new Error(
    `Unexpected shard files require explicit cleanup before regeneration: ${stale.join(', ')}`,
  );
}
mkdirSync(SHARD_DIR, { recursive: true });
for (const emission of drifted) writeFileSync(emission.path, emission.body);

printWarnings();
console.log(
  `✓ wrote memory room specs (${specs.length} rooms, ${shardIds.length} setting shards, ` +
    `${aliasPairs.length} plugin aliases, grammar ${lexicon.version}).`,
);
