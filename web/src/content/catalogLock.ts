import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { memoizeByObject } from '@/lib/utils/pureMemo';
import type { Catalog } from './catalog';
import { catalogCacheKey } from './catalogStore';
import type { Item } from './types';
import { isProProblemId } from './proProblemIds';

export const FREE_PROBLEMS_PER_TOPIC = 1;

interface PositionalIndex {
  /** Problem-kind rank of every placed item within its topic. */
  rankByItem: Map<string, number>;
  /** Minimum rank across all placements sharing a pluginId (≈ one problem). */
  minRankByPlugin: Map<string, number>;
}

/** One index per catalog instance — static catalogs are stable module singletons. */
const buildPositionalIndex = memoizeByObject<Catalog, PositionalIndex>((catalog) => {
  const rankByItem = new Map<string, number>();
  const minRankByPlugin = new Map<string, number>();
  for (const topic of catalog.topics) {
    let rank = 0;
    for (const item of topic.items) {
      if (item.kind !== 'problem') continue;
      rankByItem.set(item.id, rank);
      if (item.pluginId) {
        const prior = minRankByPlugin.get(item.pluginId);
        if (prior === undefined || rank < prior) minRankByPlugin.set(item.pluginId, rank);
      }
      rank += 1;
    }
  }
  return { rankByItem, minRankByPlugin };
});

function positionalIndex(catalogRef: Catalog): PositionalIndex {
  // Unwrap the store proxy: its identity never changes across live-catalog
  // swaps, so caching under it would pin boot-catalog results for the session.
  return buildPositionalIndex(catalogCacheKey(catalogRef));
}

/**
 * Whether the item sits past the free per-topic problem allotment.
 *
 * Mirrors the server rule: readings/quizzes are never position-locked, an item
 * absent from every topic is ungated, and a problem placed in several topics is
 * premium only when EVERY placement is past the allotment (min rank across
 * placements sharing its pluginId).
 */
export function isPositionallyPremium(
  catalog: Catalog,
  itemId: string,
  allotment: number = FREE_PROBLEMS_PER_TOPIC,
): boolean {
  const item = catalog.getItem(itemId);
  if (!item || item.kind !== 'problem') return false;
  const { rankByItem, minRankByPlugin } = positionalIndex(catalog);
  let rank = rankByItem.get(item.id);
  if (rank === undefined) return false;
  if (item.pluginId) {
    const min = minRankByPlugin.get(item.pluginId);
    if (min !== undefined && min < rank) rank = min;
  }
  return rank >= allotment;
}

export interface CatalogFreeSet {
  enabled: boolean;
  /** Curated item ids in authored order; the first guestTasteCount are the guest taster. */
  itemIds: readonly string[];
  /** How many leading entries a signed-out guest may practice. */
  guestTasteCount: number;
  /**
   * Category rules, unioned with {@link itemIds}. Mirrors `freeaccess.Rules`
   * on the server: the policy the product actually ships ("every Easy problem,
   * the whole System Design chapter, the language micro-courses") is a
   * statement about categories, and an id list would rot on every content edit.
   */
  rules?: CatalogFreeRules;
  /**
   * Whether the legacy first-problem-per-chapter allowance still applies
   * underneath the curated list and the rules. True is what makes publishing a
   * policy a strict WIDENING — nobody loses a problem they could open before.
   */
  keepStarterProblems?: boolean;
}

/** Category rules; every field optional so an absent section frees nothing. */
export interface CatalogFreeRules {
  /** Difficulties free in every course, matched case-insensitively. */
  difficulties?: readonly string[];
  /** Courses free whole, at every difficulty. */
  courseIds?: readonly string[];
  /** Single cells of the course × difficulty grid; unioned with `difficulties`. */
  courseDifficulties?: Readonly<Record<string, readonly string[]>>;
  /** Whether rule matches are practiceable while signed out. */
  guestPreview?: boolean;
  /**
   * Server-resolved display titles for {@link courseIds}. Copy surfaces render
   * without the catalog loaded, so a rule they cannot name would silently drop
   * out of the sentence describing the free tier.
   */
  courseTitles?: Readonly<Record<string, string>>;
}

/** Curated rule off — the shape callers pass when there is no free set. */
export const NO_FREE_SET: CatalogFreeSet = { enabled: false, itemIds: [], guestTasteCount: 0 };

interface CatalogFreeSetState {
  freeSet: CatalogFreeSet;
  /**
   * Rank index for the CURRENT list. Keyed on the list, never on the catalog —
   * unlike {@link positionalIndex}, whose WeakMap key is the catalog. Rebuilding
   * it here (rather than memoizing per catalog) is what lets an admin edit take
   * effect without a reload.
   */
  freeRank: Map<string, number>;
  /**
   * Bumped on every publish. Caches that hold POLICY-derived results (browse
   * orders keyed on the catalog, which does not change when a policy does) read
   * it to know their answers went stale — the same reason `freeRank` is rebuilt
   * rather than memoized per catalog.
   */
  generation: number;
}

const FREE_SET_TOKEN = createRuntimeToken<CatalogFreeSetState>('content/catalogLock/freeSet');

function freeSetStateFor(runtime: AppRuntime): CatalogFreeSetState {
  return runtime.get(FREE_SET_TOKEN, () => ({
    freeSet: NO_FREE_SET,
    freeRank: new Map(),
    generation: 0,
  }));
}

function catalogFreeSetFingerprint(set: CatalogFreeSet): string {
  return JSON.stringify({
    enabled: set.enabled,
    itemIds: set.itemIds,
    guestTasteCount: set.guestTasteCount,
    keepStarterProblems: set.keepStarterProblems !== false,
    rules: set.rules ?? null,
  });
}

export function setCatalogFreeSet(
  next: CatalogFreeSet,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = freeSetStateFor(runtime);
  const itemIds = next.enabled ? next.itemIds.filter(Boolean) : [];
  const rules = next.enabled ? next.rules : undefined;
  // An enabled policy with NOTHING in it — no curated ids and no rules — is
  // treated as OFF. A config fetch that lands before the policy is seeded must
  // not lock practice on the whole catalog.
  const resolved: CatalogFreeSet =
    itemIds.length || hasFreeRules(rules)
      ? {
          enabled: true,
          itemIds,
          guestTasteCount: Math.max(0, Math.floor(next.guestTasteCount)),
          ...(rules ? { rules } : {}),
          keepStarterProblems: next.keepStarterProblems !== false,
        }
      : NO_FREE_SET;
  // Site-config polls republish the same policy. Bumping the generation on a
  // no-op would drop every browse cache and reshuffle the library for nothing.
  if (catalogFreeSetFingerprint(resolved) === catalogFreeSetFingerprint(state.freeSet)) return;
  state.freeSet = resolved;
  state.freeRank = new Map(resolved.itemIds.map((id, index) => [id, index]));
  state.generation += 1;
}

/** Publish counter for caches holding policy-derived results. */
export function catalogFreeSetGeneration(runtime: AppRuntime = currentAppRuntime()): number {
  return freeSetStateFor(runtime).generation;
}

/** Whether a rule section frees anything at all. */
export function hasFreeRules(rules: CatalogFreeRules | undefined): boolean {
  if (!rules) return false;
  // Trimmed the same way includesKey/isRuleFree match — a whitespace-only
  // entry is truthy to Array.some(Boolean) but matches nothing downstream,
  // so checking raw truthiness here would report `enabled: true` for a
  // policy that frees zero items.
  const nonBlank = (value: string) => value.trim().length > 0;
  if (rules.difficulties?.some(nonBlank)) return true;
  if (rules.courseIds?.some(nonBlank)) return true;
  return Object.values(rules.courseDifficulties ?? {}).some((values) => values.some(nonBlank));
}

function includesKey(values: readonly string[] | undefined, key: string): boolean {
  return Boolean(values?.some((value) => value.trim().toLowerCase() === key));
}

/**
 * Whether a category rule frees this item — the client mirror of
 * `freeaccess.matcher.match`.
 *
 * An item with no difficulty can only be freed by a whole-course rule. That is
 * not a nicety: treating a missing rating as matching every difficulty rule
 * would free every unrated problem the moment an operator ticks one box, and
 * the badge would then promise access the server does not grant.
 */
export function isRuleFree(
  item: Pick<Item, 'courseId' | 'difficulty'>,
  rules: CatalogFreeRules | undefined,
): boolean {
  if (!rules) return false;
  const course = (item.courseId ?? '').trim().toLowerCase();
  if (course && includesKey(rules.courseIds, course)) return true;
  const difficulty = (item.difficulty ?? '').trim().toLowerCase();
  if (!difficulty) return false;
  if (includesKey(rules.difficulties, difficulty)) return true;
  const cells = rules.courseDifficulties;
  if (!cells) return false;
  for (const [key, values] of Object.entries(cells)) {
    if (key.trim().toLowerCase() === course) return includesKey(values, difficulty);
  }
  return false;
}

export function getCatalogFreeSet(runtime: AppRuntime = currentAppRuntime()): CatalogFreeSet {
  return freeSetStateFor(runtime).freeSet;
}

/** 0-based position in the curated list, or -1 when the item is not curated. */
export function curatedFreeRank(
  itemId: string,
  set?: CatalogFreeSet,
  runtime: AppRuntime = currentAppRuntime(),
): number {
  const state = freeSetStateFor(runtime);
  const effective = set ?? state?.freeSet ?? NO_FREE_SET;
  if (!effective.enabled) return -1;
  if (state && effective === state.freeSet) return state.freeRank.get(itemId) ?? -1;
  return effective.itemIds.indexOf(itemId);
}

/**
 * Why a locked item is locked, which decides the affordance:
 * - `'sign-in'` — a guest hit the free-tier rule. A free account clears it;
 *   surfaces show a sign-in wall, never an upgrade pitch.
 * - `'plan'` — an explicit paywall row (Pro course/offer). Surfaces route to
 *   the Store / plan gate.
 */
export type CatalogLockReason = 'sign-in' | 'plan';

export interface CatalogLockVerdict {
  locked: boolean;
  /** Present exactly when `locked` is true. */
  reason?: CatalogLockReason;
}

/**
 * Complete access verdict.
 *
 * Reading and practice move separately. `{ locked: true, read: true }` is the
 * READ TIER: the server served the statement, narrative, pattern name and
 * illustration and withheld the solutions, quiz, complexity and drills, so the
 * surface renders the content with the paid parts marked locked instead of
 * replacing the page with a wall.
 *
 * `locked` stays true in that state so practice checks stay honest. Navigation
 * must also read {@link CatalogAccessVerdict.read}: a readable plan lock opens
 * the statement. Only {@link isHardPlanWall} replaces the page with Pro.
 */
export interface CatalogAccessVerdict extends CatalogLockVerdict {
  /** May the viewer see the statement, lesson body and approach. */
  read: boolean;
  /** May the viewer run, judge, type along, assemble, quiz, drill, or review. */
  practice: boolean;
}

export interface CatalogLockViewer {
  /** Effective plan id (`free`/`starter`/`pro`); admins pass `pro`. */
  plan: string;
  /**
   * True for guests AND provider-less/unconfigured surfaces — the positional
   * gate stays fail-closed offline (bodies are bundled; this is a
   * presentation gate, the server re-checks on every body request).
   */
  isAnonymous: boolean;
}

/** One index per catalog instance, mirroring positionalIndex's own cache. */
const buildPluginPlacements = memoizeByObject<Catalog, Map<string, Item[]>>((catalog) => {
  const byPlugin = new Map<string, Item[]>();
  for (const it of catalog.items ?? []) {
    if (it.kind !== 'problem' || !it.pluginId) continue;
    const list = byPlugin.get(it.pluginId);
    if (list) list.push(it);
    else byPlugin.set(it.pluginId, [it]);
  }
  return byPlugin;
});

/** Every problem-kind placement sharing a pluginId, keyed by that pluginId. */
function pluginPlacements(catalogRef: Catalog): Map<string, Item[]> {
  return buildPluginPlacements(catalogCacheKey(catalogRef));
}

/**
 * Whether ONE placement is practiceable via curated membership or a category
 * rule, for a viewer who either is or isn't signed out. A signed-in free
 * account gets the whole curated list and every rule match; a guest is held
 * to the taste window and to `guestPreview` rule matches.
 */
function placementPracticeable(
  target: Pick<Item, 'id' | 'courseId' | 'difficulty'>,
  isAnonymous: boolean,
  free: CatalogFreeSet,
): boolean {
  const rank = curatedFreeRank(target.id, free);
  const ruleFree = isRuleFree(target, free.rules);
  return isAnonymous
    ? (rank >= 0 && rank < free.guestTasteCount) || (ruleFree && Boolean(free.rules?.guestPreview))
    : rank >= 0 || ruleFree;
}

/**
 * Whether ANY placement of this problem is practiceable via curated
 * membership or a category rule — the item's own placement, or a sibling
 * placement sharing its pluginId. Mirrors the server's `freeSetPracticeable`,
 * which fans out across `itemsByProblem` for the identical reason: a problem
 * reachable through one legitimately free slot must not be locked by a
 * second, unrelated placement (a reference-bank copy, for instance).
 */
function problemPracticeable(
  catalog: Catalog,
  item: Item,
  isAnonymous: boolean,
  free: CatalogFreeSet,
): boolean {
  if (placementPracticeable(item, isAnonymous, free)) return true;
  if (!item.pluginId) return false;
  const siblings = pluginPlacements(catalog).get(item.pluginId);
  if (!siblings) return false;
  for (const sibling of siblings) {
    if (sibling.id !== item.id && placementPracticeable(sibling, isAnonymous, free)) return true;
  }
  return false;
}

const PLAN_RANK: Readonly<Record<string, number>> = { free: 0, starter: 1, pro: 2 };
const PRO_RANK = 2;

/**
 * Rank of a plan id from the server or an authored hint. Own keys only, and
 * trimmed/lowercased: `toString` would otherwise rank as a function (every
 * comparison then false, opening a walled row) and `Pro` as free.
 */
function planRank(plan: string | undefined): number {
  const key = plan?.trim().toLowerCase() ?? '';
  return hasOwn(PLAN_RANK, key) ? (PLAN_RANK[key] ?? 0) : 0;
}

/**
 * Authored purchase boundary on a problem, independent of its placement in
 * the curated free set.
 */
export function hasAuthoredProblemPaywall(item: Pick<Item, 'locked' | 'unlock'>): boolean {
  const required = item.unlock?.required_plan ?? item.unlock?.min_plan;
  if (required && planRank(required) > 0) return true;
  // `locked` is a viewer verdict in the live catalog. An auth-only lock is
  // exactly what a guest sees on the remaining published Free Practice rows.
  if (item.unlock?.requires_auth) return false;
  return item.locked === true;
}

/**
 * Whether the published free-set policy names this problem for a signed-in
 * free account. Pro problems stay excluded under broad free-set rules.
 */
export function isFreeSetPracticeMember(
  catalog: Catalog,
  item: Item,
  free: CatalogFreeSet = NO_FREE_SET,
): boolean {
  if (item.kind !== 'problem') return false;
  if (isProOnlyProblem(item)) return false;
  const hasPolicy = free.enabled && (free.itemIds.length > 0 || hasFreeRules(free.rules));
  if (!hasPolicy) return !isPositionallyPremium(catalog, item.id);
  if (problemPracticeable(catalog, item, false, free)) return true;
  return free.keepStarterProblems !== false && !isPositionallyPremium(catalog, item.id);
}

/**
 * The shape the API paints on a problem in the Pro library: a plain
 * premium_content paywall naming Pro, not an offer purchase.
 */
export function isProOnlyUnlockHint(unlock: Item['unlock']): boolean {
  return (
    unlock?.required_entitlement === 'premium_content' &&
    (unlock.required_plan ?? unlock.min_plan) === 'pro' &&
    !unlock.required_offer_id
  );
}

/**
 * Whether a problem belongs to the Pro library.
 *
 * The live catalog's `accessTier` decides: the API stamps it on every problem
 * for every viewer from the admin-edited paywalls, so a problem an admin opens
 * to Free stops reading as Pro at once. Older API snapshots without the stamp
 * fall back to the painted unlock hint, and only the bundled offline catalog
 * (no stamp, no hint) consults the build-time Pro list.
 */
export function isProOnlyProblem(
  item: Pick<Item, 'id' | 'kind' | 'pluginId' | 'unlock' | 'accessTier'> | undefined,
): boolean {
  if (!item || item.kind !== 'problem') return false;
  if (item.accessTier) return item.accessTier === 'pro';
  if (item.unlock !== undefined) return isProOnlyUnlockHint(item.unlock);
  return isProProblemId(item.pluginId ?? item.id);
}

/**
 * A Pro-library problem the viewer's plan does not open, by the shared
 * verdict: what "Up next" skips. Token-priced cards are not walled.
 */
export function planWalledBy(
  lockVerdict: (itemId: string) => CatalogLockVerdict,
): (item: Item) => boolean {
  return (item) => {
    if (!isProOnlyProblem(item)) return false;
    const verdict = lockVerdict(item.id);
    return verdict.locked || verdict.reason !== undefined;
  };
}

const OPEN: CatalogLockVerdict = { locked: false };

const OPEN_ACCESS: CatalogAccessVerdict = { locked: false, read: true, practice: true };

/** Cannot be opened at all — an upgrade wall replaces the content. */
function walled(reason: CatalogLockReason): CatalogAccessVerdict {
  return { locked: true, read: false, practice: false, reason };
}

/**
 * Readable but not practiceable — the content renders with its paid parts
 * marked locked. Reserved for denials the SERVER answered at the read tier,
 * and for the local mirror of the positional/free-set rule that produces them.
 * An authored paywall row is a purchase boundary and stays {@link walled}.
 */
function readable(reason: CatalogLockReason): CatalogAccessVerdict {
  return { locked: true, read: true, practice: false, reason };
}

export function catalogAccessVerdict(
  catalog: Catalog,
  itemId: string,
  viewer: CatalogLockViewer,
  source: 'static' | 'api',
  _free: CatalogFreeSet = NO_FREE_SET,
): CatalogAccessVerdict {
  const item = catalog.getItem(itemId);
  if (!item) return OPEN_ACCESS;
  const planReason = item.kind === 'problem' && viewer.isAnonymous ? 'sign-in' : 'plan';
  const viewerRank = planRank(viewer.plan);
  const isPro = viewerRank >= PRO_RANK;
  // A stamped live catalog paints each item for the member who fetched it, so
  // a Pro problem it left open is one this account holds on its own (an offer
  // it bought), and the server opens that problem's page too. The plan alone
  // would lock the paying customer out of practice. Without the stamp (an
  // older API) the server may predate member Pro walls, so the plan decides.
  const heldOnServer =
    source === 'api' &&
    item.accessTier !== undefined &&
    !viewer.isAnonymous &&
    !item.locked &&
    !item.unlock;
  if (isProOnlyProblem(item) && !isPro && !heldOnServer) {
    return readable(planReason);
  }
  if (source === 'static' || (!item.locked && !item.unlock)) return OPEN_ACCESS;
  // A guest's denial on a problem is cleared by an account, so that is the ask.
  // A member's is not: since the token economy (migration 240) the server
  // serves a member a priced problem at the READ tier, and the honest ask is
  // the token — or the plan once the wallet is empty — which `useUnlockOffer`
  // resolves from 'plan'. Naming 'sign-in' to somebody who is signed in was
  // never right, and it only went unnoticed while members were opened early.
  // The server's read tier, checked BEFORE the plan comparison below: a
  // read-tier hint carries min_plan as well, because that names the ask, not
  // the fidelity. Reading min_plan first would wall content the server already
  // sent.
  if (item.unlock?.access === 'read' && !isPro) {
    return readable(item.unlock.requires_auth && viewer.isAnonymous ? 'sign-in' : planReason);
  }
  if (item.unlock?.requires_auth && viewer.isAnonymous) return walled('sign-in');
  const required = item.unlock?.required_plan ?? item.unlock?.min_plan;
  if (required) {
    return planRank(required) > viewerRank ? walled(planReason) : OPEN_ACCESS;
  }
  if (item.locked === true) return walled(planReason);
  // Everything above is the server's own verdict on this item, and it applies
  // to members and guests alike: a member's read-tier hint is the wallet asking
  // for a token. Everything below is the LOCAL mirror of the guest rules — the
  // curated free set, the positional floor — and a signed-in account is not
  // subject to those. Explicit Pro problem walls were checked above.
  // Static catalogs returned above, and live (API) catalogs carry the server's
  // verdict in `locked`/`unlock`, all handled above. The local guest mirror
  // (curated free set, positional floor) has nothing left to decide.
  return OPEN_ACCESS;
}

/**
 * Authored Pro walls replace the page. Free-set / positional denials stay
 * openable at the read tier — Next, deep links, and history must not pitch
 * Pro for a statement the billing engine already serves.
 */
export function isHardPlanWall(verdict: CatalogAccessVerdict): boolean {
  return verdict.reason === 'plan' && !verdict.read;
}

/**
 * Narrow flavor for consumers that only ask whether practice is locked.
 * Readable plan locks still report `locked: true` — use {@link isHardPlanWall}
 * before refusing to open the page.
 */
export function catalogLockVerdict(
  catalog: Catalog,
  itemId: string,
  viewer: CatalogLockViewer,
  source: 'static' | 'api',
  free: CatalogFreeSet = NO_FREE_SET,
): CatalogLockVerdict {
  const verdict = catalogAccessVerdict(catalog, itemId, viewer, source, free);
  if (!verdict.locked && !verdict.reason) return OPEN;
  return { locked: true, reason: verdict.reason ?? 'plan' };
}

/** Free for everyone, signing in included — the top of a browse list. */
export const ACCESS_RANK_FREE = 0;
/** Needs a paid plan. */
export const ACCESS_RANK_PRO = 2;

/** Published catalog items are free; a missing item stays at the end. */
export function itemAccessRank(
  _catalog: Catalog,
  item: Item | undefined,
  _free: CatalogFreeSet = NO_FREE_SET,
): number {
  if (!item) return ACCESS_RANK_PRO;
  if (isProOnlyProblem(item)) {
    return ACCESS_RANK_PRO;
  }
  return ACCESS_RANK_FREE;
}

/**
 * Comparator putting free items first, then pro. Callers add their own
 * tiebreak (title, score, author order) after it.
 *
 * Ranks are memoized for the life of the returned function because a sort
 * asks for the same item O(log n) times.
 */
export function accessRankComparator(
  catalog: Catalog,
  free: CatalogFreeSet = NO_FREE_SET,
): (a: Item | undefined, b: Item | undefined) => number {
  const ranks = new Map<string, number>();
  const rankOf = (item: Item | undefined): number => {
    if (!item) return ACCESS_RANK_PRO;
    const cached = ranks.get(item.id);
    if (cached !== undefined) return cached;
    const rank = itemAccessRank(catalog, item, free);
    ranks.set(item.id, rank);
    return rank;
  };
  return (a, b) => rankOf(a) - rankOf(b);
}

/**
 * Paywall hint for chips/badges on a locked item: its own painted hint when it
 * carries one, otherwise the shape the API would paint for this reason
 * (static catalogs carry no hints at all).
 */
export function unlockHintForVerdict(
  item: Partial<Pick<Item, 'id' | 'kind' | 'pluginId' | 'unlock' | 'accessTier'>> | undefined,
  verdict: CatalogLockVerdict,
): Item['unlock'] {
  if (!verdict.locked && !verdict.reason) return undefined;
  const proProblem = item?.kind === 'problem' && isProOnlyProblem(item as Item);
  if (verdict.reason === 'sign-in') {
    if (proProblem) {
      return {
        min_plan: 'pro',
        required_entitlement: 'premium_content',
        preview: true,
        ...(item?.unlock ?? {}),
        requires_auth: true,
      };
    }
    return { min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true };
  }
  if (item?.unlock) return item.unlock;
  if (proProblem) {
    return { min_plan: 'pro', required_entitlement: 'premium_content', preview: true };
  }
  return { min_plan: 'pro' };
}
