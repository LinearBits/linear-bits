import { catalogAssetUrl, catalogEntry } from '@linearbits/shared/assets/catalog';
import { listCatalogByPrefix } from '@linearbits/shared/assets/catalogHelpers';
import { ROOMLESS_SQL_PRACTICE_ITEM_IDS } from '@/content/allowlists/roomlessSqlPractice';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { MemoryRoomPayload } from '@/lib/memory/roomSpec';
import { memoryRoomOverride } from '@/lib/memory/memoryRoomOverrides';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { sceneBookMemoryRoomsFor } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';

export type ProblemMemoryRoomIdentity = Readonly<{
  itemId: string;
  label: string;
  pluginId?: string | undefined;
  courseId?: string | undefined;
}>;

const CANONICAL_PLATE = /^memory-scenes\/problems\/[^/]+\/[^/]+\.webp$/;
const NESTED_PLATE =
  /^memory-scenes\/problems\/([^/]+)\/([^/]+)\/(?:extended|visual-cue|google-enhanced|alternate\/[a-z0-9.-]+)\.webp$/;
const PREP_PREFIX =
  /^prep-(?:arrays|strings|hash-maps|linked-lists|stacks-queues|trees|heaps|graphs|matrices|sorting|intervals|backtracking|dynamic-programming|tries|design|math|streams-io|database)-/;
const TOKEN_STOP_WORDS = new Set([
  'prep',
  'imp',
  'core',
  'the',
  'a',
  'an',
  'of',
  'to',
  'in',
  'and',
  'with',
  'from',
  'for',
  'given',
]);
/**
 * Problems with no painting of their own. The fuzzy title pass below would
 * otherwise lend them a sibling's plate: Employee Department Roster and Second
 * Highest Distinct Salary both opened Department Top Three Salaries' room. The
 * SQL practice ids leave this set when their own plates are published.
 */
const ROOMLESS_PROBLEM_IDS = new Set(['imp-60-coin-change-ii', ...ROOMLESS_SQL_PRACTICE_ITEM_IDS]);

type PublicPlate = Readonly<{
  logicalPath: string;
  slug: string;
  folder: string;
  /** Catalog position, so a multi-id match can be put back in catalog order. */
  order: number;
  /** Slug tokens, indexed once: the fuzzy pass scores every plate on a miss. */
  tokens: ReadonlySet<string>;
}>;

type PlateIndex = Readonly<{
  plates: readonly PublicPlate[];
  bySlug: ReadonlyMap<string, readonly PublicPlate[]>;
}>;

interface PlateIndexState {
  plateIndex: PlateIndex | null;
  canonicalPlateCache: Map<string, PublicPlate | null>;
}

const PLATE_INDEX_TOKEN = createRuntimeToken<PlateIndexState>('learning/problemPlateIndex');

function plateIndexState(runtime: AppRuntime): PlateIndexState {
  return runtime.get(PLATE_INDEX_TOKEN, () => ({
    plateIndex: null,
    canonicalPlateCache: new Map(),
  }));
}

/**
 * There are ~405 published plates and every lookup below used to walk all of
 * them — four full `filter` passes before the fuzzy pass re-tokenized all 405
 * slugs. The doors on a walk resolve one after another, so that cost was paid
 * per door. Slug lookup and slug tokens are facts about the manifest, so both
 * are built once per runtime here.
 */
function buildPublishedProblemPlateIndex(): PlateIndex {
  const catalogPaths = listCatalogByPrefix('memory-scenes/problems/').map(
    ({ logicalPath }) => logicalPath,
  );
  const canonicalPaths = new Set<string>(
    catalogPaths.filter((logicalPath) => CANONICAL_PLATE.test(logicalPath)),
  );
  const seen = new Set<string>();
  const platePaths = catalogPaths.flatMap((logicalPath) => {
    const nested = NESTED_PLATE.exec(logicalPath);
    const canonical = nested
      ? `memory-scenes/problems/${nested[1]}/${nested[2]}.webp`
      : logicalPath;
    if (
      !CANONICAL_PLATE.test(canonical) ||
      (nested && canonicalPaths.has(canonical)) ||
      seen.has(canonical)
    ) {
      return [];
    }
    seen.add(canonical);
    return [canonical];
  });
  const plates: PublicPlate[] = platePaths.map((logicalPath, order) => {
    const parts = logicalPath.split('/');
    const slug = parts[parts.length - 1]!.replace(/\.webp$/, '');
    return {
      logicalPath,
      slug,
      folder: parts[parts.length - 2]!,
      order,
      tokens: new Set(tokens(slug)),
    };
  });
  const bySlug = new Map<string, PublicPlate[]>();
  for (const plate of plates) {
    const bucket = bySlug.get(plate.slug);
    if (bucket) bucket.push(plate);
    else bySlug.set(plate.slug, [plate]);
  }
  return Object.freeze({ plates: Object.freeze(plates), bySlug });
}

function publishedProblemPlateIndex(runtime: AppRuntime = currentAppRuntime()): PlateIndex {
  const state = plateIndexState(runtime);
  state.plateIndex ??= buildPublishedProblemPlateIndex();
  return state.plateIndex;
}

function publishedProblemPlates(runtime: AppRuntime = currentAppRuntime()): readonly PublicPlate[] {
  return publishedProblemPlateIndex(runtime).plates;
}

/**
 * Plates carrying any of these slugs, in catalog order and each at most once —
 * what `plates.filter((plate) => slugs.includes(plate.slug))` produced.
 */
function platesForSlugs(
  slugs: readonly string[],
  runtime: AppRuntime = currentAppRuntime(),
): PublicPlate[] {
  const { bySlug } = publishedProblemPlateIndex(runtime);
  const found: PublicPlate[] = [];
  const seen = new Set<string>();
  for (const slug of slugs) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    const bucket = bySlug.get(slug);
    if (bucket) found.push(...bucket);
  }
  return found.length > 1 ? found.sort((left, right) => left.order - right.order) : found;
}

function isSubsetOf(subject: ReadonlySet<string>, container: ReadonlySet<string>): boolean {
  for (const value of subject) if (!container.has(value)) return false;
  return true;
}

function normalizedCourse(courseId: string | undefined): string {
  return (courseId ?? '').replace(/^prep-/, '').replace(/-all$/, '');
}

function stemToken(token: string): string {
  if (token === 'spaces' || token === 'spacing') return 'space';
  if (token === 'parentheses') return 'parenthesis';
  if (token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.endsWith('s') && !token.endsWith('sses') && token.length > 3) {
    return token.slice(0, -1);
  }
  return token;
}

function tokens(value: string): readonly string[] {
  return value
    .toLowerCase()
    .replace(/not\s+in/g, ' exclusion ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && !TOKEN_STOP_WORDS.has(token) && !/^\d+$/.test(token))
    .map(stemToken);
}

function preferredFolder(
  candidates: readonly PublicPlate[],
  courseId: string | undefined,
): PublicPlate | null {
  const folder = normalizedCourse(courseId);
  return candidates.find((candidate) => candidate.folder === folder) ?? candidates[0] ?? null;
}

/**
 * Match a public raster only after a paid response establishes the room. This
 * replaces the old 381-row authored selection table with a generic naming
 * policy over non-secret CDN URLs.
 */
function computeCanonicalPlate(
  identity: ProblemMemoryRoomIdentity,
  payloadItemId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): PublicPlate | null {
  const ids = [
    ...new Set([payloadItemId, identity.itemId, identity.pluginId].filter(Boolean)),
  ] as string[];
  const exact = platesForSlugs(ids, runtime);
  if (exact.length) return preferredFolder(exact, identity.courseId);

  const prepNames = ids
    .map((id) => id.replace(PREP_PREFIX, ''))
    .filter((id, index) => id !== ids[index]);
  if (prepNames.length) {
    const drill = platesForSlugs(
      prepNames.map((name) => `${name}-drill`),
      runtime,
    )[0];
    if (drill) return drill;
    const prepExact = platesForSlugs(prepNames, runtime);
    if (prepExact.length) return preferredFolder(prepExact, identity.courseId);
  }

  const coreNames = ids.map((id) => id.replace(/-core$/, ''));
  const coreExact = platesForSlugs(coreNames, runtime);
  if (coreExact.length) return preferredFolder(coreExact, identity.courseId);

  const titleTokensList = tokens(identity.label);
  const titleTokens = new Set(titleTokensList);

  const importedNames = ids
    .map((id) => id.replace(/^imp-\d+-/, ''))
    .filter((id, index) => id !== ids[index]);
  const importedExact = platesForSlugs(importedNames, runtime);
  if (importedExact.length) {
    if (isSubsetOf(titleTokens, importedExact[0]!.tokens)) {
      return preferredFolder(importedExact, identity.courseId);
    }
  }

  // Fuzzy title/slug scoring only resolves naming drift for items that actually
  // own an authored Memory Room spec; reading lessons and unroomed items must
  // fail closed rather than borrowing an unrelated problem's plate.
  if (!ids.some((id) => hasMemoryRoomSpecIdentity(canonicalItemId(id), id))) {
    return null;
  }

  const queryTokens = new Set([...tokens(ids.join(' ')), ...titleTokensList]);
  const folderHint = normalizedCourse(identity.courseId);
  // Scores every plate, so the body allocates nothing: slug tokens are indexed,
  // |A ∪ B| comes off the two sizes and the overlap instead of a third Set, and
  // "every plate token matched" is that same overlap against the token count.
  // Only the winner is read, so one max pass replaces ranking all 405.
  let best: PublicPlate | null = null;
  let bestScore = -Infinity;
  for (const plate of publishedProblemPlates(runtime)) {
    let overlap = 0;
    let titleOverlap = 0;
    for (const token of plate.tokens) {
      if (queryTokens.has(token)) overlap += 1;
      if (titleTokens.has(token)) titleOverlap += 1;
    }
    const union = queryTokens.size + plate.tokens.size - overlap;
    const coverage = overlap / Math.max(1, union);
    const score =
      overlap * 120 +
      titleOverlap * 160 +
      coverage * 100 +
      (overlap === plate.tokens.size ? 100 : 0) +
      (plate.folder === folderHint ? 700 : 0) -
      plate.tokens.size * 2;
    // Same total order the ranking sort applied: score first, then the
    // logical path, so an equal-scoring pair still resolves to one plate.
    if (
      score > bestScore ||
      (score === bestScore && best !== null && plate.logicalPath < best.logicalPath)
    ) {
      best = plate;
      bestScore = score;
    }
  }

  return best && bestScore >= 900 ? best : null;
}

/**
 * Resolution is a pure function of the identity and the frozen plate index, and
 * the same identity is asked twice on every door the walk shows — once to test
 * for a plate, once to build the room from it.
 */
const MAX_CANONICAL_PLATE_CACHE_ENTRIES = 1024;

function resolveCanonicalPlate(
  identity: ProblemMemoryRoomIdentity,
  payloadItemId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): PublicPlate | null {
  if (
    [payloadItemId, identity.itemId, identity.pluginId].some(
      (id) => id && ROOMLESS_PROBLEM_IDS.has(id),
    )
  ) {
    return null;
  }
  const { canonicalPlateCache } = plateIndexState(runtime);
  const key = [
    payloadItemId ?? '',
    identity.itemId,
    identity.pluginId ?? '',
    identity.courseId ?? '',
    identity.label,
  ].join('\u0000');
  const cached = canonicalPlateCache.get(key);
  if (cached !== undefined) {
    canonicalPlateCache.delete(key);
    canonicalPlateCache.set(key, cached);
    return cached;
  }
  const resolved = computeCanonicalPlate(identity, payloadItemId, runtime);
  canonicalPlateCache.set(key, resolved);
  if (canonicalPlateCache.size > MAX_CANONICAL_PLATE_CACHE_ENTRIES) {
    canonicalPlateCache.delete(canonicalPlateCache.keys().next().value!);
  }
  return resolved;
}

function variantLabel(value: string): string {
  return value
    .replace(/\.webp$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function roomFromPath(
  logicalPath: string,
  identity: ProblemMemoryRoomIdentity,
  blurb: string,
  parent: boolean,
): ProblemMemoryRoom | null {
  const imageUrl = catalogAssetUrl(logicalPath);
  const entry = catalogEntry(logicalPath);
  if (!imageUrl || !entry) return null;
  const filename = logicalPath.slice(logicalPath.lastIndexOf('/') + 1);
  const suffix = filename.replace(/\.webp$/, '');
  const alternate = logicalPath.includes('/alternate/');
  return {
    id: parent
      ? 'problem'
      : alternate
        ? `problem-alternate-${suffix.replace(/[^a-z0-9-]/g, '-')}`
        : `problem-${suffix}`,
    kind: 'problem',
    sceneId: 'problem',
    name: identity.label,
    variant: parent ? null : alternate ? `Alternate ${variantLabel(suffix)}` : variantLabel(suffix),
    blurb,
    imageLogicalPath: logicalPath,
    imageAssetKey: entry.key,
    imageWidth: entry.width ?? null,
    imageHeight: entry.height ?? null,
    imageUrl,
    gifUrl: catalogAssetUrl(logicalPath.replace(/\.webp$/, '.gif')),
    videoUrl: catalogAssetUrl(logicalPath.replace(/\.webp$/, '.mp4')),
  };
}

function resolvePublicRooms(
  identity: ProblemMemoryRoomIdentity,
  payload?: MemoryRoomPayload | null,
  runtime: AppRuntime = currentAppRuntime(),
): ProblemMemoryRoom[] {
  const itemIds = [identity.itemId, identity.pluginId, payload?.itemId];
  const publishedSceneBookRooms = sceneBookMemoryRoomsFor(itemIds, identity.label, 'published');
  if (publishedSceneBookRooms.length) return [...publishedSceneBookRooms];
  const parent = resolveCanonicalPlate(identity, payload?.itemId, runtime);
  if (!parent) return [];
  const blurb = payload?.summary.turn ?? `Memory room for ${identity.label}.`;
  const folder = parent.logicalPath.replace(/\.webp$/, '/');
  const extensions = listCatalogByPrefix(folder)
    .filter(({ logicalPath }) => logicalPath.endsWith('.webp'))
    .filter(({ logicalPath }) => {
      const suffix = logicalPath.slice(folder.length);
      return !suffix.includes('/') || /^alternate\/[^/]+\.webp$/.test(suffix);
    })
    .sort((left, right) => left.logicalPath.localeCompare(right.logicalPath));
  const visualCueLogicalPath = `${folder}visual-cue.webp`;
  const toRooms = (paths: readonly { logicalPath: string }[]) =>
    paths
      .map(({ logicalPath }) => roomFromPath(logicalPath, identity, blurb, false))
      .filter((room): room is ProblemMemoryRoom => room !== null);
  const visualCue = extensions.find(({ logicalPath }) => logicalPath === visualCueLogicalPath);
  const siblings = extensions.filter(({ logicalPath }) => logicalPath !== visualCueLogicalPath);
  const readings = toRooms(
    siblings.filter(({ logicalPath }) => !logicalPath.includes('/alternate/')),
  );
  const alternates = toRooms(
    siblings.filter(({ logicalPath }) => logicalPath.includes('/alternate/')),
  );
  const canonical = roomFromPath(parent.logicalPath, identity, blurb, true);
  const cue = visualCue ? roomFromPath(visualCue.logicalPath, identity, blurb, false) : null;
  const defaultId = cue?.id ?? readings[0]?.id ?? canonical?.id ?? alternates[0]?.id;
  const rooms = [
    ...(canonical ? [canonical] : []),
    ...readings,
    ...(cue ? [cue] : []),
    ...alternates,
  ];
  return rooms.map((room) => (room.id === defaultId ? { ...room, isDefault: true } : room));
}

/** The rooms a learner is offered: hidden ones dropped, ordered, and the single pinned default applied. */
export function applyMemoryRoomOverrides(
  itemId: string,
  rooms: readonly ProblemMemoryRoom[],
  runtime?: import('@/lib/runtime/appRuntimeTypes').AppRuntime,
): ProblemMemoryRoom[] {
  // Overrides are still read live on every call, just once per room instead of
  // twice per comparison — the sort was doing most of its work in lookups.
  const entries = rooms.map((room, index) => {
    const override = memoryRoomOverride(itemId, room.id, runtime);
    return {
      room,
      index,
      hidden: override?.hidden === true,
      sortOrder: override?.sortOrder ?? Number.MAX_SAFE_INTEGER,
      isDefault: override?.isDefault === true,
    };
  });
  const ordered = entries
    .filter((entry) => !entry.hidden)
    .sort((left, right) =>
      left.sortOrder !== right.sortOrder
        ? left.sortOrder - right.sortOrder
        : left.index - right.index,
    );
  const defaults = ordered.filter((entry) => entry.isDefault);
  const defaultId = defaults.length === 1 ? defaults[0]!.room.id : null;
  return ordered.map(({ room }) =>
    defaultId ? { ...room, isDefault: room.id === defaultId } : room,
  );
}

export function rawProblemMemoryRoomsFromPublicArt(
  identity: ProblemMemoryRoomIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): readonly ProblemMemoryRoom[] {
  return Object.freeze(resolvePublicRooms(identity, undefined, runtime));
}

export function problemMemoryRoomsFromPublicArt(
  identity: ProblemMemoryRoomIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): readonly ProblemMemoryRoom[] {
  const raw = resolvePublicRooms(identity, undefined, runtime);
  if (!raw.length) return raw;
  return Object.freeze(applyMemoryRoomOverrides(identity.itemId, raw));
}

export function problemMemoryRoomsForPayload(
  payload: MemoryRoomPayload,
  identity: ProblemMemoryRoomIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): readonly ProblemMemoryRoom[] {
  const raw = resolvePublicRooms(identity, payload, runtime);
  if (!raw.length) return raw;
  return Object.freeze(applyMemoryRoomOverrides(identity.itemId, raw));
}

export function entitledProblemMemoryRoomCanonicalKey(itemId: string, pluginId?: string): string {
  return pluginId?.trim() || itemId;
}

/**
 * True when the catalog or Scene Book publishes a plate for this identity.
 *
 * This is not a learner-visibility check: unpublished / in-review rooms keep
 * their CDN files, so a plate can exist while `problemMemoryRoomsFromPublicArt`
 * returns nothing. Use {@link hasVisiblePublicProblemMemoryRoom} for doors a
 * visitor may actually land on.
 */
export function hasPublicProblemMemoryRoom(
  identity: ProblemMemoryRoomIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return (
    sceneBookMemoryRoomsFor([identity.itemId, identity.pluginId], identity.label, 'published')
      .length > 0 || resolveCanonicalPlate(identity, undefined, runtime) !== null
  );
}

/** True when at least one public room survives admin publication overrides. */
export function hasVisiblePublicProblemMemoryRoom(
  identity: ProblemMemoryRoomIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return problemMemoryRoomsFromPublicArt(identity, runtime).length > 0;
}

export function resolveEntitledProblemMemoryRoom(
  rooms: readonly ProblemMemoryRoom[],
  choiceId: string | undefined,
): ProblemMemoryRoom | undefined {
  return (
    (choiceId ? rooms.find((room) => room.id === choiceId) : undefined) ??
    rooms.find((room) => room.isDefault) ??
    rooms[0]
  );
}

export function resetPublicProblemPlateIndexForTests(
  runtime: AppRuntime = currentAppRuntime(),
): number {
  const state = plateIndexState(runtime);
  const cachedEntries = state.canonicalPlateCache.size;
  state.plateIndex = null;
  state.canonicalPlateCache.clear();
  return cachedEntries;
}
