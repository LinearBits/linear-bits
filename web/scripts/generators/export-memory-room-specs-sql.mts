/**
 * Export the generated Memory Room specs and their neighbour graph into a SQL
 * seed, so the admin console can filter/report on rooms server-side.
 *
 *   Run:   `npm run export-memory-room-specs-sql`   -> writes SQL and backend seed constants
 *   Check: `npm run check-memory-room-specs-sql`    -> fails (exit 1) if stale
 *
 * The room sentences are ~200 KB of generated TypeScript that the learner
 * client loads one lazy shard at a time. The review desk needs the opposite
 * shape — count and facet across the catalog at once — so this mirrors the
 * derived half of the feature into Postgres (migration 189). It is a DIGEST,
 * not a second source of truth: `src/content/_generated/` stays canonical and
 * every run overwrites what is in the database.
 *
 * Safety posture, same as content_seed.sql: this file touches ONLY the three
 * derived tables. `memory_room_annotations` holds operator placements that
 * nobody can regenerate — someone had to look at a painting to make them — and
 * no statement below mentions it.
 *
 * Applied exactly like content_seed.sql / enrichment_seed.sql:
 *   psql "$DATABASE_URL" -f backend/db/seeds/memory_room_seed.sql
 *   SEED_CONTENT=1 ./scripts/migrate-db.sh   (from linear-pad)
 *   the Go service's embedded copy, on RUN_CONTENT_SEED
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import {
  MEMORY_ROOM_SPEC_GRAMMAR,
  MEMORY_ROOM_SPEC_INDEX,
  MEMORY_ROOM_SPEC_SOURCE_DIGEST,
} from '@/content/_generated/memoryRoomSpecIndex';
import {
  MEMORY_ROOM_SPEC_SHARDS,
  loadMemoryRoomSpecShard,
} from '@/content/_generated/memoryRoomSpecs';
import { GENERATED_SIMILAR_PROBLEMS } from '@/content/_generated/similarProblems';
import { MEMORY_ROOM_SIMILAR_EDGE_ALLOWLIST } from '@/content/allowlists/memoryRoomSimilarEdges';
import { ROOMLESS_SQL_PRACTICE_ITEM_IDS } from '@/content/allowlists/roomlessSqlPractice';
import type { MemoryRoomSpec } from '@/lib/memory/roomSpec';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, 'backend');
const embedPath = join(backendRoot, 'db', 'seeds', 'memory_room_seed.sql');
type PublishedAsset = {
  itemId: string;
  roomId: string;
  logicalPath: string;
  assetKey: string;
  sha256: string;
  sourceImagePath: string;
};
const assetPolicy = JSON.parse(
  readFileSync(
    existsSync(join(root, 'packages/shared/src/assets/problem-room-selections.json'))
      ? join(root, 'packages/shared/src/assets/problem-room-selections.json')
      : join(root, 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json'),
    'utf8',
  ),
) as {
  selections: { itemId: string; publishedRooms: Omit<PublishedAsset, 'itemId'>[] }[];
};
const publishedAssets: PublishedAsset[] = assetPolicy.selections.flatMap(
  ({ itemId, publishedRooms }) => publishedRooms.map((room) => ({ itemId, ...room })),
);

function sqlStr(value: string | null | undefined): string {
  if (value == null) return 'null';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlTextArray(values: readonly string[]): string {
  if (!values.length) return `'{}'::text[]`;
  return `array[${values.map((value) => sqlStr(value)).join(', ')}]::text[]`;
}

function sqlJson(value: unknown): string {
  return `${sqlStr(JSON.stringify(value))}::jsonb`;
}

function sqlBool(value: boolean): string {
  return value ? 'true' : 'false';
}

/** Never emit a bare `NaN`/`Infinity` literal — Postgres would take it. */
function sqlNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`non-finite number in seed: ${value}`);
  return String(value);
}

/** Collapse authored prose to a single line so the seed diffs readably. */
function line(value: string | null | undefined): string | null {
  const text = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

/** Required prose. The tables reject blanks, so fail here with the row's id. */
function requiredLine(itemId: string, field: string, value: string | null | undefined): string {
  const text = line(value);
  if (!text) throw new Error(`${itemId}: ${field} is required but empty`);
  return text;
}

const SPEC_COLUMNS = [
  'item_id',
  'setting',
  'kit',
  'anchor_owner',
  'anchor_beacon',
  'performers',
  'cast_ids',
  'register',
  'intensity',
  'climb',
  'climb_key',
  'prop_ids',
  'modifier_names',
  'witness_id',
  'has_null',
  'has_trap',
  'rug_color',
  'rug_stripes',
  'turn',
  'oddity',
  'trap',
  'probe',
  'spec_grammar',
  'source_digest',
] as const;

/** Columns compared to decide whether a re-seed actually changed the row. */
const SPEC_MUTABLE_COLUMNS = SPEC_COLUMNS.filter((column) => column !== 'item_id');

const itemIds = Object.keys(MEMORY_ROOM_SPEC_INDEX).sort();
if (
  assetPolicy.selections.length !== itemIds.length ||
  publishedAssets.length !== new Set(publishedAssets.map((asset) => asset.sourceImagePath)).size ||
  publishedAssets.some(
    (asset) => !itemIds.includes(asset.itemId) || !asset.sourceImagePath || !asset.assetKey,
  )
) {
  throw new Error('Problem room asset inventory is incomplete or duplicates a source image.');
}

const shards = new Map<string, ReadonlyMap<string, MemoryRoomSpec>>();
for (const shard of MEMORY_ROOM_SPEC_SHARDS) {
  shards.set(shard, await loadMemoryRoomSpecShard(shard));
}

function fullSpec(itemId: string): MemoryRoomSpec {
  const summary = MEMORY_ROOM_SPEC_INDEX[itemId];
  if (!summary) throw new Error(`${itemId}: not in MEMORY_ROOM_SPEC_INDEX`);
  const spec = shards.get(summary.shard)?.get(itemId);
  if (!spec) throw new Error(`${itemId}: shard ${summary.shard} has no full spec`);
  return spec;
}

function specValues(itemId: string): string {
  const summary = MEMORY_ROOM_SPEC_INDEX[itemId]!;
  const spec = fullSpec(itemId);
  const probe = spec.probe;
  if (!probe || typeof probe !== 'object') throw new Error(`${itemId}: probe is not an object`);
  return [
    sqlStr(itemId),
    sqlStr(requiredLine(itemId, 'setting', summary.setting)),
    sqlStr(requiredLine(itemId, 'kit', summary.kit)),
    sqlStr(line(summary.owner)),
    sqlStr(line(summary.beacon)),
    sqlTextArray(summary.performers),
    sqlTextArray(summary.cast),
    sqlStr(requiredLine(itemId, 'register', summary.register)),
    sqlStr(requiredLine(itemId, 'intensity', summary.intensity)),
    sqlStr(requiredLine(itemId, 'climb', spec.climb)),
    sqlStr(requiredLine(itemId, 'climbKey', summary.climbKey)),
    sqlTextArray(summary.props),
    sqlTextArray(summary.modifiers),
    sqlStr(line(summary.witness)),
    sqlBool(summary.hasNull),
    sqlBool(summary.hasTrap),
    sqlStr(summary.rug.color),
    sqlNumber(summary.rug.stripes),
    sqlStr(requiredLine(itemId, 'turn', summary.turn)),
    sqlStr(requiredLine(itemId, 'oddity', spec.oddity)),
    sqlStr(line(spec.trap)),
    sqlJson({
      room: line(probe.room) ?? '',
      who: line(probe.who) ?? '',
      impossible: line(probe.impossible) ?? '',
      means: line(probe.means) ?? '',
    }),
    sqlStr(MEMORY_ROOM_SPEC_GRAMMAR),
    sqlStr(MEMORY_ROOM_SPEC_SOURCE_DIGEST),
  ].join(', ');
}

type Edge = { source: string; target: string; relation: string; score: number };

/**
 * The neighbour graph, restricted to edges whose BOTH endpoints are rooms.
 *
 * `GENERATED_SIMILAR_PROBLEMS` is built from the whole plugin catalog, which is
 * wider than the set of problems with an authored room: ~40 of its edges point
 * at 15 ids that have no spec, and ~94 hang off sources that have none either.
 * Those are dead rows here — migration 189 foreign-keys both endpoints into
 * `memory_room_specs` precisely so a dangling edge cannot be stored and then
 * render as a link to nowhere.
 */
function edgeKey(source: string, target: string): string {
  return `${source}->${target}`;
}

function assertExactAllowlist(label: string, actual: string[], expected: readonly string[]): void {
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  if (actualSet.size !== actual.length) {
    throw new Error(`${label} generation contains duplicate edges`);
  }
  if (expectedSet.size !== expected.length) {
    throw new Error(`${label} allowlist contains duplicate edges`);
  }
  const unexpected = [...actualSet].filter((edge) => !expectedSet.has(edge)).sort();
  const stale = [...expectedSet].filter((edge) => !actualSet.has(edge)).sort();
  if (unexpected.length || stale.length) {
    throw new Error(
      `${label} allowlist drift\n` +
        `unexpected: ${unexpected.join(', ') || '(none)'}\n` +
        `stale: ${stale.join(', ') || '(none)'}`,
    );
  }
}

function edges(): { kept: Edge[]; allowlisted: number } {
  const known = new Set(itemIds);
  const roomlessSqlPractice = new Set<string>(ROOMLESS_SQL_PRACTICE_ITEM_IDS);
  const kept: Edge[] = [];
  const missingSource: string[] = [];
  const missingTarget: string[] = [];
  for (const source of Object.keys(GENERATED_SIMILAR_PROBLEMS).sort()) {
    const neighbours = GENERATED_SIMILAR_PROBLEMS[source] ?? [];
    if (!known.has(source)) {
      if (roomlessSqlPractice.has(source)) continue;
      missingSource.push(...neighbours.map((neighbour) => edgeKey(source, neighbour.id)));
      continue;
    }
    const seen = new Set<string>();
    for (const neighbour of neighbours) {
      const target = neighbour.id;
      // A self-edge would trip memory_room_similar_not_self_check, and a
      // repeated target would trip the primary key mid-seed.
      if (target === source || seen.has(target)) continue;
      if (!known.has(target)) {
        if (roomlessSqlPractice.has(target)) continue;
        missingTarget.push(edgeKey(source, target));
        continue;
      }
      seen.add(target);
      kept.push({
        source,
        target,
        relation: neighbour.relation,
        score: Number(neighbour.score),
      });
    }
  }
  const expectedMissingSource = Object.entries(MEMORY_ROOM_SIMILAR_EDGE_ALLOWLIST.missingSource)
    .flatMap(([source, targets]) => targets.map((target) => edgeKey(source, target)))
    .sort();
  assertExactAllowlist('missing-source similarity edge', missingSource, expectedMissingSource);
  assertExactAllowlist(
    'missing-target similarity edge',
    missingTarget,
    MEMORY_ROOM_SIMILAR_EDGE_ALLOWLIST.missingTarget,
  );
  return { kept, allowlisted: missingSource.length + missingTarget.length };
}

const { kept: similarEdges, allowlisted: allowlistedEdges } = edges();

const L: string[] = [];
L.push(
  '-- Memory Room spec digest, neighbour graph, and image inventory, generated from linear-learn content TS and the room catalog.',
);
L.push('-- Regenerate: npm run export-memory-room-specs-sql — (from linear-learn)');
L.push('-- Source of truth stays src/content/_generated/; this is the queryable mirror the');
L.push('-- admin review desk reads (migration 189).');
L.push('--');
L.push('-- Touches ONLY the three derived tables. public.memory_room_annotations holds operator');
L.push('-- placements that cannot be regenerated and is never mentioned below.');
L.push(`-- Grammar ${MEMORY_ROOM_SPEC_GRAMMAR}, source digest ${MEMORY_ROOM_SPEC_SOURCE_DIGEST}.`);
L.push(`-- Authored room specs ${itemIds.length}.`);
L.push(`-- Published image links ${publishedAssets.length}.`);
L.push('begin;');
L.push('');

L.push('-- memory_room_specs: one row per authored room.');
L.push(`insert into public.memory_room_specs (${SPEC_COLUMNS.join(', ')})`);
L.push('values');
L.push(itemIds.map((itemId) => `  (${specValues(itemId)})`).join(',\n'));
L.push('on conflict (item_id) do update set');
L.push(
  SPEC_MUTABLE_COLUMNS.map((column) => `  ${column} = excluded.${column}`).join(',\n') +
    ',\n  updated_at = now()',
);
// Leave updated_at alone for rows the regeneration did not actually change, so
// "when did this room last change" stays a usable column on the review desk.
L.push('where');
L.push(
  `  (${SPEC_MUTABLE_COLUMNS.map((column) => `memory_room_specs.${column}`).join(', ')})\n` +
    `  is distinct from\n` +
    `  (${SPEC_MUTABLE_COLUMNS.map((column) => `excluded.${column}`).join(', ')});`,
);
L.push('');

// Rooms dropped from the catalog since the last run. The cascade on
// memory_room_similar takes their edges with them, which is why this runs
// before the graph is rebuilt below.
L.push('-- Prune rooms that no longer exist in the generated index.');
L.push(`delete from public.memory_room_specs\nwhere item_id <> all (${sqlTextArray(itemIds)});`);
L.push('');

// The graph is small and wholly derived, so it is rebuilt rather than merged:
// inside this transaction no reader ever observes the empty table, and a
// delete-then-insert cannot leave a stale edge behind the way an upsert-only
// pass would.
L.push('-- memory_room_similar: rebuilt wholesale — every row is derived.');
L.push('delete from public.memory_room_similar;');
if (similarEdges.length) {
  L.push(
    'insert into public.memory_room_similar (source_item_id, target_item_id, relation, score)',
  );
  L.push('values');
  L.push(
    similarEdges
      .map(
        (edge) =>
          `  (${sqlStr(edge.source)}, ${sqlStr(edge.target)}, ${sqlStr(edge.relation)}, ${sqlNumber(edge.score)})`,
      )
      .join(',\n') + ';',
  );
}
L.push('');
L.push('-- memory_room_assets: exact problem-to-image links from the published catalog.');
L.push('delete from public.memory_room_assets;');
L.push(
  'insert into public.memory_room_assets (item_id, room_id, logical_path, asset_key, sha256, source_image_path)',
);
L.push('values');
L.push(
  publishedAssets
    .map(
      (asset) =>
        `  (${sqlStr(asset.itemId)}, ${sqlStr(asset.roomId)}, ${sqlStr(asset.logicalPath)}, ${sqlStr(asset.assetKey)}, ${sqlStr(asset.sha256)}, ${sqlStr(asset.sourceImagePath)})`,
    )
    .join(',\n') + ';',
);
L.push('');
L.push('commit;');
L.push('');

const sql = L.join('\n');
const backendSeedPath = join(backendRoot, 'internal', 'platform', 'database', 'seed.go');
const backendSeedSource = readFileSync(backendSeedPath, 'utf8');
let digestReplacements = 0;
let specCountReplacements = 0;
let assetCountReplacements = 0;
const backendSeed = backendSeedSource
  .replace(/(MemoryRoomSeedSourceDigest\s*=\s*")[a-f0-9]{16}("\s*)/, (_, before, after) => {
    digestReplacements++;
    return `${before}${MEMORY_ROOM_SPEC_SOURCE_DIGEST}${after}`;
  })
  .replace(/(MemoryRoomSpecCount\s*=\s*)\d+/, (_, before) => {
    specCountReplacements++;
    return `${before}${itemIds.length}`;
  })
  .replace(/(MemoryRoomPublishedAssetCount\s*=\s*)\d+/, (_, before) => {
    assetCountReplacements++;
    return `${before}${publishedAssets.length}`;
  });
if (digestReplacements !== 1 || specCountReplacements !== 1 || assetCountReplacements !== 1) {
  throw new Error('Backend Memory Room seed constants are missing or malformed.');
}

const { check } = parseArgs(process.argv.slice(2), ['--check']);
const counts =
  `${itemIds.length} room specs, ${similarEdges.length} similar edges, ${publishedAssets.length} image links ` +
  `(${allowlistedEdges} explicitly allowlisted cross-boundary edges omitted)`;

emit(
  [
    [embedPath, sql, 'backend/db/seeds/memory_room_seed.sql'],
    [backendSeedPath, backendSeed, 'backend Memory Room seed constants'],
  ],
  {
    check,
    runCommand: 'export-memory-room-specs-sql',
    summary: check
      ? `✓ memory room seed up to date (${counts}).`
      : `✓ wrote backend/db/seeds/memory_room_seed.sql — ${counts}.`,
  },
);
