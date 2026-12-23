import { pullSceneTopic } from '@/platform';
import { isRecord } from '@/lib/utils/isRecord';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import { resolveSceneImageSrc } from '@/lib/memory/sceneImageSrc';
import {
  getSceneReactionWeight,
  isSceneReactionId,
  type SceneReactionId,
} from '@/store/persistence/scenePreferences';
import type { SceneArt, SceneBookEntry, SceneSample } from './sceneBookTypes';
import type { SceneTopicId } from './sceneBookTypes';
import type { SceneMotifId } from './sceneMotifs';
import { SCENE_ARCHETYPES, type SceneArtSpec } from './sceneArtTypes';

/**
 * Scene Book payloads, fetched from the backend book.
 *
 * The volumes under ./volumes and ./problems are still the authoring source,
 * but nothing in the app imports them any more: `npm run export-scene-book`
 * ships them to the Go service. Every caller reads every plate; the `scenes`
 * release flag is the kill switch.
 */

/**
 * In-flight requests are deduped. A settled volume is served at once for up to
 * ten minutes, and any read after the first minute also refetches it in the
 * background, so operator edits still converge without every recall hover or
 * problem change paying for a whole volume.
 */
const SCENE_TOPIC_CACHE_TTL_MS = 10 * 60_000;
const SCENE_TOPIC_REVALIDATE_MS = 60_000;

interface SceneTopicCacheState {
  topicCache: AsyncLruCache<SceneTopicId, readonly SceneBookEntry[]>;
  /** When each cached volume was last fetched; absent while its first load is in flight. */
  topicFetchedAt: Map<SceneTopicId, number>;
  revalidating: Set<SceneTopicId>;
  /** Bumped on every clear, so a refetch started for the previous audience is dropped. */
  topicGeneration: number;
}

const SCENE_TOPICS_TOKEN = createRuntimeToken<SceneTopicCacheState>('learning/sceneBookApi/topics');

function resetTopicCacheState(state: SceneTopicCacheState): void {
  state.topicGeneration += 1;
  state.topicCache.clear();
  state.topicFetchedAt.clear();
  state.revalidating.clear();
}

function topicCacheState(runtime: AppRuntime): SceneTopicCacheState {
  return runtime.get(SCENE_TOPICS_TOKEN, (rt) => {
    const state: SceneTopicCacheState = {
      topicCache: new AsyncLruCache<SceneTopicId, readonly SceneBookEntry[]>({
        maxResolved: 4,
        ttlMs: SCENE_TOPIC_CACHE_TTL_MS,
        keep: (entries) => entries.length > 0,
      }),
      topicFetchedAt: new Map(),
      revalidating: new Set(),
      topicGeneration: 0,
    };
    const clear = () => resetTopicCacheState(state);
    rt.onAccountReset(clear);
    registerContentAudienceCacheClearer(clear, rt);
    return state;
  });
}

const PLACEHOLDER_ART: SceneArt = {
  kind: 'drawn',
  spec: { archetype: 'rail', caption: '', values: [] },
};

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

const ARCHETYPES: ReadonlySet<string> = new Set(SCENE_ARCHETYPES);
const SPEC_LIST_FIELDS = [
  'labels',
  'secondary',
  'secondaryLabels',
  'cursors',
  'marks',
  'secondaryMarks',
  'hollowMarks',
] as const;

/**
 * The renderers index `values` and map the optional lists without guards, so a
 * spec is only trusted once its archetype is one this bundle draws, `values`
 * is numeric, and every list field that is present is actually a list.
 */
function normalizeSpec(value: unknown): SceneArtSpec | null {
  if (!isRecord(value) || typeof value.archetype !== 'string') return null;
  if (!ARCHETYPES.has(value.archetype)) return null;
  const spec: Record<string, unknown> = {
    ...value,
    caption: str(value.caption),
    values: Array.isArray(value.values)
      ? value.values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      : [],
  };
  for (const field of SPEC_LIST_FIELDS) {
    if (field in spec && !Array.isArray(spec[field])) delete spec[field];
  }
  return spec as unknown as SceneArtSpec;
}

/**
 * Art is a discriminated union and both arms are plain data. An unrecognized
 * shape becomes a drawn placeholder rather than throwing: one malformed plate
 * must not blank an entire topic. Admin-uploaded art arrives root-relative and
 * is resolved against the API here, once, for every surface that paints it.
 */
function normalizeArt(value: unknown): SceneArt {
  if (isRecord(value)) {
    if (value.kind === 'image' && typeof value.src === 'string') {
      const overlay =
        isRecord(value.overlay) && typeof value.overlay.cue === 'string'
          ? {
              cue: value.overlay.cue.slice(0, 100),
              ...(Array.isArray(value.overlay.input)
                ? {
                    input: value.overlay.input
                      .filter(
                        (item): item is number => typeof item === 'number' && Number.isFinite(item),
                      )
                      .slice(0, 12),
                  }
                : {}),
              ...(typeof value.overlay.inputLabel === 'string'
                ? { inputLabel: value.overlay.inputLabel.slice(0, 20) }
                : {}),
            }
          : undefined;
      return {
        kind: 'image',
        src: resolveSceneImageSrc(value.src),
        ...(overlay ? { overlay } : {}),
      };
    }
    const spec = value.kind === 'drawn' ? normalizeSpec(value.spec) : null;
    if (spec) return { kind: 'drawn', spec };
  }
  return PLACEHOLDER_ART;
}

function normalizeReactionCounts(
  value: unknown,
): Partial<Record<SceneReactionId, number>> | undefined {
  if (!isRecord(value)) return undefined;
  const out: Partial<Record<SceneReactionId, number>> = {};
  let hasAny = false;
  for (const [key, rawCount] of Object.entries(value)) {
    if (!isSceneReactionId(key)) continue;
    if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount > 0) {
      out[key] = Math.trunc(rawCount);
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

/**
 * A locked plate arrives as `{ id, title, locked: true }` — the service
 * rebuilds it from its identity alone, so there is no prose or artwork to
 * carry. The placeholder fields are filled in so every renderer keeps a total
 * `SceneSample` to work with, and `locked` is what they branch on.
 */
function normalizeSample(value: unknown): SceneSample {
  const raw = isRecord(value) ? value : {};
  const base = {
    id: str(raw.id),
    title: str(raw.title),
  };
  const reactionScore =
    typeof raw.reactionScore === 'number' && Number.isFinite(raw.reactionScore)
      ? Math.trunc(raw.reactionScore)
      : undefined;
  const reactionCounts = normalizeReactionCounts(raw.reactionCounts);
  if (raw.locked === true) {
    return {
      ...base,
      trigger: '',
      story: '',
      art: PLACEHOLDER_ART,
      motifIds: [],
      ...(reactionScore !== undefined ? { reactionScore } : {}),
      ...(reactionCounts ? { reactionCounts } : {}),
      locked: true,
    };
  }
  return {
    ...base,
    trigger: str(raw.trigger),
    story: str(raw.story),
    art: normalizeArt(raw.art),
    motifIds: strList(raw.motifIds) as SceneMotifId[],
    ...(reactionScore !== undefined ? { reactionScore } : {}),
    ...(reactionCounts ? { reactionCounts } : {}),
  };
}

/**
 * Deterministic viewer-aware sample ranking:
 * 1. Learner's pinned default scene (when it names one of the samples)
 * 2. Platform default scene
 * 3. Learner's own reaction weight descending (when the learner has reacted)
 * 4. Community `reactionScore` descending
 * 5. Original catalog/display position ascending
 */
export function sortSceneSamplesByReactions(
  samples: readonly SceneSample[],
  options?: {
    pinnedSceneId?: string | undefined;
    platformDefaultSceneId?: string | undefined;
    userReactions?: Readonly<Record<string, SceneReactionId>> | undefined;
  },
): SceneSample[] {
  if (samples.length <= 1) return [...samples];
  const pinnedId = options?.pinnedSceneId;
  const platformDefaultId = options?.platformDefaultSceneId;
  const userReactions = options?.userReactions;
  return samples
    .map((sample, index) => ({
      sample,
      index,
      isPinned: Boolean(pinnedId && sample.id === pinnedId),
      isPlatformDefault: Boolean(platformDefaultId && sample.id === platformDefaultId),
      userWeight: getSceneReactionWeight(userReactions?.[sample.id]),
      communityScore: sample.reactionScore ?? 0,
    }))
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.isPlatformDefault !== b.isPlatformDefault) return a.isPlatformDefault ? -1 : 1;
      if (a.userWeight !== b.userWeight) return b.userWeight - a.userWeight;
      if (a.communityScore !== b.communityScore) return b.communityScore - a.communityScore;
      return a.index - b.index;
    })
    .map((item) => item.sample);
}

/**
 * Carry the server's real arity — normally three, fewer once an admin retires
 * a sample. Padding to three invented a blank scene with an empty id: it
 * rendered a nameless picker tile, and choosing it persisted '' as the reader's
 * scene choice (two retired samples also collided on a duplicate React key).
 * A sample with no id is unpickable, so it is dropped rather than shown.
 */
function normalizeSamples(value: unknown): SceneSample[] {
  const list = Array.isArray(value) ? value : [];
  return list.map(normalizeSample).filter((sample) => sample.id !== '');
}

function normalizeEntry(value: unknown): SceneBookEntry | null {
  if (!isRecord(value)) return null;
  const problem = isRecord(value.problem) ? value.problem : null;
  const id = problem ? str(problem.id).trim() : '';
  // No id means no deep link, no studio hand-off and no dedupe key. Drop it
  // rather than render a spread the reader cannot navigate to or away from.
  if (!problem || !id) return null;
  const samples = normalizeSamples(value.samples);
  const accent = value.accent === 'ice' ? 'ice' : 'amber';
  return {
    problem: {
      id,
      family: str(problem.family),
      title: str(problem.title),
      invariant: str(problem.invariant),
      steps: strList(problem.steps),
      mnemonic: str(problem.mnemonic),
      pitfall: str(problem.pitfall),
      edgeCases: strList(problem.edgeCases),
      timeComplexity: str(problem.timeComplexity),
      spaceComplexity: str(problem.spaceComplexity),
      ...(typeof problem.studioItemId === 'string' ? { studioItemId: problem.studioItemId } : {}),
      ...(problem.uncataloged === true ? { uncataloged: true as const } : {}),
      ...(problem.locked === true ? { locked: true as const } : {}),
    },
    eyebrow: str(value.eyebrow),
    method: str(value.method),
    accent,
    ...(typeof value.platformDefaultSceneId === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,119}$/.test(value.platformDefaultSceneId)
      ? { platformDefaultSceneId: value.platformDefaultSceneId }
      : {}),
    requiredMotifIds: strList(value.requiredMotifIds) as SceneMotifId[],
    samples,
  };
}

/**
 * A DENIAL (legacy 401/402/403) resolves empty; anything else THROWS.
 *
 * Callers must treat a RESOLVED-EMPTY topic as "closed", not as a book with zero
 * problems. Guests now receive every plate; empty is a closed flag or a failed
 * load, not a free-tier withhold.
 *
 * `platformFetchResult` never rejects — it reports 5xx and dead connections as
 * `ok: false` too — so folding every failure into an empty topic made the whole
 * failure UI unreachable: the reader got a silent, blank, zero-problem book
 * where an "Unavailable — pick any volume to retry" notice belongs.
 */
async function requestTopic(topicId: SceneTopicId): Promise<readonly SceneBookEntry[]> {
  const res = await pullSceneTopic(topicId);
  if (!res.ok) {
    if (res.status === 401 || res.status === 402 || res.status === 403) return [];
    throw new Error(`Scene topic ${topicId} failed (${res.status})`);
  }
  if (!res.data) return [];
  const entries = Array.isArray(res.data.entries) ? res.data.entries : [];
  return entries.map(normalizeEntry).filter((e): e is SceneBookEntry => e !== null);
}

/**
 * Loads one topic's spreads, deduping concurrent callers.
 *
 * A failed load is evicted so the next open retries — a paywall denial and a
 * dropped connection are indistinguishable here, and caching "empty" forever
 * would leave a subscriber staring at a blank book after one bad request.
 */
export function fetchSceneTopicEntries(
  topicId: SceneTopicId,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<readonly SceneBookEntry[]> {
  const state = topicCacheState(runtime);
  const pending = state.topicCache.getOrLoad(topicId, () => {
    state.topicFetchedAt.delete(topicId);
    return stampTopic(state, topicId, requestTopic(topicId));
  });
  const fetchedAt = state.topicFetchedAt.get(topicId);
  if (fetchedAt !== undefined && Date.now() - fetchedAt >= SCENE_TOPIC_REVALIDATE_MS) {
    revalidateTopic(state, topicId);
  }
  return pending;
}

function stampTopic(
  state: SceneTopicCacheState,
  topicId: SceneTopicId,
  load: Promise<readonly SceneBookEntry[]>,
): Promise<readonly SceneBookEntry[]> {
  const generation = state.topicGeneration;
  return load.then((entries) => {
    if (generation === state.topicGeneration && entries.length > 0) {
      state.topicFetchedAt.set(topicId, Date.now());
    }
    return entries;
  });
}

/**
 * Stale-while-revalidate: callers keep the cached volume while a fresh copy
 * loads, and the fresh copy replaces it only if it still belongs to the same
 * audience. A failed refetch keeps the stale volume and backs off one window;
 * an empty answer (flag closed, access withdrawn) evicts it so the next read
 * sees the change.
 */
function revalidateTopic(state: SceneTopicCacheState, topicId: SceneTopicId): void {
  if (state.revalidating.has(topicId)) return;
  state.revalidating.add(topicId);
  const generation = state.topicGeneration;
  const settle = (apply: () => void) => {
    if (generation !== state.topicGeneration) return;
    state.revalidating.delete(topicId);
    apply();
  };
  requestTopic(topicId).then(
    (entries) =>
      settle(() => {
        state.topicCache.delete(topicId);
        state.topicFetchedAt.delete(topicId);
        if (entries.length === 0) return;
        state.topicFetchedAt.set(topicId, Date.now());
        void state.topicCache.getOrLoad(topicId, () => Promise.resolve(entries));
      }),
    () => settle(() => state.topicFetchedAt.set(topicId, Date.now())),
  );
}

/** Test/sign-out hook: drops every cached topic on the given runtime. */
export function clearSceneTopicCache(runtime: AppRuntime = currentAppRuntime()): void {
  resetTopicCacheState(topicCacheState(runtime));
}

/** Test helper: prime topics through `getOrLoad` so in-flight semantics match a real load. */
export function seedSceneTopicCacheForTests(
  topics: readonly { id: SceneTopicId; entries: readonly SceneBookEntry[] }[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = topicCacheState(runtime);
  // The cache is bounded and evicts least-recently-used first. Seeding the
  // whole book in order would evict its opening volumes — the ones a test
  // opens first — so seed back to front and keep the front of the book.
  for (const topic of [...topics].reverse()) {
    void state.topicCache.getOrLoad(topic.id, () => Promise.resolve(topic.entries));
  }
}
