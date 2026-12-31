/**
 * Orders mobile deck blocks by spaced-repetition due dates (overdue → unseen → future).
 */
import { useRef } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import type { CatalogLockReason } from '@/content/catalogLock';
import type { Topic } from '@/content/types';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  useCatalogItemVerdict,
  useIsPracticeBlocked,
  withheldLockReason,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { buildDeck, type MobileDeck, type ProblemBlock } from './deckModel';
import { isDataStructureImageQuizItemId } from './dsImageQuiz';
import { srsSortKey, useSrsData, type SrsCard } from '@/store/persistence/srs';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { useAuthOptional } from '@/platform/session/authContext';
import { useProgrammingLanguage } from '@/store/user-prefs';

function orderBlocks(
  blocks: ProblemBlock[],
  cards: Record<string, SrsCard>,
  now: number = Date.now(),
): ProblemBlock[] {
  return [...blocks].sort((a, b) => {
    const ka = srsSortKey(a.item.id, cards, now);
    const kb = srsSortKey(b.item.id, cards, now);
    if (ka !== kb) return ka - kb;
    return a.item.title.localeCompare(b.item.title);
  });
}

type BuiltDeckResult = Readonly<{
  key: string;
  deck: MobileDeck;
  withheldCount: number;
  withheldReason: CatalogLockReason | null;
}>;

export function useSpacedRepetitionDeck(topic: Topic): {
  deck: MobileDeck;
  loading: boolean;
  /**
   * Real problem blocks stripped from the deal because this viewer may not
   * practise them. Surfaced so a partially locked topic does not silently deal
   * 7 of 10 cards as if the other 3 never existed.
   */
  withheldCount: number;
  /**
   * Why those blocks were stripped, folded by {@link withheldLockReason} over
   * the SAME stripped ids at the SAME build moment as the count — a live
   * re-derivation could disagree with the frozen count after a mid-session
   * entitlement change, or read reasons off items that were never dealt.
   */
  withheldReason: CatalogLockReason | null;
} {
  const identity = useAccountIdentity();
  const srs = useSrsData();
  const [programmingLanguage] = useProgrammingLanguage();
  const auth = useAuthOptional();
  const signedIn = !!auth?.userId && !auth.isAnonymous;
  // Snapshot the SRS cards via a ref so answering (which mutates srs.cards) does
  // NOT re-run this build — the deck is ordered ONCE at topic entry.
  const srsRef = useRef(srs);
  srsRef.current = srs;
  // Same ref treatment: practice-gated blocks are stripped ONCE at deck build.
  const isPracticeBlocked = useIsPracticeBlocked();
  const isPracticeBlockedRef = useRef(isPracticeBlocked);
  isPracticeBlockedRef.current = isPracticeBlocked;
  const verdictFor = useCatalogItemVerdict();
  const verdictForRef = useRef(verdictFor);
  verdictForRef.current = verdictFor;
  const { allowed: memorizationAllowed, resolved, planUnavailable } = useMemorizationEntitlement();
  // A failed plan read deals the deck in its learn order instead of spinning.
  const memorizationResolved = resolved || planUnavailable;
  const memorizationAllowedRef = useRef(memorizationAllowed);
  memorizationAllowedRef.current = memorizationAllowed;

  const baseKey = `${identity}\0${topic.id}\0${programmingLanguage}\0${signedIn ? '1' : '0'}`;
  // Once built for an identity+topic+language, entitlement flips must NOT rebuild — except
  // when a deck dealt while the plan read was failing gets its plan answer.
  const planPhase = resolved ? 'resolved' : 'fallback';
  const lastIdentityRef = useRef(identity);
  const lastBuiltRef = useRef<BuiltDeckResult | null>(null);
  const settledResolvedKeyRef = useRef<string | null>(null);
  if (lastIdentityRef.current !== identity) {
    lastIdentityRef.current = identity;
    lastBuiltRef.current = null;
    settledResolvedKeyRef.current = null;
  }
  const alreadyResolved = settledResolvedKeyRef.current === baseKey;

  const query = useQuery<BuiltDeckResult>(
    {
      queryKey: [
        identity,
        'learning',
        'sr-deck',
        baseKey,
        alreadyResolved ? 'resolved' : planPhase,
      ],
      queryFn:
        memorizationResolved && !alreadyResolved
          ? async ({ signal }) => {
              const planArrived = lastBuiltRef.current?.key === baseKey && planPhase === 'resolved';
              const blockedAtStart = isPracticeBlockedRef.current;
              const skippedIds = new Set(
                topic.items.filter((item) => blockedAtStart(item.id)).map((item) => item.id),
              );
              try {
                const built = await buildDeck(topic, programmingLanguage, {
                  signal,
                  skipItem: (item) => skippedIds.has(item.id),
                  signedIn,
                });
                const practiceBlocked = isPracticeBlockedRef.current;
                const anyRealPractice = built.blocks.some(
                  (block) =>
                    !isDataStructureImageQuizItemId(block.item.id) &&
                    !practiceBlocked(block.item.id),
                );
                const dealt = built.blocks.filter((block) =>
                  isDataStructureImageQuizItemId(block.item.id)
                    ? anyRealPractice
                    : !practiceBlocked(block.item.id),
                );
                const strippedIds = [
                  ...new Set([
                    ...skippedIds,
                    ...built.blocks
                      .filter(
                        (block) =>
                          !isDataStructureImageQuizItemId(block.item.id) &&
                          practiceBlocked(block.item.id),
                      )
                      .map((block) => block.item.id),
                  ]),
                ];
                const imageQuiz = dealt.filter((block) =>
                  isDataStructureImageQuizItemId(block.item.id),
                );
                const rest = dealt.filter(
                  (block) => !isDataStructureImageQuizItemId(block.item.id),
                );
                const orderedRest = memorizationAllowedRef.current
                  ? orderBlocks(rest, srsRef.current.cards)
                  : rest;
                const blocks = [...imageQuiz, ...orderedRest];
                const assemblyByItem = new Map(
                  built.assembly.map((block) => [block.item.id, block]),
                );
                const assembly = orderedRest
                  .map((block) => assemblyByItem.get(block.item.id))
                  .filter((block): block is ProblemBlock => block != null);
                const totalQuiz = blocks.reduce((n, b) => n + b.quizCount, 0);
                const next: BuiltDeckResult = {
                  key: baseKey,
                  deck: { ...built, blocks, assembly, totalQuiz },
                  withheldCount: strippedIds.length,
                  withheldReason: withheldLockReason(strippedIds, verdictForRef.current),
                };
                if (lastIdentityRef.current === identity) {
                  lastBuiltRef.current = next;
                  if (planPhase === 'resolved') settledResolvedKeyRef.current = baseKey;
                }
                return next;
              } catch (err) {
                if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
                  throw err;
                }
                console.warn('[mobile-deck] failed to build deck', err);
                if (planArrived && lastBuiltRef.current?.key === baseKey) {
                  return lastBuiltRef.current;
                }
                const empty: BuiltDeckResult = {
                  key: baseKey,
                  deck: { topic, blocks: [], assembly: [], totalQuiz: 0 },
                  withheldCount: 0,
                  withheldReason: null,
                };
                if (lastIdentityRef.current === identity) {
                  lastBuiltRef.current = empty;
                  if (planPhase === 'resolved') settledResolvedKeyRef.current = baseKey;
                }
                return empty;
              }
            }
          : skipToken,
      staleTime: Infinity,
      gcTime: 0,
      retry: false,
    },
    queryClient,
  );

  const fallback = lastBuiltRef.current?.key === baseKey ? lastBuiltRef.current : null;
  const active = query.data?.key === baseKey ? query.data : fallback;
  const loading = !active && (!memorizationResolved || query.isPending);
  return {
    deck: active?.deck ?? { topic, blocks: [], assembly: [], totalQuiz: 0 },
    loading,
    withheldCount: active?.withheldCount ?? 0,
    withheldReason: active?.withheldReason ?? null,
  };
}
