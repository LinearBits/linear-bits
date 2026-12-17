/**
 * Orders mobile deck blocks by spaced-repetition due dates (overdue → unseen → future).
 */
import { useEffect, useRef, useState } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';
import type { Topic } from '@/content/types';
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
  const srs = useSrsData();
  const [programmingLanguage] = useProgrammingLanguage();
  const auth = useAuthOptional();
  const signedIn = !!auth?.userId && !auth.isAnonymous;
  // Snapshot the SRS cards via a ref so answering (which mutates srs.cards) does
  // NOT re-run this effect — the deck is ordered ONCE at topic entry. Depending on
  // srs.cards would rebuild + reorder mid-session, unmounting the active card
  // (cancelling its advance timer) and moving the learner onto a different problem.
  const srsRef = useRef(srs);
  srsRef.current = srs;
  // Same ref treatment: practice-gated blocks are stripped ONCE at deck build.
  // A predicate identity change must not rebuild the deck mid-session and
  // unmount the active card.
  const isPracticeBlocked = useIsPracticeBlocked();
  const isPracticeBlockedRef = useRef(isPracticeBlocked);
  isPracticeBlockedRef.current = isPracticeBlocked;
  const verdictFor = useCatalogItemVerdict();
  const verdictForRef = useRef(verdictFor);
  verdictForRef.current = verdictFor;
  // The deck stays open; SRS ordering waits for the saved-memory entitlement
  // so a cold boot does not freeze the wrong order for the session.
  const { allowed: memorizationAllowed, resolved, planUnavailable } = useMemorizationEntitlement();
  // A failed plan read deals the deck in its learn order instead of spinning.
  const memorizationResolved = resolved || planUnavailable;
  const memorizationAllowedRef = useRef(memorizationAllowed);
  memorizationAllowedRef.current = memorizationAllowed;
  const [deck, setDeck] = useState<MobileDeck>(() => ({
    topic,
    blocks: [],
    assembly: [],
    totalQuiz: 0,
  }));
  const [loading, setLoading] = useState(true);
  const [withheld, setWithheld] = useState<
    Readonly<{ count: number; reason: CatalogLockReason | null }>
  >({ count: 0, reason: null });
  // Once built for a topic+language, entitlement flips (revalidation, late
  // billing answers) must NOT rebuild — no mid-session reshuffle. The one
  // exception: a deck dealt while the plan read was failing was built as Free,
  // so it is rebuilt once when the plan is known.
  const builtKeyRef = useRef<string | null>(null);
  const builtWithoutPlanRef = useRef(false);

  useEffect(() => {
    const key = `${topic.id}\0${programmingLanguage}\0${signedIn ? '1' : '0'}`;
    const planArrived = builtKeyRef.current === key && builtWithoutPlanRef.current && resolved;
    if (builtKeyRef.current === key && !planArrived) return;
    // A plan-known rebuild keeps the dealt deck on screen until it lands.
    if (!planArrived) setLoading(true);
    // Hold the spinner until entitlements settle; the effect re-runs when
    // `memorizationResolved` flips true and builds exactly once per key.
    if (!memorizationResolved) return;
    const withoutPlan = !resolved;
    const controller = new AbortController();
    let cancelled = false;
    // Items already behind a wall are never dealt, so they are not loaded
    // either; they still count as withheld below.
    const blockedAtStart = isPracticeBlockedRef.current;
    const skippedIds = new Set(
      topic.items.filter((item) => blockedAtStart(item.id)).map((item) => item.id),
    );
    buildDeck(topic, programmingLanguage, {
      signal: controller.signal,
      skipItem: (item) => skippedIds.has(item.id),
      signedIn,
    })
      .then((built) => {
        if (cancelled) return;
        builtKeyRef.current = key;
        builtWithoutPlanRef.current = withoutPlan;
        // The deck is bundled content, so remove every block behind an item
        // wall before a readable or interactive card can be dealt.
        const practiceBlocked = isPracticeBlockedRef.current;
        // Synthetic cabin image-quiz ids are absent from the catalog (open
        // access by default). Gate them on whether ANY real topic item is still
        // practiceable — same spirit as Pattern Quest's topic-level check.
        const anyRealPractice = built.blocks.some(
          (block) =>
            !isDataStructureImageQuizItemId(block.item.id) && !practiceBlocked(block.item.id),
        );
        const dealt = built.blocks.filter((block) => {
          if (isDataStructureImageQuizItemId(block.item.id)) {
            return anyRealPractice;
          }
          return !practiceBlocked(block.item.id);
        });
        const strippedIds = [
          ...new Set([
            ...skippedIds,
            ...built.blocks
              .filter(
                (block) =>
                  !isDataStructureImageQuizItemId(block.item.id) && practiceBlocked(block.item.id),
              )
              .map((block) => block.item.id),
          ]),
        ];
        setWithheld({
          count: strippedIds.length,
          reason: withheldLockReason(strippedIds, verdictForRef.current),
        });
        const imageQuiz = dealt.filter((block) => isDataStructureImageQuizItemId(block.item.id));
        const rest = dealt.filter((block) => !isDataStructureImageQuizItemId(block.item.id));
        const orderedRest = memorizationAllowedRef.current
          ? orderBlocks(rest, srsRef.current.cards)
          : rest;
        // Recognition cards stay pinned ahead of SRS-ordered problem blocks.
        const blocks = [...imageQuiz, ...orderedRest];
        // The trailing assembly phase mirrors the learn order: rebuilds are
        // dealt in the same sequence the problems were studied. Rebuilding IS
        // practice, so gated problems contribute no assembly card.
        const assemblyByItem = new Map(built.assembly.map((block) => [block.item.id, block]));
        const assembly = orderedRest
          .map((block) => assemblyByItem.get(block.item.id))
          .filter((block): block is ProblemBlock => block != null);
        const totalQuiz = blocks.reduce((n, b) => n + b.quizCount, 0);
        setDeck({ ...built, blocks, assembly, totalQuiz });
        setLoading(false);
      })
      // A failed lazy import (offline, chunk 404) used to leave `loading` true
      // forever; show the empty deck instead of an endless spinner.
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        console.warn('[mobile-deck] failed to build deck', err);
        builtKeyRef.current = key;
        builtWithoutPlanRef.current = false;
        // A failed rebuild keeps the deck the learner is already in.
        if (planArrived) return;
        setDeck({ topic, blocks: [], assembly: [], totalQuiz: 0 });
        setWithheld({ count: 0, reason: null });
        setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [programmingLanguage, topic, memorizationResolved, resolved, signedIn]);

  return { deck, loading, withheldCount: withheld.count, withheldReason: withheld.reason };
}
