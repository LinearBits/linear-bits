import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeftIcon, HomeIcon } from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import type { CatalogLockReason } from '@/content/catalogLock';
import { useLiveCatalog } from '@/content/catalogStore';
import {
  PracticeAccessContext,
  useCatalogItemVerdict,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { PatternQuestSession } from './PatternQuestSession';
import { usePatternQuest } from './usePatternQuest';

/**
 * Practice access for a whole topic, since a quest is not keyed to one item:
 * open while ANY item in the topic can still be practised, and the reason a
 * guest sees is the one their own items report, so they are never pitched a
 * plan when a free account would do.
 *
 * A topic that resolves to no catalog items at all (taxonomy gap, a quest
 * authored ahead of its content) stays open — a mapping miss must not wall a
 * surface the item-keyed gates elsewhere already cover.
 */
function useTopicPracticeAccess(topicId: string): CatalogItemAccessState {
  const catalog = useLiveCatalog();
  const verdictFor = useCatalogItemVerdict();
  return useMemo<CatalogItemAccessState>(() => {
    const items = getBrowseItemsForCategory(topicId, catalog);
    if (!items.length) return { state: 'open' };
    const verdicts = items.map((item) => verdictFor(item.id));
    if (verdicts.some((verdict) => !verdict.locked && verdict.reason === undefined)) {
      return { state: 'open' };
    }
    const guest = verdicts.some((verdict) => verdict.reason === 'sign-in');
    return { state: 'locked', reason: guest ? 'sign-in' : 'plan' };
  }, [topicId, catalog, verdictFor]);
}

function QuestExits({ onExit, onHome }: { onExit: () => void; onHome?: () => void }) {
  return (
    <div className="flex w-full max-w-[260px] flex-col gap-2">
      <button
        tabIndex={0}
        type="button"
        onClick={onExit}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        All pattern quests
      </button>
      {onHome && (
        <button
          tabIndex={0}
          type="button"
          onClick={onHome}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-edge px-4 py-2.5 text-[length:var(--fs)] font-medium text-ink2"
        >
          <HomeIcon className="h-4 w-4" />
          Mobile home
        </button>
      )}
    </div>
  );
}

function QuestMessage({
  children,
  ...exits
}: {
  children: ReactNode;
  onExit: () => void;
  onHome?: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      {children}
      <QuestExits {...exits} />
    </div>
  );
}

/** Hydrates the quest only from the entitlement-aware API. */
export function PatternQuestSessionGate({
  topicId,
  sessionKey,
  onExit,
  onHome,
  onRetry,
}: {
  topicId: string;
  sessionKey: number;
  onExit: () => void;
  /** Jump straight back to the mobile browse home. */
  onHome?: () => void;
  onRetry: () => void;
}) {
  const { quest, loading, locked, failed, reload } = usePatternQuest(topicId);
  const topicAccess = useTopicPracticeAccess(topicId);
  // The server refused an answer mid-session. Remembered per loaded quest, so a
  // fresh load or another topic asks the server again instead of inheriting it.
  const [refused, setRefused] = useState<{
    quest: object;
    reason: CatalogLockReason;
  } | null>(null);
  const onLocked = useCallback(
    (reason: CatalogLockReason) => {
      if (quest) setRefused({ quest, reason });
    },
    [quest],
  );
  // The server's own refusal outranks the catalog's estimate of this topic.
  const serverLock = locked ?? (refused && refused.quest === quest ? refused.reason : null);
  const access = useMemo<CatalogItemAccessState>(
    () => (serverLock ? { state: 'locked', reason: serverLock } : topicAccess),
    [serverLock, topicAccess],
  );

  if (!quest && !locked) {
    // The exit controls stay up during loading too — on a slow or hung fetch
    // the learner must never be stuck staring at a status line with no way out.
    return (
      <QuestMessage onExit={onExit} {...(onHome ? { onHome } : {})}>
        <p className="text-sm text-ink3" role="status">
          {loading
            ? 'Loading pattern quest…'
            : failed
              ? 'Could not load the pattern quest.'
              : 'Pattern quest not found.'}
        </p>
        {!loading && failed ? (
          <button
            tabIndex={0}
            type="button"
            onClick={reload}
            className="rounded-full border border-edge bg-panel px-4 py-1.5 text-sm font-medium text-ink hover:border-accent"
          >
            Try again
          </button>
        ) : null}
      </QuestMessage>
    );
  }

  // The whole session is replaced by the notice rather than started and
  // interrupted mid-question.
  if (access.state === 'locked') {
    return (
      <PracticeAccessContext.Provider value={access}>
        <QuestMessage onExit={onExit} {...(onHome ? { onHome } : {})}>
          <LockedDrillStage
            drill="Pattern Quest"
            shape="quiz"
            className="min-h-[16rem] w-full max-w-[320px] rounded-2xl border border-edge"
            noticeClassName="w-full text-left"
          />
        </QuestMessage>
      </PracticeAccessContext.Provider>
    );
  }
  // A missing quest was answered above: not found, loading, or server-locked.
  if (!quest) return null;

  return (
    <PatternQuestSession
      key={`${quest.id}:${sessionKey}:${quest.contentVersion}`}
      quest={quest}
      onExit={onExit}
      {...(onHome ? { onHome } : {})}
      onRetry={onRetry}
      onContentChanged={reload}
      onLocked={onLocked}
    />
  );
}
