import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import { getLiveCatalog } from '@/content/catalogStore';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { mergeSrs } from '@/store/persistence/sync/mergeStrategies';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { gradeReview, pullReviews, pushReviews, type ReviewCardRow } from '@/platform';
import { SYNC_OK, syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { canonicalSrsCards } from '@/store/study/reviewCatalog';
import { isMemorizationAllowed } from '@/store/study/memorizationGate';
import { logActivityToday } from './activity';
import { readStorageJson } from './storage';
import { isRecord } from '@/lib/utils/isRecord';
import { nonNegativeInt } from './normalize';
import { trimToNull } from '@/lib/utils/trimToNull';

export interface SrsCard {
  problemId: string;
  /** Due timestamp (ms). */
  due: number;
  /** Current interval in days. */
  intervalDays: number;
  reps: number;
  /** FSRS v6 card state for scheduling continuity. */
  fsrs?: Card;
}

export interface SrsData {
  cards: Record<string, SrsCard>;
}

interface StoredSrsData {
  cards: Record<string, unknown>;
}

const KEY = STORAGE_KEYS.SRS_DECK;

const scheduler = fsrs();

function normalizeProblemId(problemId: string): string | null {
  return trimToNull(problemId);
}

function parseDate(value: unknown): Date | undefined {
  const date = new Date(value as string | number | Date);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

function isSrsData(value: unknown): value is StoredSrsData {
  return isRecord(value) && isRecord(value.cards);
}

/** Every numeric field ts-fsrs feeds into its scheduler; each must be a finite number. */
const FSRS_NUMERIC_FIELDS = [
  'stability',
  'difficulty',
  'elapsed_days',
  'scheduled_days',
  'learning_steps',
  'reps',
  'lapses',
  'state',
] as const;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function hydrateFsrsCard(value: unknown): Card | undefined {
  if (!isRecord(value)) return undefined;
  // An empty/incomplete/corrupt blob (e.g. `{}` for a legacy card that had no fsrs, or
  // a partial object where JSON turned a NaN into null) is NOT a valid FSRS Card.
  // Validate the FULL numeric shape — not just state/stability — so a single non-finite
  // field can't feed ts-fsrs a card that produces NaN intervals or crashes repeat();
  // treat any invalid card as absent so scheduling falls back to createEmptyCard().
  for (const field of FSRS_NUMERIC_FIELDS) {
    if (!isFiniteNumber(value[field])) return undefined;
  }
  const card = value as unknown as Card;
  const due = parseDate(card.due);
  // Corrupt due must not coerce to "now" — that inflates the due queue.
  if (!due) return undefined;
  const lastReview = card.last_review ? parseDate(card.last_review) : undefined;
  if (card.last_review && !lastReview) return undefined;
  return {
    ...card,
    due,
    ...(lastReview ? { last_review: lastReview } : {}),
  };
}

/** Rehydrate Date fields after JSON parse. Drops cards with no usable due. */
function hydrateCard(value: unknown, fallbackId: string): SrsCard | null {
  if (!isRecord(value)) return null;
  const card = value as Partial<SrsCard>;
  const problemId = normalizeProblemId(card.problemId ?? '') ?? fallbackId;
  const fsrsCard = hydrateFsrsCard(card.fsrs);
  const dueMs =
    typeof card.due === 'number' && Number.isFinite(card.due)
      ? card.due
      : fsrsCard
        ? fsrsCard.due.getTime()
        : null;
  if (dueMs == null) return null;
  // The FSRS blob carries its own review count. Rows written before `reps` was
  // mirrored to the top level (or by a client that only updated the blob) have
  // `reps: 0` alongside a real recall history, which caps derived proficiency and
  // makes mastery checks read the card as never reviewed. Trust whichever source
  // recorded more reviews — neither can legitimately exceed the true count.
  const base: SrsCard = {
    problemId,
    due: dueMs,
    intervalDays: nonNegativeInt(card.intervalDays),
    reps: Math.max(nonNegativeInt(card.reps), fsrsCard ? nonNegativeInt(fsrsCard.reps) : 0),
  };
  return fsrsCard ? { ...base, fsrs: fsrsCard } : base;
}

function load(): SrsData {
  const raw = readStorageJson<StoredSrsData>(KEY, { cards: {} }, isSrsData);
  const cards: Record<string, SrsCard> = {};
  for (const [id, value] of Object.entries(raw.cards)) {
    const key = normalizeProblemId(id);
    const card = key ? hydrateCard(value, key) : null;
    if (key && card) cards[key] = card;
  }
  return { cards };
}

function cardToRow(card: SrsCard): ReviewCardRow {
  return {
    problemId: card.problemId,
    due: new Date(card.due).toISOString(),
    intervalDays: card.intervalDays,
    reps: card.reps,
    // Omit empty blobs — `{}` used to wipe remote FSRS state via merge-by-reps.
    ...(card.fsrs ? { fsrs: card.fsrs } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/** Row payload for guest-import / imperative sync callers. */
export function srsCardsToRows(data: SrsData): ReviewCardRow[] {
  return Object.values(data.cards).map(cardToRow);
}

function rowToCard(row: ReviewCardRow): SrsCard | null {
  const id = normalizeProblemId(row.problemId);
  if (!id) return null;
  const dueMs = Date.parse(row.due);
  return hydrateCard(
    {
      problemId: id,
      ...(Number.isFinite(dueMs) ? { due: dueMs } : {}),
      intervalDays: row.intervalDays,
      reps: row.reps,
      fsrs: row.fsrs,
    },
    id,
  );
}

function rowsToSrsData(rows: ReviewCardRow[]): SrsData {
  const cards: Record<string, SrsCard> = {};
  for (const row of rows) {
    const card = rowToCard(row);
    if (card) cards[card.problemId] = card;
  }
  return { cards };
}

/**
 * Merge server-returned review rows into the live deck before a new-device
 * queue opens.
 *
 * Merges rather than overwrites. This was a plain spread — remote wins — while
 * every other path in this file goes through `mergeSrs`, which keeps the card
 * with the higher reps/stability. The spread lost work: a learner who graded a
 * card while `canPostReviewGrade()` was false (guest, or a free account getting
 * 402) has that grade only locally, the server still thinks the card is due, so
 * `pullDueReviews` returns it and the stale server row replaced the advanced
 * local one. The regression was then written straight to localStorage by the
 * save this update triggers, and the card re-entered the due queue.
 */
export function applyAuthoritativeReviewRows(rows: ReviewCardRow[]): Record<string, SrsCard> {
  const incoming = rowsToSrsData(rows).cards;
  store.update((data) => mergeSrs({ cards: data.cards }, { cards: incoming }));
  return store.get().cards;
}

/** Collapse plugin-id duplicates before sync so the server never stores orphan keys. */
function canonicalizeDeck(data: SrsData): SrsData {
  try {
    const canonical = canonicalSrsCards(data.cards, getLiveCatalog());
    if (canonical === data.cards) return data;
    return { cards: canonical };
  } catch {
    return data;
  }
}

/**
 * handlePutReviews drops a locked card before the upsert but appends that
 * card's existing stored row onto the response body so the client can put it
 * back — the comment on the handler names this explicitly. `fromPushValue`
 * only runs once this function has already turned the wire `{"cards": [...]}`
 * array into the store's `{cards: Record<...>}` shape, so the locked card's
 * echoed row lands back in the deck via the normal ack-apply path instead of
 * being dropped as an unrecognized shape. See Learn infra flaw audit item 46.
 */
export async function pushCanonicalReviews(
  data: SrsData,
  opts?: { keepalive?: boolean },
): Promise<SyncResult> {
  const canonical = canonicalizeDeck(data);
  const result = await pushReviews(Object.values(canonical.cards).map(cardToRow), opts);
  if (!result.ok) return result;
  const body = result.value as { cards?: ReviewCardRow[]; lockedPending?: unknown } | undefined;
  // Locked cards (and new cards past the server's per-sync cap) are not
  // written; a full ack would clear the
  // unpushed marker and the next replace-hydrate (GET hides locked problems)
  // would erase their review history. Keep them pending until they land.
  if (Array.isArray(body?.lockedPending) && body.lockedPending.length > 0) {
    return { ok: false, retryable: true, status: result.status, code: 'locked_rows_pending' };
  }
  const mergedRows = body?.cards;
  if (!mergedRows) return { ...SYNC_OK, status: result.status, value: canonical };
  return {
    ...SYNC_OK,
    status: result.status,
    value: canonicalizeDeck(rowsToSrsData(mergedRows)),
  };
}

function sameFieldValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return Object.is(a, b);
}

/**
 * Shallow field equality. Dates compare by instant (hydration mints new ones),
 * and an `undefined` field equals a missing one (JSON drops it on the way back).
 */
function sameFields(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  for (const key of Object.keys(left)) {
    if (!sameFieldValue(left[key], Object.hasOwn(right, key) ? right[key] : undefined)) {
      return false;
    }
  }
  for (const key of Object.keys(right)) {
    if (!Object.hasOwn(left, key) && right[key] !== undefined) return false;
  }
  return true;
}

function sameSrsCard(a: SrsCard, b: SrsCard): boolean {
  if (
    a.problemId !== b.problemId ||
    a.due !== b.due ||
    a.intervalDays !== b.intervalDays ||
    a.reps !== b.reps
  ) {
    return false;
  }
  if (a.fsrs === b.fsrs) return true;
  if (!a.fsrs || !b.fsrs) return false;
  return sameFields(a.fsrs, b.fsrs);
}

/**
 * `next` with every card equal to the live one swapped for the live object, and
 * the live deck itself when nothing differs. Every grade is followed by a push
 * whose ack hydrated a brand-new deck, so each grade re-ran every review and
 * mastery memo twice; an ack that only echoes the push is now a no-op set.
 */
function reuseUnchangedCards(current: SrsData, next: SrsData): SrsData {
  let same = Object.keys(current.cards).length === Object.keys(next.cards).length;
  const cards: Record<string, SrsCard> = {};
  for (const [id, card] of Object.entries(next.cards)) {
    const live = Object.hasOwn(current.cards, id) ? current.cards[id] : undefined;
    if (live && sameSrsCard(live, card)) {
      cards[id] = live;
    } else {
      cards[id] = card;
      same = false;
    }
  }
  return same ? current : { cards };
}

// Server sync: the FSRS deck round-trips to /api/reviews. Card Dates rehydrate
// through the same hydrateCard path the localStorage load uses.
const reviewSync = createServerSync<SrsData>({
  key: KEY,
  hydratePriority: 1,
  empty: { cards: {} },
  pull: async () => {
    const pulled = await pullReviews();
    // Transport/HTTP failure — leave local deck alone (null = unavailable).
    if (!pulled.ok) return null;
    return canonicalizeDeck(rowsToSrsData(pulled.data ?? []));
  },
  push: pushCanonicalReviews,
  // Push adapter already converts wire `{ cards }` → store shape; validate before apply.
  fromPushValue: (raw): SrsData | null => {
    if (!isRecord(raw) || !isRecord(raw.cards)) return null;
    const cards: Record<string, SrsCard> = {};
    for (const [id, value] of Object.entries(raw.cards)) {
      const key = normalizeProblemId(id);
      const card = key ? hydrateCard(value, key) : null;
      if (key && card) cards[key] = card;
    }
    return reuseUnchangedCards(store.get(), canonicalizeDeck({ cards }));
  },
  merge: (local, remote) => canonicalizeDeck(mergeSrs(local, remote)),
});

const store = createSyncStore<SrsData>(KEY, load, reviewSync.save);
reviewSync.attach(store);

export function useSrsData(): SrsData {
  return store.use();
}

/** Just the card map — `cards` keeps its reference until a card changes. */
export function useSrsCards(): SrsData['cards'] {
  return store.useSelector((s) => s.cards);
}

export function useSrsCard(problemId?: string): SrsCard | undefined {
  const id = problemId ? normalizeProblemId(problemId) : null;
  return store.useSelector((data) => (id ? data.cards[id] : undefined));
}

/** Non-reactive snapshot for imperative callers (e.g. session generation). */
export function srsSnapshot(): SrsData {
  return store.get();
}

function toSrsCard(problemId: string, card: Card): SrsCard {
  return {
    problemId: normalizeProblemId(problemId) ?? problemId,
    due: card.due.getTime(),
    intervalDays: card.scheduled_days,
    reps: card.reps,
    fsrs: card,
  };
}

/**
 * True when the authoritative FSRS grade POST may leave the browser. Guests
 * lack a session (401); free accounts lack memorization (402). Local cards and
 * the open deck push still record progress either way.
 */
export function canPostReviewGrade(): boolean {
  return isSyncActive() && isMemorizationAllowed();
}

function reviewSchedulingCard(previous?: SrsCard): Card {
  const card: Card = previous?.fsrs ?? createEmptyCard();
  if (!previous) return card;
  // The schedule row may outlive its FSRS snapshot. Preserve its counters as the server does.
  return {
    ...card,
    due: new Date(previous.due),
    reps: previous.reps,
    scheduled_days: previous.intervalDays,
  };
}

/**
 * Schedule the next review from an explicit FSRS grade (Again/Hard/Good/Easy).
 * The post-recall self-rating feeds this directly; `scheduleReview` is the
 * correct/wrong shorthand.
 */
export function scheduleReviewRating(problemId: string, rating: Rating): SrsCard {
  const id = normalizeProblemId(problemId);
  if (!id) return toSrsCard('', createEmptyCard());
  const scope = learningEventQueueScope();
  const previous = store.get().cards[id];
  const prevRev = reviewSync.getRevision?.() ?? 0;
  let next!: SrsCard;
  let scheduled = false;
  store.update((data) => {
    const prev = data.cards[id];
    const fsrsCard = reviewSchedulingCard(prev);
    const preview = scheduler.repeat(fsrsCard, new Date()) as Partial<
      Record<Rating, { card: Card }>
    >;
    const item = preview[rating];
    if (!item?.card) {
      next = prev ?? toSrsCard(id, fsrsCard);
      return data;
    }
    scheduled = true;
    next = toSrsCard(id, item.card);
    return { cards: { ...data.cards, [id]: next } };
  });
  if (scheduled) {
    const gradeRev = reviewSync.getRevision?.() ?? 0;
    logActivityToday();
    // Local card already updated; POST only when the paid grade surface can
    // succeed — otherwise every swipe floods the console with 401/402.
    if (canPostReviewGrade()) {
      void import('@/platform/api/learningApi')
        .then(({ gradeReview }) => {
          // The API chunk resolves on a later microtask. Auth or entitlement may
          // be revoked in that gap, so re-check before the request leaves.
          if (!canPostReviewGrade() || learningEventQueueScope() !== scope) return;
          void gradeReview({
            problemId: id,
            rating: Number(rating),
            due: new Date(next.due).toISOString(),
            intervalDays: Math.max(0, Math.round(next.intervalDays)),
            reps: next.reps,
            fsrs: next.fsrs,
            ratedAt: new Date().toISOString(),
          }).then((result) => {
            if (learningEventQueueScope() !== scope) return;
            if (result.ok) {
              reviewSync.settleSingleRevision?.(prevRev, gradeRev);
              return;
            }
            // The card itself is already durable. The `store.update` above ran
            // through `reviewSync.save`, which debounces a push to /api/reviews,
            // retries it on backoff, and keeps the deck marked unpushed until the
            // server acknowledges. This POST is the *additional* per-grade event
            // log, so its failure is not a reason to throw the review away.
            //
            // It used to delete the card on any failure at all, including status
            // 0 — a dropped connection. A learner reviewing a problem for the
            // first time on a flaky network had the card created, the POST fail,
            // and the card removed outright: the item went back to "New" and the
            // only record that they had ever reviewed it was gone.
            if (syncFailure(result.status, result.error).retryable) return;
            // Session, plan, and item-access refusals do not invalidate a local
            // practice grade; saved grading can resume when access does.
            if (result.status === 401 || result.status === 402 || result.status === 403) return;
            // A permanent rejection of this specific grade restores the prior card.
            // A card that did not exist before is KEPT rather than deleted: the
            // review did happen, and the deck push carries it on its own retry
            // schedule.
            if (!previous || previous === next) return;
            store.update((data) => {
              // Compare by value, not identity: the deck rehydrates cards into
              // fresh objects when it saves, so an identity check here silently
              // skipped the rollback. Reps and due together identify the grade we
              // just wrote, so a newer grade landing in the meantime is left alone.
              const current = data.cards[id];
              if (!current || current.reps !== next.reps || current.due !== next.due) return data;
              return { cards: { ...data.cards, [id]: previous } };
            });
          });
        })
        // A chunk that fails to load (a deploy mid-session) only loses this
        // per-grade event: the deck push above still carries the card.
        .catch(() => {});
    }
  }
  return next;
}

/** The server's 429 on a review grade: it caps first-time cards per UTC day. */
export const REVIEW_NEW_CARD_LIMIT_COPY =
  'You have reached today’s limit for new review cards. This card can be graded tomorrow.';

export type DueReviewGradeResult =
  { ok: true; rating: Rating; card: SrsCard } | { ok: false; status: number; error: string };

const DUE_GRADE_IN_FLIGHT_TOKEN = createRuntimeToken<Map<string, Promise<DueReviewGradeResult>>>(
  'store/srs/dueGradeInFlight',
);

function dueGradeFlights(runtime: AppRuntime): Map<string, Promise<DueReviewGradeResult>> {
  return runtime.get(DUE_GRADE_IN_FLIGHT_TOKEN, (rt) => {
    const map = new Map<string, Promise<DueReviewGradeResult>>();
    rt.onAccountReset(() => {
      map.clear();
    });
    return map;
  });
}

/** Await the server-owned FSRS grade and apply only its authoritative returned card. */
export function gradeDueReviewRating(
  problemId: string,
  rating: Rating,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DueReviewGradeResult> {
  const id = normalizeProblemId(problemId);
  if (!id || !canPostReviewGrade()) {
    return Promise.resolve({ ok: false, status: 403, error: 'Spaced review is unavailable.' });
  }
  // Keyed by account too: a grade still in flight for the previous account must
  // not be handed to the next one as its own result.
  const scope = learningEventQueueScope();
  const flightKey = `${scope}\u0000${id}`;
  const inFlight = dueGradeFlights(runtime);
  const existing = inFlight?.get(flightKey);
  if (existing) return existing;
  const promise = (async (): Promise<DueReviewGradeResult> => {
    const previous = store.get().cards[id];
    const base = reviewSchedulingCard(previous);
    const preview = scheduler.repeat(base, new Date()) as Partial<Record<Rating, { card: Card }>>;
    const candidate = preview[rating]?.card;
    if (!candidate) return { ok: false, status: 422, error: 'This review could not be graded.' };
    const result = await gradeReview({
      problemId: id,
      rating: Number(rating),
      due: candidate.due.toISOString(),
      intervalDays: Math.max(0, Math.round(candidate.scheduled_days)),
      reps: candidate.reps,
      fsrs: candidate,
      ratedAt: new Date().toISOString(),
    });
    if (!result.ok) {
      return result.status === 429
        ? { ok: false, status: 429, error: REVIEW_NEW_CARD_LIMIT_COPY }
        : result;
    }
    const row = result.data?.card;
    const authoritative = row ? rowToCard(row) : null;
    if (!authoritative) {
      return { ok: false, status: 502, error: 'The server returned an invalid review card.' };
    }
    // The deck is one profile-agnostic slot: a sign-out or account switch while the
    // grade was in flight means this card belongs to an account that no longer
    // owns the store, and applying it would plant it in the next one's deck.
    if (!isSyncActive() || learningEventQueueScope() !== scope) {
      return { ok: false, status: 409, error: 'The account changed before the review was saved.' };
    }
    if (reviewSync.applyRemoteUpdate) {
      reviewSync.applyRemoteUpdate((data) => ({ cards: { ...data.cards, [id]: authoritative } }));
    } else {
      store.update((data) => ({ cards: { ...data.cards, [id]: authoritative } }));
    }
    logActivityToday();
    return { ok: true, rating, card: authoritative };
  })().finally(() => {
    inFlight?.delete(flightKey);
  });
  inFlight?.set(flightKey, promise);
  return promise;
}

/**
 * Map 1–5 confidence to FSRS Rating. Mirrors Go `fsrsRating`:
 * 1–2→Again, 3→Hard, 4→Good, 5→Easy.
 */
export function scheduleReflectionReview(problemId: string, confidence: number): SrsCard {
  const rating =
    confidence <= 2
      ? Rating.Again
      : confidence === 3
        ? Rating.Hard
        : confidence >= 5
          ? Rating.Easy
          : Rating.Good;
  return scheduleReviewRating(problemId, rating);
}

/** FSRS: correct → Good; wrong → Again (resets short-term learning). */
export function scheduleReview(problemId: string, correct: boolean): SrsCard {
  return scheduleReviewRating(problemId, correct ? Rating.Good : Rating.Again);
}

/**
 * True when the problem has a card and it is due now. The batch review run
 * advances only when a card stops being due, so surfaces whose grading is
 * normally once-per-completion (the Run studio, the Reflect panel) use this to
 * re-grade a re-solve of an already-completed problem — without it, no desktop
 * surface can ever clear a due card.
 */
export function isReviewDue(problemId: string, now: number = Date.now()): boolean {
  const id = normalizeProblemId(problemId);
  const card = id ? store.get().cards[id] : undefined;
  return card != null && card.due <= now;
}

export function srsSortKey(
  problemId: string,
  cards: Record<string, SrsCard>,
  now: number = Date.now(),
): number {
  const id = normalizeProblemId(problemId);
  const card = id ? cards[id] : undefined;
  if (!card) return 0; // unseen — after overdue
  if (card.due <= now) return -1; // overdue
  return card.due;
}
