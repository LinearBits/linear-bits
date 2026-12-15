/**
 * Batch review run: the "Review N due" CTAs walk the whole due queue instead
 * of opening a single card. The session persists `{ ids, index }` so a reload
 * resumes mid-run. Entry points reconcile cards already graded elsewhere, while
 * the active Run surface advances only after its authoritative grade returns.
 */

import { useCallback, useEffect, useRef } from 'react';
import type { Catalog } from '@/content/catalog';
import { reviewQueue } from '@/domain/learn/reviewQueue';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { applyAuthoritativeReviewRows, type SrsCard } from '@/store/persistence/srs';
import { useMemorizationAllowed } from './memorizationGate';
import { pullDueReviews } from '@/platform/api/learningApi';
import { track } from '@/lib/analytics/track';
import { schedulableSrsCards } from './reviewCatalog';

interface ReviewSession {
  /** Account that owns this queue snapshot; prevents shared-browser leakage. */
  ownerId: string;
  /** Queue snapshot in review order (most overdue first). */
  ids: string[];
  /** Position of the next card to open. */
  index: number;
}

export interface ActiveReview {
  currentId: string;
  /** Cards cleared so far in this run. */
  done: number;
  total: number;
}

const KEY = STORAGE_KEYS.REVIEW_SESSION;

function isReviewSession(value: unknown): value is ReviewSession {
  if (value === null || typeof value !== 'object') return false;
  const candidate = value as Partial<ReviewSession>;
  return (
    Array.isArray(candidate.ids) &&
    typeof candidate.ownerId === 'string' &&
    candidate.ownerId.length > 0 &&
    candidate.ids.every((id) => typeof id === 'string') &&
    typeof candidate.index === 'number' &&
    Number.isInteger(candidate.index) &&
    candidate.index >= 0
  );
}

function load(): ReviewSession | null {
  return readStorageJson<ReviewSession | null>(
    KEY,
    null,
    (value): value is ReviewSession | null => value === null || isReviewSession(value),
  );
}

const store = createSyncStore<ReviewSession | null>(KEY, load);

function stillDue(id: string, cards: Record<string, SrsCard>, now: number): boolean {
  const card = cards[id];
  return card != null && card.due <= now;
}

/** Skip past cards no longer due (reviewed on any surface); null once the run is finished. */
function reconcile(
  session: ReviewSession,
  cards: Record<string, SrsCard>,
  now: number,
): ReviewSession | null {
  let index = session.index;
  while (index < session.ids.length && !stillDue(session.ids[index]!, cards, now)) index += 1;
  if (index >= session.ids.length) return null;
  return index === session.index ? session : { ...session, index };
}

/** Start a fresh run over the given queue; returns the first card to open. */
export function startReviewSession(ids: string[], ownerId: string): string | null {
  const first = ownerId ? (ids[0] ?? null) : null;
  store.set(first ? { ownerId, ids: [...ids], index: 0 } : null);
  if (first) track('review_session_start');
  return first;
}

/**
 * Advance the persisted run past completed cards and return the next card to
 * open — null when no run is active or the queue is finished (the run clears).
 */
export function continueReviewSession(
  cards: Record<string, SrsCard>,
  ownerId: string,
): string | null {
  const session = store.get();
  if (!session) return null;
  if (!ownerId || session.ownerId !== ownerId) {
    store.set(null);
    return null;
  }
  const next = reconcile(session, cards, Date.now());
  if (next !== session) store.set(next);
  if (!next) track('review_session_complete');
  return next ? next.ids[next.index]! : null;
}

/** Resume locally, or reconstruct the due queue from the server on a new device. */
export async function resumeOrStartServerReviewSession(
  cards: Record<string, SrsCard>,
  ownerId: string,
  catalog: Catalog,
  isCurrentOwner: () => boolean,
): Promise<string | null> {
  if (!isCurrentOwner()) return null;
  const continued = continueReviewSession(cards, ownerId);
  if (continued) return continued;
  if (!ownerId) return null;
  const due = await pullDueReviews();
  if (!isCurrentOwner() || !due.ok) return null;
  const serverRows = due.data ?? [];
  const hydratedCards = applyAuthoritativeReviewRows(serverRows);
  const returnedCards: Record<string, SrsCard> = {};
  for (const { problemId } of serverRows) {
    const card = hydratedCards[problemId];
    if (card) returnedCards[problemId] = card;
  }
  const ids = reviewQueue(schedulableSrsCards(returnedCards, catalog), Date.now());
  return startReviewSession(ids, ownerId);
}

/** Keep asynchronous review results bound to the owner of the mounted control. */
export function useReviewOwnerGuard(ownerId: string): (expectedOwnerId: string) => boolean {
  const ownerRef = useRef<string | null>(ownerId);
  ownerRef.current = ownerId;
  useEffect(() => {
    ownerRef.current = ownerId;
    return () => {
      if (ownerRef.current === ownerId) ownerRef.current = null;
    };
  }, [ownerId]);
  return useCallback((expectedOwnerId: string) => ownerRef.current === expectedOwnerId, []);
}

/** Keep a same-account queue across reload/relogin; discard it on an account switch. */
export function retainReviewSessionForOwner(ownerId: string): void {
  const session = store.get();
  if (session && (!ownerId || session.ownerId !== ownerId)) store.set(null);
}

export function clearReviewSession(): void {
  store.set(null);
}

/** Live view of the current run — null when none is active or every card is cleared. */
export function useActiveReview(ownerId: string): ActiveReview | null {
  // Batch review runs require signed-in saved continuity; while unavailable this
  // reports no active run without touching the persisted session, so a run
  // survives an auth or release-flag interruption.
  const allowed = useMemorizationAllowed();
  const active = store.useSelector(
    (session): ActiveReview | null => {
      if (!session || !ownerId || session.ownerId !== ownerId) return null;
      const currentId = session.ids[session.index];
      return currentId ? { currentId, done: session.index, total: session.ids.length } : null;
    },
    (a, b) => {
      if (a === b) return true;
      if (!a || !b) return false;
      return a.currentId === b.currentId && a.done === b.done && a.total === b.total;
    },
  );

  useEffect(() => {
    const session = store.get();
    if (session && ownerId && session.ownerId !== ownerId) store.set(null);
  }, [ownerId]);

  if (!allowed) return null;
  return active;
}
